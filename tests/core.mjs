import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {calculate} from '../admin-src/income.mjs'
import {validOrigin, matches, passwordHash, cookieHeader} from '../server/security.mjs'
const products=[750,1500,2500,49,99,199].map((usd,i)=>({id:'s'+i,usd,kind:i<3?'project':'plan'}))
test('Plan, expenses, and take-home in dollars',()=>{
  const p=calculate(products,{mode:'plan',s0:'1',s3:'5',s4:'6',s5:'3',other:0,tools:86,labor:100,reserve:20},0,2000)
  assert.equal(p.recurring,1436);assert.equal(p.gross,2186)
  assert.equal(p.profit,2000);assert.equal(p.income,1600);assert.equal(p.annual,19200);assert.equal(p.remaining,0)
})
test('Actual payments exclude hypothetical sales, reserves stop at zero profit',()=>{
  const p=calculate(products,{mode:'actual',s1:8,other:80,overhead:500,reserve:25},350.01,2000)
  assert.equal(p.gross,350.01);assert.equal(p.reserve,0);assert.equal(p.income,-149.99)
  assert.equal(p.remaining,1649.99)
})
test('Only authorize same-origin JSON mutations',()=>{
  const req=origin=>new Request('https://kcdigital.pro/api/records',{headers:{origin,'content-type':'application/json'}})
  assert.ok(validOrigin(req('https://kcdigital.pro')))
  assert.ok(!validOrigin(req('https://unrelated.example')))
  assert.match(cookieHeader('sample')['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/)
})
test('Password verification',async()=>{
  const acct=await passwordHash('A test passphrase')
  assert.ok(await matches('A test passphrase',acct));assert.ok(!await matches('invalid',acct))
})
test('Public build excludes secrets and implementation files',()=>{
 for(const file of ['index.html','contact.html','panel/index.html','panel/app.js','panel/app.css','assets/quote.js'])assert.ok(existsSync('dist/'+file))
 for(const path of ['server','api','.env.local','.local','admin-src','scripts','node_modules'])assert.ok(!existsSync('dist/'+path))
 assert.doesNotMatch(readFileSync('dist/panel/app.js','utf8'),/chatgpt\.site|MONGODB_URI|KC_SITE_SERVICE_TOKEN|setupHash/)
})
test('Workspace accepts calculator quantities and rejects invalid keys',async()=>{
  const {record}=await import('../api/records.mjs')
  assert.ok(record.safeParse({id:'2027-01',mode:'plan',s0:'2',s4:'6',reserve:'30'}).success)
  assert.ok(!record.safeParse({id:'2027-01','$set':'x'}).success)
})
