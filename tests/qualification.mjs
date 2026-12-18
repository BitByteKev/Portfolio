import test from 'node:test'
import assert from 'node:assert/strict'
import {assess} from '../server/homepage.mjs'
import {asLead,generateDraft,draftFor,languageFor} from '../admin-src/outreach.mjs'
import {record} from '../api/records.mjs'
import {checkDomains,candidates,screenOne,health,prospectFilter,screenBatch,directoryChanges,reviewDomains} from '../server/qualify.mjs'

const sd={_id:'1',name:'Sample Landscaping',market:'San Diego',phone:'6195550123',address:'101 Example Rd, San Diego',category:'Landscaping & tree services',website:''}
const tj={...sd,_id:'2',market:'Tijuana',name:'Clínica de Ejemplo',address:'Ejemplo 123, Tijuana',category:'Dentists',phone:'+526645550123'}
test('Only sufficiently identified independent records without a domain or duplicates get checked',()=>{
 const list=[sd,tj,{...tj,name:'Other name'}, {...sd,website:'https://example.com'}]
 assert.deepEqual(candidates(list,[{...sd,_id:'7',name:'Different'}],4),[tj])
 for(const patch of [{website:'https://example.org'},{phone:''},{name:'Example.com'},{email:'owner@business.example'},{reviewIdentity:true},{dismissed:true}])
   assert.deepEqual(candidates([{...sd,...patch}],[],5),[])
})
test('Indexing makes both markets available immediately and holds conflicting records back',()=>{
 const duplicate={...sd,_id:'3',name:'Business Two',directoryLead:true,rank:-1}
 const records=[{...sd,rank:2},duplicate,{...tj,phone:'',email:'sample@gmail.com'}]
 assert.deepEqual(directoryChanges(records,[]),{add:['1','2'],remove:['3'],total:2})
 assert.deepEqual(directoryChanges(records,[{directoryId:'1',phone:sd.phone}]).add,['2'])
 for(const conflict of [{website:'https://sample.org'},{dismissed:true},{reviewIdentity:true},{attemptedAt:'2026-01-01'}]){
   assert.equal(directoryChanges([{...tj,...conflict},{...tj,_id:'3'}],[]).total,0)
 }
})
test('Domains distinguish a possible website from inconclusive checks',async()=>{
 assert.equal(await checkDomains(tj,h=>!h.endsWith('.com.mx')),'possible')
 assert.equal(await checkDomains(sd,async()=>{throw Error()}),'unknown')
 assert.equal(await checkDomains(sd,async()=>null),'unknown')
 assert.equal(await checkDomains(sd,async()=>true),'clear')
})
test('Daily screening uses both markets without needing Places or its quota',async()=>{
 const writes=[]
 const rows={
   find:({market})=>({sort:()=>({limit:()=>({toArray:async()=>market==='Tijuana'?[tj]:[sd,{...sd,_id:'3'}]})})}),
   bulkWrite:async ops=>writes.push(...ops.map(op=>op.updateMany))
 }
 const db={collection:name=>{assert.equal(name,'directory');return rows}}
 const report=await screenBatch(db,48,async row=>({'1':'clear','2':'possible','3':'unknown'})[row._id])
 assert.deepEqual(report,{attempted:3,passed:1,unknown:1})
 const updates=Object.fromEntries(writes.map(w=>[w.filter._id.$in[0],w.update.$set]))
 assert.ok(updates['1'].domainCheckedAt)
 assert.equal(updates['2'].possibleDomain,true)
 assert.equal(updates['3'].domainCheckedAt,undefined)
 assert.equal(updates['3'].possibleDomain,undefined)
})
test('Individual directory checks need no Maps key and reject stale writes',async()=>{
 let update
 const rows={updateOne:async (query,data)=>{assert.equal(query.directoryLead,true);update=data;return {matchedCount:1}}}
 assert.deepEqual(await reviewDomains(rows,sd,async()=>'clear'),{status:'clear'})
 assert.ok(update.$set.domainCheckedAt)
 assert.equal(update.$set.screenedAt,undefined)
 const recent={...sd,domainCheckedAt:new Date().toISOString()}
 assert.deepEqual(await reviewDomains(rows,recent,()=>assert.fail()),{status:'checked'})
 assert.deepEqual(await reviewDomains({updateOne:async()=>({matchedCount:0})},sd,async()=>'possible'),{status:'changed'})
})
test('Unsuccessful optional Maps checks leave leads intact and confirmed sites or closures put them on hold',async()=>{
 for(const status of ['setup','limit','found','error','closed','uncertain','unmatched','absent']){
   let write
   await screenOne({updateOne:async(q,v)=>{assert.equal(q.website,'');write=v}},sd,async()=>({status,name:'Unrelated private data'}))
   if(!['found','closed','absent'].includes(status)){
     assert.equal(write,undefined)
     continue
   }
   assert.equal(!!write.$set.screenedAt,status==='absent')
   assert.equal(!!write.$unset?.directoryLead,status!=='absent')
   assert.ok(!JSON.stringify(write).includes('Unrelated private data'))
 }
})
test('Unchecked directory leads keep their status and never acquire a check date from the import',()=>{
 const lead=asLead({...sd,checkType:'directory',discovered:new Date().toISOString(),qualifiedAt:''})
 assert.equal(lead.checkType,'directory')
 assert.equal(lead.qualifiedAt,'')
 assert.ok(record.safeParse(lead).success)
})
test('Site health is the inverse of the penalty, with old scoring versions excluded',()=>{
 const html='<html><title>Example</title><body><center>This is a sample home page with enough useful content to be reviewed by the scanner.</center><a href="tel:1234">Call</a></body></html>'
 const poor=assess(html,'https://example.org')
 const better=assess(html.replace('<html>','<html><meta name="viewport" content="initial-scale=1, minimum-scale=1, maximum-scale=5">'),'https://example.org')
 const filter=prospectFilter().$and[1].$or[1]
 assert.ok(health(poor.score)<=30&&poor.score>=filter['audit.score'].$gte)
 assert.equal(filter['audit.version'],3)
 assert.ok(health(better.score)>30&&!better.signals.includes('mobile'))
 assert.equal(filter['audit.outcome'],'redesign')
})
test('Location wins over interface preferences and contacts receive tailored messages',()=>{
 const english=generateDraft({...sd,language:'ES',contact:'Jane Doe'})
 const spanish=generateDraft({...tj,language:'EN'})
 assert.match(english.body,/^Hi Jane,/)
 assert.match(english.body,/I made a website for Sample Landscaping\. Would you want to take a look\?/)
 assert.equal(english.subject,'I made a website for Sample Landscaping')
 assert.equal(english.language,'EN')
 assert.equal(spanish.language,'ES')
 assert.match(spanish.body,/Hice un sitio web para Clínica de Ejemplo\. ¿Les gustaría verlo\?/)
 assert.equal(generateDraft(tj,'EN').language,'EN')
 assert.equal(languageFor({language:'ES'}),'ES')
})
test('The CRM preserves a customized bilingual draft as string fields',()=>{
 const custom={...generateDraft(sd,'ES'),subject:'Otra idea para su negocio',body:'Hola, ¿les interesa una página web?'}
 const row=asLead(sd,custom)
 assert.deepEqual(draftFor(row),custom)
 assert.ok(record.safeParse(row).success)
 assert.equal(row.language,'ES')
 assert.equal(row.directoryId,sd._id)
})
test('Cold drafts leave site diagnostics internal and inbound inquiries still get a reply',()=>{
 const site={...sd,website:'http://example.com',audit:{signals:['mobile','legacy'],date:new Date().toISOString()}}
 for(const draft of [generateDraft(site),generateDraft({...site,audit:{...site.audit,date:'2000-01-01'}})]){
   assert.doesNotMatch(draft.body,/viewport|homepage|redesign|site health|outdated|mobile/i)
   assert.match(draft.body,/I made a new website for Sample Landscaping/)
 }
 assert.match(generateDraft(site,'ES').body,/Hice un sitio web nuevo para/)
 const reply=generateDraft({source:'portfolio',language:'ES',name:'Ejemplo',requestType:'storefront',inquiry:'Private text'})
 assert.match(reply.body,/Gracias.*tienda en línea/)
 assert.doesNotMatch(reply.body,/Private text|sitio web|teléfono móvil|Hice un sitio/)
})
test('Every cold draft is one short offer to look at the site, with no brand or trust openings',()=>{
 for(const category of ['Real estate','Landscaping & tree services','Roofers','Salons & personal care','Accounting & tax','Junk removal & hauling','Plumbers','Auto repair','Restaurants','Other']){
   for(const row of [sd,tj,{...sd,website:'https://example.org'}]){
     const lead={...row,category}
     const draft=generateDraft(lead)
     assert.deepEqual(Object.keys(draft).sort(),['body','language','subject'])
     assert.ok(draft.body.includes(row.name)&&draft.subject.includes(row.name))
     assert.match(draft.body,row.market==='Tijuana'?/¿Les gustaría verlo\?/:/Would you want to take a look\?/)
     assert.match(draft.body,/KC Digital/)
     assert.doesNotMatch(draft.body,/introduce|recommend|presentaría|recomendara|“|undefined|https?:/i)
     assert.ok(draft.body.split(/\s+/).length<40)
     assert.deepEqual(draftFor(asLead(lead,draft)),draft)
   }
 }
})
test('Saved brand line and customer trust drafts switch to the new message while Kevin’s own edits stay',()=>{
 const saved=(body,extra={})=>({...sd,outreachLanguage:'EN',outreachSubject:'What people remember about Sample Landscaping',outreachBody:body,outreachAngle:'brand',...extra})
 for(const body of ['“A yard worth coming home to.”\n\nThat’s how I’d introduce Sample Landscaping in San Diego.','“¿Cómo se vería?”\n\nSi alguien me recomendara a Sample Landscaping, esa sería mi primera pregunta.']){
   assert.deepEqual(draftFor(saved(body)),generateDraft(sd,'EN'))
 }
 assert.deepEqual(draftFor(saved('Researched line',{brandBody:'Researched line'})),generateDraft(sd,'EN'))
 const edited=saved('Hi, I rebuilt your homepage. Want the link?')
 assert.equal(draftFor(edited).body,'Hi, I rebuilt your homepage. Want the link?')
 assert.equal(draftFor({...edited,outreachBody:''}).body,'')
 const inbound={source:'portfolio',name:'Bakery',outreachLanguage:'EN',outreachSubject:'Re',outreachBody:'That’s how I’d introduce it'}
 assert.equal(draftFor(inbound).body,'That’s how I’d introduce it')
})
