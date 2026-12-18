"use client"
import {useState,useEffect,useRef,type ReactNode} from 'react'
import {format,parseISO,addDays,startOfWeek} from 'date-fns'
import {es as spanish,enUS} from 'date-fns/locale'
import {Income} from './income'
import {ThemeChoices,ThemeToggle} from './theme'
import {Brainstorm} from './content'
import {ideaDefaults,hasContent} from './content.mjs'
import {draftFor} from './outreach.mjs'
import {Discovery} from './leads'
import {Review,type Tab as ReviewTab} from './review'
import {NextSteps} from './next'
import {queue,ready} from './suggest.mjs'
import {Sparkles,Calculator,UserRoundSearch,LogOut,LockKeyhole,LayoutDashboard, UsersRound, Kanban, FolderClosed, Wallet, Layers3, CalendarDays, ListChecks, Map, Clapperboard, ScanLine, Settings2, PanelLeft, Search, Bell, Globe2, ChevronDown, Plus, X, Check, ChevronRight, Pencil, CircleDollarSign, RefreshCw, ContactRound, Target, Clock3, Download, MoreHorizontal, Send, ClipboardList, CircleCheck, AlertCircle, FileText, UserRoundPlus, BriefcaseBusiness, Timer, type LucideIcon} from 'lucide-react'
import {serviceLabels} from './portfolio'
import {Chart,money} from './chart'
import {Editor,names,type Edit} from './editor'
import {metrics,ids,stages,training,type Data,type Key,type Row,total,usd} from './plan'

