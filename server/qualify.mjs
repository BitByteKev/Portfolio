import {resolve4,resolve6} from 'node:dns/promises'
import {dedupe} from './sources.mjs'
import {lookupBusiness} from './places.mjs'
import {permitted} from './security.mjs'

const day=86400000
export const maxHealth=30
export const mapsLimit=20
const checkedDays=7
// audit.score is a penalty. The score shown to Kevin is website health.
export const health=score=>100-score
export function qualifiedFilter(now=Date.now(),kind=''){
  const missing={website:'',screenedAt:{$gte:new Date(now-checkedDays*day).toISOString()}}
  const redesign={website:{$type:'string',$ne:''},'audit.version':2,'audit.outcome':'redesign',
    'audit.date':{$gte:new Date(now-45*day).toISOString()},
    'audit.signals':{$in:['legacy','mobile']},'audit.signals.1':{$exists:true},
    'audit.score':{$gte:100-maxHealth,$lte:100}}
  return {dismissed:{$ne:true},reviewIdentity:{$ne:true},$and:[
    {$or:[{phone:{$type:'string',$ne:''}},{email:{$type:'string',$ne:''}}]},
    kind==='missing'?missing:kind==='redesign'?redesign:{$or:[missing,redesign]}
  ]}
}

const digits=v=>(v||'').replace(/\D/g,'').slice(-10)
const identity=r=>[r.directoryId||r._id,r.name&&dedupe(r.name,r.market),digits(r.phone),r.email?.trim().toLowerCase()]
  .map((v,i)=>v?i+'/'+v:'').filter(Boolean)
const freeMail=/@(gmail\.com|hotmail\.com(\.mx)?|outlook\.com|icloud\.com|live\.com(\.mx)?|yahoo\.com(\.mx)?|aol\.com|msn\.com|proton\.me|protonmail\.com)$/i
export function candidates(rows,blocked,limit){
  const seen=new Set(blocked.flatMap(identity))
  const picked=[]
  for(const r of rows){
    if(picked.length>=limit)break
    if(!r.name||r.website!==''||!r.address||r.dismissed||r.reviewIdentity||
      !['San Diego','Tijuana'].includes(r.market)||digits(r.phone).length!==10||
      (r.email&&!freeMail.test(r.email))||/[a-z0-9]\.(com|net|mx|org)\b/i.test(r.name))continue
    const keys=identity(r)
    if(keys.some(k=>seen.has(k)))continue
    keys.forEach(k=>seen.add(k))
    picked.push(r)
  }
  return picked
}
// A resolving brand domain is sufficient to hold a lead back. Only DNS queries
// are made here. No content or requests are sent to guessed domains.
export async function clearDomains(row,resolve=async host=>{
  const results=await Promise.allSettled([resolve4(host),resolve6(host)])
  return results.every(r=>r.status==='rejected'&&['ENOTFOUND','ENODATA'].includes(r.reason.code))
}){
  const name=dedupe(row.name,row.market).slice(row.market.length+1)
  if(!/^[a-z0-9]{4,55}$/.test(name))return false
  const options=row.market==='Tijuana'?['.com','.mx','.com.mx','tijuana.com']:['.com','.net','sd.com','sandiego.com']
  const hosts=options.map(s=>name+s)
  try{
    const results=await Promise.race([Promise.all(hosts.map(resolve)),new Promise(ok=>setTimeout(()=>ok([]),5000).unref())])
    return results.length===hosts.length&&results.every(Boolean)
  }catch{return false}
}
export const allowLookup=database=>permitted(database,'maps-review',mapsLimit,86400)

export async function screenOne(rows,row,lookup=lookupBusiness){
  const result=await lookup(row)
  const now=new Date().toISOString()
  // Keep independent records only. A failed, ambiguous, closed or positive
  // lookup can never qualify the record as a missing website.
  const pass=result.status==='absent'
  await rows.updateOne({_id:row._id,website:''},pass
    ?{$set:{screenedAt:now,attemptedAt:now}}
    :{$set:{attemptedAt:now},$unset:{screenedAt:1}})
  return result
}

export async function screenBatch(database,limit=16){
  const report={attempted:0,passed:0,issue:''}
  if(!process.env.GOOGLE_PLACES_API_KEY?.trim())return {...report,issue:'setup'}
  const rows=database.collection('directory')
  const before=new Date(Date.now()-checkedDays*day).toISOString()
  const filter={website:'',phone:{$type:'string',$ne:''},dismissed:{$ne:true},reviewIdentity:{$ne:true},
    $or:[{attemptedAt:{$exists:false}},{attemptedAt:{$lt:before}}]}
  const options={projection:{name:1,market:1,phone:1,email:1,address:1,website:1}}
  const [sd,mx,other,ws]=await Promise.all([
    ...['San Diego','Tijuana'].map(market=>rows.find({...filter,market},options)
      .sort({attemptedAt:1,discovered:-1,rank:-1,order:1}).limit(limit*6).toArray()),
    rows.find({$or:[{website:{$ne:''}},{dismissed:true},{screenedAt:{$gte:before}}]},
      {projection:{name:1,market:1,phone:1,email:1}}).toArray(),
    database.collection('workspaces').findOne({_id:'kc'},{projection:{'data.people':1}})])
  const shuffled=Array.from({length:Math.max(sd.length,mx.length)},(_,i)=>[sd[i],mx[i]]).flat().filter(Boolean)
  const list=candidates(shuffled,[...other,...(ws?.data.people||[])],limit*4)
  const end=Date.now()+47500
  const worker=async()=>{
    while(list.length&&Date.now()<end&&!report.issue&&report.attempted<limit){
      const row=list.shift()
      if(!await clearDomains(row)){
        await rows.updateOne({_id:row._id,website:''},{$set:{attemptedAt:new Date().toISOString()},$unset:{screenedAt:1}})
        continue
      }
      if(report.issue||report.attempted>=limit)return
      report.attempted++
      if(!await allowLookup(database)){report.attempted--;report.issue='limit';return}
      const result=await screenOne(rows,row)
      if(result.status==='absent')report.passed++
      else if(!['found','uncertain','unmatched','closed'].includes(result.status))report.issue=result.status
    }
  }
  await Promise.all(Array.from({length:3},worker))
  return report
}
