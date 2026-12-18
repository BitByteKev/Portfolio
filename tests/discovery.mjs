import test from 'node:test'
import assert from 'node:assert/strict'
import {assess,domainURL,publicIPv4} from '../server/homepage.mjs'
import {interpret} from '../server/places.mjs'
import {shortlist,runDiscovery} from '../server/discovery.mjs'
import cron,{cronAuthorized} from '../api/discover.mjs'
import review from '../api/prospect-review.mjs'
import {cityRows} from '../server/sources.mjs'
const r={_id:'sd-01',name:'Test Home Services LLC',address:'454 Example Road, San Diego, CA 92101',phone:'+1 619 555 1234',market:'San Diego'}
const hit={displayName:{text:'Test Home Services'},formattedAddress:'454 Example Rd, San Diego, CA 92101',businessStatus:'OPERATIONAL'}
test('A website on the correct profile overrides a missing link for live review',()=>{
 const result=interpret(r,[{...hit,websiteUri:'https://example.org/'}])
 assert.equal(result.status,'found')
 assert.equal(result.website,'https://example.org/')
 assert.equal(interpret(r,[hit]).status,'absent')
 assert.equal(interpret(r,[{...hit,businessStatus:'CLOSED_PERMANENTLY'}]).status,'closed')
 assert.equal(interpret(r,[]).status,'unmatched')
})
test('Profile mismatch, duplicates and weak data remain unresolved',()=>{
 for(const hits of [[hit,hit],[{...hit,internationalPhoneNumber:'+1 619 555 4412'}],[{...hit,formattedAddress:'30 Market, San Diego'}],[{...hit,displayName:{text:'Different business'}}],[{...hit,formattedAddress:'454 Example Rd, Boston'}]]){
   assert.equal(interpret(r,hits).status,'uncertain')
 }
 assert.equal(interpret({...r,phone:''},[hit]).status,'absent')
 const mx={name:'Taller El Álamo',address:'Calle Flores 221, 22000, Tijuana, BC',market:'Tijuana'}
 assert.equal(interpret(mx,[{...hit,displayName:{text:'Taller Alamo'},formattedAddress:'Flores 221, Tijuana, B.C.'}]).status,'absent')
})
test('Only strong design signals qualify and failed page checks remain unscored',()=>{
 const modern='<html><title>Example</title><meta name="viewport" content="width=device-width"><body>Welcome to our home renovation and remodeling business in Southern California. <a href="tel:00000000">Call now</a></body></html>'
 assert.equal(assess(modern,'https://example.org').outcome,'minor')
 assert.equal(assess(modern.replace('viewport','ignored'),'https://example.org').outcome,'redesign')
 assert.equal(assess('<html><title>Just a moment...</title></html>','https://example.org').outcome,'unknown')
 assert.equal(assess('<html><body>Loading</body></html>','https://example.org').outcome,'unknown')
})
test('Homepage checks only allow ordinary public web origins and public address ranges',()=>{
 for(const url of ['file:///tmp','https://localhost/','https://x.local','https://a:b@abc.com','http://127.0.0.1','https://[::1]','http://test.com:9283'])assert.equal(domainURL(url),null)
 for(const ip of ['10.0.0.1','169.254.169.254','192.168.0.2','127.0.0.1','::1','0.0.0.0','169.254.1.1','172.17.1.1'])assert.ok(!publicIPv4(ip))
 assert.ok(domainURL('https://www.example.com'))
})
test('Daily selection guards against repeat names, phones and existing contacts',()=>{
 const a={...r,_id:'a',name:'Test Home Services',phone:''}
 const b={...r,_id:'b',name:'Company Two'}
 const other={...r,_id:'c',name:'Unique Brand',phone:'6190000000'}
 assert.deepEqual(shortlist([a,b,other,other],[],[r]),[other])
})
test('San Diego import excludes expired records',()=>{
 const head='account_key,dba_name,account_status,address_city,address_no,address_road,naics_code,date_cert_expiration,date_account_creation'
 const row='12,Sample,Active,SAN DIEGO,456,EXAMPLE,233,2027-01-01,2026-05-01'
 assert.equal(cityRows(head,head+'\n'+row,'2026-05-05').length,1)
 assert.equal(cityRows(head,head+'\n'+row,'2027-05-05').length,0)
})
test('Scheduler refuses wrong credentials, and website verification refuses cross-origin requests',async()=>{
 process.env.CRON_SECRET='a-test-value-that-is-long-enough'
 const url='https://kcdigital.pro/api/discover'
 const req=new Request(url)
 assert.equal((await cron.fetch(req)).status,401)
 assert.ok(cronAuthorized(new Request(url,{headers:{authorization:'Bearer '+process.env.CRON_SECRET}})))
 assert.equal((await review.fetch(new Request('https://kcdigital.pro/api/prospect-review',{method:'POST'}))).status,403)
})
test('A held scan lease prevents a duplicate run',async()=>{
 const db={collection:()=>({updateOne:async()=>{},findOneAndUpdate:async()=>null})}
 assert.deepEqual(await runDiscovery(db,true),{skipped:true})
})
test('Maps setup errors remain actionable without displaying Google responses',async()=>{
  const {explain}=await import('../server/places.mjs')
  assert.equal(explain({message:'You must enable Billing on the Google Cloud Project'}),'billing')
  assert.equal(explain({message:'Places API (New) has not been used in project'}),'disabled')
  assert.equal(explain({details:[{reason:'API_KEY_SERVICE_BLOCKED'}]}),'restriction')
  assert.equal(explain({details:[{reason:'ACCESS_DENIED'}]}),'denied')
  assert.equal(explain({message:'Unexpected private detail'}),'')
})
test('Multi-part Mexican addresses and corroborating business domains support a match',()=>{
 const b={market:'Tijuana',phone:'',name:'Sample Dental',address:'Piso 2, Oficina 4, Boulevard Flores 10122, Tijuana, 22010'}
 const site={displayName:{text:'Sample Dental'},businessStatus:'OPERATIONAL',formattedAddress:'Blvd Flores 10122, 22010 Tijuana, México',websiteUri:'https://www.example.org/'}
 assert.equal(interpret(b,[site]).status,'found')
 const newAddress={...site,formattedAddress:'Tijuana, Mexico'}
 assert.equal(interpret(b,[newAddress]).status,'uncertain')
 assert.equal(interpret({...b,website:'http://example.org/'},[newAddress]).status,'found')
 assert.equal(interpret({...b,website:'http://example.org/'},[{...newAddress,websiteUri:''}]).status,'uncertain')
})
test('Directory import includes the full contact feed beyond the old six-row sample',()=>{
 const feed=Array.from({length:120},(_,i)=>({...r,market:'Tijuana',_id:'mx-'+i,website:'',
   name:'Business '+i,phone:String(6640000000+i)}))
 const site={...feed.at(-1),_id:'mx-site',website:'https://example.org'}
 const list=shortlist([],feed.concat(site),[])
 assert.equal(list.length,120)
 assert.equal(list[0],site)
 assert.ok(!list.includes(feed.at(-1)))
})
