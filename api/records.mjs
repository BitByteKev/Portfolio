import {z} from 'zod'
import {qualifiedFilter} from '../server/qualify.mjs'
import {db} from '../server/db.mjs'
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
  for(const rows of Object.values(data)){
    if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!r.id))return failure(422)
    if(rows.some(r=>['amount','equivalent','usd','mxn','quote','actual','weekly','goal','prospects'].some(k=>
      r[k]&&(!Number.isFinite(Number(r[k]))||Number(r[k])<0))))return failure(422)
  }
  // Revalidate new imports even from an old open tab or a batch selection.
  if(data.people.some(p=>p.directoryId)){
    const current=await workspaces.findOne({_id:'kc',version},{projection:{'data.people':1}})
    if(!current)return failure(409)
    const existing=new Map(current.data.people.map(r=>[r.id,r.directoryId]))
    const imports=data.people.filter(p=>p.directoryId&&existing.get(p.id)!==p.directoryId)
    if(imports.length){
      const approved=await database.collection('directory').find({...qualifiedFilter(),_id:{$in:imports.map(r=>r.directoryId)}},
        {projection:{website:1}}).toArray()
      const sites=new Map(approved.map(r=>[r._id,r.website]))
      if(imports.some(p=>!sites.has(p.directoryId)||sites.get(p.directoryId)!==(p.website||'')))return failure(409)
    }
  }
  // Leads received during an edit increment the same revision and cannot be overwritten.
  const result=await workspaces.updateOne({_id:'kc',version},{$set:{data},$inc:{version:1}})
  return result.matchedCount?reply(200,{version:version+1}):failure(409)
})
