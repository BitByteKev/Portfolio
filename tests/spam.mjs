import assert from 'node:assert/strict'
import test from 'node:test'
import {MongoClient} from 'mongodb'
import {quoteSender} from '../shared/quote-sender.mjs'
import {markWebsiteSpam} from '../admin-src/conversions.mjs'
import {queue} from '../admin-src/suggest.mjs'
process.env.KC_DASHBOARD_KEY||='test-key-for-spam-checks'
const {issueToken,spamReason}=await import('../server/spam.mjs')
const {default:quote}=await import('../api/quote.mjs')

const now=Date.now()
const human={token:issueToken(now-20000),name:'Jane Smith',message:'My site is https://janes.example, ideas welcome.'}
test('Real quote requests pass',()=>{
  assert.equal(spamReason(human,now),'')
  assert.equal(spamReason({...human,message:'Mine: https://a.example, like https://b.example and https://c.example'},now),'')
})
test('Missing, forged or expired tokens ask for a refresh',()=>{
  assert.equal(spamReason({...human,token:''},now),'token')
  assert.equal(spamReason({...human,token:(now-20000)+'.'+'0'.repeat(32)},now),'token')
  assert.equal(spamReason({...human,token:issueToken(now-25*3600*1000)},now),'token')
})
test('Bot patterns are flagged',()=>{
  assert.equal(spamReason({...human,token:issueToken(now-1000)},now),'too_fast')
  assert.equal(spamReason({...human,name:'Cheap SEO www.spam.example'},now),'link_in_name')
  assert.equal(spamReason({...human,message:'http://a.x http://b.x http://c.x http://d.x'},now),'links_in_message')
  assert.equal(spamReason({...human,message:'[url=http://x.example]deal[/url]'},now),'link_markup')
})
const post=fields=>quote.fetch(new Request('https://kcdigital.pro/api/quote',{method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json',origin:'https://kcdigital.pro'},
    body:new URLSearchParams({name:'Jane Smith',email:'jane@example.com',project_type:'website',timeline:'month',message:'Need a site',...fields})}))
test('Handler issues tokens and drops bots before storing anything',async()=>{
  const got=await (await quote.fetch(new Request('https://kcdigital.pro/api/quote?token'))).json()
  assert.match(got.token,/^\d{13}\.[0-9a-f]{32}$/)
  assert.equal((await post({})).status,403)
  const fast=await post({_token:got.token}) // token is brand new: a bot, but it is told it worked
  assert.equal(fast.status,200); assert.deepEqual(await fast.json(),{ok:true})
  assert.equal((await post({_gotcha:'x'})).status,200)
})

const generated={name:'pXeKHnmWsRtfZJMgTdbY',message:'6195550123'}
test('A callback number or unusual name alone is not enough to block a quote',()=>{
  assert.equal(spamReason({...human,...generated},now),'generated_callback')
  assert.equal(spamReason({...human,...generated,message:'+1 (619) 555-0123'},now),'generated_callback')
  assert.equal(spamReason({...human,message:generated.message},now),'')
  assert.equal(spamReason({...human,name:generated.name},now),'')
  assert.equal(spamReason({...human,name:'SanDiegoLandscaping',message:generated.message},now),'')
  assert.equal(spamReason({...human,name:'María del Río',message:'Llámenme al 6195550123'},now),'')
})

test('Reporting closes the website lead and blocks only its mailbox',()=>{
  const lead={id:'web-1',source:'portfolio',stage:'lead',date:'2026-01-02',email:'J.ane+test@gmail.com'}
  const report=markWebsiteSpam(lead)
  assert.equal(report.date,'')
  assert.equal(report.spamSender,'jane@gmail.com')
  assert.deepEqual(queue({people:[report],touches:[]},'2026-01-03'),[])
  assert.equal(quoteSender('ja.ne@googlemail.com'),report.spamSender)
  assert.notEqual(quoteSender('janet@gmail.com'),report.spamSender)
  assert.equal(quoteSender('J.ane+test@example.com'),'j.ane+test@example.com')
  const other={...lead,source:'discovery'}
  assert.equal(markWebsiteSpam(other),other)
})

test('Spam skips both CRM and email, while unblocked quotes reach both',async t=>{
  const old=process.env.MONGODB_URI
  process.env.MONGODB_URI='mongodb://localhost:27017'
  t.after(()=>{if(old===undefined)delete process.env.MONGODB_URI;else process.env.MONGODB_URI=old})
  let blocked='jane@gmail.com',reads=0,writes=0,notices=0
  const workspace={
    async findOne(filter){
      reads++
      const query=filter.$or[1]['data.people'].$elemMatch
      return query.source==='portfolio'&&query.stage==='lost'&&query.spamSender===blocked?{_id:'kc'}:null
    },
    async updateOne(filter){
      assert.ok(filter['data.people'].$not.$elemMatch.spamSender)
      writes++
      return {modifiedCount:1}
    }
  }
  const db={collection:name=>name==='workspaces'?workspace:{findOneAndUpdate:async()=>({count:1})}}
  t.mock.method(MongoClient.prototype,'connect',async()=>({db:()=>db}))
  t.mock.method(globalThis,'fetch',async()=>{notices++;return Response.json({ok:true})})
  const send=async fields=>assert.deepEqual(await (await post({_token:human.token,...fields})).json(),{ok:true})
  await send(generated)
  assert.equal(reads,0)
  await send({email:'j.a.ne+new@gmail.com'})
  assert.equal(reads,1)
  assert.deepEqual([writes,notices],[0,0])
  await send({email:'janet@gmail.com',message:generated.message})
  assert.deepEqual([writes,notices],[1,1])
  blocked=''
  await send({email:'jane@gmail.com'})
  assert.deepEqual([writes,notices],[2,2])
})
