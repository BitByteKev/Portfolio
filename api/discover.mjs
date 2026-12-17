import {timingSafeEqual} from 'node:crypto'
import {db} from '../server/db.mjs'
import {endpoint,reply,failure,validOrigin,session,permitted} from '../server/security.mjs'
import {runDiscovery} from '../server/discovery.mjs'

export function cronAuthorized(req){
  const secret=process.env.CRON_SECRET
  if(!secret||secret.length<24)return false
  const received=Buffer.from(req.headers.get('authorization')||'')
  const expected=Buffer.from('Bearer '+secret)
  return received.length===expected.length&&timingSafeEqual(received,expected)
}
export default endpoint(async req=>{
  const scheduled=req.method==='GET'
  if(scheduled&&!cronAuthorized(req))return failure()
  if(!scheduled&&req.method!=='POST')return failure(405)
  const database=await db()
  if(!scheduled){
    if(!validOrigin(req)||!await session(database,req))return failure()
    if(!await permitted(database,'extra-scan',4,86400))return failure(429)
  }
  return reply(200,await runDiscovery(database,scheduled))
})
