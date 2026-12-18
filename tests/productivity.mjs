import test from 'node:test'
import assert from 'node:assert/strict'
import {queue,suggestions,followUpDate,classify,lastTouches} from '../admin-src/suggest.mjs'
import {followupDraft,mailtoLink,whatsappLink,generateDraft,undeliverable} from '../admin-src/outreach.mjs'
import {setDismissed,prospectFilter} from '../server/qualify.mjs'
import {record} from '../api/records.mjs'

const day='2026-12-17' // Thursday
const week={day,weekStart:'2026-12-14',weekEnd:'2026-12-20'}
const base={options:[{name:'Kevin',weekly:'5',prospects:'6'}],touches:[],people:[]}
const people=[
 {id:'w',name:'Inbound Bakery',source:'portfolio',stage:'lead',received:'2026-12-15T10:00:00Z',requestType:'website'},
 {id:'w0',name:'Older Inquiry',source:'portfolio',stage:'lead',received:'2026-12-10T10:00:00Z'},
 {id:'n1',name:'Possible Plumbing',source:'discovery',stage:'lead',auditStrength:'possible',email:'a@b.co'},
 {id:'n2',name:'Strong Dental',source:'discovery',stage:'lead',auditStrength:'strong',phone:'6195550100'},
 {id:'n3',name:'Strong Legal',source:'discovery',stage:'lead',auditStrength:'strong',email:'x@y.co'},
 {id:'f1',name:'Due Roofing',stage:'contact',date:'2026-12-16'},
 {id:'f2',name:'Quiet Movers',stage:'proposal'},
 {id:'o1',name:'Later Salon',stage:'contact',date:'2026-12-22'},
 {id:'c',name:'Client',stage:'won',date:'2026-12-01'},
 {id:'l',name:'Lost',stage:'lost'}
]
const touches=[
 {id:'t1',person:'f1',date:'2026-12-09',channel:'Email'},
 {id:'t2',person:'f2',date:'2026-12-01',channel:'Phone'},
 {id:'t3',person:'f2',date:'2026-12-05',channel:'Email'},
 {id:'t4',person:'o1',date:'2026-12-15',channel:'Email'}
]
const data={...base,people,touches}

