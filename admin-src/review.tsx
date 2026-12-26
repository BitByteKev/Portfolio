import {useEffect,useMemo,useState} from 'react'
import {Send,SkipForward,Mail,MailX,Phone,Globe2,Check,X,Pencil,Inbox,Keyboard,CalendarClock,Ban} from 'lucide-react'
import {Draft,type Message} from './draft'
import {draftFor,draftFields,followupDraft,languageFor,completeDraft,undeliverable} from './outreach.mjs'
import {queue,ready,followUpDate} from './suggest.mjs'
import {channelLabel,outcome,outreachChannels,markWebsiteSpam} from './conversions.mjs'
import {evidence} from './verification'
import {serviceLabels} from './portfolio'
import {type Data,type Row} from './plan'

type Item={person:Row,kind:string,last?:Row}
export type Tab='ready'|'followup'|'all'
type Props={data:Data,day:string,t:(s:string)=>string,busy:boolean,date:(d:string,p?:string)=>string,
  start:{tab:Tab,id?:string},commit:(next:Data,message:string)=>Promise<boolean>,edit:(r:Row)=>void}
const waits=[2,3,4,7,14,0]
const defaultChannel=(p:Row)=>p.email&&!undeliverable(p)?'Email':p.phone?(p.market==='Tijuana'?'WhatsApp':'Phone'):'Social'
const safeUrl=(s='')=>/^https?:\/\//i.test(s)?s:''
export function Review({data,day,t,busy,date,start,commit,edit}:Props){
 const all=useMemo(()=>queue(data,day) as Item[],[data,day])
 const lists:Record<Tab,Item[]>={ready:all.filter(ready),followup:all.filter(x=>x.kind==='followup'),all}
 const [tab,setTab]=useState<Tab>(start.tab)
 const [current,setCurrent]=useState(start.id||'')
 const [drafts,setDrafts]=useState<Record<string,{saved:string,draft:Message}>>({})
 const [writing,setWriting]=useState(false)
 const [channel,setChannel]=useState<Record<string,string>>({})
 const [wait,setWait]=useState(4)
 const [drop,ask]=useState<''|'close'|'spam'>('')
 const list=lists[tab]
 // A lead opened from another page stays visible even if it belongs to another tab.
 const pinned=current&&!list.some(x=>x.person.id===current)?all.find(x=>x.person.id===current):undefined
 const shown=pinned?[pinned,...list]:list
 const index=Math.max(0,shown.findIndex(x=>x.person.id===current))
 const item=shown[index]
 const key=item?item.person.id+':'+item.kind+':'+(item.last?.id||''):''
 // Anyone already contacted gets a follow-up, not the first introduction again.
 const followup=item?.kind==='followup'||!!item?.last
 const make=(x:Item,lang:string)=>x.kind==='followup'||x.last?followupDraft(x.person,lang,x.last?.date||''):draftFor(x.person)
 // A background refresh creates new row objects. Keep edits until the saved copy changes.
 const saved=item?JSON.stringify(draftFor(item.person)):''
 const draft=item?(drafts[key]?.saved===saved?drafts[key].draft:make(item,item.person.outreachLanguage||languageFor(item.person))):undefined
 const via=item?channel[key]||defaultChannel(item.person):'Email'
 useEffect(()=>{ask('')},[key])
 function go(step:number){
   const next=shown[Math.min(shown.length-1,Math.max(0,index+step))]
   if(next)setCurrent(next.person.id)
 }
 // Pick the neighbour now. The current lead may leave this list after saving.
 const following=()=>(shown[index+1]||shown[index-1])?.person.id||''
 async function sent(){
   if(!item||!draft||busy||writing||!completeDraft(draft))return
   const p=item.person,next=followUpDate(day,wait),then=following()
   const touch:Row={id:crypto.randomUUID(),person:p.id,date:day,contactType:item.kind==='new'?'first':'followup',channel:via,owner:'Kevin',notes:(via==='WhatsApp'?draft.body:draft.subject).slice(0,300),...(next?{next}:{})}
   const person:Row={...p,...(followup?{}:draftFields(draft,p)),stage:p.stage==='lead'?'contact':p.stage,date:next}
   const ok=await commit({...data,touches:[touch,...data.touches],people:data.people.map(r=>r.id===p.id?person:r)},
     t('Logged · |Registrado · ')+p.name+(next?t(' · follow up | · seguimiento ')+date(next):''))
   if(ok)setCurrent(then)
 }
 async function lost(action:'close'|'spam'){
   if(!item||busy)return
   if(drop!==action){ask(action);return}
   const p=item.person,then=following()
   const closed=action==='spam'?markWebsiteSpam(p):{...p,stage:'lost',closedOutcome:outcome(p),date:''}
   const ok=await commit({...data,people:data.people.map(r=>r.id===p.id?closed:r)},
     action==='spam'?t('Marked as spam. Sender blocked.|Marcado como spam. Remitente bloqueado.'):t('Closed · |Cerrado · ')+p.name)
   if(ok)setCurrent(then)
 }
 async function keep(){
   if(!item||!draft||busy||writing||followup||!completeDraft(draft))return
   const p=item.person
   await commit({...data,people:data.people.map(r=>r.id===p.id?{...p,...draftFields(draft,p)}:r)},t('Draft saved|Borrador guardado'))
 }
 useEffect(()=>{
   function keys(e:KeyboardEvent){
     if(document.querySelector('dialog[open]'))return
     const typing=(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')
     if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();sent();return}
     if(typing||e.metaKey||e.ctrlKey||e.altKey)return
     if(e.key==='j'||e.key==='ArrowDown'){e.preventDefault();go(1)}
     if(e.key==='k'||e.key==='ArrowUp'){e.preventDefault();go(-1)}
   }
   window.addEventListener('keydown',keys)
   return ()=>window.removeEventListener('keydown',keys)
 })
 const tag=(x:Item)=>x.kind==='reply'?<span className="tag rose">{t('Website inquiry|Consulta web')}</span>:
   x.kind==='followup'?<span className="tag orange">{x.person.date?t('Due |Para el ')+date(x.person.date):t('Quiet since |Sin respuesta desde ')+date(x.last?.date||'')}</span>:
   x.kind==='new'?<span className={'tag '+(x.person.auditStrength==='strong'?'purple':'green')}>{t(x.person.auditStrength==='strong'?'Redesign candidate|Posible rediseño':x.person.website?'Review on mobile|Revisar en móvil':x.person.source==='coast'||x.person.source==='discovery'?'No site detected|Sin sitio detectado':'New lead|Nuevo prospecto')}</span>:
   <span className="tag gray">{x.person.date?t('Next |Siguiente ')+date(x.person.date):t('Contacted|Contactado')}</span>
 const tabs:[Tab,string][]=[['ready','Ready to send|Listos para enviar'],['followup','Follow-ups|Seguimientos'],['all','All open|Todos abiertos']]
 return <div className="reviewGrid">
  <section className="card pad reviewList">
   <div className="tabs" role="tablist">{tabs.map(([id,label])=><button key={id} role="tab" aria-selected={tab===id} className={tab===id?'selected':''} onClick={()=>{setTab(id);setCurrent(lists[id][0]?.person.id||'')}}>{t(label)} <b>{lists[id].length}</b></button>)}</div>
   <div className="queue">{shown.map((x,i)=><button key={x.person.id} aria-current={i===index} onClick={()=>setCurrent(x.person.id)}>
     <span><b>{x.person.name}</b><small>{[x.person.industry,x.person.market].filter(Boolean).join(' · ')||x.person.email||x.person.phone}</small></span>{tag(x)}
   </button>)}
   {!shown.length&&<div className="empty"><Inbox/>{t(tab==='followup'?'No follow-ups due.|No hay seguimientos pendientes.':'Nothing waiting. Add prospects from Lead generation.|No hay mensajes pendientes. Agrega prospectos desde Prospección.')}</div>}
   </div>
   <small className="keys"><Keyboard size={14}/>{t('J / K to move · ⌘ Enter to mark sent|J / K para moverte · ⌘ Enter para marcar enviado')}</small>
  </section>
  {item&&draft?<section className="card pad reviewItem" key={key}>
   <div className="between reviewHead">
    <div><small>{index+1} / {shown.length}{pinned&&index===0?' · '+t('Selected|Seleccionado'):''}</small><h2>{item.person.name}</h2>
     <small>{[item.person.industry,item.person.market,item.person.contact].filter(Boolean).join(' · ')}</small></div>
    <div className="row">{tag(item)}
     {item.person.source==='portfolio'&&item.person.email&&<button className={'btn mini'+(drop==='spam'?' delete':'')} disabled={busy} onClick={()=>lost('spam')} onBlur={()=>ask('')}><Ban/>{t(drop==='spam'?'Block this sender?|¿Bloquear remitente?':'Mark as spam|Marcar como spam')}</button>}
     <button className="icon" aria-label={t('Edit lead|Editar prospecto')} title={t('Edit lead|Editar prospecto')} onClick={()=>edit(followup?item.person:{...item.person,...draftFields(draft,item.person)})}><Pencil size={16}/></button></div>
   </div>
   <div className="reach">
    {item.person.email&&(undeliverable(item.person)?<span className="bounced"><MailX size={14}/><s>{item.person.email}</s>{t('Undeliverable|No entregable')}</span>:
      <a href={'mailto:'+encodeURIComponent(item.person.email).replace('%40','@')}><Mail size={14}/>{item.person.email}</a>)}
    {item.person.phone&&<a href={'tel:'+item.person.phone.replace(/[^0-9+]/g,'')}><Phone size={14}/>{item.person.phone}</a>}
    {safeUrl(item.person.website)&&<a href={item.person.website} target="_blank" rel="noreferrer"><Globe2 size={14}/>{t('Open website|Abrir sitio')}</a>}
    {!item.person.email&&!item.person.phone&&<small>{t('No email or phone saved. Add one with Edit lead.|Sin correo ni teléfono. Agrégalo en Editar prospecto.')}</small>}
    {undeliverable(item.person)&&!item.person.phone&&<small>{t('Add another email or a phone number with Edit lead.|Agrega otro correo o un teléfono en Editar prospecto.')}</small>}
   </div>
   <section className="why">
    <strong>{t(item.kind==='reply'?'Their request|Su solicitud':followup?'Last contact|Último contacto':'Why they’re on your list|Por qué está en tu lista')}</strong>
    {item.kind==='reply'&&<><small>{t(serviceLabels[item.person.requestType]||'')}{item.person.received&&' · '+new Date(item.person.received).toLocaleDateString(t('en-US|es-MX'),{timeZone:'America/Tijuana',month:'short',day:'numeric'})}</small>{item.person.inquiry&&<p dir="auto">{item.person.inquiry}</p>}</>}
    {followup&&<small>{item.last?[date(item.last.date,'MMM d, yyyy'),t(channelLabel(item.last.channel)),item.last.notes].filter(Boolean).join(' · '):t('No contact logged yet.|Aún no hay contactos registrados.')}{item.person.date&&' · '+t('Follow-up due |Seguimiento para el ')+date(item.person.date)}</small>}
    {item.kind!=='reply'&&!followup&&(item.person.auditSignals?<><ul>{evidence({signals:item.person.auditSignals.split(','),copyrightYear:Number(item.person.copyrightYear)},t).map(s=><li key={s}>{s}</li>)}</ul><small>{t('Check the site on your phone before sending. The message itself doesn’t mention these findings.|Revisa el sitio en tu teléfono antes de enviar. El mensaje no menciona estos hallazgos.')}</small></>:
      <small>{item.person.website?t('Website listed. Open it to confirm before sending.|Tiene sitio. Ábrelo para confirmarlo antes de enviar.'):item.person.checkType==='directory'?t('Website not reviewed yet. Search the business name before sending.|Sitio sin revisar. Busca el nombre del negocio antes de enviar.'):item.person.checkType?t('No website found in the last check.|No se encontró sitio en la última revisión.'):t('Added manually.|Agregado manualmente.')}</small>)}
    {item.person.notes&&<small className="notes">{t(item.person.notes)}</small>}
   </section>
   <Draft row={item.person} draft={draft} t={t} inCRM onChange={d=>setDrafts(prev=>({...prev,[key]:{saved,draft:d}}))}
     channel={via} onPending={setWriting} lastDate={item.last?.date}
     title={followup?'Follow-up draft|Mensaje de seguimiento':undefined}
     generate={followup?(lang:string)=>make(item,lang):undefined}
     note={'Nothing is sent from the panel. Send it yourself, then mark it sent.|El panel no envía nada. Envíalo tú y luego márcalo como enviado.'}
     onContact={c=>setChannel({...channel,[key]:c})}/>
   <div className="sendBar">
    <label>{t('Sent by|Enviado por')}<select value={via} onChange={e=>setChannel({...channel,[key]:e.target.value})}>{outreachChannels.map(([v,l])=><option key={v} value={v}>{t(l)}</option>)}</select></label>
    <label><span><CalendarClock size={14}/>{t('Follow up|Seguimiento')}</span><select value={wait} onChange={e=>setWait(+e.target.value)}>{waits.map(n=><option key={n} value={n}>{n?t('In |En ')+n+t(' days · | días · ')+date(followUpDate(day,n)):t('No follow-up|Sin seguimiento')}</option>)}</select></label>
   </div>
   <div className="sendActions">
    <button className={'btn mini'+(drop==='close'?' delete':'')} disabled={busy} onClick={()=>lost('close')} onBlur={()=>ask('')}><X/>{t(drop==='close'?'Close this lead?|¿Cerrar prospecto?':'Not a fit|No conviene')}</button>
    {!followup&&<button className="btn mini" disabled={busy||writing||!completeDraft(draft)} onClick={keep}>{t('Save draft|Guardar borrador')}</button>}
    <span className="grow"/>
    <button className="btn" disabled={index>=shown.length-1} onClick={()=>go(1)}><SkipForward/>{t('Skip|Omitir')}</button>
    <button className="btn primary" disabled={busy||writing||!completeDraft(draft)} onClick={sent}><Send/>{t(busy?'Saving…|Guardando…':'Mark sent|Marcar enviado')}</button>
   </div>
  </section>:<section className="card pad reviewItem"><div className="empty"><Check/>{t('You’re all caught up here.|Todo al día por aquí.')}</div></section>}
 </div>
}
