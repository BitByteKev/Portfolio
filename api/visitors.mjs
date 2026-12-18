import {z} from 'zod'
import {db} from '../server/db.mjs'
import {endpoint,failure,fingerprint,ip,permitted,random,reply,session,sessionId,validOrigin} from '../server/security.mjs'
import {activeSeconds,publicPages} from '../shared/visitors.mjs'

const pulse=z.strictObject({page:z.enum(Object.keys(publicPages)),language:z.enum(['EN','ES'])})
const cookie='__Secure-kc-visit'
const maxRows=100
let indexReady
async function presence(database){
  const collection=database.collection('presence')
  // All instances share the same TTL index. Reads also enforce the exact cutoff.
  indexReady??=collection.createIndex({seenAt:1},{expireAfterSeconds:activeSeconds})
    .catch(error=>{indexReady=undefined;throw error})
  await indexReady
  return collection
}

// Vercel supplies these fields at the edge. Do not accept location in the
// public request body or copy coordinates, postal codes or IPs into presence.
function visitorLocation(headers){
  const code=(headers.get('x-vercel-ip-country')||'').toUpperCase()
  const country=/^[A-Z]{2}$/.test(code)&&code!=='XX'&&code!=='ZZ'?code:''
  const subdivision=(headers.get('x-vercel-ip-country-region')||'').toUpperCase()
  const region=country&&/^[A-Z0-9]{1,3}$/.test(subdivision)?subdivision:''
  let city=''
  const encoded=headers.get('x-vercel-ip-city')
  if(encoded&&encoded.length<=720){
    try{
      const name=decodeURIComponent(encoded.replace(/\+/g,' ')).trim().normalize()
      if(/^[\p{L}\p{M}\p{N} .’'ʻ(),·-]{1,80}$/u.test(name)&&/\p{L}/u.test(name)&&!/^unknown$/i.test(name))city=name
    }catch{/* Malformed encoding should not discard a valid country or check-in. */}
  }
  return city||country?{city,region,country}:null
}

async function report(request){
  if(!sessionId(request))return failure()
  const database=await db()
  if(!await session(database,request))return failure()
  const visitors=await presence(database)
  const now=Date.now()
  const [result]=await visitors.aggregate([
    {$match:{seenAt:{$gt:new Date(now-activeSeconds*1000)}}},
    {$sort:{seenAt:-1}},
    {$facet:{
      pages:[{$group:{_id:'$page',count:{$sum:1}}},{$sort:{count:-1,_id:1}}],
      rows:[{$limit:maxRows}]
    }}
  ]).toArray()
  const pages=result.pages.map(({_id,count})=>({page:_id,count}))
  const rows=result.rows.map(({_id,page,language,device,location,seenAt})=>({
    id:_id.slice(0,8),page,language,device,location:location??null,seenAt:seenAt.getTime()
  }))
  return reply(200,{pages,rows,checkedAt:now})
}

export default endpoint(async request=>{
  if(request.method==='GET')return report(request)
  if(request.method!=='POST')return failure(405)
  if(!validOrigin(request))return failure(403)
  const headers=request.headers
  const ua=headers.get('user-agent')||''
  if(headers.get('sec-gpc')==='1'||headers.get('dnt')==='1'||/bot\b|crawler|spider|headless|lighthouse|preview|slurp/i.test(ua))
    return reply(200,{ok:true})
  if(Number(headers.get('content-length'))>256)return failure(413)
  const body=await request.text()
  if(body.length>256)return failure(413)
  let input
  try{input=JSON.parse(body)}catch{return failure(400)}
  const parsed=pulse.safeParse(input)
  if(!parsed.success)return failure(422)

  const database=await db()
  if(!await permitted(database,'presence:'+ip(request),120,60))return failure(429)
  const token=headers.get('cookie')?.match(/(?:^|;\s*)__Secure-kc-visit=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1]||random()
  const device=/ipad|tablet|android(?!.*mobile)/i.test(ua)?'tablet':/mobile|iphone|ipod/i.test(ua)?'mobile':'desktop'
  const visitors=await presence(database)
  // Overwrite the current page. Never build a browsing history or join the CRM.
  await visitors.updateOne({_id:fingerprint('visit:'+token)},
    {$set:{...parsed.data,device,location:visitorLocation(headers),seenAt:new Date()}},{upsert:true})
  return reply(200,{ok:true},{'Set-Cookie':cookie+'='+token+'; Secure; HttpOnly; SameSite=Strict; Path=/api/visitors; Max-Age='+activeSeconds})
})
