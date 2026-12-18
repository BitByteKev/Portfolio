import {resolve4,resolve6} from 'node:dns/promises'
import {dedupe} from './sources.mjs'
import {auditVersion,auditTTL} from './homepage.mjs'
import {lookupBusiness} from './places.mjs'
import {permitted} from './security.mjs'

const day=86400000
export const contactFilter={$or:[{phone:{$type:'string',$ne:''}},{email:{$type:'string',$ne:''}}]}
export const mapsLimit=20
export const recentCheck=now=>new Date(now-7*day).toISOString()
// audit.score is a penalty. The score shown to Kevin is website health.
export const health=score=>100-score
export function prospectFilter(now=Date.now()){
  const listing={website:'',possibleDomain:{$ne:true},$or:[
    {directoryLead:true},{screenedAt:{$gte:recentCheck(now)}}
  ]}
  const redesign={website:{$type:'string',$ne:''},'audit.version':auditVersion,'audit.outcome':'redesign',
    'audit.date':{$gte:new Date(now-auditTTL).toISOString()},'audit.strength':{$in:['strong','possible']},
    'audit.signals':{$in:['mobile','desktop','fixed','tables','legacy','flash','frames']},
    'audit.score':{$gte:0,$lte:100}}
  return {dismissed:{$ne:true},reviewIdentity:{$ne:true},$and:[
    contactFilter,
    {$or:[listing,redesign]}
  ]}
}

// Use the same evidence and freshness rules for results, counts and CRM imports.
// No check date is inferred from an import date or an unsuccessful attempt.
export function prospectStages(now=Date.now()){
  const recent=recentCheck(now)
  return [
    {$match:prospectFilter(now)},
    {$set:{checkType:{$switch:{branches:[
      {case:{$ne:['$website','']},then:'audit'},
      {case:{$gte:['$screenedAt',recent]},then:'profile'},
      {case:{$gte:['$domainCheckedAt',recent]},then:'domain'}
    ],default:'directory'}}}},
    {$set:{qualifiedAt:{$switch:{branches:[
      {case:{$eq:['$checkType','audit']},then:'$audit.date'},
      {case:{$eq:['$checkType','profile']},then:'$screenedAt'},
      {case:{$eq:['$checkType','domain']},then:'$domainCheckedAt'}
    ],default:''}}}}
  ]
}

const digits=v=>(v||'').replace(/\D/g,'').slice(-10)
export const directoryKeys=r=>[r.directoryId||r._id,r.name&&dedupe(r.name,r.market),digits(r.phone),r.email?.trim().toLowerCase()]
  .map((v,i)=>v?i+'/'+v:'').filter(Boolean)
const freeMail=/@(gmail\.com|hotmail\.com(\.mx)?|outlook\.com|icloud\.com|live\.com(\.mx)?|yahoo\.com(\.mx)?|aol\.com|msn\.com|proton\.me|protonmail\.com)$/i
export function candidates(rows,blocked,limit=Infinity){
  const seen=new Set(blocked.flatMap(directoryKeys))
  const picked=[]
  for(const r of rows){
    if(picked.length>=limit)break
    if(!r.name||r.website!==''||!r.address||r.dismissed||r.reviewIdentity||
      !['San Diego','Tijuana'].includes(r.market)||(!r.email&&digits(r.phone).length!==10)||
      (r.email&&!freeMail.test(r.email))||/[a-z0-9]\.(com|net|mx|org)\b/i.test(r.name))continue
    const keys=directoryKeys(r)
    if(keys.some(k=>seen.has(k)))continue
    keys.forEach(k=>seen.add(k))
    picked.push(r)
  }
  return picked
}

// Build the searchable pool once per directory refresh, outside the DNS batch.
// Older unsuccessful Maps attempts include closed businesses and known sites.
// Leave those records on hold because their separate outcomes were never stored.
export function directoryChanges(records,people){
  const blocked=[...people],pool=[]
  for(const r of records){
    if(r.website||r.dismissed||r.reviewIdentity||(r.attemptedAt&&!r.screenedAt))blocked.push(r)
    else pool.push(r)
  }
  pool.sort((a,b)=>Number(!!b.screenedAt)-Number(!!a.screenedAt)||b.rank-a.rank||a.order-b.order)
  const eligible=new Set(candidates(pool,blocked).map(r=>r._id))
  const add=[],remove=[]
  for(const row of records){
    if(eligible.has(row._id)){
      if(!row.directoryLead)add.push(row._id)
    }else if(row.directoryLead)remove.push(row._id)
  }
  return {add,remove,total:eligible.size}
}

