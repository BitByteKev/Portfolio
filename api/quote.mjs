import {createHmac} from "node:crypto";

const inbox = "https://kc-digital-admin-2027.kevincromley2020.chatgpt.site/api/inquiries";
const formspree = "https://formspree.io/f/mzdypqna";
const services = new Set(["local-authority", "storefront", "custom-software", "website", "marketing", "it", "other"]);
const timelines = new Set(["month", "quarter", "flexible"]);
const noStore = {"Cache-Control":"no-store", "X-Robots-Tag":"noindex"};
const json = (status,body) => Response.json(body,{status,headers:noStore});

async function deliver(payload) {
  const token = process.env.KC_SITE_SERVICE_TOKEN;
  const key = process.env.KC_PORTFOLIO_INTAKE_KEY;
  if (!token || !key) throw new Error("Missing intake configuration");
  // Fixed destination. Never forward customer headers or follow redirects with credentials.
  const res = await fetch(inbox,{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(8500),
    headers:{"Content-Type":"application/json","OAI-Sites-Authorization":"Bearer "+token,"X-KC-Intake":key},
    body:JSON.stringify(payload)
  });
  if (res.status===429) return "limited";
  if (res.status===422) return "invalid";
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Intake unavailable");
  }
  return (await res.json()).result;
}

function answer(req,status,language) {
  const ok = status===200;
  if(req.headers.get("accept")?.includes("application/json"))return json(status,{ok});
  const es=language==="ES";
  const heading=ok?(es?"Solicitud recibida":"Quote request received"):(es?"No pudimos guardar tu solicitud":"We couldn’t save your request");
  const detail=ok?(es?"Kevin revisará tu proyecto y responderá por correo.":"Kevin will review your project and reply by email."):
     (es?"Vuelve a intentarlo o escribe a cromleyk@icloud.com.":"Please try again or email cromleyk@icloud.com.");
  return new Response(`<!doctype html><html lang="${es?"es":"en"}"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${heading} | KC Digital</title>
  <style>body{margin:12vh auto;padding:1.5rem;max-width:36rem;background:#070e0c;color:#f3f0e7;font:1.1rem/1.6 system-ui}a,b{color:#49dc9a}h1{line-height:1.15}</style>
  <b>KC DIGITAL</b><h1>${heading}</h1><p>${detail}</p>
  <a href="/contact.html#quote">${es?"Volver a contacto":"Back to contact"}</a></html>`,
  {status,headers:{...noStore,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
}

async function handle(req){
  if(req.method==="GET"){
    // No visitor data is exchanged by this readiness check.
    try{
      if(await deliver({operation:"ready"})==="ready"){
        return Response.json({ready:true},{headers:{"Cache-Control":"public, s-maxage=60","X-Robots-Tag":"noindex"}});
      }
    }catch{console.error("Portfolio intake readiness check failed");}
    return json(503,{ready:false});
  }
  if(req.method!=="POST")return new Response(null,{status:405,headers:{...noStore,Allow:"GET, POST"}});
  const origin=req.headers.get("origin");
  if(req.headers.get("sec-fetch-site")==="cross-site" ||
    (origin && origin!==new URL(req.url).origin && !["https://kcdigital.pro","https://www.kcdigital.pro"].includes(origin)))return json(403,{ok:false});
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get("content-type")||""))return json(415,{ok:false});
  if(Number(req.headers.get("content-length"))>48000)return json(413,{ok:false});
  const body=await req.text();
  if(body.length>48000)return json(413,{ok:false});
  const form=new URLSearchParams(body);
  const field=k=>(form.get(k)||"").trim();
  const language=field("language")==="ES"?"ES":"EN";
  if(field("_gotcha"))return answer(req,200,language);
  const name=field("name"),email=field("email"),project_type=field("project_type"),timeline=field("timeline"),message=field("message");
  if(!name || name.length>120 || /[\u0000-\u001f\u007f]/.test(name) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
    !services.has(project_type) || !timelines.has(timeline) ||
    !message || message.length>3500 || message.includes("\0"))return answer(req,422,language);
  const quote={name,email,project_type,timeline,message,language};
  try{
    const key=process.env.KC_PORTFOLIO_INTAKE_KEY;
    const today=new Date().toISOString().slice(0,10);
    const hash=value=>createHmac("sha256",key).update(today+"|"+value).digest("hex");
    const ip=req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "unknown";
    const result=await deliver({...quote,bucket:hash("ip:"+ip.split(",")[0].trim()),
      fingerprint:hash("quote:"+JSON.stringify([name,email.toLowerCase(),project_type,timeline,message]))});
    if(result==="duplicate")return answer(req,200,language);
    if(result==="limited")return answer(req,429,language);
    if(result==="invalid")return answer(req,422,language);
    if(result!=="created")throw new Error("Unconfirmed delivery");
  }catch{
    console.error("Quote storage failed");
    return answer(req,503,language);
  }

  // Only notify once the private dashboard has accepted the quote.
  try{
    const notice=await fetch(formspree,{method:"POST",redirect:"error",signal:AbortSignal.timeout(5500),
      headers:{"Content-Type":"application/json",Accept:"application/json",Referer:"https://kcdigital.pro/contact.html"},
      body:JSON.stringify(quote)});
    if(!notice.ok)console.error("Quote saved, notification failed",notice.status);
  }catch{
    console.error("Quote saved, notification unavailable");
  }
  return answer(req,200,language);
}
export default {fetch:handle};
