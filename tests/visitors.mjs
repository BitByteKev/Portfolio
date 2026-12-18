import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {MongoClient} from 'mongodb'
import api from '../api/visitors.mjs'
import {publicPages,activeSeconds,visitorMinutes,visitorPageSize,historySeconds,projectPoint} from '../shared/visitors.mjs'

const origin='https://kcdigital.pro'
const url=origin+'/api/visitors'
const input={page:'index.html',language:'EN'}
const post=(body=input,headers={})=>api.fetch(new Request(url,{
  method:'POST',headers:{origin,'content-type':'application/json','user-agent':'Browser Mobile',...headers},
  body:typeof body==='string'?body:JSON.stringify(body)
}))
const get=(cookie,search='')=>api.fetch(new Request(url+search,{headers:{cookie}}))

test('only allowlisted public pages receive a check-in script, never the admin or privacy pages',()=>{
  for(const page of Object.keys(publicPages)){
    const html=readFileSync('dist/'+page,'utf8')
    assert.equal(html.match(/assets\/visitors\.js/g)?.length,1)
    assert.ok(html.includes('data-page="'+page+'"'))
  }
  for(const page of ['privacy.html','app-privacy.html','panel/index.html','html/index.html'])
    assert.doesNotMatch(readFileSync('dist/'+page,'utf8'),/assets\/visitors\.js/)
  const js=readFileSync('dist/assets/visitors.js','utf8')
  assert.doesNotMatch(js,/location\.|document\.(cookie|referrer)|localStorage|sessionStorage/)
  assert.match(js,/referrerPolicy: 'origin'/)
})

test('untrusted requests cannot read visits or supply URLs, form values or timestamps',async()=>{
  assert.equal((await get('')).status,401)
  assert.equal((await get('__Secure-kc-visit='+'v'.repeat(43))).status,401)
  assert.equal((await api.fetch(new Request(url,{method:'DELETE'}))).status,405)
  assert.equal((await post(input,{origin:'https://example.org'})).status,403)
  assert.equal((await post(input,{'content-type':'text/plain'})).status,403)
  assert.equal((await post('invalid')).status,400)
  assert.equal((await post('x'.repeat(257))).status,413)
  for(const data of [{page:'admin'},{page:'index.html?name=A'},{language:'FR'},{email:'x'},{location:{city:'test'}},{city:'test'},{seenAt:0},{page:'privacy.html'}]){
    assert.equal((await post({...input,...data})).status,422)
  }
  for(const headers of [{dnt:'1'},{'sec-gpc':'1'},{'user-agent':'Googlebot/2.1'}]){
    const response=await post(input,headers)
    assert.equal(response.status,200)
    assert.equal(response.headers.get('set-cookie'),null)
  }
})

