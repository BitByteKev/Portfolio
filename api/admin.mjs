import {db} from '../server/db.mjs'
import {endpoint,reply,failure,validOrigin,session,sessionId,issue,cookieHeader,hash,passwordHash,matches,ip,permitted} from '../server/security.mjs'

export default endpoint(async req=>{
  const database=await db()
  const owners=database.collection('access')
  if(req.method==='GET'){
    const owner=await owners.findOne({_id:'owner'},{projection:{revision:1}})
    if(!owner)return failure(503)
    return reply(200,{signedIn:await session(database,req),activation:owner.revision===0})
  }
  if(req.method!=='POST')return failure(405)
  if(!validOrigin(req))return failure(403)
  const body=await req.text()
  if(body.length>2048)return failure(413)
  let params
  try{params=JSON.parse(body)}catch{return failure(400)}
  const {action,password,code,current}=params||{}
  if(action==='logout'){
    const id=sessionId(req)
    if(id)await database.collection('sessions').deleteOne({_id:id})
    return reply(200,{ok:true},cookieHeader())
  }
  if(!['activate','login','change'].includes(action) || typeof password!=='string'||password.length<12||password.length>192)return failure(422)
  if(!await permitted(database,'login:'+ip(req),10,600))return failure(429)
  const owner=await owners.findOne({_id:'owner'})
  if(!owner)return failure(503)
  if(action==='login'){
    if(!await matches(password,owner))return failure()
    return issue(database,owner.revision)
  }
  if(action==='activate'){
    if(owner.revision!==0||typeof code!=='string'||hash(code)!==owner.setupHash)return failure()
  }else{
    if(!await session(database,req)||typeof current!=='string'||!await matches(current,owner))return failure()
  }
  const credentials=await passwordHash(password)
  const mutation=await owners.updateOne({_id:'owner',revision:owner.revision},
    {$set:credentials,$inc:{revision:1},$unset:{setupHash:''}})
  if(!mutation.modifiedCount)return failure(409)
  return issue(database,owner.revision+1)
})
