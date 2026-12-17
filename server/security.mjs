import {createHash, createHmac, randomBytes, scrypt, timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
const cookie='__Host-kc'
const lifespan=7*24*3600
export const random=()=>randomBytes(32).toString('base64url')
export const hash=value=>createHash('sha256').update(value).digest('hex')
export const fingerprint=value=>createHmac('sha256',process.env.KC_DASHBOARD_KEY).update(value).digest('hex')
export const ip=req=>(req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim()
export const reply=(status,result,extra={})=>Response.json(result,{status,headers:{
  'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex',...extra
}})
export const failure=(status=401)=>reply(status,{error:status===401?'unauthorized':'request-failed'})
export function validOrigin(req){
  const origin=req.headers.get('origin')
  const url=new URL(req.url)
  return origin===url.origin && ['same-origin','none',null].includes(req.headers.get('sec-fetch-site')) &&
    (['https://kcdigital.pro','https://www.kcdigital.pro'].includes(origin) ||
     (!process.env.VERCEL && ['127.0.0.1','localhost'].includes(url.hostname))) &&
    req.headers.get('content-type')?.split(';')[0].trim()==='application/json'
}
export function sessionId(req){
  const match=(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-kc=([A-Za-z0-9_-]{43})(?:;|$)/)
  return match?hash(match[1]):null
}
export const cookieHeader=(raw='')=>({'Set-Cookie':cookie+'='+raw+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(raw?lifespan:0)})
export async function session(database,req){
  const id=sessionId(req)
  if(!id)return false
  const found=await database.collection('sessions').findOne({_id:id,expires:{$gt:new Date()}})
  if(!found)return false
  const owner=await database.collection('access').findOne({_id:'owner',revision:found.revision},{projection:{_id:1}})
  return !!owner
}
export async function issue(database,revision){
  const raw=random()
  await database.collection('sessions').insertOne({_id:hash(raw),revision,expires:new Date(Date.now()+lifespan*1000)})
  return reply(200,{ok:true},cookieHeader(raw))
}
export async function passwordHash(password,salt=random()){
  const secret=await derive(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024})
  return {salt,digest:secret.toString('hex')}
}
export async function matches(password,owner){
  if(!owner?.digest)return false
  const {digest}=await passwordHash(password,owner.salt)
  return timingSafeEqual(Buffer.from(owner.digest,'hex'),Buffer.from(digest,'hex'))
}
export async function permitted(database,subject,limit,seconds){
  const window=Math.floor(Date.now()/1000/seconds)
  const id=fingerprint(subject+':'+window)
  const row=await database.collection('throttle').findOneAndUpdate({_id:id},
    {$inc:{count:1},$setOnInsert:{expires:new Date((window+2)*seconds*1000)}},
    {upsert:true,returnDocument:'after'})
  return row.count<=limit
}
export function endpoint(fn){
  return {async fetch(req){
    try{return await fn(req)}
    catch(e){ console.error('KC request failed',e.name,typeof e.code==='number'?e.code:'');return failure(503) }
  }}
}
