import {plusDays} from './suggest.mjs'
import {quoteSender} from '../shared/quote-sender.mjs'

export const outreachChannels=[['Email','Email'],['WhatsApp','WhatsApp'],['Phone','Phone|Llamada'],['Social','Social|Redes'],['In person','In person|En persona']]
export function channelLabel(value){
  return outreachChannels.find(([id])=>id===value)?.[1]||value
}

export const defaultTarget=25
export function dailyTarget(value){
  const n=Number(value)
  return Number.isSafeInteger(n)&&n>0?n:defaultTarget
}

// Save the outcome on closure so a qualified loss stays in the denominator.
export function outcome(person){
  if(person.stage==='lost')return person.closedOutcome||'none'
  if(person.stage==='won')return 'won'
  return ['qualified','proposal'].includes(person.stage)?'qualified':'none'
}

export function markWebsiteSpam(person){
  if(person.source!=='portfolio'||!person.email||person.stage==='won')return person
  return {...person,stage:'lost',closedOutcome:outcome(person),date:'',spamSender:quoteSender(person.email)}
}

// A manual log may be a backdated introduction or work for an existing client.
export function contactType(data,row){
  const person=data.people.find(p=>p.id===row.person)
  if(!person||person.source==='portfolio')return 'followup'
  const history=data.touches.filter(t=>t.person===row.person&&(!row.id||t.id!==row.id))
  if(history.some(t=>t.date<=row.date))return 'followup'
  return history.length||person.stage==='lead'?'first':'followup'
}

export function firstLogs(touches,day){
  const first=new Map()
  // Logs are newest first. Keep the oldest entry for same-day ties, including
  // legacy logs without a type. Apply channel and date filters only afterwards.
  for(const touch of touches){
    const {person,date}=touch
    if(!person||touch.contactType==='followup'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>day)continue
    if(!Number.isFinite(Date.parse(date))||plusDays(date,0)!==date)continue
    if(!first.has(person)||date<=first.get(person).date)first.set(person,touch)
  }
  return first
}

export function firstContacts(data,day){
  const first=firstLogs(data.touches,day)
  const rows=[]
  for(const person of data.people){
    const touch=first.get(person.id)
    if(!touch||person.source==='portfolio')continue
    const result=outcome(person)
    rows.push({person,date:touch.date,channel:(touch.channel||'').split('|')[0],
      qualified:result==='qualified'||result==='won',won:result==='won'})
  }
  return rows
}

export function conversions(rows,day,days=0,channel='all'){
  const from=days?plusDays(day,1-days):''
  const contacts=rows.filter(r=>r.date>=from&&r.date<=day&&(channel==='all'||r.channel===channel))
  const total=contacts.length
  const leads=contacts.filter(r=>r.qualified).length
  const clients=contacts.filter(r=>r.won).length
  const rate=(n,d)=>d?n/d:null
  return {contacts,total,leads,clients,leadRate:rate(leads,total),closeRate:rate(clients,leads),clientRate:rate(clients,total)}
}
