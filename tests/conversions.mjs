import test from 'node:test'
import assert from 'node:assert/strict'
import {contactType,conversions,dailyTarget,firstContacts,outcome,channelLabel} from '../admin-src/conversions.mjs'
import {plusDays} from '../admin-src/suggest.mjs'

const day='2026-12-18'
const person=(id,stage='contact',source='')=>({id,stage,source})
const log=(person,daysAgo=0,channel='Email',contactType='')=>({person,date:plusDays(day,-daysAgo),channel,contactType})

test('Existing dashboards get 25 new contacts per day and can set a positive whole number',()=>{
  assert.equal(dailyTarget('50'),50)
  for(const value of [undefined,'','-1','0','1.5','NaN','Infinity'])assert.equal(dailyTarget(value),25)
})

test('A business counts only on its first outreach date and channel, including same-day legacy logs',()=>{
  const people=[person('a'),person('b'),person('c','lead','discovery')]
  const touches=[log('a'),log('a',0,'Phone|Llamada'),log('b'),log('b',100,'Social'),log('c',0,'Email','first')]
  const rows=firstContacts({people,touches},day)
  assert.equal(rows.length,3)
  assert.equal(conversions(rows,day,1).total,2)
  assert.deepEqual(conversions(rows,day,90,'Email').contacts.map(c=>c.person.id),['c'])
  assert.equal(conversions(rows,day,1,'Phone').total,1)
  assert.equal(channelLabel(rows[0].channel),'Phone|Llamada')
  assert.equal(conversions(rows,day,0,'Social').total,1)
  assert.equal(conversions(rows,plusDays(day,1),1).total,0)
})

test('No credit for drafts, inbound inquiries, follow-ups, orphaned entries, future or invalid dates',()=>{
  const people=[person('draft','lead'),person('web','won','portfolio'),person('old','won'),person('future'),person('bad')]
  const touches=[log('web'),log('old',0,'Email','followup'),log('missing'),log('future',-1),
    {person:'bad',date:'2026-02-30'},{person:'bad',date:'yesterday'},{person:'bad'}]
  const rows=firstContacts({people,touches},day)
  assert.deepEqual(rows,[])
  const stats=conversions(rows,day,30)
  assert.deepEqual([stats.total,stats.leadRate,stats.closeRate,stats.clientRate],[0,null,null,null])
})

test('Manual log defaults distinguish first outreach from existing clients and follow-ups',()=>{
  const people=[person('new','lead'),person('client','won'),person('past'),person('web','lead','portfolio')]
  const data={people,touches:[log('past',2)]}
  assert.equal(contactType(data,log('new')),'first')
  assert.equal(contactType(data,log('past',3)),'first')
  for(const id of ['past','web','client'])assert.equal(contactType(data,log(id)),'followup')
  assert.equal(contactType(data,log('past',2)),'followup')
})

test('Date range includes today and the preceding N minus one calendar dates',()=>{
  const offsets=[0,6,7,29,30,89,90]
  const rows=firstContacts({people:offsets.map(n=>person(String(n))),touches:offsets.map(n=>log(String(n),n))},day)
  assert.deepEqual([1,7,30,90,0].map(n=>conversions(rows,day,n).total),[1,2,4,6,7])
})

test('Qualified, proposal and won stages count once and conversions stay with the original cohort',()=>{
  const people=['contact','qualified','proposal','won','lost'].map(id=>person(id,id))
  const data={people,touches:people.map(p=>log(p.id,10))}
  const stats=()=>conversions(firstContacts(data,day),day,30)
  const counts=()=>{const r=stats();return [r.total,r.leads,r.clients,r.leadRate,r.closeRate,r.clientRate]}
  assert.deepEqual(counts(),[5,3,1,3/5,1/3,1/5])
  for(const p of people){
    p.closedOutcome=outcome(p)
    p.stage='lost'
  }
  assert.deepEqual(counts(),[5,3,1,3/5,1/3,1/5])
  people[0].stage='won'
  assert.deepEqual(counts(),[5,4,2,4/5,1/2,2/5])
  assert.equal(conversions(firstContacts(data,day),day,7).total,0)
})

test('A measured zero is distinct from an undefined conversion rate',()=>{
  const rows=firstContacts({people:[person('a')],touches:[log('a')]},day)
  const r=conversions(rows,day)
  assert.deepEqual([r.leadRate,r.closeRate,r.clientRate],[0,null,0])
})
