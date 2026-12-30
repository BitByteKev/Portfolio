import test from 'node:test'
import assert from 'node:assert/strict'
import {withYearlyPrices} from '../server/pricing.mjs'
import {metrics,monthlyRevenue,planRate,planPayment} from '../admin-src/plan.ts'

const plans=[
  {id:'s3',name:'Site Care',kind:'plan',usd:'29',mxn:'580',plus:'no'},
  {id:'s4',name:'App Care',kind:'plan',usd:'99',mxn:'1980',plus:'no'},
  {id:'s5',name:'AI Lead Desk',kind:'plan',usd:'39',mxn:'780',plus:'yes'}
]

test('only recurring services get yearly rates, including starting prices',()=>{
  const project={id:'s0',name:'Digital Presence',kind:'project',usd:'500',mxn:'9000'}
  const catalog=[project,...plans].map(withYearlyPrices)
  assert.deepEqual(catalog,[
    project,
    {...plans[0],usd:'10',mxn:'200',yearlyUsd:'100',yearlyMxn:'2000'},
    {...plans[1],yearlyUsd:'990',yearlyMxn:'19800'},
    {...plans[2],yearlyUsd:'390',yearlyMxn:'7800'}
  ])
  assert.deepEqual(catalog.map(withYearlyPrices),catalog)
  assert.equal(plans[0].usd,'29')
})

test('custom prices survive subsequent loads, including zero and fractional prices',()=>{
  const edited={...plans[0],usd:'29',mxn:'580',yearlyUsd:'275.50',yearlyMxn:'0'}
  assert.deepEqual(withYearlyPrices(edited),edited)
  const custom=withYearlyPrices({...plans[1],usd:'8.21',yearlyMxn:'1000'})
  assert.equal(custom.yearlyUsd,'82.1')
  assert.equal(custom.yearlyMxn,'1000')
})

test('a new client uses the chosen currency and billing period, defaulting to monthly',()=>{
  const plan=withYearlyPrices(plans[0])
  assert.equal(planRate(plan,{},'USD').amount,'10')
  assert.equal(planRate(plan,{},'MXN','monthly').amount,'200')
  assert.equal(planRate(plan,{},'USD','yearly').amount,'100')
  assert.equal(planRate(plan,{},'MXN','yearly').amount,'2000')
})

test('yearly contracts count monthly toward MRR and in full when paid',()=>{
  const yearly={stage:'won',plan:'s3',start:'2027-01',billing:'yearly',currency:'MXN',amount:'2000',equivalent:'100'}
  const legacy={stage:'won',plan:'s3',start:'2027-01',currency:'USD',amount:'29'}
  const receipt=planPayment(yearly)
  assert.deepEqual(receipt,{billing:'yearly',currency:'MXN',amount:'2000',equivalent:'100'})
  assert.equal(planPayment(legacy).amount,'29')
  const plan=withYearlyPrices(plans[0])
  assert.equal(planRate(plan,legacy,'USD','yearly').amount,'100')
  assert.equal(planRate(plan,legacy,'USD','monthly').amount,'29')
  assert.deepEqual(planRate(plan,yearly,'MXN','yearly'),receipt)
  assert.equal(monthlyRevenue([yearly,yearly,yearly]),25)
  const data={people:[legacy,yearly],payments:[{...receipt,kind:'plan',status:'paid',date:'2027-01-03'}],touches:[],goals:[]}
  const jan=metrics(data,'2027-01','2027-01-01','2027-01-07')
  assert.equal(jan.mrr,37.33)
  assert.equal(jan.revenue,100)
  assert.equal(metrics(data,'2027-02','2027-02-01','2027-02-07').revenue,0)
})

test('records API upgrades old catalogs and validates yearly rates before saving',async t=>{
  const {MongoClient}=await import('mongodb')
  const {default:api}=await import('../api/records.mjs')
  process.env.MONGODB_URI='mongodb://localhost:27017'
  const rows=n=>Array.from({length:n},(_,i)=>({id:String(i)}))
  const client={id:'old',plan:'s3',amount:'29',currency:'USD'}
  let saved={version:1,data:{
    people:[client],payments:[],projects:[],tasks:[],touches:[],hours:[],ideas:[],jobs:[],budgets:[],
    services:[...rows(3).map(r=>({...r,kind:'project'})),...plans],
    goals:rows(12),schedule:rows(7),options:rows(1)
  }}
  const database={collection:name=>name==='workspaces'?{
    findOne:async()=>structuredClone(saved),
    updateOne:async({version},update)=>{
      assert.equal(version,saved.version)
      saved={version:version+1,data:update.$set.data}
      return {matchedCount:1}
    }
  }:{findOne:async()=>({revision:1})}}
  t.mock.method(MongoClient.prototype,'connect',async()=>({db:()=>database}))
  const origin='https://kcdigital.pro'
  const call=body=>api.fetch(new Request(origin+'/api/records',{
    method:body?'PUT':'GET',headers:{origin,'content-type':'application/json',cookie:'__Host-kc='+'a'.repeat(43)},
    body:JSON.stringify(body)
  }))
  const snapshot=await (await call()).json()
  const site=snapshot.data.services[3]
  assert.equal(site.usd,'10')
  assert.equal(site.yearlyUsd,'100')
  assert.deepEqual(snapshot.data.people,[client])
  assert.deepEqual(saved.data.services[3],plans[0])
  site.yearlyUsd='-1'
  assert.equal((await call(snapshot)).status,422)
  site.yearlyUsd='109.50'
  site.yearlyMxn='abc'
  assert.equal((await call(snapshot)).status,422)
  site.yearlyMxn='2100'
  snapshot.data.people[0].billing='weekly'
  assert.equal((await call(snapshot)).status,422)
  delete snapshot.data.people[0].billing
  assert.equal((await call(snapshot)).status,200)
  assert.deepEqual((await (await call()).json()).data,snapshot.data)
})