test('The outreach queue answers inquiries first, then follow-ups, then the strongest cold leads',()=>{
 const list=queue(data,day)
 assert.deepEqual(list.map(x=>x.person.id),['w0','w','f2','f1','n3','n2','n1','o1'])
 assert.deepEqual(list.map(x=>x.kind),['reply','reply','followup','followup','new','new','new','open'])
 assert.equal(list.find(x=>x.person.id==='f2').last.id,'t3')
 assert.equal(classify({id:'q',stage:'contact'},lastTouches([{person:'q',date:'2026-12-10'}]),day),'open')
 assert.equal(classify({id:'q',stage:'contact'},lastTouches([{person:'q',date:'2026-12-07'}]),day),'followup')
})
test('Suggestions list concrete next steps and fall back to finding prospects',()=>{
 const steps=suggestions(data,week)
 assert.deepEqual(steps.map(s=>s.id),['reply','followup','new','weekly'])
 assert.equal(steps[0].person,'w0')
 assert.equal(steps[2].strong,2)
 assert.deepEqual({n:steps[3].n,done:steps[3].done,daysLeft:steps[3].daysLeft},{n:4,done:1,daysLeft:4})
 const quiet=suggestions({...base,people:[{id:'a',name:'A',stage:'contact',date:'2026-12-30'}],touches:[{person:'a',date:day}]},week)
 assert.deepEqual(quiet.map(s=>[s.id,s.go]),[['weekly','prospects:best'],['pipeline','prospects:best']])
 assert.equal(quiet[1].n,5)
 const done=suggestions({...base,options:[{weekly:'1',prospects:'1'}],people:[{id:'a',name:'A',stage:'contact',date:'2026-12-30'}],touches:[{person:'a',date:day}]},week)
 assert.deepEqual(done.map(s=>s.id),['clear'])
 const followOnly=suggestions({...base,people:[people[5]],touches},week)
 assert.equal(followOnly.find(s=>s.id==='weekly').go,'review:followup')
})
test('Follow-ups land on weekdays and can be skipped',()=>{
 assert.equal(followUpDate(day,4),'2026-12-21') // Monday, not Sunday
 assert.equal(followUpDate(day,2),'2026-12-21') // Saturday moves to Monday
 assert.equal(followUpDate(day,3),'2026-12-21') // Sunday moves to Monday
 assert.equal(followUpDate(day,7),'2026-12-24')
 assert.equal(followUpDate(day,0),'')
})
test('Follow-up drafts ask about the site, stay polite and bilingual, and keep diagnostics out',()=>{
 const lead={name:'Strong Legal',market:'San Diego',contact:'Ana Ruiz',website:'http://legal.example',auditSignals:'mobile,stale',copyrightYear:'2014'}
 const en=followupDraft(lead,'EN','2026-12-03')
 assert.match(en.body,/^Hi Ana,/)
 assert.match(en.body,/from Dec 3 about the website I made for Strong Legal\. Want me to send you the link\?/)
 assert.match(en.body,/won’t follow up again/)
 const es=followupDraft({...lead,market:'Tijuana'},'ES','2026-12-03')
 assert.match(es.body,/del 3 de diciembre sobre el sitio web que hice para Strong Legal/)
 assert.match(es.body,/no vuelvo a escribir/)
 for(const d of [en,es,followupDraft({name:'Sin Contacto'},'ES')]){
   assert.doesNotMatch(d.body,/viewport|2014|redesign|outdated|undefined|Re:/i)
   assert.doesNotMatch(d.subject,/^Re:/i)
   assert.match(d.body,/KC Digital/)
   assert.ok(d.body.split(/\s+/).length<70)
 }
 const inbound=followupDraft({source:'portfolio',name:'Bakery',requestType:'storefront',contact:'Lu'},'ES')
 assert.match(inbound.body,/Hola, Lu\..*tienda en línea/s)
 assert.doesNotMatch(inbound.body,/que hice/)
})
test('Email and WhatsApp links prefill the draft without accepting unsafe input',()=>{
 const draft=generateDraft({name:'Casa',market:'Tijuana'},'ES')
 const mail=mailtoLink({email:'hola@casa.mx'},draft)
 assert.ok(mail.startsWith('mailto:hola@casa.mx?subject='))
 assert.match(mail,/%0D%0A/)
 assert.doesNotMatch(mail,/[\n ]/)
 for(const email of ['','no-at-sign','a@b.co?cc=x@evil.example','a@b.co,c@d.co','a b@c.co'])assert.equal(mailtoLink({email},draft),'')
 assert.match(whatsappLink({phone:'(664) 555-0123',market:'Tijuana'},draft),/^https:\/\/wa\.me\/526645550123\?text=/)
 assert.match(whatsappLink({phone:'619-555-0100',market:'San Diego'},draft),/^https:\/\/wa\.me\/16195550100\?/)
 assert.match(whatsappLink({phone:'+52 1 664 555 0123'},draft),/wa\.me\/5216645550123/)
 assert.equal(whatsappLink({phone:'5550100',market:'San Diego'},draft),'')
 assert.equal(whatsappLink({phone:'6195550100'},draft),'')
})
test('Not a fit hides only eligible prospects and only a dismissed record can be restored',async()=>{
 const calls=[]
 const rows={updateOne:async(query,update)=>{calls.push([query,update]);return {matchedCount:query._id==='gone'?0:1}}}
 assert.deepEqual(await setDismissed(rows,'abc',true),{status:'dismissed'})
 const [query,update]=calls[0]
 assert.equal(query._id,'abc')
 assert.deepEqual(query.dismissed,prospectFilter().dismissed)
 assert.equal(update.$set.dismissed,true)
 assert.ok(update.$set.dismissedAt)
 assert.deepEqual(await setDismissed(rows,'abc',false),{status:'restored'})
 assert.deepEqual(calls[1],[{_id:'abc',dismissed:true},{$unset:{dismissed:1,dismissedAt:1}}])
 assert.equal(await setDismissed(rows,'gone',true),null)
})
test('Logging a sent message stores only string fields the workspace accepts',()=>{
 const touch={id:'t',person:'n3',date:day,channel:'WhatsApp',owner:'Kevin',notes:'Subject',next:followUpDate(day,4)}
 assert.ok(record.safeParse(touch).success)
})
test('An undeliverable email applies only to the address that bounced',()=>{
 const lead={id:'b',name:'Bounced Bakery',stage:'lead',email:'old@bakery.co',phone:'6195550111',bouncedEmail:'old@bakery.co'}
 assert.equal(undeliverable(lead),true)
 assert.equal(undeliverable({...lead,email:'new@bakery.co'}),false)
 assert.equal(undeliverable({...lead,email:''}),false)
 assert.equal(undeliverable({...lead,bouncedEmail:''}),false)
 assert.ok(record.safeParse(lead).success)
 // Among equally strong leads, a working email still comes before a bounced one.
 const list=queue({...base,people:[{...lead,auditStrength:'strong'},{id:'ok',name:'Working Email',stage:'lead',auditStrength:'strong',email:'hi@ok.co'}]},day)
 assert.deepEqual(list.map(x=>x.person.id),['ok','b'])
})
