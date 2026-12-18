import {z} from 'zod'
import {db} from '../server/db.mjs'
import {endpoint,failure,fingerprint,ip,permitted,random,reply,session,sessionId,validOrigin} from '../server/security.mjs'
import {activeSeconds,historySeconds,publicPages,visitorMinutes,visitorPageSize} from '../shared/visitors.mjs'

const pulse=z.strictObject({page:z.enum(Object.keys(publicPages)),language:z.enum(['EN','ES'])})
const cookie='__Secure-kc-visit'
let indexReady
async function presence(database){
  // The original presence collection has a 60-second TTL. Let it expire
  // independently so a rolling deploy never changes an index under old code.
  const collection=database.collection('visitorSessions')
  // Reads enforce the exact cutoff even while MongoDB is removing stale rows.
  indexReady??=collection.createIndex({seenAt:1},{expireAfterSeconds:historySeconds})
    .catch(error=>{indexReady=undefined;throw error})
  await indexReady
  return collection
}

// Only retain a coarse grid point from the edge, never raw coordinates or IPs.
function mapPoint(headers){
  const lat=headers.get('x-vercel-ip-latitude')
  const lng=headers.get('x-vercel-ip-longitude')
  const decimal=/^-?\d{1,3}(?:\.\d+)?$/
  if(!decimal.test(lat)||!decimal.test(lng)||Math.abs(+lat)>90||Math.abs(+lng)>180)return null
  return {lat:Math.round(+lat*10)/10,lng:Math.round(+lng*10)/10}
}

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
  if(!city&&!country)return null
  const point=mapPoint(headers)
  return point?{city,region,country,point}:{city,region,country}
}

async function report(request){
  if(!sessionId(request))return failure()
  const database=await db()
  if(!await session(database,request))return failure()
  const params=new URL(request.url).searchParams
  const minutes=Number(params.get('minutes')??activeSeconds/60)
  const offset=Number(params.get('offset')??0)
  if(!visitorMinutes.includes(minutes)||!Number.isSafeInteger(offset)||offset<0||offset>1000000||offset%visitorPageSize)return failure(400)
  const visitors=await presence(database)
  const now=Date.now()
  const liveCutoff=new Date(now-activeSeconds*1000)
  const [result]=await visitors.aggregate([
    {$match:{seenAt:{$gt:new Date(now-minutes*60000)}}},
    {$sort:{seenAt:-1,_id:1}},
    {$facet:{
      active:[{$match:{seenAt:{$gt:liveCutoff}}},{$count:'count'}],
      pages:[{$group:{_id:'$page',count:{$sum:1}}},{$sort:{count:-1,_id:1}}],
      // The map and counts cover the whole time range, including sessions
      // outside the current table page. Missing points remain in the totals.
      places:[
        {$match:{'location.point':{$exists:true}}},
        {$group:{
          _id:{city:'$location.city',region:'$location.region',country:'$location.country'},
          point:{$first:'$location.point'},count:{$sum:1},
          active:{$sum:{$cond:[{$gt:['$seenAt',liveCutoff]},1,0]}}
        }},
        {$sort:{active:-1,count:-1,_id:1}},{$limit:1000}
      ],
      rows:[{$skip:offset},{$limit:visitorPageSize}]
    }}
  ]).toArray()
  const pages=result.pages.map(({_id,count})=>({page:_id,count}))
  const places=result.places.map(({_id,point,count,active})=>({location:_id,point,count,active}))
  const rows=result.rows.map(({_id,page,language,device,location,seenAt})=>({
    id:_id.slice(0,8),page,language,device,seenAt:seenAt.getTime(),
    location:location?{city:location.city,region:location.region,country:location.country}:null
  }))
  return reply(200,{minutes,offset,active:result.active[0]?.count??0,pages,places,rows,checkedAt:now})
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
  // One rolling snapshot per anonymous session, including across tabs.
  await visitors.updateOne({_id:fingerprint('visit:'+token)},
    {$set:{...parsed.data,device,location:visitorLocation(headers),seenAt:new Date()}},{upsert:true})
  return reply(200,{ok:true},{'Set-Cookie':cookie+'='+token+'; Secure; HttpOnly; SameSite=Strict; Path=/api/visitors; Max-Age='+activeSeconds})
})
