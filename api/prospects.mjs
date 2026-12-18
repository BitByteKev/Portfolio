import {db} from '../server/db.mjs'
import {session,reply,failure,endpoint} from '../server/security.mjs'
import {prospectStages,recentCheck,health,mapsLimit} from '../server/qualify.mjs'
import {normalize} from '../server/sources.mjs'

export default endpoint(async req=>{
  if(req.method!=='GET')return failure(405)
  const database=await db()
  if(!await session(database,req))return failure()
  const params=new URL(req.url).searchParams
  const now=Date.now()
  const recent=recentCheck(now)
  const rows=database.collection('directory')
  const query={}
  const market=params.get('market'),category=params.get('category'),focus=params.get('focus')
  if(['Tijuana','San Diego'].includes(market))query.market=market
  if(category)query.category=category.slice(0,100)
  if(focus==='new')query.qualifiedAt={$gte:recent}
  const missingCheck={checkType:{$in:['domain','profile']}}
  const best={checkType:'audit','audit.strength':'strong',email:{$type:'string',$ne:''}}
  if(focus==='missing')Object.assign(query,missingCheck)
  if(focus==='directory')query.checkType='directory'
  if(focus==='redesign')query.checkType='audit'
  if(focus==='redesign'&&params.get('strength')==='strong')query['audit.strength']='strong'
  const contact=params.get('contact')||focus
  if(contact==='email'||contact==='phone')query[contact]={$type:'string',$ne:''}
  if(market==='San Diego'&&['5','15','30'].includes(params.get('radius')))query.radius={$lte:+params.get('radius')}
  const words=normalize((params.get('q')||'').slice(0,80)).split(/ +/).filter(Boolean).slice(0,6)
  if(words.length)query.$and=words.map(w=>({search:{$regex:w}}))
  const page=Math.max(0,Math.min(2000,parseInt(params.get('page'))||0))
  const size=12
  const sort=params.get('sort')==='new'?{qualifiedAt:-1,discovered:-1,_id:1}:
    params.get('sort')==='near'&&market==='San Diego'?{radius:1,_id:1}:
    params.get('sort')==='name'?{name:1,_id:1}:
    focus==='redesign'?{'audit.strength':-1,'audit.score':-1,qualifiedAt:-1,_id:1}:{qualifiedAt:-1,'audit.score':-1,rank:-1,order:1,_id:1}
  const [job,[groups]]=await Promise.all([
    database.collection('metadata').findOne({_id:'discovery'}),
    rows.aggregate([
      ...prospectStages(now),
      {$facet:{
        markets:[{$group:{_id:'$market',count:{$sum:1}}}],
        sites:[{$match:{checkType:'audit'}},{$group:{_id:'$market',count:{$sum:1}}}],
        industries:[{$group:{_id:'$category'}},{$sort:{_id:1}}],
        recent:[{$match:{qualifiedAt:{$gte:recent}}},{$count:'n'}],
        missing:[{$match:missingCheck},{$count:'n'}],
        directory:[{$match:{checkType:'directory'}},{$count:'n'}],
        best:[{$match:best},{$count:'n'}],
        found:[{$match:query},{$count:'n'}],
        items:[{$match:query},{$sort:sort},{$skip:page*size},{$limit:size},
          {$project:{search:0,rank:0,order:0,radius:0,attemptedAt:0,directoryLead:0,domainAttemptedAt:0,domainCheckedAt:0,screenedAt:0,possibleDomain:0,'audit.host':0}}]
      }}
    ]).toArray()
  ])
  const available=groups.markets.reduce((n,row)=>n+row.count,0)
  const missing=groups.missing[0]?.n||0
  const directory=groups.directory[0]?.n||0
  const counts={new:groups.recent[0]?.n||0,directory,missing,redesign:available-missing-directory,all:available,best:groups.best[0]?.n||0}
  const automation={running:job?.until>new Date(),counts,last:job?.last,lastAudit:job?.lastAudit,feeds:job?.feeds,error:!!job?.error,
    maps:!!process.env.GOOGLE_PLACES_API_KEY?.trim(),mapsLimit}
  const items=groups.items.map(r=>({...r,siteHealth:r.website?String(health(r.audit.score)):''}))
  return reply(200,{total:groups.found[0]?.n||0,items,page,size,automation,
    categories:groups.industries.map(r=>r._id),counts:focus==='redesign'?groups.sites:groups.markets,
    available:focus==='redesign'?counts.redesign:available})
})
