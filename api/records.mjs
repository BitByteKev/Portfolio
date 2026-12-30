import {z} from 'zod'
import {prospectStages,health} from '../server/qualify.mjs'
import {db} from '../server/db.mjs'
import {withYearlyPrices} from '../server/pricing.mjs'
import {session,validOrigin,reply,failure,endpoint} from '../server/security.mjs'
const names=['people','payments','projects','tasks','touches','hours','ideas','jobs','goals','services','schedule','options','budgets']
export const record=z.record(z.string().max(64).regex(/^[a-zA-Z][a-zA-Z0-9]*$/),z.string().max(5000))
const schema=z.object({version:z.number().int().nonnegative(),data:z.object(Object.fromEntries(names.map(k=>[k,z.array(record).max(5000)]))).strict()})
export default endpoint(async req=>{
  const database=await db()
  if(!await session(database,req))return failure()
  const workspaces=database.collection('workspaces')
  if(req.method==='GET'){
    const row=await workspaces.findOne({_id:'kc'},{projection:{_id:0,version:1,data:1}})
    if(!row)return failure(503)
    row.data.services=row.data.services.map(withYearlyPrices)
    return reply(200,row)
  }
  if(req.method!=='PUT')return failure(405)
  if(!validOrigin(req))return failure(403)
  const raw=await req.text()
  if(Buffer.byteLength(raw)>3400000)return failure(413)
  let body
  try{body=JSON.parse(raw)}catch{return failure(400)}
  const val=schema.safeParse(body)
  if(!val.success)return failure(422)
  const {version,data}=val.data
  if(data.options.length!==1||data.goals.length!==12||data.schedule.length!==7||data.services.length!==6)return failure(422)
  data.services=data.services.map(withYearlyPrices)
  if([...data.people,...data.payments].some(r=>r.billing&&!['monthly','yearly'].includes(r.billing)))return failure(422)
  const {daily,dailyChannel}=data.options[0]
  if(daily!==undefined&&(!Number.isSafeInteger(Number(daily))||Number(daily)<1))return failure(422)
  if(dailyChannel!==undefined&&!['all','Email'].includes(dailyChannel))return failure(422)
  for(const rows of Object.values(data)){
    if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!r.id))return failure(422)
    if(rows.some(r=>['amount','equivalent','usd','mxn','yearlyUsd','yearlyMxn','quote','actual','weekly','goal','prospects'].some(k=>
      r[k]&&(!Number.isFinite(Number(r[k]))||Number(r[k])<0))))return failure(422)
  }
  // Revalidate new imports even from an old open tab or a batch selection.
  if(data.people.some(p=>p.directoryId)){
    const current=await workspaces.findOne({_id:'kc',version},{projection:{'data.people':1}})
    if(!current)return failure(409)
    const existing=new Map(current.data.people.map(r=>[r.id,r.directoryId]))
    const imports=data.people.filter(p=>p.directoryId&&existing.get(p.id)!==p.directoryId)
    if(imports.length){
      const approved=await database.collection('directory').aggregate([
        {$match:{_id:{$in:imports.map(r=>r.directoryId)}}},...prospectStages(),
        {$project:{website:1,checkType:1,qualifiedAt:1,'audit.score':1,'audit.signals':1,'audit.strength':1,'audit.copyrightYear':1}}
      ]).toArray()
      const byId=new Map(approved.map(r=>[r._id,r]))
      for(const lead of imports){
        const row=byId.get(lead.directoryId)
        if(!row||row.website!==(lead.website||''))return failure(409)
        // Only an explicit directory selection can import an unchecked record.
        if(row.checkType==='directory'&&lead.checkType!=='directory')return failure(409)
        lead.checkType=row.checkType
        lead.qualifiedAt=row.qualifiedAt
        lead.siteHealth=row.website?String(health(row.audit.score)):''
        lead.auditSignals=row.website?row.audit.signals.join(','):''
        lead.auditStrength=row.audit?.strength||''
        lead.copyrightYear=String(row.audit?.copyrightYear||'')
      }
    }
  }
  // Leads received during an edit increment the same revision and cannot be overwritten.
  const result=await workspaces.updateOne({_id:'kc',version},{$set:{data},$inc:{version:1}})
  return result.matchedCount?reply(200,{version:version+1}):failure(409)
})
