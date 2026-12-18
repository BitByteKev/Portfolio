import {db} from '../server/db.mjs'
import {endpoint,reply,failure,validOrigin,session,permitted} from '../server/security.mjs'
import {draftRequest,homepageContext,writeDraft} from '../server/draft.mjs'

export default endpoint(async req=>{
  if(req.method!=='POST')return failure(405)
  if(!validOrigin(req))return failure(403)
  const database=await db()
  if(!await session(database,req))return failure()
  const raw=await req.text()
  if(Buffer.byteLength(raw)>4800)return failure(413)
  let data
  try{data=JSON.parse(raw)}catch{return failure(400)}
  const parsed=draftRequest.safeParse(data)
  if(!parsed.success)return failure(422)
  if(!await permitted(database,'drafts',25,60)||!await permitted(database,'daily-drafts',500,86400))
    return reply(429,{error:'limited'})
  const homepage=await homepageContext(database,parsed.data,req.signal)
  const result=await writeDraft(parsed.data,homepage,req.signal)
  if(result.error)return reply(result.error==='limited'?429:503,result)
  return reply(200,result)
})