test('check-ins replace one anonymous session, expire automatically and are readable only with a valid owner session',async t=>{
  process.env.MONGODB_URI='mongodb://localhost:27017'
  process.env.KC_DASHBOARD_KEY='test'
  const owner='__Host-kc='+'a'.repeat(43)
  let valid=false,limited=false,indexed=false,reads=0,windowMinutes=1,offset=0
  const records=new Map()
  const database={collection(name){
    if(name==='throttle')return {findOneAndUpdate:async()=>({count:limited?121:2})}
    if(name==='sessions')return {findOne:async()=>valid?{revision:1}:null}
    if(name==='access')return {findOne:async()=>({_id:'owner'})}
    assert.equal(name,'visitorSessions')
    return {
      async createIndex(keys,opts){
        assert.deepEqual(keys,{seenAt:1})
        assert.equal(opts.expireAfterSeconds,86400)
        indexed=true
      },
      async updateOne({_id},update,options){
        assert.equal(options.upsert,true)
        assert.deepEqual(Object.keys(update.$set).sort(),['device','language','location','page','seenAt'])
        records.set(_id,{_id,...update.$set})
      },
      aggregate(stages){
        reads++
        const cutoff=stages[0].$match.seenAt.$gt.getTime()
        assert.ok(Math.abs(Date.now()-windowMinutes*60000-cutoff)<1000)
        const facet=stages.at(-1).$facet
        assert.deepEqual(facet.rows,[{$skip:offset},{$limit:visitorPageSize}])
        assert.equal(facet.places.at(-1).$limit,1000)
        const rows=[...records.values()].filter(row=>row.seenAt>cutoff)
        const places=rows.filter(r=>r.location?.point).map(r=>{
          const {point,..._id}=r.location
          return {_id,point,count:1,active:Number(Date.now()-r.seenAt<activeSeconds*1000)}
        })
        return {toArray:async()=>[{rows:rows.slice(offset),active:[{count:places.reduce((n,p)=>n+p.active,0)}],places,pages:rows.length?[{_id:'contact.html',count:rows.length}]:[]}]}
      }
    }
  }}
  t.mock.method(MongoClient.prototype,'connect',async()=>({db:()=>database}))
  const first=await post()
  assert.equal(first.status,200)
  assert.equal(indexed,true)
  const header=first.headers.get('set-cookie')
  assert.match(header,/Secure; HttpOnly; SameSite=Strict; Path=\/api\/visitors; Max-Age=60/)
  const cookie=header.split(';')[0]
  assert.equal([...records.values()][0].location,null)
  const location={city:'San José',region:'CA',country:'US'}
  const second=await post({page:'contact.html',language:'ES'},{cookie,
    'x-vercel-ip-city':'San%20Jos%C3%A9','x-vercel-ip-country-region':'CA','x-vercel-ip-country':'US',
    'x-vercel-ip-latitude':'37.33465','x-vercel-ip-longitude':'-121.8923','x-vercel-ip-postal-code':'95101',
    'x-vercel-forwarded-for':'192.0.2.70'})
  assert.deepEqual(await second.json(),{ok:true})
  assert.equal(second.headers.get('set-cookie'),header)
  assert.equal(records.size,1)
  const [record]=records.values()
  assert.equal(record.page,'contact.html')
  assert.equal(record.device,'mobile')
  assert.equal(record.language,'ES')
  const point={lat:37.3,lng:-121.9}
  assert.deepEqual(record.location,{...location,point})
  assert.notEqual(record._id,cookie.split('=')[1])
  assert.equal((await get(owner)).status,401)
  assert.equal(reads,0)
  valid=true
  const response=await get(owner)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const report=await response.json()
  assert.deepEqual(report.pages,[{page:'contact.html',count:1}])
  assert.deepEqual(report.rows,[{id:record._id.slice(0,8),page:'contact.html',device:'mobile',language:'ES',location,seenAt:record.seenAt.getTime()}])
  assert.deepEqual(report.places,[{location,point,count:1,active:1}])
  assert.doesNotMatch(JSON.stringify(report),/192\.0\.2\.70|95101|37\.33465|121\.8923/)
  await t.test('live and rolling windows include each matching session once and enforce a 24 hour limit',async()=>{
    assert.deepEqual(visitorMinutes,[1,5,15,30,60,120,360,720,1440])
    assert.equal(historySeconds,86400)
    for(const query of ['?minutes=0','?minutes=3','?minutes=1441','?minutes=invalid','?offset=-100','?offset=1','?offset=101.5']){
      assert.equal((await get(owner,query)).status,400)
    }
    assert.equal((await get('','?minutes=1440')).status,401)
    for(const minutes of visitorMinutes){
      windowMinutes=minutes
      record.seenAt=new Date(Date.now()-minutes*60000+5000)
      const recent=await (await get(owner,'?minutes='+minutes)).json()
      assert.equal(recent.minutes,minutes)
      assert.equal(recent.rows.length,1)
      assert.equal(recent.places[0].active,minutes===1?1:0)
      assert.equal(recent.active,minutes===1?1:0)
      record.seenAt=new Date(Date.now()-minutes*60000)
      const stale=await (await get(owner,'?minutes='+minutes)).json()
      assert.equal(stale.rows.length,0)
      assert.equal(stale.places.length,0)
    }
    record.seenAt=new Date()
    offset=100
    const another=await (await get(owner,'?minutes=1440&offset=100')).json()
    assert.equal(another.rows.length,0)
    assert.equal(another.places[0].count,1)
    offset=0
    windowMinutes=1
  })
  await t.test('missing and invalid coordinates do not create a false point on the map',async()=>{
    for(const [lat,lng] of [['',''],['12',''],['91','0'],['abc','2'],['54','-181'],['21','NaN']]){
      await post(input,{cookie,'x-vercel-ip-country':'US','x-vercel-ip-latitude':lat,'x-vercel-ip-longitude':lng})
      const data=await (await get(owner)).json()
      assert.deepEqual(data.places,[])
      assert.equal(data.rows[0].location.country,'US')
    }
  })
  await t.test('coarse location replaces the previous value and malformed headers cannot break visits',async()=>{
    for(const [headers,expected] of [
      [{'x-vercel-ip-country':'MX','x-vercel-ip-country-region':'BCN','x-vercel-ip-city':'Tijuana'},{city:'Tijuana',region:'BCN',country:'MX'}],
      [{'x-vercel-ip-city':'S%C3%A3o+Paulo'},{city:'São Paulo',region:'',country:''}],
      [{'x-vercel-ip-country':'JP','x-vercel-ip-country-region':'13','x-vercel-ip-city':'%E6%9D%B1%E4%BA%AC'},{city:'東京',region:'13',country:'JP'}],
      [{'x-vercel-ip-city':'abc%EE','x-vercel-ip-country':'CA','x-vercel-ip-country-region':'1234'},{city:'',region:'',country:'CA'}],
      [{'x-vercel-ip-city':'%3Cscript%3E','x-vercel-ip-country':'XX'},null],
      [{'x-vercel-ip-city':'192.0.2.1','x-vercel-ip-country':'123'},null],
      [{'x-vercel-ip-city':'San%20Diego','x-vercel-ip-country':'US'},{city:'San Diego',region:'',country:'US'}],
      [{},null]
    ]){
      const check=await post(input,{cookie,...headers})
      assert.deepEqual(await check.json(),{ok:true})
      assert.equal(records.size,1)
      assert.deepEqual((await (await get(owner)).json()).rows[0].location,expected)
    }
  })
  limited=true
  assert.equal((await post()).status,429)
  assert.equal(records.size,1)
})

