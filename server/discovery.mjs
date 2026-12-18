import {screenBatch,directoryChanges,directoryKeys,contactFilter} from './qualify.mjs'
import {randomUUID} from 'node:crypto'
import {getSanDiego,getTijuana} from './sources.mjs'
import {inspectWebsite,domainURL,social,auditTTL,auditVersion} from './homepage.mjs'

export function shortlist(city,mexico,existing){
  const seen=new Set(existing.flatMap(directoryKeys))
  const picked=[]
  function take(candidates,limit=Infinity){
    for(const r of candidates){
      const identity=directoryKeys(r)
      if(identity.some(k=>seen.has(k)))continue
      identity.forEach(k=>seen.add(k))
      picked.push(r)
      if(!--limit)break
    }
  }
  take(city,8)
  take(mexico.filter(r=>r.website))
  take(mexico.filter(r=>!r.website))
  return picked
}
const hostname=url=>url.hostname.replace(/^www\./,'')
export async function reviewOne(rows,r,inspect=inspectWebsite){
  const result=r.reviewIdentity?{outcome:'unknown',signals:['identity']}:await inspect(r.website)
  const url=domainURL(r.website)
  const audit={...result,version:auditVersion,date:new Date().toISOString(),host:url?hostname(url):''}
  const saved=await rows.updateOne({_id:r._id,website:r.website,dismissed:{$ne:true},reviewIdentity:{$ne:true}},{$set:{audit}})
  return saved.matchedCount?audit:{outcome:'unknown',signals:['identity']}
}

// A directory URL is only a scheduling hint. Qualification always depends on
// the HTML and final protocol of a successful homepage check.
async function siteQueue(rows,market,category,limit,cutoff,seen){
  const filter={market,...(category?{category}:{}),website:{$type:'string',$ne:''},
    reviewIdentity:{$ne:true},dismissed:{$ne:true},$and:[contactFilter,
      {$or:[{'audit.version':{$ne:auditVersion}},{'audit.date':{$lt:cutoff}},{'audit.date':{$exists:false}}]}]}
  const cursor=rows.aggregate([
    {$match:filter},
    {$project:{website:1,order:1,priority:{$add:[
      {$cond:[{$eq:['$audit.outcome','redesign']},8,0]},
      {$cond:[{$regexMatch:{input:'$website',regex:/\.(?:htm|shtml|asp|cfm)(?:[?#]|$)/i}},4,0]},
      {$cond:[{$regexMatch:{input:'$website',regex:/^http:/i}},2,0]},
      {$cond:[{$gt:['$email','']},1,0]}
    ]}}},
    {$sort:{priority:-1,order:1,_id:1}}
  ],{batchSize:Math.max(100,limit*2)})
  const queue=[]
  for await(const row of cursor){
    const url=domainURL(row.website)
    if(!url||social(url.hostname)||seen.has(hostname(url)))continue
    seen.add(hostname(url))
    queue.push(row)
    if(queue.length>=limit)break
  }
  return queue
}

export async function auditBatch(rows,limit=64,scope={},inspect=inspectWebsite){
  const cutoff=new Date(Date.now()-auditTTL).toISOString()
  const recent=await rows.distinct('audit.host',{'audit.date':{$gte:cutoff},'audit.version':auditVersion})
  const markets=scope.market?[scope.market]:['San Diego','Tijuana']
  const queues=await Promise.all(markets.map(m=>siteQueue(rows,m,scope.category,limit,cutoff,new Set(recent))))
  const queue=[],seen=new Set()
  for(let i=0;i<limit&&queue.length<limit;i++){
    for(const list of queues){
      const item=list[i]
      if(!item||queue.length>=limit)continue
      const host=hostname(domainURL(item.website))
      if(!seen.has(host)){seen.add(host);queue.push(item)}
    }
  }
  const counts={attempted:0,redesign:0,strong:0,unknown:0}
  const until=Date.now()+85000
  async function worker(){
    while(queue.length&&Date.now()<until){
      const audit=await reviewOne(rows,queue.shift(),inspect)
      counts.attempted++
      if(audit.outcome==='redesign'||audit.outcome==='unknown')counts[audit.outcome]++
      if(audit.strength==='strong')counts.strong++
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
  const [ws,existing]=await Promise.all([
    database.collection('workspaces').findOne({_id:'kc'},{projection:{'data.people':1}}),
    rows.find({},{projection:{name:1,market:1,phone:1,email:1,address:1,website:1,rank:1,order:1,
      directoryLead:1,dismissed:1,reviewIdentity:1,attemptedAt:1,screenedAt:1}}).toArray()
  ])
  const people=ws?.data.people||[]
  const items=shortlist(city,mexico,[...existing,...people])
  const {add,remove,total}=directoryChanges([...existing,...items],people)
  const discovered=new Date().toISOString()
  if(items.length)await rows.bulkWrite(items.map(r=>({updateOne:{
    filter:{_id:r._id},update:{$setOnInsert:{...r,discovered}},upsert:true
  }})),{ordered:false})
  if(remove.length)await rows.updateMany({_id:{$in:remove}},{$unset:{directoryLead:1}})
  // A manual review may have put a record on hold while feeds were loading.
  if(add.length)await rows.updateMany({_id:{$in:add},website:'',dismissed:{$ne:true},reviewIdentity:{$ne:true},
    $or:[{attemptedAt:{$exists:false}},{screenedAt:{$exists:true}}]},{$set:{directoryLead:true}})
  await meta.updateOne({_id:'directory'},{$set:await counts(rows)})
  return {cityOK:city.length>0,mexicoOK:mexico.length>0,added:items.length,indexed:total}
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
    const audit=options.audit||auditBatch
    const rows=database.collection('directory')
    if(options.sites){
      const batch=await audit(rows,64,options.sites)
      const last={...batch,mode:'outdated',scope:options.sites,at:new Date().toISOString()}
      await metadata.updateOne(owner,{$set:{last,lastAudit:last},$unset:{error:1}})
      return {last}
    }
    let feeds=job.feeds
    const fetchNew=job.lastDay!==day||feeds?.indexed==null
    if(fetchNew){
      feeds=await discover(database,options.sources)
      await metadata.updateOne(owner,{$set:{feeds,lastDay:day}})
    }
    const [batch,screen]=await Promise.all([
      options.skipAudit?{attempted:0,redesign:0,unknown:0}:audit(rows,scheduled?96:24),
      (options.screen||screenBatch)(database,scheduled?96:48)
    ])
    const last={...batch,domains:screen,at:new Date().toISOString(),added:fetchNew?feeds.added:0}
    await metadata.updateOne(owner,{$set:{last,...(!options.skipAudit?{lastAudit:last}:{}),...(scheduled?{screenDay:day}:{})},$unset:{error:1}})
    return {last,feeds}
  }catch(e){
    await metadata.updateOne(owner,{$set:{error:true}})
    throw e
  }finally{
    await metadata.updateOne(owner,{$set:{until:new Date(0)},$unset:{token:1}})
  }
}
