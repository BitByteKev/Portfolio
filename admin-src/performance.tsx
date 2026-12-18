import {useMemo,useState} from 'react'
import {ArrowRight,Check,ChevronRight,Target} from 'lucide-react'
import {channelLabel,conversions,dailyTarget,firstContacts,outreachChannels} from './conversions.mjs'
import {ids,stages,type Data,type Row} from './plan'
import './performance.css'

const windows=[[1,'Today|Hoy'],[7,'Last 7 days|Últimos 7 días'],[30,'Last 30 days|Últimos 30 días'],[90,'Last 90 days|Últimos 90 días'],[0,'All time|Todo el historial']] as const
const channels=[['all','All channels|Todos los canales'],...outreachChannels]
const scopeLabel=(channel:string)=>channel==='Email'?'Email only|Solo email':'All channels|Todos los canales'
type Props={
 data:Data,day:string,t:(s:string)=>string,mode:'overview'|'leads'|'outreach',
 report:()=>void,settings:()=>void,edit:(p:Row)=>void
}
type Contact={person:Row,date:string,channel:string,qualified:boolean,won:boolean}

export function Performance({data,day,t,mode,report,settings,edit}:Props){
 const prefs=data.options[0]
 const goal=dailyTarget(prefs.daily)
 const scope=prefs.dailyChannel==='Email'?'Email':'all'
 const [days,setDays]=useState(30)
 const [filter,setFilter]=useState('')
 const [expanded,setExpanded]=useState(false)
 const channel=filter||scope
 const full=mode==='leads'
 const rows:Contact[]=useMemo(()=>firstContacts(data,day),[data,day])
 const today=conversions(rows,day,1,scope).total
 const {contacts,total,leads,clients,leadRate,closeRate,clientRate}=conversions(rows,day,days,channel)
 const done=today>=goal
 const title=t(scope==='Email'?'New email contacts today|Contactos nuevos por email hoy':'New contacts today|Contactos nuevos hoy')
 const metric=(label:string,rate:number|null,n:number,d:number)=><div className="conversionStat">
   <span>{t(label)}</span>
   <div><b>{rate===null?'—':rate.toLocaleString(t('en-US|es-MX'),{style:'percent',maximumFractionDigits:2})}</b>
    <small>{n} {t('of|de')} {d}</small></div>
 </div>
 return <section className={'card pad performance '+mode} aria-label={t('Outreach results|Resultados de prospección')}>
  <div className="dailyGoal">
   <i className="badge green">{done?<Check/>:<Target/>}</i>
   <div className="dailyBody">
    <div><h2>{title}</h2><strong aria-live="polite">{today} / {goal}</strong></div>
    <div className="track" role="progressbar" aria-label={title} aria-valuenow={Math.min(today,goal)} aria-valuemin={0} aria-valuemax={goal}><i style={{width:Math.min(100,100*today/goal)+'%'}}/></div>
   </div>
   <b>{done?t('Goal reached|Meta cumplida'):goal-today+t(' remaining| restantes')}</b>
   {full?<button className="textLink" onClick={settings}>{t('Edit goal|Editar meta')}</button>:
    <button className="textLink" onClick={report}>{t('View conversions|Ver conversiones')} <ArrowRight size={16}/></button>}
  </div>
  {mode!=='outreach'&&<div className="conversionBlock">
   {full?<div className="conversionHeader">
    <h2>{t('Outreach conversions|Conversiones de prospección')}</h2>
    <div>
     <select aria-label={t('First contact date|Fecha del primer contacto')} value={days} onChange={e=>setDays(Number(e.target.value))}>
      {windows.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
     </select>
     <select aria-label={t('First contact channel|Canal del primer contacto')} value={channel} onChange={e=>setFilter(e.target.value)}>
      {channels.map(([value,label])=><option key={value} value={value}>{t(value==='Email'?scopeLabel(value):label)}</option>)}
     </select>
    </div>
   </div>:<small>{t('First contacts in the last 30 days|Primeros contactos de los últimos 30 días')} · {t(scopeLabel(scope))}</small>}
   <div className="conversionStats">
    {metric('Contact → Lead|Contacto → Calificado',leadRate,leads,total)}
    {metric('Lead → Client|Calificado → Cliente',closeRate,clients,leads)}
    {metric('Contact → Client|Contacto → Cliente',clientRate,clients,total)}
   </div>
   {full&&<>
    <small>{t('Each business counts once, on its first outreach date. Website inquiries are excluded. Mark interested replies as Qualified. Proposal and Client also count as leads.|Cada empresa cuenta una vez, en la fecha del primer contacto. Se excluyen consultas del sitio web. Marca las respuestas con interés como Calificado. Propuesta y Cliente también cuentan como calificados.')}</small>
    {total>0?<details className="conversionList" onToggle={e=>setExpanded(e.currentTarget.open)}>
     <summary>{t('View contacts|Ver contactos')} ({total}){leads>0&&' · '+(total/leads).toLocaleString(t('en-US|es-MX'),{maximumFractionDigits:1})+t(' contacts per lead| contactos por calificado')}</summary>
     {expanded&&<div>{[...contacts].sort((a,b)=>b.date.localeCompare(a.date)).map(({person,date,channel}:Contact)=>
      <button key={person.id} onClick={()=>edit(person)}>
       <span><strong>{t(person.name)}</strong><small>{date} · {t(channelLabel(channel))}</small></span>
       <span>{t(stages[ids.findIndex(id=>id===person.stage)]||person.stage)}</span><ChevronRight size={16}/>
      </button>)}</div>}
    </details>:<small>{t('No first contacts in this selection.|No hay primeros contactos en esta selección.')}</small>}
   </>}
  </div>}
 </section>
}
