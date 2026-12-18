// Plans the owner's next steps from CRM records. Nothing here sends a message.
import {undeliverable} from './outreach.mjs'
export const quietDays=10
const isOpen=p=>!['won','lost'].includes(p.stage)
const shift=(day,n)=>{
  const d=new Date(day+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()+n)
  return d
}
export const plusDays=(day,n)=>shift(day,n).toISOString().slice(0,10)
// Follow-ups land on a weekday so the business is open to read them.
export function followUpDate(day,n){
  if(!n)return ''
  const d=shift(day,n),w=d.getUTCDay()
  if(w===6)d.setUTCDate(d.getUTCDate()+2)
  if(w===0)d.setUTCDate(d.getUTCDate()+1)
  return d.toISOString().slice(0,10)
}
export function lastTouches(touches){
  const last=new Map()
  for(const t of touches)if(t.person&&(!last.has(t.person)||(t.date||'')>(last.get(t.person).date||'')))last.set(t.person,t)
  return last
}
// reply: website inquiry with no answer · new: never contacted
// followup: due today or earlier, or quiet for ten days · open: scheduled later
export function classify(p,last,day){
  if(!isOpen(p))return ''
  const touch=last.get(p.id)
  if(!touch&&p.stage==='lead')return p.source==='portfolio'?'reply':'new'
  if(p.date&&p.date<=day)return 'followup'
  if(touch&&!p.date&&(touch.date||'')<=plusDays(day,-quietDays))return 'followup'
  return 'open'
}
const order={reply:0,followup:1,new:2,open:3}
const strength=p=>p.auditStrength==='strong'?0:p.auditStrength==='possible'?1:2
const reach=p=>p.email&&!undeliverable(p)?0:p.phone?1:2
export function queue(data,day){
  const last=lastTouches(data.touches)
  const items=data.people.map((person,i)=>({person,kind:classify(person,last,day),last:last.get(person.id),i})).filter(x=>x.kind)
  const due=x=>x.person.date||x.last?.date||''
  return items.sort((a,b)=>order[a.kind]-order[b.kind]||
    (a.kind==='reply'?(a.person.received||'').localeCompare(b.person.received||''):
     a.kind==='followup'?due(a).localeCompare(due(b)):
     a.kind==='new'?strength(a.person)-strength(b.person)||reach(a.person)-reach(b.person):
     (a.person.date||'9').localeCompare(b.person.date||'9'))||a.i-b.i)
}
export const ready=x=>x.kind==='reply'||x.kind==='new'
// The most useful actions first, at most four. The view supplies the wording.
export function suggestions(data,{day,weekStart,weekEnd}){
  const prefs=data.options[0]||{}
  const items=queue(data,day)
  const of=kind=>items.filter(x=>x.kind===kind)
  const replies=of('reply'),follow=of('followup'),fresh=of('new')
  const touched=new Set(data.touches.filter(t=>t.date>=weekStart&&t.date<=weekEnd).map(t=>t.person)).size
  const weekly=Math.max(0,Math.floor(+prefs.weekly||0)),goal=Math.max(0,Math.floor(+prefs.prospects||0))
  const leads=data.people.filter(isOpen).length
  const daysLeft=Math.max(1,Math.round((Date.parse(weekEnd)-Date.parse(day))/86400000)+1)
  const list=[]
  if(replies.length)list.push({id:'reply',n:replies.length,name:replies[0].person.name,go:'review:ready',person:replies[0].person.id})
  if(follow.length)list.push({id:'followup',n:follow.length,name:follow[0].person.name,go:'review:followup',person:follow[0].person.id})
  if(fresh.length)list.push({id:'new',n:fresh.length,strong:fresh.filter(x=>x.person.auditStrength==='strong').length,go:'review:ready',person:fresh[0].person.id})
  if(weekly&&touched<weekly)list.push({id:'weekly',n:weekly-touched,done:touched,goal:weekly,daysLeft,go:fresh.length||replies.length?'review:ready':follow.length?'review:followup':'prospects:best'})
  if(goal&&leads<goal)list.push({id:'pipeline',n:goal-leads,goal,go:'prospects:best'})
  if(!list.length)list.push({id:'clear',n:0,go:'prospects:best'})
  return list.slice(0,4)
}
