import {db} from '../server/db.mjs'
import {fingerprint,ip,permitted} from '../server/security.mjs'
import {issueToken,spamReason} from '../server/spam.mjs'
import {quoteSender} from '../shared/quote-sender.mjs'

const formspree = "https://formspree.io/f/mzdypqna";
const services = new Set(["local-authority", "storefront", "custom-software", "website", "marketing", "it", "other"]);
const timelines = new Set(["month", "quarter", "flexible"]);
const noStore = {"Cache-Control":"no-store", "X-Robots-Tag":"noindex"};
const json = (status,body) => Response.json(body,{status,headers:noStore});

async function deliver(quote,req) {
  const database=await db()
  const workspaces=database.collection('workspaces')
  const now=new Date()
  const id='web-'+fingerprint(JSON.stringify([now.toISOString().slice(0,10),quote.name,quote.email.toLowerCase(),quote.project_type,quote.timeline,quote.message]))
  // A closed website report is the block list. Reopening or unflagging
  // it removes the block. Check again atomically if a report races intake.
  const reported={$elemMatch:{source:'portfolio',stage:'lost',spamSender:quoteSender(quote.email)}}
  const suppressed=()=>workspaces.findOne({_id:'kc',$or:[{recent:id},{'data.people':reported}]},{projection:{_id:1}})
  if(await suppressed())return 'suppressed'
  if(!await permitted(database,'quotes:'+ip(req),6,3600) ||
     !await permitted(database,'all-quotes',150,3600))return 'limited'
  const lead={
    id,name:quote.name.replaceAll('|','｜'),contact:quote.name.replaceAll('|','｜'),email:quote.email,
    stage:'lead',source:'portfolio',language:quote.language,received:now.toISOString(),
    date:now.toLocaleDateString('sv-SE',{timeZone:'America/Tijuana'}),
    inquiry:quote.message,requestType:quote.project_type,timeline:quote.timeline
  }
  const result=await workspaces.updateOne({_id:'kc',recent:{$ne:id},'data.people':{$not:reported},
    'data.people.4999':{$exists:false},$expr:{$lt:[{$bsonSize:'$data'},3300000]}},
    {$inc:{version:1},$push:{'data.people':{$each:[lead],$position:0},recent:{$each:[id],$slice:-3600}}})
  if(result.modifiedCount===1)return 'created'
  return await suppressed()?'suppressed':'unavailable'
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
  if(req.method==="GET" && new URL(req.url).searchParams.has("token")){
    try{return json(200,{token:issueToken()});}catch{return json(503,{ok:false});}
  }
  if(req.method==="GET"){
    // No visitor data is exchanged by this readiness check.
    try{
      const database=await db()
      if(process.env.KC_DASHBOARD_KEY && await database.collection('workspaces').findOne({_id:'kc'},{projection:{_id:1}})){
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
  const spam=spamReason({token:field("_token"),name,message});
  if(spam==="token")return answer(req,403,language);
  if(spam){
    console.log("Quote blocked as spam:",spam);
    return answer(req,200,language);
  }
  const quote={name,email,project_type,timeline,message,language};
  try{
    const result=await deliver(quote,req)
    if(result==="suppressed")return answer(req,200,language);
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