// Query DNS only. Never contact a guessed website. A timeout or resolver error
// leaves the listing unverified, while a resolving domain holds it for review.
async function absent(host){
  const results=await Promise.allSettled([resolve4(host),resolve6(host)])
  if(results.some(r=>r.status==='fulfilled'))return false
  return results.every(r=>['ENOTFOUND','ENODATA'].includes(r.reason.code))?true:null
}
export async function checkDomains(row,resolve=absent){
  const name=dedupe(row.name,row.market).slice(row.market.length+1)
  if(!/^[a-z0-9]{4,55}$/.test(name))return 'unknown'
  const options=row.market==='Tijuana'?['.com','.mx','.com.mx','tijuana.com']:['.com','.net','sd.com','sandiego.com']
  const hosts=options.map(s=>name+s)
  try{
    const results=await Promise.race([Promise.all(hosts.map(resolve)),new Promise(ok=>setTimeout(()=>ok([]),5000).unref())])
    if(results.includes(false))return 'possible'
    return results.length===hosts.length&&results.every(Boolean)?'clear':'unknown'
  }catch{return 'unknown'}
}
export const allowLookup=database=>permitted(database,'maps-review',mapsLimit,86400)

// Only an explicit, conclusive profile review changes the independent listing.
// No Google result fields are persisted.
export async function screenOne(rows,row,lookup=lookupBusiness){
  const result=await lookup(row)
  const now=new Date().toISOString()
  if(['absent','found','closed'].includes(result.status)){
    await rows.updateOne({_id:row._id,website:''},result.status==='absent'
      ?{$set:{screenedAt:now,attemptedAt:now}}
      :{$set:{attemptedAt:now},$unset:{screenedAt:1,directoryLead:1,domainCheckedAt:1}})
  }
  return result
}

function domainUpdates(){
  const now=new Date().toISOString()
  return {
    clear:{$set:{domainAttemptedAt:now,domainCheckedAt:now},$unset:{possibleDomain:1}},
    possible:{$set:{domainAttemptedAt:now,possibleDomain:true},$unset:{domainCheckedAt:1}},
    unknown:{$set:{domainAttemptedAt:now},$unset:{domainCheckedAt:1}}
  }
}

export async function reviewDomains(rows,row,check=checkDomains){
  const now=Date.now()
  if(row.screenedAt>=recentCheck(now)||row.domainCheckedAt>=recentCheck(now))return {status:'checked'}
  if(row.domainAttemptedAt>=new Date(now-300000).toISOString())return {status:'unknown'}
  const status=await check(row)
  const updates=domainUpdates()
  const result=await rows.updateOne({_id:row._id,website:'',directoryLead:true,
    screenedAt:row.screenedAt??null,domainAttemptedAt:row.domainAttemptedAt??null},updates[status])
  return {status:result.matchedCount?status:'changed'}
}

export async function screenBatch(database,limit=64,check=checkDomains){
  const rows=database.collection('directory')
  const before=recentCheck(Date.now())
  const filter={website:'',directoryLead:true,dismissed:{$ne:true},reviewIdentity:{$ne:true},$and:[
    {$or:[{domainAttemptedAt:{$exists:false}},{domainAttemptedAt:{$lt:before}}]},
    {$or:[{screenedAt:{$exists:false}},{screenedAt:{$lt:before}}]}
  ]}
  const [sd,mx]=await Promise.all(['San Diego','Tijuana'].map(market=>
    rows.find({...filter,market},{projection:{name:1,market:1}})
      .sort({domainAttemptedAt:1,rank:-1,order:1}).limit(limit).toArray()))
  const queue=Array.from({length:Math.max(sd.length,mx.length)},(_,i)=>[sd[i],mx[i]]).flat().filter(Boolean).slice(0,limit)
  const end=Date.now()+47500
  const groups={clear:[],possible:[],unknown:[]}
  async function worker(){
    while(queue.length&&Date.now()<end){
      const row=queue.shift()
      groups[await check(row)].push(row._id)
    }
  }
  await Promise.all(Array.from({length:3},worker))
  const updates=domainUpdates()
  const writes=Object.entries(groups).filter(([,ids])=>ids.length).map(([key,ids])=>({updateMany:{
    filter:{_id:{$in:ids},...filter},update:updates[key]
  }}))
  if(writes.length)await rows.bulkWrite(writes)
  return {attempted:groups.clear.length+groups.possible.length+groups.unknown.length,
    passed:groups.clear.length,unknown:groups.unknown.length}
}

// Not a fit: keep the record so feeds never re-add it, but leave it out of
// results, scans and imports. Only a dismissed record can be restored.
export async function setDismissed(rows,id,dismiss){
  const result=dismiss
    ?await rows.updateOne({_id:id,...prospectFilter()},{$set:{dismissed:true,dismissedAt:new Date().toISOString()}})
    :await rows.updateOne({_id:id,dismissed:true},{$unset:{dismissed:1,dismissedAt:1}})
  return result.matchedCount?{status:dismiss?'dismissed':'restored'}:null
}
