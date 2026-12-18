import {getVercelOidcToken} from '@vercel/oidc'
import {db} from './db.mjs'
import {endpoint,reply,failure,validOrigin,sessionId,session,permitted} from './security.mjs'

// Both writing tools are private, on-demand operations. Generation never writes
// workspace records. The editor uses the usual revision-checked save flow.
export function aiEndpoint({request,scope,perMinute,perDay,generate}){
  return endpoint(async req=>{
    if(req.method!=='POST')return failure(405)
    if(!validOrigin(req))return failure(403)
    if(!sessionId(req))return failure()
    const database=await db()
    if(!await session(database,req))return failure()
    const raw=await req.text()
    if(Buffer.byteLength(raw)>4800)return failure(413)
    let data
    try{data=JSON.parse(raw)}catch{return failure(400)}
    const parsed=request.safeParse(data)
    if(!parsed.success)return failure(422)
    if(!await permitted(database,scope,perMinute,60)||!await permitted(database,'daily-'+scope,perDay,86400))
      return reply(429,{error:'limited'})
    const result=await generate(parsed.data,req.signal,database)
    if(result.error)return reply(result.error==='limited'?429:503,result)
    return reply(200,result)
  })
}

export const safeText=text=>text.replace(/(?:https?:\/\/|www\.)\S+/gi,' ')
  .replace(/[^\s@]+@[^\s@]+|(?:\+?\d[\s.()–-]*){7,}/g,' ')
  .replace(/[\u0000-\u001f\u007f|<>]/g,' ').replace(/\s+/g,' ').trim()

export const objectSchema=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
export const stringFields=keys=>Object.fromEntries(keys.map(key=>[key,{type:'string'}]))

export async function generateJSON({name,schema,validate,instructions,context,maxTokens,signal,timeout=14000}){
  const token=process.env.AI_GATEWAY_API_KEY||await getVercelOidcToken()
  const res=await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({
      model:process.env.AI_GATEWAY_MODEL||'openai/gpt-4.1-mini',max_tokens:maxTokens,
      messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify(context)}],
      response_format:{type:'json_schema',json_schema:{name,strict:true,schema}}
    })
  })
  if(!res.ok)return {error:res.status===429?'limited':res.status===402?'credits':[401,403].includes(res.status)?'access':'unavailable'}
  try{
    const choice=(await res.json())?.choices?.[0]
    if(choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string')return {error:'invalid'}
    const result=validate.safeParse(JSON.parse(choice.message.content))
    if(result.success)return result.data
  }catch{}
  return {error:'invalid'}
}
