import assert from 'node:assert/strict'
import test from 'node:test'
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
test('Handler issues tokens and drops bots before storing anything',async()=>{
  const got=await (await quote.fetch(new Request('https://kcdigital.pro/api/quote?token'))).json()
  assert.match(got.token,/^\d{13}\.[0-9a-f]{32}$/)
  const post=fields=>quote.fetch(new Request('https://kcdigital.pro/api/quote',{method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json',origin:'https://kcdigital.pro'},
    body:new URLSearchParams({name:'Jane Smith',email:'jane@example.com',project_type:'website',timeline:'month',message:'Need a site',...fields})}))
  assert.equal((await post({})).status,403)
  const fast=await post({_token:got.token}) // token is brand new: a bot, but it is told it worked
  assert.equal(fast.status,200); assert.deepEqual(await fast.json(),{ok:true})
  assert.equal((await post({_gotcha:'x'})).status,200)
})