test('check-ins pause when hidden, resume once on return and read the selected language',async()=>{
  const source=readFileSync('dist/assets/visitors.js','utf8')
  const window=new EventTarget()
  window.self=window.top=window
  const document=Object.assign(new EventTarget(),{
    readyState:'interactive',visibilityState:'visible',currentScript:{dataset:{page:'contact.html'}},
    documentElement:{lang:'en'}
  })
  const calls=[],timers=new Set()
  const context={window,document,navigator:{},AbortSignal,
    fetch:async (url,options)=>{calls.push([url,JSON.parse(options.body)])},
    setInterval(fn,delay){assert.equal(delay,20000);timers.add(fn);return fn},
    clearInterval:fn=>timers.delete(fn)
  }
  for(const navigator of [{globalPrivacyControl:true},{doNotTrack:'1'},{cookieEnabled:false}])
    runInNewContext(source,{...context,navigator})
  document.dispatchEvent(new Event('DOMContentLoaded'))
  assert.equal(calls.length,0)
  runInNewContext(source,context)
  assert.equal(calls.length,0)
  document.dispatchEvent(new Event('DOMContentLoaded'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(calls,[['/api/visitors',{page:'contact.html',language:'EN'}]])
  assert.equal(timers.size,1)
  document.visibilityState='hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(timers.size,0)
  document.documentElement.lang='es-MX'
  document.visibilityState='visible'
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(timers.size,1)
  assert.deepEqual(calls[1],['/api/visitors',{page:'contact.html',language:'ES'}])
  window.dispatchEvent(new Event('pagehide'))
  assert.equal(timers.size,0)
})

test('the map uses local boundaries and the same projection as the markers',()=>{
  for(const file of ['world','world-night']){
    const svg=readFileSync('dist/panel/'+file+'.svg','utf8')
    assert.ok((svg.match(/<path/g)||[]).length>200)
    assert.doesNotMatch(svg,/<script|href=|NaN|Infinity/)
  }
  assert.deepEqual(projectPoint(0,0),{x:.5,y:.5})
  assert.deepEqual(projectPoint(90,-180),{x:0,y:0})
  assert.deepEqual(projectPoint(-90,180),{x:1,y:1})
})
