import {db} from '../server/db.mjs'
import {session,reply,failure,endpoint} from '../server/security.mjs'

const normalize=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim()
export default endpoint(async req=>{
  if(req.method!=='GET')return failure(405)
  const database=await db()
  if(!await session(database,req))return failure()
  const params=new URL(req.url).searchParams
  const metadata=database.collection('metadata')
  const [meta,job]=await Promise.all(['directory','discovery'].map(_id=>metadata.findOne({_id})))
  const recent=new Date(Date.now()-7*86400000).toISOString()
  const fresh=new Date(Date.now()-45*86400000).toISOString()
  const rows=database.collection('directory')
  const query={}
  const market=params.get('market'),category=params.get('category'),focus=params.get('focus')
  if(['Tijuana','San Diego'].includes(market))query.market=market
  if(category&&meta.categories.includes(category))query.category=category
  if(focus==='new')query.discovered={$gte:recent}
  if(focus==='redesign'||focus==='unknown'){
    query['audit.outcome']=focus
    query['audit.date']={$gte:fresh}
  }
  if(focus==='checked'){query['audit.date']={$gte:fresh};query['audit.outcome']={$in:['clear','minor','redesign']}}
  if(focus==='missing')query.website=''
  if(focus==='email')query.email={$ne:''}
  if(focus==='phone')query.phone={$ne:''}
  if(focus==='review')query.score={$exists:true,$nin:['','0']}
  if(focus==='site')query.website={$ne:''}
  if(market==='San Diego'&&['5','15','30'].includes(params.get('radius')))query.radius={$lte:+params.get('radius')}
  const words=normalize((params.get('q')||'').slice(0,80)).split(/ +/).filter(Boolean).slice(0,6)
  if(words.length)query.$and=words.map(w=>({search:{$regex:w}}))
  const page=Math.max(0,Math.min(2000,parseInt(params.get('page'))||0))
  const size=12
  const sort=params.get('sort')==='new'||(focus==='new'&&params.get('sort')==='rank')?{discovered:-1,order:1}:
    focus==='redesign'&&params.get('sort')==='rank'?{'audit.score':-1,'audit.date':-1,order:1}:
    params.get('sort')==='near'&&market==='San Diego'?{radius:1,order:1}:
    params.get('sort')==='name'?{name:1,order:1}:{'audit.score':-1,discovered:-1,rank:-1,order:1}
  const [newCount,assessments,total,items]=await Promise.all([
    rows.countDocuments({discovered:{$gte:recent}}),
    rows.aggregate([{$match:{'audit.date':{$gte:fresh}}},{$group:{_id:'$audit.outcome',n:{$sum:1}}}]).toArray(),
    rows.countDocuments(query), rows.find(query,{projection:{search:0,rank:0,order:0,radius:0}}).sort(sort).skip(page*size).limit(size).toArray()])
  const running=job?.until>new Date()
  const n=key=>assessments.find(r=>r._id===key)?.n||0
  const counts={new:newCount,checked:n('clear')+n('minor')+n('redesign'),redesign:n('redesign'),unknown:n('unknown')}
  const automation={running,counts,last:job?.last,feeds:job?.feeds,error:!!job?.error,maps:!!process.env.GOOGLE_PLACES_API_KEY}
  return reply(200,{total,items,page,size,automation,categories:meta.categories,counts:meta.counts,available:meta.total})
})
