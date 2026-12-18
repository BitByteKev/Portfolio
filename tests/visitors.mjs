import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {MongoClient} from 'mongodb'
import api from '../api/visitors.mjs'
import {publicPages,activeSeconds} from '../shared/visitors.mjs'

const origin='https://kcdigital.pro'
const url=origin+'/api/visitors'
const input={page:'index.html',language:'EN'}
const post=(body=input,headers={})=>api.fetch(new Request(url,{
  method:'POST',headers:{origin,'content-type':'application/json','user-agent':'Browser Mobile',...headers},
  body:typeof body==='string'?body:JSON.stringify(body)
}))
const get=cookie=>api.fetch(new Request(url,{headers:{cookie}}))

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
  for(const data of [{page:'admin'},{page:'index.html?name=A'},{language:'FR'},{email:'x'},{seenAt:0},{page:'privacy.html'}]){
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
  let valid=false,limited=false,indexed=false,reads=0
  const records=new Map()
  const database={collection(name){
    if(name==='throttle')return {findOneAndUpdate:async()=>({count:limited?121:2})}
    if(name==='sessions')return {findOne:async()=>valid?{revision:1}:null}
    if(name==='access')return {findOne:async()=>({_id:'owner'})}
    assert.equal(name,'presence')
    return {
      async createIndex(keys,opts){
        assert.deepEqual(keys,{seenAt:1})
        assert.equal(opts.expireAfterSeconds,activeSeconds)
        indexed=true
      },
      async updateOne({_id},update,options){
        assert.equal(options.upsert,true)
        assert.deepEqual(Object.keys(update.$set).sort(),['device','language','page','seenAt'])
        records.set(_id,{_id,...update.$set})
      },
      aggregate(stages){
        reads++
        const cutoff=stages[0].$match.seenAt.$gt.getTime()
        assert.ok(Math.abs(Date.now()-activeSeconds*1000-cutoff)<1000)
        assert.equal(stages.at(-1).$facet.rows[0].$limit,100)
        return {toArray:async()=>[{rows:[...records.values()],pages:[{_id:'contact.html',count:1}]}]}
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
  const second=await post({page:'contact.html',language:'ES'},{cookie})
  assert.deepEqual(await second.json(),{ok:true})
  assert.equal(second.headers.get('set-cookie'),header)
  assert.equal(records.size,1)
  const [record]=records.values()
  assert.equal(record.page,'contact.html')
  assert.equal(record.device,'mobile')
  assert.equal(record.language,'ES')
  assert.notEqual(record._id,cookie.split('=')[1])
  assert.equal((await get(owner)).status,401)
  assert.equal(reads,0)
  valid=true
  const response=await get(owner)
  assert.equal(response.headers.get('cache-control'),'private, no-store')
  const report=await response.json()
  assert.deepEqual(report.pages,[{page:'contact.html',count:1}])
  assert.deepEqual(report.rows,[{id:record._id.slice(0,8),page:'contact.html',device:'mobile',language:'ES',seenAt:record.seenAt.getTime()}])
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