const pages=[
 ['overview','Overview|Resumen',LayoutDashboard],['people','Clients|Clientes',UsersRound],['leads','Sales pipeline|Ventas',Kanban],['prospects','Lead generation|Prospección',UserRoundSearch],['outreach','Outreach|Mensajes',Send],['projects','Projects|Proyectos',FolderClosed],['payments','Finances|Finanzas',Wallet],['income','Income calculator|Calculadora',Calculator],['services','Services|Servicios',Layers3],
 ['tasks','Tasks|Tareas',ListChecks],['hours','Weekly schedule|Agenda semanal',CalendarDays],['ideas','Content|Contenido',Clapperboard],['goals','Roadmap|Plan anual',Map],['jobs','AI Estimator|Estimador IA',ScanLine],
] as const
type Page=typeof pages[number][0]
type WindowName='brainstorm'|'search'|'inbox'|'quick'|'month'|'options'|'mix'|''
const titles:Partial<Record<Page,string>>={
  people:'Client directory|Directorio de clientes',leads:'Sales pipeline|Seguimiento de ventas',payments:'Finances|Finanzas',services:'Service catalog|Catálogo de servicios',goals:'2027 roadmap|Plan de 2027',outreach:'Outreach queue|Mensajes por enviar',ideas:'Content planner|Plan de contenido',jobs:'AI Estimator|Estimador con IA'
}
const quick:[Key,string,LucideIcon,string?][]=[
 ['people','Lead|Prospecto',UserRoundPlus],['people','Client|Cliente',UsersRound,'won'],['payments','Payment|Pago',CircleDollarSign],['tasks','Task|Tarea',ListChecks],['projects','Project|Proyecto',BriefcaseBusiness],['touches','Outreach|Contacto de ventas',Send],['hours','Time entry|Registro de tiempo',Timer],['ideas','Content idea|Idea de contenido',Clapperboard],['jobs','Estimate|Presupuesto',ScanLine]
]
const colors=['green','purple','blue','orange','rose','cyan']
const pct=(n:number,d:number)=>d?Math.max(0,Math.min(n/d*100,100)):0
const sortByDate=(a:Row,b:Row)=>(b.date||'').localeCompare(a.date||'')
const onlyInitials=(s:string)=>s.split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase()
function Tag({children,color='gray'}:{color?:string,children:ReactNode}){return <span className={'tag '+color}>{children}</span>}
function Dialog({close,children}:{close:()=>void,children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onMouseDown={e=>{if(e.target===ref.current)close()}}><div className="modal"><button aria-label="Close" className="icon x" onClick={close}><X/></button>{children}</div></dialog>
}
export default function Dashboard({start,day,hour,revision,capacity,signOut,changePassword}:{signOut:()=>void,changePassword:()=>void,start:Data,day:string,hour:number,revision:number,capacity:boolean}){
 const [data,setData]=useState(start)
 const [full,setFull]=useState(capacity)
 const version=useRef(revision)
 const [busy,setBusy]=useState(false)
 const [status,setStatus]=useState('')
 const [es,setEs]=useState(false)
 const [page,setPage]=useState<Page>('overview')
 const [overlay,open]=useState<WindowName>('')
 const [editing,edit]=useState<Edit|null>(null)
 const [query,search]=useState('')
 const [filter,setFilter]=useState('')
 const [tab,setTab]=useState('all')
 const [fold,setFold]=useState(false)
 const [mobile,drawer]=useState(false)
 const [period,select]=useState(day<'2027'?'2027-01':day.slice(0,7))
 const [mix,changeMix]=useState([5,6,3,1])
 const [week,setWeek]=useState(0)
 const [conflict,setConflict]=useState(false)
 const [reviewStart,setReviewStart]=useState<{tab:ReviewTab,id?:string}>({tab:'ready'})
 const [preset,setPreset]=useState('')
 const [error,setError]=useState('')
 const notice=useRef<ReturnType<typeof setTimeout>|null>(null)
 const t=(str:string='')=>{const [en,spa]=str.split('|');return es&&spa?spa:en}
 const locale=es?spanish:enUS
 const date=(d:string,pattern='MMM d')=>d?format(parseISO(d),pattern,{locale}):'—'
 const periodLabel=(id=period)=>date(id+'-01','MMMM yyyy')
 const monday=addDays(startOfWeek(parseISO(day),{weekStartsOn:1}),week*7)
 const weekDay=(i:number)=>format(addDays(monday,i),'yyyy-MM-dd')
 const current=metrics(data,period,weekDay(0),weekDay(6))
 const {revenue,balance,due,plans,mrr,clients,leads,touched,target}=current
 const prefs=data.options[0]
 const launch=data.tasks.filter(r=>r.group==='launch')
 const completed=launch.filter(r=>r.done).length
 const ordered=[...launch].sort((a,b)=>Number(!!a.done)-Number(!!b.done))
 const selected=pages.find(([i])=>i===page)!
 const company=(id:string)=>t(data.people.find(p=>p.id===id)?.name||'')
 const service=(id:string)=>data.services.find(s=>s.id===id)?.name||''
 const weekly=data.hours.filter(r=>r.date>=weekDay(0)&&r.date<=weekDay(6))
 const website=data.people.filter(p=>p.source==='portfolio')
 const followups=data.people.filter(r=>r.date&&r.date<=day&&r.stage!=='lost')
 const urgent=data.tasks.filter(r=>!r.done&&r.date&&r.date<=day)
 const alerts:[Key,Row][]=[...due.map(r=>['payments',r] as [Key,Row]),...followups.map(r=>['people',r] as [Key,Row]),...urgent.map(r=>['tasks',r] as [Key,Row])]
 const [seen,setSeen]=useState('')
 const signature=alerts.map(([,r])=>r.id+r.date+r.amount).join()
 const isModal=!!(overlay||editing)
 useEffect(()=>{
   setEs(localStorage.getItem('kc-lang')==='es')
   const savedPeriod=sessionStorage.getItem('kc-reporting-month')
   if(savedPeriod && /^\d{4}-(0[1-9]|1[0-2])$/.test(savedPeriod)) select(savedPeriod)
   setSeen(localStorage.getItem('kc-seen')||'')
   const onHash=()=>{const found=pages.find(([id])=>id===location.hash.slice(1));setPage(found?.[0]||'overview');setFilter('');setTab('all');setWeek(0);window.scrollTo(0,0)}
   onHash()
   window.addEventListener('hashchange',onHash)
   return ()=>window.removeEventListener('hashchange',onHash)
 },[])
 useEffect(()=>{document.documentElement.lang=es?'es':'en'},[es])
 useEffect(()=>{
  function hotkey(e:KeyboardEvent){
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!isModal){search('');open('search')}}
   if(e.key==='Escape')drawer(false)
  }
  window.addEventListener('keydown',hotkey)
  return ()=>window.removeEventListener('keydown',hotkey)
 },[isModal])
 // Check for incoming requests while the owner is working, never replace a form in progress.
 useEffect(()=>{
   if(isModal||busy||conflict)return
   let active=true,fetching=false
   async function refresh(){
     if(!active||fetching||document.hidden)return
     fetching=true
     try{
       const res=await fetch('/api/records',{cache:'no-store'})
       if(res.status===401){window.dispatchEvent(new Event('kc-expired'));return}
       if(!res.ok)return
       const snap=await res.json() as {version:number,data:Data,full?:boolean}
       if(!active)return
       setFull(!!snap.full)
       if(snap.version>version.current){
         version.current=snap.version
         setData(snap.data)
       }
     }catch{/* Temporary offline state. Retry on focus or next interval. */}
     finally{fetching=false}
   }
   const id=window.setInterval(refresh,60000)
   window.addEventListener('focus',refresh)
   return ()=>{active=false;window.clearInterval(id);window.removeEventListener('focus',refresh)}
 },[isModal,busy,conflict])
 const close=()=>{if(!busy){edit(null);open('');setError('')}}
 const go=(p:Page,start=''):void=>{close();drawer(false);setTab('all');setFilter('');setWeek(0);setPreset(start);setPage(p);location.hash=p;window.scrollTo(0,0)}
 const openReview=(tab:ReviewTab,id?:string)=>{setReviewStart({tab,id});go('outreach')}
 const act=(target:string,person?:string)=>target.startsWith('review:')?openReview(target.slice(7) as ReviewTab,person):go('prospects',target.slice(10))
 const waiting=queue(data,day).filter(x=>ready(x)||x.kind==='followup').length
 const notify=(message:string)=>{setStatus(message);if(notice.current)clearTimeout(notice.current);notice.current=setTimeout(()=>setStatus(''),2400)}
 const setMonth=(id:string)=>{select(id);open('');sessionStorage.setItem('kc-reporting-month',id)}
 const show=(key:Key,row:Row={})=>{
  const defaults:Partial<Record<Key,Row>>={
   tasks:{category:'Strategy|Estrategia',owner:'Kevin',group:'regular'},
   people:{stage:'lead'},
   touches:{date:day,owner:'Kevin',channel:'Email'},
   payments:{currency:'USD',kind:'project',status:'paid',date:day},
   projects:{currency:'USD',owner:'Kevin',stage:'Planned|Planeado'},
   ideas:ideaDefaults,
   jobs:{stage:'Review|Revisión',date:day},
   hours:{date:day,name:data.schedule[(parseISO(day).getDay()+6)%7].name}
  }
  open('');drawer(false);setError('');edit({key,row:{...(row.id?{}:defaults[key]),...row,...(key==='projects'&&!row.currency?{currency:'USD'}:{})}})
 }
 // One revision-checked write for every change, including multi-record updates.
 async function write(next:Data,message:string){
  if(busy)return false
  setBusy(true);setError('')
  try{
   const res=await fetch('/api/records',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:version.current,data:next})})
   if(res.status===401){window.dispatchEvent(new Event('kc-expired'));return false}
   if(res.status===409){setConflict(true);return false}
   if(!res.ok)throw Error(String(res.status))
   const saved=await res.json() as {version:number}
   version.current=saved.version;setData(next)
   notify(message)
   return true
  }catch(e){setError(t(String(e).includes('413')?'Storage limit reached. Export your data in Settings.|Almacenamiento lleno. Exporta tus datos en Configuración.':'Could not save. Check your connection and try again.|No se pudo guardar. Revisa la conexión e intenta de nuevo.'));return false}
  finally{setBusy(false)}
 }
 async function save(key:Key,item:Row,remove=false,batch?:Row[]){
  if(busy)return
  const r:Row={...item,id:item.id||crypto.randomUUID()}
  const list=batch?[...batch,...data.people]:item.id&&data[key].some(x=>x.id===item.id)?data[key].flatMap(a=>a.id!==item.id?[a]:remove?[]:[r]):[r,...data[key]]
  const next={...data,[key]:list}
  if(key==='payments'&&r.id==='balance'){
    next.tasks=data.tasks.map(a=>a.id==='start1'?{...a,done:!remove&&r.status==='paid'?'yes':''}:a)
  }
  if(key==='touches'&&!remove){
   next.people=data.people.map(p=>p.id!==item.person?p:{...p,stage:p.stage==='lead'?'contact':p.stage,date:item.next||((p.date||'')<=item.date?'':p.date)})
  }
  if(!await write(next,batch?batch.length+t(' added to pipeline| agregados a ventas'):t(remove?'Record deleted|Registro eliminado':'Changes saved|Cambios guardados')))return
  edit(null);open('')
  if(key==='payments'&&item.status==='paid'&&!remove)setMonth(item.date.slice(0,7))
  if(!item.id){setFilter('');setTab('all')}
 }
 async function addIdeas(rows:Row[]){
  if(busy||!rows.length)return
  const ideas=rows.map(row=>({...row,id:crypto.randomUUID()}))
  if(await write({...data,ideas:[...ideas,...data.ideas]},t('Added to content planner|Agregado al plan de contenido'))){
    open('');setFilter('');setTab('all')
  }
 }
 function toggleTask(r:Row){
   if(r.id==='start1'&&!r.done&&due.some(a=>a.id==='balance')){
    show('payments',{...due.find(a=>a.id==='balance')!,status:'paid',date:day});return
   }
   save('tasks',{...r,done:r.done?'':'yes'})
 }
 const nav=(a:number,b:number)=><>{pages.slice(a,b).map(([id,label,Icon])=><a key={id} className={'nav '+(page===id?'active':'')} title={t(label)} href={'#'+id} onClick={e=>{e.preventDefault();go(id)}}><Icon/><span>{t(label)}</span>{id==='tasks'&&data.tasks.some(i=>!i.done)&&<small>{data.tasks.filter(i=>!i.done).length}</small>}{id==='outreach'&&waiting>0&&<small>{waiting}</small>}</a>)}</>
 const monthButton=<button className="btn month" onClick={()=>open('month')}><CalendarDays/><span>{periodLabel()}</span><ChevronDown size={14}/></button>
 const add=(key:Key,row:Row={},label?:string)=><button className="btn primary" onClick={()=>show(key,row)}><Plus/>{label?t(label):t('Add |Agregar ')+t(names[key]).toLowerCase()}</button>
 const link=(p:Page,label='View all|Ver todo')=><button className="textLink" onClick={()=>go(p)}>{t(label)}</button>
 function card(icon:LucideIcon,label:string,value:string,note:ReactNode,color:string,onClick:()=>void){
  const Icon=icon
  return <button className="stat card" onClick={onClick}><span className="statTitle"><i className={'badge '+color}><Icon/></i>{t(label)}</span><strong>{value}</strong><div className="statBottom">{note}</div></button>
 }
 function stats(finance=false){
  return <div className="stats">
    {card(CircleDollarSign,'Monthly revenue|Ingresos del mes',money(revenue),target?<>{t('of |de ')}<b>{money(target)}</b> {t('target|de meta')}</>:t('Collected · USD|Cobrado · USD'),'green',()=>finance?open('month'):go('payments'))}
    {card(RefreshCw,'Recurring revenue|Ingreso recurrente',money(mrr),<> {plans.length} {t(plans.length===1?'active plan|plan activo':'active plans|planes activos')}</>,'purple',()=>go('people'))}
    {card(UsersRound,'Active clients|Clientes activos',String(clients.length),<>{leads.length} {t('open leads|prospectos abiertos')}</>,'blue',()=>go('people'))}
    {card(Wallet,'Outstanding|Por cobrar',money(balance),due.length===1?<span className="debt">{company(due[0].person)||t(due[0].name)}</span>:<>{due.length} {t('pending payments|pagos pendientes')}</>,'orange',()=>due.length===1?show('payments',due[0]):go('payments'))}
  </div>
 }
 const progress=(n:number,d:number)=><div className="track"><i style={{width:pct(n,d)+'%'}}/></div>
 const taskRow=(r:Row,small=false)=><div key={r.id} className={'taskRow '+(r.done?'done':'')}>
    <button className="checkbox" role="checkbox" disabled={busy} aria-label={t(r.name)} aria-checked={!!r.done} onClick={()=>toggleTask(r)}>{r.done&&<Check/>}</button>
    <button className="taskText" onClick={()=>show('tasks',r)}><span>{t(r.name)}</span>{!small&&<small>{[t(r.owner),r.date&&date(r.date,'MMM d, yyyy'),t(r.group==='launch'?'First 30 days|Primeros 30 días':'Ongoing|En curso')].filter(Boolean).join(' · ')}</small>}</button>
    <Tag color={['purple','green','blue','orange','rose','cyan'][categoriesIndex(r.category)]}>{t(r.category)}</Tag>
 </div>
 function categoriesIndex(s:string){return ['Strategy','Finance','Clients','Marketing','Sales','Estimator'].indexOf(s?.split('|')[0])}
 const firstTasks=<section className="card launch">
  <div className="between"><h2>{t('First 30 days|Primeros 30 días')}</h2>{link('tasks')}</div>
  <div className="taskProgress">{progress(completed,launch.length)}<b>{completed}/{launch.length}</b></div>
  <div className="taskList">{ordered.slice(0,5).map(r=>taskRow(r,true))}{!ordered.length&&add('tasks',{group:'launch'})}</div>
 </section>
 const weeklyList=(mini=false)=><div className="schedule">{data.schedule.map((r,i)=><button key={i} onClick={()=>show('schedule',r)} className={day===weekDay(i)?'today':''}>
   <b>{date(weekDay(i),mini?'EEE':'EEEE')}</b><span>{t(r.name)}</span><strong>{+r.amount?r.amount+'h':'—'}</strong>
 </button>)}</div>
 const header=(desc:string,buttons?:ReactNode)=><div className="heading"><div><h1>{t(titles[page]||selected[1])}</h1><p>{t(desc)}</p></div><div className="row">{buttons}</div></div>
 const matches=(r:Row,q=filter)=>[t(r.name),company(r.person),t(r.notes),r.brief,r.platform,r.scriptEN,r.scriptES,r.captionEN,r.captionES,r.contact,r.industry,r.address,r.website,r.inquiry,t(serviceLabels[r.requestType]),r.email,r.market,r.phone,t(r.channel),t(r.category),t(r.owner),t(r.stage),r.date].filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase())
 const tabs=(options:string[][],searchable=true)=><div className="toolbar"><div className="tabs">{options.map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={tab===id?'selected':''}>{t(label)}</button>)}</div>
 {searchable&&<label className="filter"><Search/><input placeholder={t('Filter records…|Filtrar registros…')} value={filter} onChange={e=>setFilter(e.target.value)}/></label>}</div>
 const empty=(message='No matching records.|No hay registros.')=><div className="empty"><ClipboardList/>{t(message)}</div>
 function personTable(list:Row[],mini=false,isClient=false){
  return <div className="gridTable">
   <div className="tr th"><span>{t('Business|Empresa')}</span><span>{t('Market|Mercado')}</span><span>{t(isClient?'Plan':'Stage|Etapa')}</span><span>{t(isClient?'Monthly|Mensual':'Follow-up|Seguimiento')}</span><span/></div>
   {list.map((r,i)=><div key={r.id} className="tr">
    <button onClick={()=>show('people',r)} className="biz"><i className={'avatar '+colors[i%6]}>{onlyInitials(t(r.name))}</i><span>{t(r.name)}{r.source==='portfolio'?<small className="portfolioLabel">{t('Website|Sitio web')} · {mini?date(new Date(r.received).toLocaleDateString('sv-SE',{timeZone:'America/Tijuana'})):t(serviceLabels[r.requestType])}</small>:!mini&&<small>{r.contact||r.industry||r.email||r.phone||''}</small>}</span></button>
    <span>{t(r.market)||'—'}</span>
    <span>{isClient?(service(r.plan)||'—'):<Tag color={['blue','purple','orange','cyan','green','gray'][ids.findIndex(k=>r.stage===k)]}>{t(stages[ids.findIndex(k=>k===r.stage)])}</Tag>}</span>
    <span>{isClient?(r.plan?money(usd(r)):'—'):date(r.date)}</span>
    {mini?<button aria-label={t('Edit|Editar')} className="icon" onClick={()=>show('people',r)}><MoreHorizontal/></button>:isClient?<button className="textLink" onClick={()=>show('payments',{person:r.id,kind:r.plan?'plan':'project',name:company(r.id)+(r.plan?' · '+service(r.plan):''),...(r.plan?{currency:r.currency,amount:r.amount,equivalent:r.equivalent||''}:{})})}>{t('Log payment|Registrar pago')}</button>:<div className="leadLinks">{!['won','lost'].includes(r.stage)&&<button className="textLink" onClick={()=>openReview('all',r.id)}>{t('Review draft|Revisar mensaje')} · {draftFor(r).language}</button>}<button className="textLink" onClick={()=>show('touches',{person:r.id})}>{t('Log contact|Registrar contacto')}</button></div>}
   </div>)}
   {!list.length&&empty()}
  </div>
 }
 const steps=<NextSteps data={data} day={day} weekStart={weekDay(0)} weekEnd={weekDay(6)} t={t} act={act}/>
 const overview=<>
   <section className="hero">
     <div className="todayDate">{date(day,es?"EEEE d 'de' MMMM, yyyy":"EEEE, MMMM d, yyyy")}</div>
     <h1>{t(hour<12?'Good morning|Buenos días':hour<18?'Good afternoon|Buenas tardes':'Good evening|Buenas noches')}, {prefs.name}</h1>
     <div className="row"><button className="btn primary" onClick={()=>open('quick')}><Plus/>{t('Quick add|Agregar')}</button>{monthButton}</div>
   </section>
   {stats()}
   {steps}
   <div className="two"><Chart es={es} data={data} period={period} select={setMonth}/>{firstTasks}</div>
   <div className="two"><section className="card pad">
     <div className="between"><h2>{t('Sales pipeline|Ventas')}</h2>{link('leads')}</div>
     <div className="micro">{t('Weekly outreach|Contactos semanales')} <b>{touched} / {prefs.weekly}</b>{progress(touched,+prefs.weekly)}</div>
     {personTable(leads.slice(0,5),true)}
   </section><section className="card pad"><div className="between"><h2>{t('Weekly schedule|Agenda semanal')}</h2>{link('hours')}</div>
    <div className="micro">{t('Hours logged|Horas registradas')} <b>{total(weekly)} / {total(data.schedule)} h</b>{progress(total(weekly),total(data.schedule))}</div>{weeklyList(true)}
   </section></div>
 </>
 function records(key:Key,rows:Row[],desc:(r:Row)=>ReactNode,detail:(r:Row)=>ReactNode,lead?:(r:Row)=>ReactNode){
  if(!rows.length)return empty()
  return <div className="records">{rows.map((r,i)=><div key={r.id} className="record">
    <button className="recordInfo" onClick={()=>show(key,r)}>
     {lead?lead(r):<i className={'badge '+colors[i%6]}>{key==='payments'?<Wallet/>:key==='ideas'?<Clapperboard/>:key==='projects'?<FolderClosed/>:key==='hours'?<Clock3/>:key==='jobs'?<ScanLine/>:<ContactRound/>}</i>}
     <span><strong>{t(r.name)||company(r.person)}</strong><small>{desc(r)}</small></span>
    </button>
    <div className="details">{detail(r)}</div>
    <button className="icon" aria-label={t('Edit|Editar')} onClick={()=>show(key,r)}><Pencil size={16}/></button>
   </div>)}</div>
 }
 const join=(...s:string[])=>s.filter(Boolean).map(a=>t(a)).join(' · ')
 const all=['all','All|Todos']
 const panel=(title:string,children:ReactNode,action?:ReactNode)=><section className="card pad"><div className="between"><h2>{t(title)}</h2>{action}</div>{children}</section>
 const miniStat=(label:string,n:string,detail?:string)=><section className="card pad thin"><span>{t(label)}</span><b>{n}</b>{detail&&<small>{t(detail)}</small>}</section>
 function content(){
  switch(page){
   case 'overview':return overview
   case 'prospects':return <>
    {header('Find local businesses that need a first website or a major update.|Encuentra negocios locales que necesitan su primer sitio o una renovación.',<button className="btn" onClick={()=>go('leads')}><UsersRound/>{t('Sales pipeline|Ventas')}</button>)}
    <Discovery t={t} busy={busy} people={data.people} preset={preset} edit={r=>show('people',r)} add={rows=>{if(rows.length)save('people',rows[0],false,rows)}}/>
   </>
   case 'outreach':return <>
    {header('Work through drafts and follow-ups one at a time. Send each message yourself, then mark it sent to log the contact and schedule the next follow-up.|Revisa borradores y seguimientos uno por uno. Envía cada mensaje tú mismo y márcalo como enviado para registrar el contacto y programar el siguiente seguimiento.',<button className="btn" onClick={()=>go('prospects','best')}><UserRoundSearch/>{t('Find prospects|Buscar prospectos')}</button>)}
    <Review data={data} day={day} t={t} busy={busy} date={date} start={reviewStart} commit={write} edit={r=>show('people',r)}/>
   </>
   case 'income':return <>
    {header('Plan monthly income in USD using actual payments or a custom sales mix.|Calcula tus ingresos en USD con los pagos recibidos o las ventas proyectadas.',monthButton)}
    <Income key={period} data={data} t={t} month={periodLabel()} paid={revenue} period={period} save={r=>save('budgets',r)} busy={busy}/>
   </>
   case 'people':return <>
    {header("Manage client details, support commitments and recurring plans.|Gestiona los datos, los compromisos de soporte y los planes mensuales.",add('people',{stage:'won'},'Add client|Agregar cliente'))}
    <div className="three">{miniStat('Active clients|Clientes activos',String(clients.length))}{miniStat('Active plans|Planes activos',String(plans.length),periodLabel())}{miniStat('Monthly recurring · USD|Recurrente mensual · USD',money(mrr),periodLabel())}</div>
    <section className="card pad">
     {tabs([all,['plan','With a plan|Con plan'],['without','Without a plan|Sin plan']])}
     {personTable(clients.filter(r=>matches(r)&&(tab==='all'||(tab==='plan'?!!r.plan:!r.plan))),false,true)}
    </section>
    {panel('Monthly plans|Planes mensuales',<div className="rateList">{data.services.slice(3).map(s=><button key={s.id} onClick={()=>show('services',s)}><b>{s.name}</b><span>{plans.filter(r=>r.plan===s.id).length} {t("active|activos")}</span><b>{money(total(plans.filter(r=>r.plan===s.id)))}</b></button>)}</div>,link('services','Edit plans|Editar planes'))}
    </>
   case 'leads':return <>
    {header('Track outreach in San Diego and Tijuana.|Registra tus contactos en San Diego y Tijuana.',<><button className="btn" onClick={()=>openReview('ready')}><Send/>{t('Outreach queue|Mensajes por enviar')}{waiting>0&&' ('+waiting+')'}</button><button className="btn" onClick={()=>show('touches')}><ClipboardList/>{t("Log contact|Registrar contacto")}</button>{add('people',{},'Add lead|Agregar prospecto')}</>)}
    <button className="textLink calcLink" onClick={()=>go('prospects')}><UserRoundSearch/>{t('Find local prospects|Buscar prospectos locales')}</button>
    <div className="three">
    {miniStat('Open leads|Prospectos abiertos',leads.length+' / '+prefs.prospects,'Prospecting goal|Meta de prospección')}
    {miniStat('Contacted this week|Contactados esta semana',touched+' / '+prefs.weekly,date(weekDay(0))+' – '+date(weekDay(6)))}
    {miniStat('Follow-ups due|Seguimientos pendientes',String(followups.length))}
    </div>
    {steps}
    <section className="card pad">
    {tabs([['all','Open|Abiertos'],['coast','Lead generation|Prospección'],['website',t('Website|Sitio web')+' ('+website.length+')'],['due','Due|Pendientes'],['contact','Contacted|Contactados'],['qualified','Qualified|Calificados'],['proposal','Proposals|Propuestas'],['lost','Closed|Cerrados'],['history','Activity|Actividad']])}
    {tab==='history'?records('touches',data.touches.filter(r=>matches(r)).sort(sortByDate),r=>join(r.channel,r.owner,r.notes),r=>date(r.date,'MMM d, yyyy')):personTable((tab==='coast'?data.people.filter(p=>p.source==='coast'||p.source==='discovery'):tab==='website'?website:tab==='due'?followups:tab==='all'?leads:data.people.filter(r=>r.stage===tab)).filter(r=>matches(r)))}
    </section>
   </>
   case 'payments':{
    const list=data.payments.filter(r=>matches(r)&&(tab==='all'||r.status===tab||(tab==='month'&&r.status==='paid'&&r.date?.startsWith(period)))).sort(sortByDate)
    return <>
    {header('Gross revenue in USD, before expenses and taxes.|Ingresos brutos en USD antes de gastos e impuestos.',<>{monthButton}{add('payments')}</>)}
    {stats(true)}
    <button className="textLink calcLink" onClick={()=>go('income')}><Calculator/>{t('Calculate take-home income|Calcular ingreso neto')}</button>
    <section className="card pad">{tabs([all,['month',periodLabel()],['due','Outstanding|Por cobrar'],['paid','Collected|Cobrado']])}
    {records('payments',list,r=>join(company(r.person),r.kind==='plan'?'Monthly plan|Plan mensual':r.kind==='project'?'Project|Proyecto':'Other|Otro',r.date?date(r.date,'MMM d, yyyy'):''),r=><>
      <b>{money(+r.amount)} {r.currency}{r.currency==='MXN'&&<small>{money(usd(r))} USD</small>}</b>
      {r.status==='due'?<button className="btn mini" onClick={()=>show('payments',{...r,status:'paid',date:day})}><Check/>{t('Mark paid|Marcar pagado')}</button>:<Tag color="green">{t('Collected|Cobrado')}</Tag>}
    </>)}</section>
    <div className="two"><Chart es={es} data={data} period={period} select={setMonth}/>
     {panel('Monthly goal|Meta mensual',<div className="goalBody"><Target size={36}/><strong>{money(+prefs.goal)}</strong><p>{t('Gross revenue|Ingreso bruto')} · {periodLabel()}</p>{progress(revenue,+prefs.goal)}<small>{money(Math.max(0,+prefs.goal-revenue))} {t('remaining|restante')}</small>
      <small>{t('Recurring|Recurrente')} · {money(mrr)} / {money(+prefs.goal)}</small>{progress(mrr,+prefs.goal)}
      <button className="btn" onClick={()=>open('mix')}>{t('Model a sales mix|Simular ventas')}</button></div>)}
    </div></>
   }
   case 'tasks':{
    const rows=data.tasks.filter(r=>matches(r)&&(tab==='all'||(tab==='done'?!!r.done:tab==='open'?!r.done:r.group===tab)))
    return <>{header('Choose an owner, add deadlines and check off completed work.|Asigna responsables, fechas y marca tareas terminadas.',add('tasks'))}
    {panel('First 30 days|Primeros 30 días',<div className="taskProgress">{progress(completed,launch.length)}<b>{completed}/{launch.length}</b></div>,<button className="textLink" onClick={()=>show('tasks',{group:'launch'})}>{t('Add to list|Agregar a la lista')}</button>)}
    <section className="card pad">{tabs([all,['launch','First 30 days|Primeros 30 días'],['regular','Ongoing|En curso'],['open','Open|Pendientes'],['done','Completed|Terminadas']])}
      {rows.length?rows.map(r=>taskRow(r)):empty()}
    </section>
    {panel('Responsibilities|Responsabilidades',<div className="roles"><p><b>{prefs.name}</b>{t("Websites, apps, AI automation, consultations and demos.|Sitios web, apps, automatización con IA, consultas y demos.")}</p><p><b>{t(prefs.partner)}</b>{t("Client relationships, networking, outreach, briefs and Spanish marketing.|Relación con clientes, contactos, ventas, requisitos y marketing en español.")}</p></div>,<button className="textLink" onClick={()=>show('options',prefs)}>{t('Edit names|Editar nombres')}</button>)}
    </>
   }
   case 'hours':return <>
    {header("Plan around your hauling work and protect Friday for rest.|Organiza tus horas de trabajo y reserva el viernes para descansar.",add('hours'))}
    <div className="two">
    {panel('Weekly schedule|Agenda semanal',weeklyList())}
    {panel('Time logged|Tiempo registrado',<div className="goalBody">
      <strong>{total(weekly)} / {total(data.schedule)} h</strong>{progress(total(weekly),total(data.schedule))}
      <p>{date(weekDay(0))} – {date(weekDay(6),'MMM d, yyyy')}</p>
      <div className="row"><button className="btn" onClick={()=>setWeek(week-1)}>{t('Previous|Anterior')}</button><button className="btn" disabled={week===0} onClick={()=>setWeek(week+1)}>{t('Next|Siguiente')}</button></div>
    </div>)}</div>
    {panel('Time entries|Horas registradas',records('hours',[...weekly].sort(sortByDate),r=>date(r.date,'EEEE, MMM d'),r=><b>{r.amount} h</b>))}
   </>
   case 'projects':case 'ideas':{
    const projects=page==='projects'
    const options=projects?['Planned|Planeado','In progress|En curso','In review|En revisión','Delivered|Entregado','On hold|En pausa']:['Idea','Scripting|Guion','Recorded|Grabado','Scheduled|Programado','Published|Publicado']
    const list=data[page].filter(r=>matches(r)&&(tab==='all'||tab===r.stage))
    return <>{header(projects?'Set scope, track delivery and record payments separately.|Define el alcance, revisa las entregas y registra los pagos por separado.':'Turn client work into short videos in English and Spanish.|Convierte tu trabajo en videos cortos en inglés y español.',<>
        {!projects&&<button className="btn aiWrite" onClick={()=>open('brainstorm')}><Sparkles/>{t('Brainstorm with AI|Generar ideas con IA')}</button>}
        {add(page)}
      </>)}
      <section className="card pad">{tabs([all,...options.map(k=>[k,k])])}
      {records(page,list,r=>join(projects?company(r.person):r.language,projects?service(r.service):r.platform,r.owner,r.date&&date(r.date,'MMM d, yyyy')),r=><>
        {!projects&&<button className="textLink contentLink" onClick={()=>show('ideas',r)}>
          {hasContent(r)?<FileText size={14}/>:<Sparkles size={14}/>}{t(hasContent(r)?'View draft|Ver borrador':'Write with AI|Escribir con IA')}</button>}
        {projects&&r.amount&&<b>{money(+r.amount)} {r.currency}</b>}
        <Tag color={colors[options.indexOf(r.stage)+1]}>{t(r.stage)}</Tag>
        {projects&&r.amount&&<button className="textLink" onClick={()=>show('payments',{name:r.name,person:r.person||'',amount:r.amount,currency:r.currency,status:'due',date:r.date||''})}>{t('Add balance|Agregar saldo')}</button>}
      </>)}</section>
     {projects&&panel('Current product focus|Producto prioritario',<p>{t("Validate photo estimates at San Diego Hauling & Demo. Collect job costs before expanding to another hauling company.|Valida presupuestos por foto en San Diego Hauling & Demo. Registra costos antes de probar con otra empresa.")}</p>,link('jobs','AI Estimator|Estimador IA'))}
    </>
   }
   case 'services':return <>
    {header('Websites, apps and AI automation for small businesses in San Diego and Tijuana.|Sitios web, apps y automatización con IA para pequeñas empresas en San Diego y Tijuana.',<button className="btn primary" onClick={()=>open('mix')}>{t('Model a sales mix|Simular ventas')}</button>)}
    {['project','plan'].map(kind=><div key={kind}><h2 className="sub">{t(kind==='project'?'Service packages|Paquetes de servicios':'Monthly plans|Planes mensuales')}</h2><div className="three">
     {data.services.filter(r=>r.kind===kind).map((r,i)=><button key={r.id} onClick={()=>show('services',r)} className="card pad service">
      <div className="between"><i className={'badge '+colors[i]}>{i===0?<Globe2/>:i===1?<Layers3/>:<ScanLine/>}</i><Pencil size={16}/></div>
      <h2>{r.name}</h2><strong>{money(+r.usd)}{r.plus==='yes'?'+':''} USD</strong><b>{money(+r.mxn)}{r.plus==='yes'?'+':''} MXN</b>
      <p>{t(r.notes)}</p>{kind==='plan'&&<small>{r.limit?r.limit+' h / '+t('month|mes'):t('Set support limit|Definir límite de soporte')}</small>}
     </button>)}
    </div></div>)}
    <p>{t('Define scope in each proposal. Bill extra work and major third-party costs separately. Honor existing support agreements.|Define el alcance por propuesta. Cobra aparte los cambios y costos importantes de terceros. Respeta los acuerdos existentes.')}</p>
   </>
   case 'goals':return <>
    {header("Your plan for reaching "+money(+prefs.goal)+" per month.|Tu plan para alcanzar "+money(+prefs.goal)+" al mes.",<button className="btn primary" onClick={()=>open('mix')}>{t("Model a sales mix|Simular ventas")}</button>)}
    <section className="card pad roadmap">
     {data.goals.map(r=><div className="record" key={r.id}>
      <button className={'checkbox '+(r.done?'checked':'')} onClick={()=>save('goals',{...r,done:r.done?'':'yes'})} role="checkbox" aria-checked={!!r.done} aria-label={periodLabel(r.id)}>{!!r.done&&<Check/>}</button>
      <button className="recordInfo" onClick={()=>show('goals',r)}><b>{date(r.id+'-01','MMMM')}</b><span>{t(r.name)}</span></button>
      <b>{money(+r.amount)}{r.id==='2027-12'?'+':''}</b>
      <button className="icon" aria-label={t('Edit|Editar')} onClick={()=>show('goals',r)}><Pencil size={16}/></button>
     </div>)}
    </section>
    <div className="two">
    {panel('Long-term monthly targets|Metas mensuales a largo plazo',<div className="schedule">{['Establish KC Digital|Establecer KC Digital','Launch the first software product|Lanzar el primer producto','Move toward full-time tech work if profitable|Pasar a tiempo completo si es rentable','Expand subscriptions and delegate delivery|Aumentar suscripciones y delegar','Run a profitable technology company together|Dirigir juntos una empresa rentable'].map((s,i)=><div key={i}><b>{2027+i}</b><span>{t(s)}</span><strong>{money([+prefs.goal,5000,8000,12000,15000][i])}{i===4?'+':''}</strong></div>)}</div>)}
    {panel('Learning priorities|Aprendizaje prioritario',<ol>{training.map(s=><li key={s}>{t(s)}</li>)}</ol>)}</div>
   </>
   case 'jobs':{
    const results=data.jobs.filter(r=>r.stage==='Completed|Terminado'&&r.actual)
    return <>
     {header('San Diego Hauling & Demo · Manual validation log for the photo estimator prototype.|San Diego Hauling & Demo · Registro manual de validación del prototipo por fotos.',add('jobs'))}
     <div className="three">{miniStat('Jobs logged|Trabajos registrados',String(data.jobs.length))}{miniStat('Awaiting review|Por revisar',String(data.jobs.filter(r=>!r.approved).length))}{miniStat('Quoted less actual cost|Cotización menos costo real',results.length?money(results.reduce((n,r)=>n+(+r.quote)-(+r.actual),0)):'—','Completed jobs · USD|Trabajos terminados · USD')}</div>
     <section className="card pad">{tabs([all,['pending','Review|Revisión'],['closed','Completed|Terminados']])}
      {data.jobs.length?records('jobs',data.jobs.filter(r=>matches(r)&&(tab==='all'||(tab==='pending'?!r.approved:r.stage==='Completed|Terminado'))),r=>join(date(r.date),r.location,money(+r.low)+' – '+money(+r.high),r.actual?t('Cost |Costo ')+money(+r.actual):''),r=><Tag color={r.approved?'green':'orange'}>{t(r.stage)}</Tag>):empty('Add a past estimate and actual job costs to start comparing jobs.|Agrega un presupuesto anterior y los costos reales para comparar trabajos.')}
     </section>
     {panel('Prototype workflow|Proceso del prototipo',<ol>{['Record the photo link, visible items and estimated volume.|Registra la foto, los objetos y el volumen estimado.','Account for location, access, labor and disposal.|Considera ubicación, acceso, mano de obra y desecho.','Enter a preliminary range and review it before approving any quote.|Registra un rango preliminar y revísalo antes de aprobar un precio.','Send the quote separately, then record scheduling and actual costs.|Envía la cotización por separado y registra la fecha y los costos reales.'].map(s=><li key={s}>{t(s)}</li>)}</ol>)}
    </>
   }
  }
 }
 const searchKeys:Key[]=['people','projects','payments','tasks','ideas','services','jobs','goals','touches','hours']
 const mixRows=[...data.services.slice(3),data.services[0]]
 const estimate=mixRows.map((s,i)=>+s.usd*mix[i])
 const greetName=prefs.name==='Kevin'?'Kevin Cromley':prefs.name
 const download=()=>{
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   link.download='KC-Digital-'+day+'.json';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),5000)
 }
 function popup(){
  if(editing)return <Editor edit={editing} data={data} t={t} save={save} close={close} day={day} busy={busy}/>
  switch(overlay){
   case 'brainstorm':return <Brainstorm t={t} edit={row=>show('ideas',row)} add={addIdeas} busy={busy}/>
   case 'quick':return <><h2>{t('Quick add|Agregar')}</h2><div className="quick">{quick.map(([key,label,I,stage])=><button key={label} onClick={()=>show(key,stage?{stage}:{})}><I/>{t(label)}</button>)}</div></>
   case 'options':return <><h2>{t("Workspace settings|Configuración")}</h2><ThemeChoices t={t}/><div className="choices">
    <button onClick={()=>show('options',prefs)}><Settings2/>{t('Names and targets|Nombres y metas')}<ChevronRight/></button>
    <button onClick={lang}><Globe2/>{t('Switch to Spanish|Cambiar a inglés')}<ChevronRight/></button>
    <button onClick={changePassword}><LockKeyhole/>{t('Change password|Cambiar contraseña')}<ChevronRight/></button>
    <button onClick={signOut}><LogOut/>{t('Sign out|Cerrar sesión')}</button>
    <button onClick={download}><Download/>{t('Export workspace data (JSON)|Exportar datos (JSON)')}</button>
   </div><p>{t('Private to your account. Revenue is reported in USD. Dates use Tijuana time.|Privado para tu cuenta. Los ingresos se muestran en USD. Las fechas usan la hora de Tijuana.')}</p></>
   case 'inbox':return <><h2>{t('Notifications|Notificaciones')}</h2><div className="choices">{alerts.length?alerts.map(([key,r])=><button key={r.id} onClick={()=>show(key,r)}><AlertCircle/><span>{t(r.name)}<small>{key==='payments'?money(usd(r))+' '+t('outstanding|por cobrar'):t(key==='tasks'?'Task due|Tarea pendiente':r.source==='portfolio'&&r.stage==='lead'?'Website quote|Cotización web':'Follow-up due|Seguimiento pendiente')+' · '+date(r.date)}</small></span><ChevronRight/></button>):empty('You’re all caught up.|Estás al día.')}</div></>
   case 'search':{
    const pp=pages.filter(p=>t(p[1]).toLowerCase().includes(query.toLowerCase()))
    const hits=query?searchKeys.flatMap(key=>data[key].filter(r=>matches(r,query)).map(row=>({key,row}))):[]
    return <><h2>{t('Search workspace|Buscar en el panel')}</h2><label className="filter tall"><Search/><input autoFocus placeholder={t('Clients, projects, tasks…|Clientes, proyectos, tareas…')} value={query} onChange={e=>search(e.target.value)}/></label>
     <div className="choices results">{pp.map(([p,label,I])=><button key={p} onClick={()=>go(p)}><I/>{t(label)}<ChevronRight/></button>)}
     {hits.map(({key,row})=><button key={row.id} onClick={()=>show(key,row)}><FileText/><span>{t(row.name)||company(row.person)}<small>{t(names[key])}</small></span><ChevronRight/></button>)}
     {!hits.length&&!pp.length&&empty()}</div></>
   }
   case 'month':return <><h2>{t('Reporting month|Mes del informe')}</h2><div className="quick months">{data.goals.map(g=><button key={g.id} className={period===g.id?'chosen':''} onClick={()=>setMonth(g.id)}>{periodLabel(g.id)}<small>{money(+g.amount)}</small></button>)}</div>
     <p>{t('2027 targets · USD. Select any other month below.|Metas de 2027 · USD. Elige otro mes aquí.')}</p>
     <form className="row" onSubmit={e=>{e.preventDefault();setMonth(String(new FormData(e.currentTarget).get('month')))}}><input type="month" name="month" required defaultValue={day.slice(0,7)}/><button className="btn primary">{t('Apply|Aplicar')}</button></form></>
   case 'mix':return <><h2>{t('Sales mix calculator|Simulador de ventas')}</h2><p>{t('Monthly projection at San Diego prices. These numbers do not count as payments.|Proyección con precios de San Diego. Estos importes no se registran como pagos.')}</p>
    {mixRows.map((s,i)=><label key={s.id} className="mixLine"><span>{s.name}<small>{money(+s.usd)} {t(i===3?'per project|por proyecto':'per month|al mes')}</small></span><input type="number" min="0" max="999" value={mix[i]||''} placeholder="0" onChange={e=>changeMix(mix.map((v,j)=>i===j?Math.min(999,Math.max(0,Math.floor(+e.target.value))):v))}/><b>{money(estimate[i])}</b></label>)}
    <div className="sum"><span>{t('Recurring|Recurrente')} · {mix.slice(0,3).reduce((s,v)=>s+v,0)} {t("clients|clientes")}</span><b>{money(estimate[0]+estimate[1]+estimate[2])}</b></div>
    <div className="sum"><strong>{t('Total monthly revenue|Ingreso mensual')}</strong><strong>{money(estimate.reduce((s,v)=>s+v,0))}</strong></div>
    {progress(estimate.reduce((s,v)=>s+v,0),+prefs.goal)}
    <div className="actions"><button className="btn" onClick={()=>changeMix([5,6,3,1])}>{t('Reset|Restablecer')}</button><button className="btn primary" onClick={close}>{t('Done|Listo')}</button></div></>
  }
 }
 function lang(){setEs(!es);localStorage.setItem('kc-lang',es?'en':'es')}
 return <div className={'app '+(fold?'fold ':'')+(mobile?'mobile':'')}>
   {mobile&&<button className="veil" aria-label="Dismiss" onClick={()=>drawer(false)}/>}
   <aside>
    <a href="#overview" onClick={e=>{e.preventDefault();go('overview')}} className="brand"><img src="/panel/favicon.svg" alt="KC"/><span>KC Digital</span></a>
    <nav>
     <h3>{t('Workspace|Espacio')}</h3>{nav(0,9)}
     <h3>{t('Planning|Planeación')}</h3>{nav(9,13)}
     <h3>{t('Product lab|Laboratorio')}</h3>{nav(13,14)}
    </nav>
    <div className="footnav">
     <button className="nav" title={t('Settings|Configuración')} onClick={()=>{drawer(false);open('options')}}><Settings2/><span>{t('Settings|Configuración')}</span></button>
     <button className="profile" onClick={()=>{drawer(false);open('options')}}><i className="avatar">{onlyInitials(greetName)}</i><span>{greetName}<small>{t('Administrator|Administrador')}</small></span><ChevronDown/></button>
    </div>
   </aside>
   <main>
   <div className="topbar"><div className="topinner">
    <button aria-label={t('Toggle navigation|Alternar menú')} className="icon" onClick={()=>window.innerWidth<=900?drawer(!mobile):setFold(!fold)}><PanelLeft/></button>
    <i className="divider"/><b>{t(selected[1])}</b>
    <button className="search" onClick={()=>{search('');open('search')}}><Search/><span>{t('Search…|Buscar…')}</span><kbd>⌘ K</kbd></button>
    <ThemeToggle es={es}/>
    <button className="lang" aria-label={t('Switch to Spanish|Cambiar a inglés')} onClick={lang}><Globe2/>{es?'ES':'EN'}</button>
    <i className="divider last"/><button aria-label={t('Notifications|Notificaciones')} className="icon bell" onClick={()=>{open('inbox');setSeen(signature);localStorage.setItem('kc-seen',signature)}}><Bell/>{signature&&signature!==seen&&<i/>}</button>
   </div></div>
   <div className="content" key={page}>{full&&<p className="error">{t("New quotes are waiting. Export your data and free up workspace storage to import them.|Hay cotizaciones en espera. Exporta tus datos y libera espacio para importarlas.")}</p>}{content()}</div>
   </main>
   {isModal&&<Dialog key={editing?.key||overlay} close={close}>{popup()}{error&&<div className="error">{error}</div>}{conflict&&<button className="error" onClick={()=>location.reload()}>{t('Newer changes exist. Reload to continue.|Hay cambios recientes. Toca para recargar.')}</button>}</Dialog>}
   {!isModal&&(error||conflict)&&<button className="toast warn" onClick={()=>conflict?location.reload():setError('')}>{conflict?t("Newer changes exist. Click to reload.|Hay cambios recientes. Toca para recargar."):error}</button>}
   {status&&!isModal&&<div className="toast" role="status"><CircleCheck/>{status}</div>}
 </div>
}
