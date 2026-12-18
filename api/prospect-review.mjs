import {db} from '../server/db.mjs'
import {endpoint,reply,failure,validOrigin,session,permitted} from '../server/security.mjs'
import {allowLookup,screenOne,prospectFilter,reviewDomains} from '../server/qualify.mjs'
import {lookupBusiness} from '../server/places.mjs'
import {reviewOne} from '../server/discovery.mjs'

export default endpoint(async req=>{
  if(req.method!=='POST')return failure(405)
  if(!validOrigin(req))return failure(403)
  const database=await db()
  if(!await session(database,req))return failure()
  const raw=await req.text()
  if(raw.length>640)return failure(413)
  let data
  try{data=JSON.parse(raw)}catch{return failure(400)}
  if(typeof data?.id!=='string'||!data.id||!['maps','homepage','domains'].includes(data.action))return failure(422)
  const rows=database.collection('directory')
  const row=await rows.findOne({_id:data.id,...prospectFilter()})
  if(!row)return failure(404)
  if(data.action==='domains'){
    if(row.website||!row.directoryLead)return failure(422)
    return reply(200,await reviewDomains(rows,row))
  }
  if(data.action==='homepage'){
    if(!row.website)return failure(422)
    if(!await permitted(database,'single-homepage',40,86400))return failure(429)
    return reply(200,{audit:await reviewOne(rows,row)})
  }
  if(!await allowLookup(database))return failure(429)
  return reply(200,row.website?await lookupBusiness(row):await screenOne(rows,row))
})
