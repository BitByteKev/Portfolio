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
  if(!scheduled&&(!validOrigin(req)||!await session(database,req)))return failure()
  const params=new URL(req.url).searchParams
  if(!scheduled&&params.get('mode')==='outdated'){
    const market=params.get('market')||'',category=params.get('category')||''
    if(!['','San Diego','Tijuana'].includes(market)||category.length>100)return failure(422)
    if(!await permitted(database,'outdated-scan',1,60))return failure(429)
    return reply(200,await runDiscovery(database,false,{sites:{market,category}}))
  }
  // Extra homepage crawls keep their existing budget. Domain-only batches
  // can continue with the same scan lease and per-business freshness window.
  const skipAudit=!scheduled&&!await permitted(database,'extra-scan',4,86400)
  return reply(200,await runDiscovery(database,scheduled,{skipAudit}))
})
