import test from 'node:test'
import assert from 'node:assert/strict'
import {assess,auditVersion} from '../server/homepage.mjs'
import {auditBatch,runDiscovery} from '../server/discovery.mjs'
import {asLead} from '../admin-src/outreach.mjs'
import {record} from '../api/records.mjs'

const https='https://example.org/'
const year=new Date().getUTCFullYear()
const viewport='<meta name="viewport" content="width=device-width, initial-scale=1">'
const page=(body='',view=viewport)=>'<html><head>'+view+
 '<title>Example Garden</title><meta name="description" content="Our services"></head>'+
 '<body>We design small gardens and maintain yards for families in San Diego. <a href="tel:6195550111">Call us</a>'+body+'</body></html>'

test('A desktop viewport, Flash and frames stand out even when the site has a title and contact link',()=>{
 const fixed=assess(page('','<meta name="viewport" content="width=1024,initial-scale=1">'),https)
 assert.equal(fixed.strength,'strong')
 assert.deepEqual(fixed.signals,['desktop'])
 for(const markup of ['<embed src="banner.swf">','<frameset cols="20%,80%"><frame src="left.htm"></frameset>']){
   assert.equal(assess(page(markup),https).strength,'strong')
 }
})
test('Old layout clues and a dated copyright earn supporting evidence, with the latest year winning',()=>{
 const table='<table width="960" cellspacing="0"><tr><td><table cellpadding="1"></table></td></tr></table>'
 const old=assess(page(table+'<footer>Copyright &copy; 2000 &ndash; '+(year-5)+'</footer>'),https)
 assert.equal(old.outcome,'redesign')
 assert.equal(old.strength,'strong')
 assert.equal(old.copyrightYear,year-5)
 assert.deepEqual(old.signals,['fixed','tables','stale'])
 const current=assess(page('© 2001–'+year+' · All rights reserved.'),https)
 assert.deepEqual(current.signals,[])
 const spanish=assess(page('<div id="wrapper" style="width:990px"><center>Derechos reservados 2015</center></div>'),https)
 assert.deepEqual(spanish.signals,['fixed','legacy','stale'])
})
test('A missing viewport gets a mobile review while HTTP, a copyright or metadata alone cannot qualify a site',()=>{
 const mobile=assess(page('',''),https)
 assert.equal(mobile.strength,'possible')
 assert.deepEqual(mobile.signals,['mobile'])
 assert.equal(assess(page('',''),'http://example.org').strength,'strong')
 const modern=assess(page('<table><tr><td>1999</td></tr></table><div class="container" style="max-width:960px">Hello</div>'),https)
 assert.equal(modern.outcome,'clear')
 const weak=assess('<html>'+viewport+'<body>We build custom home additions and remodel existing properties in California. © 2010</body></html>','http://example.org')
 assert.equal(weak.outcome,'minor')
 assert.equal(weak.strength,undefined)
})
test('Hidden markup, error pages and parked domains do not become prospects',()=>{
 const hidden='<template><center><font>© 2005</font></center></template><script>document.write("© 2001")</script><noscript><embed src="old.swf"></noscript>'
 assert.equal(assess(page(hidden),https).outcome,'clear')
 for(const html of [page('Buy this domain',''),page().replace('Example Garden','403 Forbidden'),'<html><body>Just a moment</body></html>']){
   const result=assess(html,https)
   assert.equal(result.outcome,'unknown')
   assert.equal(result.score,undefined)
 }
})
test('The CRM retains audit evidence as string fields without putting diagnostics in outreach',()=>{
 const audit=assess(page('<center>© 2011</center>',''),https)
 const lead=asLead({_id:'local',name:'Example Garden',market:'San Diego',website:https,checkType:'audit',audit})
 assert.equal(lead.auditStrength,'strong')
 assert.equal(lead.copyrightYear,'2011')
 assert.match(lead.auditSignals,/legacy/)
 assert.doesNotMatch(lead.outreachBody,/viewport|2011|outdated/i)
 assert.ok(record.safeParse(lead).success)
})
test('Scan alternates markets, skips duplicate and recently reviewed hosts, and counts only valid results',async()=>{
 const saved=[]
 const list=items=>items.map((website,i)=>({_id:website+i,website}))
 const rows={
   distinct:async()=>['recent.example'],
   aggregate:([{$match}])=>{
     assert.equal($match.category,'Dentists')
     assert.equal($match.reviewIdentity.$ne,true)
     assert.equal($match.dismissed.$ne,true)
     return list($match.market==='San Diego'?
       ['https://recent.example/','https://www.facebook.com/office','https://first.example','http://www.first.example','https://third.example']:
       ['https://second.example','https://fourth.example'])
   },
   updateOne:async(query,update)=>{saved.push(update.$set.audit);return {matchedCount:1}}
 }
 const urls=[]
 const summary=await auditBatch(rows,3,{category:'Dentists'},async url=>{
   urls.push(url)
   if(url.includes('second'))return {outcome:'unknown',signals:['robots']}
   return assess(page(url.includes('first')?'<center>Office</center>':'', ''),url)
 })
 assert.deepEqual(urls,['https://first.example','https://second.example','https://third.example'])
 assert.deepEqual(summary,{attempted:3,redesign:2,strong:1,unknown:1})
 assert.ok(saved.every(a=>a.version===auditVersion&&a.date&&a.host))
})
test('Dedicated scans do not run feeds, Google lookups or the missing-site queue',async()=>{
 const writes=[]
 const db={collection:name=>{
   assert.ok(['metadata','directory'].includes(name))
   return {updateOne:async(q,v)=>writes.push(v),findOneAndUpdate:async()=>({})}
 }}
 const sites={market:'Tijuana',category:'Dentists'}
 const {last}=await runDiscovery(db,false,{sites,sources:[()=>assert.fail()],screen:()=>assert.fail(),
   audit:async(rows,limit,scope)=>{assert.equal(limit,64);assert.deepEqual(scope,sites);return {attempted:10,redesign:3,unknown:1,strong:2}}})
 assert.equal(last.mode,'outdated')
 assert.equal(last.redesign,3)
 assert.ok(writes.some(w=>w.$set?.lastAudit===last))
 assert.ok(!writes.some(w=>w.$set?.lastDay||w.$set?.screenDay))
})
