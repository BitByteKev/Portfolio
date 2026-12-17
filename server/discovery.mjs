import {screenBatch} from './qualify.mjs'
import {randomUUID} from 'node:crypto'
import {dedupe,getSanDiego,getTijuana} from './sources.mjs'
import {inspectWebsite,domainURL,social} from './homepage.mjs'

export const auditTTL=45*86400000
const keys=r=>[r._id||r.directoryId,r.name&&dedupe(r.name,r.market),r.email?.trim().toLowerCase(),r.phone?.replace(/\D/g,'').slice(-10)].map((v,i)=>v?i+'/'+v:'').filter(Boolean)
export function shortlist(city,mexico,existing){
  const seen=new Set(existing.flatMap(keys))
  const picked=[]
  function take(candidates,limit){
    for(const r of candidates){
      const identity=keys(r)
      if(identity.some(k=>seen.has(k)))continue
      identity.forEach(k=>seen.add(k))
      picked.push(r)
      if(!--limit)break
    }
  }
  take(city,8)
  take(mexico.filter(r=>r.website),6)
  take(mexico.filter(r=>!r.website),6)
  return picked
}
export async function reviewOne(rows,r){
  const result=r.reviewIdentity?{outcome:'unknown',signals:['identity']}:await inspectWebsite(r.website)
  const audit={...result,version:2,date:new Date().toISOString()}
  await rows.updateOne({_id:r._id,website:r.website},{$set:{audit}})
  return audit
}
export async function auditBatch(rows,limit=24){
  const cutoff=new Date(Date.now()-auditTTL).toISOString()
  const filter={website:{$ne:''},reviewIdentity:{$ne:true},$or:[{audit:{$exists:false}},{'audit.date':{$lt:cutoff}},{'audit.version':{$ne:2},'audit.score':{$gte:70}}]}
  const list=await rows.find(filter,{projection:{website:1}}).sort({'audit.score':-1,discovered:-1,order:1}).limit(limit*5).toArray()
  const seen=new Set(),queue=[]
  for(const row of list){
    const url=domainURL(row.website)
    const host=url?.hostname.replace(/^www\./,'')
    if(!host||social(host)||seen.has(host))continue
    seen.add(host);queue.push(row)
    if(queue.length===limit)break
  }
  const counts={attempted:0,redesign:0,unknown:0}
  const until=Date.now()+85000
  async function worker(){
    while(queue.length&&Date.now()<until){
      const item=queue.shift()
      const {outcome}=await reviewOne(rows,item)
      counts.attempted++
      if(outcome==='redesign'||outcome==='unknown')counts[outcome]++
    }
  }
  await Promise.all(Array.from({length:4},worker))
  return counts
}
export async function counts(rows){
  const [groups,categories]=await Promise.all([
    rows.aggregate([{$group:{_id:'$market',count:{$sum:1}}}]).toArray(),rows.distinct('category')])
  return {counts:groups,categories:categories.sort(),total:groups.reduce((s,r)=>s+r.count,0)}
}
export async function discover(database,sources=[getSanDiego,getTijuana]){
  const rows=database.collection('directory'),meta=database.collection('metadata')
  const [a,b]=await Promise.allSettled(sources.map(fn=>fn()))
  const city=a.value||[],mexico=b.value||[]
  const ws=await database.collection('workspaces').findOne({_id:'kc'},{projection:{'data.people':1}})
  const existing=await rows.find({},{projection:{name:1,market:1,phone:1,email:1}}).toArray()
  const items=shortlist(city,mexico,[...existing,...(ws?.data.people||[])])
  const discovered=new Date().toISOString()
  if(items.length)await rows.bulkWrite(items.map(r=>({updateOne:{
    filter:{_id:r._id},update:{$setOnInsert:{...r,discovered}},upsert:true
  }})),{ordered:false})
  await meta.updateOne({_id:'directory'},{$set:await counts(rows)})
  return {cityOK:city.length>0,mexicoOK:mexico.length>0,added:items.length}
}
// A single expiring lease covers cron retries and overlapping operator requests.
export async function runDiscovery(database,scheduled,options={}){
  const metadata=database.collection('metadata')
  const now=new Date(),day=now.toLocaleDateString('sv-SE',{timeZone:'America/Tijuana'}),token=randomUUID()
  await metadata.updateOne({_id:'discovery'},{$setOnInsert:{until:new Date(0)}},{upsert:true})
  const filter={_id:'discovery',until:{$lte:now}}
  if(scheduled)filter.screenDay={$ne:day}
  const job=await metadata.findOneAndUpdate(filter,{$set:{token,until:new Date(Date.now()+275000)}})
  if(!job)return {skipped:true}
  const owner={_id:'discovery',token}
  try{
    let feeds=job.feeds
    const fetchNew=job.lastDay!==day
    if(fetchNew){
      feeds=await discover(database,options.sources)
      await metadata.updateOne(owner,{$set:{feeds,lastDay:day}})
    }
    const [batch,screen]=await Promise.all([
      (options.audit||auditBatch)(database.collection('directory'),scheduled||fetchNew?24:12),
      (options.screen||screenBatch)(database,scheduled?16:4)
    ])
    const last={...batch,screen,at:new Date().toISOString(),added:fetchNew?feeds.added:0}
    await metadata.updateOne(owner,{$set:{last,...(scheduled?{screenDay:day}:{})},$unset:{error:1}})
    return {last,feeds}
  }catch(e){
    await metadata.updateOne(owner,{$set:{error:true}})
    throw e
  }finally{
    await metadata.updateOne(owner,{$set:{until:new Date(0)},$unset:{token:1}})
  }
}
