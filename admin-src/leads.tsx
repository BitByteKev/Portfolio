import {useEffect,useState,useMemo} from 'react'
import {Draft,type Message} from './draft'
import {asLead,draftFor,draftFields,completeDraft,whatsappBody} from './outreach.mjs'
import {MessageSquareText,Search,MapPin,Check,Plus,Mail,Phone,Globe2,LoaderCircle,Download,Ban,Zap,Undo2} from 'lucide-react'
import {Triage} from './triage'
import {Verification,Scan,evidence,label,stamp,check,mapsLink,outcome,type Automation,type Business} from './verification'
import {type Row} from './plan'
const clean=(str='')=>str.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const format=(v:number)=>v.toLocaleString('en-US')
function url(s:string){
 try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function identity(p:Row){return [p.directoryId||p._id,clean(p.name),p.email?.toLowerCase(),p.phone?.replace(/\D/g,'').slice(-10)].map((s,i)=>s?(i+':'+s):'').filter(Boolean)}
type Results={automation:Automation,items:Business[],counts:{_id:string,count:number}[],categories:string[],total:number,available:number,page:number,size:number}
const empty={market:'',category:'',focus:'',strength:'',contact:'',radius:'',q:'',sort:'rank'}
// One-click starting points. Counts come from the directory, across both markets.
const presets:[string,string,Partial<typeof empty>][]=[
 ['best','Best bets: strong evidence + email|Mejores: indicios fuertes + correo',{focus:'redesign',strength:'strong',contact:'email'}],
 ['outdatedPhone','Outdated sites with a phone|Sitios desactualizados con teléfono',{focus:'redesign',contact:'phone'}],
 ['missingPhone','No site detected, with a phone|Sin sitio, con teléfono',{focus:'missing',contact:'phone'}],
 ['fresh','Checked this week|Revisados esta semana',{focus:'new'}]
]
const presetFilters=(id:string)=>({...empty,...presets.find(p=>p[0]===id)?.[2]})
const same=(a:typeof empty,b:typeof empty)=>(Object.keys(empty) as (keyof typeof empty)[]).every(k=>k==='market'||k==='sort'||a[k]===b[k])
export function Discovery({people,t,add,busy,edit,preset=''}:{people:Row[],t:(s:string)=>string,add:(a:Row[])=>void,busy:boolean,edit:(r:Row)=>void,preset?:string}){
 const [filters,setFilters]=useState(()=>preset?presetFilters(preset):new URLSearchParams(location.search).get('focus')==='redesign'?{...empty,focus:'redesign'}:empty)
 const [hidden,hide]=useState<Set<string>>(()=>new Set())
 const [undo,setUndo]=useState<Business>()
 const [triage,setTriage]=useState(false)
 const [skipped,setSkipped]=useState<string[]>([])
 const [pending,setPending]=useState(0)
 const [page,setPage]=useState(0)
 const [results,setResults]=useState<Results>()
 const [loading,setLoading]=useState(true)
 const [failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)
 const [chosen,pick]=useState<Business[]>([])
 const [review,setReview]=useState<Business>()
 const [drafts,updateDrafts]=useState<Record<string,Message>>({})
 const [writing,setWriting]=useState(false)
 const [auditing,inspect]=useState('')
 const [auditError,error]=useState('')
 const [checkNotice,notify]=useState('')
 const refresh=()=>setRetry(n=>n+1)
 useEffect(()=>{
   if(!results?.automation?.running)return
   const timer=setTimeout(refresh,12000)
   return ()=>clearTimeout(timer)
 },[results])
 async function scan(row:Business){
  inspect(row._id);error('');notify('')
  try{
   const r=await check(row,row.website?'homepage':'domains')
   if(r.status==='limit'){error(t('Daily site check limit reached.|Límite diario alcanzado.'));return}
   if(row.website){
    const audit=r.audit
    notify(row.name+' · '+(audit.outcome==='redesign'?label(audit,t):t(outcome[audit.outcome])))
   }else{
    const notes:Record<string,string>={
     clear:'No match for likely domains. Check other names before outreach.|Sin coincidencias en dominios probables. Verifica otros nombres antes de contactar.',
     possible:'Possible domain found. This listing is on hold.|Se encontró un dominio probable. Registro en pausa.',
     unknown:'Inconclusive check. Review manually or retry in five minutes.|Resultado incierto. Verifica manualmente o reintenta en cinco minutos.'
    }
    notify(row.name+' · '+t(notes[r.status]||'Listing updated.|Registro actualizado.'))
   }
   if(r.status!=='unknown')pick(a=>a.filter(v=>v._id!==row._id))
   refresh()
  }catch{error(t('Site check failed. Try again.|Falló la consulta. Reintenta.'))}
  finally{inspect('')}
 }
 // Not a fit: the directory keeps the record but leaves it out of every future list and scan.
 async function dismiss(row:Business){
  error('');notify('')
  hide(h=>new Set(h).add(row._id));pick(a=>a.filter(v=>v._id!==row._id));setUndo(row);setPending(n=>n+1)
  try{await check(row,'dismiss')}
  catch{hide(h=>{const n=new Set(h);n.delete(row._id);return n});setUndo(undefined);error(t('Could not hide |No se pudo ocultar ')+row.name+t('. Try again.|. Reintenta.'))}
  finally{setPending(n=>n-1)}
 }
 async function restore(row:Business){
  setUndo(undefined)
  try{await check(row,'restore');hide(h=>{const n=new Set(h);n.delete(row._id);return n});refresh()}
  catch{error(t('Could not restore |No se pudo restaurar ')+row.name)}
 }
 const [expanded,expand]=useState('')
 function change(key:string,value:string){
   notify('');error('')
   const next={...filters,[key]:value}
   if(key==='market'){next.radius='';if(next.sort==='near')next.sort='rank'}
   if(key==='focus'&&value!=='redesign')next.strength=''
   setPage(0);setFilters(next)
 }
 useEffect(()=>{
   const ctrl=new AbortController()
   setLoading(true);setFailed(false)
   const timer=setTimeout(async()=>{
    try{
     const res=await fetch('/api/prospects?'+new URLSearchParams({...filters,page:String(page)}),{signal:ctrl.signal,cache:'no-store'})
     if(res.status===401)window.dispatchEvent(new Event('kc-expired'))
     if(!res.ok)throw Error()
     const data=await res.json()
     if(page&&page*data.size>=data.total){setPage(Math.max(0,Math.ceil(data.total/data.size)-1));return}
     setResults(data)
    }catch{if(!ctrl.signal.aborted)setFailed(true)}
    finally{if(!ctrl.signal.aborted)setLoading(false)}
   },220)
   return ()=>{clearTimeout(timer);ctrl.abort()}
 },[filters,page,retry])
 const known=useMemo(()=>{
   const index=new Map<string,Row>()
   for(const p of people)for(const key of identity(p))index.set(key,p)
   return index
 },[people])
 const match=(r:Row)=>identity(r).map(key=>known.get(key)).find(Boolean)
 const selected=chosen.filter(r=>!match(r))
 const choose=(r:Business)=>pick(selected.some(a=>a._id===r._id)?selected.filter(a=>a._id!==r._id):[...selected,r])
 const message=(r:Business)=>{const existing=match(r);return existing?draftFor(existing):drafts[r._id]||draftFor(r)}
 function request(items:Business[]){
   const ids=new Set<string>()
   const batch:Row[]=[]
   for(const r of items){
     const keys=identity(r)
     if(match(r)||keys.some(k=>ids.has(k)))continue
     keys.forEach(k=>ids.add(k))
     const draft=message(r)
     if(!completeDraft(draft)){
       expand(r._id);error(t('Complete or reset the draft for |Completa o restablece el borrador de ')+r.name);return
     }
     batch.push(asLead(r,draft))
   }
   if(batch.length){error('');add(batch)}
 }
 function csv(){
  const safe=(v:string)=>'"'+(/^\s*[=+@\-\t\r]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'
  const rows=selected.length?selected:visible
  const cols=['name','market','category','phone','email','website','address','sourceId','sourceRelease','providers','checkType','qualifiedAt','siteHealth','auditStrength','signals','outreachLanguage','outreachSubject','outreachBody','outreachWhatsApp']
  const text=[cols.join(','),...rows.map(item=>{
    const draft=message(item)
    const row:Row={...item,auditStrength:item.audit?.strength||'',signals:item.audit?label(item.audit,t):'',...draftFields(draft),outreachWhatsApp:whatsappBody(draft)}
    return cols.map(k=>safe(String(row[k]||''))).join(',')
  })].join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));a.download='KC-Digital-prospects.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const marketCount=(label:string)=>results?.counts.find(r=>r._id===label)?.count||0
 const visible=(results?.items||[]).filter(r=>!hidden.has(r._id))
 // Triage always shows the first business on this page that is not in the CRM, hidden or skipped.
 const queue=visible.filter(r=>!match(r)&&!skipped.includes(r._id))
 const pages=Math.ceil((results?.total||0)/12)
 // Hidden businesses leave the server's pages, which shifts later results forward. Once
 // the hides are saved, reload this page to pick those up before moving to the next one.
 const shifted=(results?.items||[]).some(r=>hidden.has(r._id))
 const atEnd=triage&&!loading&&!failed&&!pending&&!queue.length
 useEffect(()=>{
   if(!atEnd)return
   if(shifted){setLoading(true);refresh()}
   else if(page+1<pages){setLoading(true);setPage(page+1)}
 },[atEnd,shifted,page,pages])
 const last=skipped[skipped.length-1]
 const undoNotice=undo&&<small role="status" className="checkNotice undo">{t('Hidden from future results: |Oculto en futuras búsquedas: ')}{undo.name} <button className="textLink" onClick={()=>restore(undo)}><Undo2 size={14}/>{t('Undo|Deshacer')}</button></small>
 const field=(k:keyof typeof filters,opts:string[][],title:string)=><select aria-label={t(title)} value={filters[k]} onChange={e=>change(k,e.target.value)}>{opts.map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}</select>
 function move(n:number){setPage(n);expand('');document.querySelector('.discover')?.scrollIntoView({block:'start'})}
 return <>
 {triage&&<Triage t={t} busy={busy} loading={loading||(!queue.length&&!!pending)} done={atEnd&&!shifted&&page+1>=pages}
   item={queue[0]} position={(loading?'…':queue.length+t(' left on this page| pendientes en esta página'))+(pages>1?' · '+t('Page |Página ')+(page+1)+' / '+format(pages):'')}
   draft={queue[0]&&message(queue[0])} setDraft={d=>queue[0]&&updateDrafts(prev=>({...prev,[queue[0]._id]:d}))}
   add={()=>{const r=queue[0];if(r){setUndo(undefined);request([r])}}}
   skip={()=>{const r=queue[0];if(r){setSkipped([...skipped,r._id]);setUndo(undefined)}}}
   back={last&&visible.some(r=>r._id===last)?()=>setSkipped(skipped.slice(0,-1)):undefined}
   dismiss={()=>{const r=queue[0];if(r)dismiss(r)}}
   close={()=>{setTriage(false);setSkipped([]);refresh()}}
   notice={<>{undoNotice}{auditError&&<small className="error" role="alert">{auditError}</small>}</>}/>}
 {review&&<Verification row={review} t={t} close={changed=>{if(changed)pick(a=>a.filter(r=>r._id!==review._id));setReview(undefined);refresh()}}/>}
 <Scan t={t} job={results?.automation} refresh={refresh} focus={filters.focus} market={filters.market} category={filters.category}
   choose={focus=>{
     setPage(0);expand('');notify('');error('')
     setFilters({...empty,market:filters.market,category:filters.category,focus})
   }}/>
 <section className="card discover pad">
   <div className="between"><h2>{t('Local businesses|Negocios locales')}</h2><button className="textLink" onClick={()=>{setFilters(empty);setPage(0)}}>{t('Clear filters|Quitar filtros')}</button></div>
   <div className="markets">{['','San Diego','Tijuana'].map(m=><button key={m} className={m===filters.market?'on':''} onClick={()=>change('market',m)}>{m?<MapPin/>:<Globe2/>}{m||t('All markets|Ambos mercados')} <b>{results?format(m?marketCount(m):results.available):'…'}</b></button>)}</div>
   <div className="presets" role="group" aria-label={t('Quick filters|Filtros rápidos')}>{presets.map(([id,label])=>{
     const on=same(filters,presetFilters(id))
     return <button key={id} aria-pressed={on} onClick={()=>{setPage(0);expand('');notify('');error('');setFilters(on?{...empty,market:filters.market}:{...presetFilters(id),market:filters.market,radius:filters.radius})}}>
       {id==='best'&&<Zap size={14}/>}{t(label)}{id==='best'&&results?.automation.counts?.best!=null&&<b>{format(results.automation.counts.best)}</b>}</button>})}
   </div>
   <label className="filter tall"><Search/><input type="search" placeholder={t('Business, category, ZIP code or neighborhood…|Negocio, giro, código postal o colonia…')} value={filters.q} onChange={e=>change('q',e.target.value)}/></label>
   <div className="filters">
    {field('category',[['','All industries|Todos los sectores'],...(results?.categories||[]).map(c=>[c,c])],'Industry|Sector')}
    {field('focus',[['','All prospects|Todos los prospectos'],['directory','Needs review|Por revisar'],['missing','No site detected|Sin sitio detectado'],['redesign','Outdated sites|Sitios desactualizados'],['new','Checked in 7 days|Revisados en 7 días']],'Prospect type|Tipo de prospecto')}
    {filters.focus==='redesign'&&field('strength',[['','All evidence|Todos los indicios'],['strong','Strong evidence only|Solo indicios fuertes']],'Evidence|Indicios')}
    {field('contact',[['','All contacts|Todos los contactos'],['email','Has email|Con correo'],['phone','Has phone|Con teléfono']],'Contact filter|Filtro de contacto')}
    {filters.market==='San Diego'&&field('radius',[['','All distances|Cualquier distancia'],['30','Within 30 mi|Hasta 30 mi'],['5','Within 5 mi|Hasta 5 mi'],['15','Within 15 mi|Hasta 15 mi']],'Distance from downtown San Diego|Distancia al centro de San Diego')}
    {field('sort',[['rank','Opportunities first|Oportunidades primero'],['new','Newest first|Más recientes'],['name','Business name|Nombre del negocio'],...(filters.market==='San Diego'?[['near','Nearest downtown|Cerca del centro']]:[])],'Sort|Ordenar')}
   </div>
   {filters.focus==='redesign'?<small>{t('Stronger evidence appears first by default. Check the layout on a phone before contacting the business.|Primero se muestran los casos con más indicios. Confirma el diseño en un teléfono antes de contactar al negocio.')}</small>:<small>{t('Select a business to review its sources and draft. Confirm the website before reaching out.|Selecciona un negocio para revisar sus fuentes y borrador. Confirma su sitio antes de contactarlo.')}</small>}
 </section>
 <section className="card pad prospectList">
   <div className="between"><h2>{loading?t('Searching…|Buscando…'):format(results?.total||0)+t(' listings| registros')}</h2>
    <div className="row">
     <button className="btn mini" disabled={loading||failed||!queue.length} onClick={()=>{expand('');setTriage(true);setSkipped([]);error('');notify('')}}><Zap/>{t('Review one by one|Revisar uno por uno')}</button>
     <button className="btn mini" onClick={csv} disabled={writing||!selected.length&&(loading||failed||!visible.length)}><Download/> CSV</button>
     <button className="btn primary mini" disabled={busy||writing||!!auditing||!selected.length} onClick={()=>request(selected)}><Plus/>{t('Add selected|Agregar selección')} ({selected.length})</button>
    </div>
   </div>
   <div className="row pickLine"><button className="textLink" disabled={loading||failed||!visible.length} onClick={()=>pick([...selected,...visible.filter(r=>!match(r)&&!selected.some(p=>p._id===r._id))])}>{t('Select page|Seleccionar página')}</button>
    {!!selected.length&&<button className="textLink" onClick={()=>pick([])}>{t('Deselect all|Limpiar selección')}</button>}
    <small>{t('Matched by name, email or phone|Coincidencias por nombre, teléfono o correo')}</small>
   </div>
   {checkNotice&&<small role="status" className="checkNotice">{checkNotice}</small>}
   {auditError&&<small className="error" role="alert">{auditError}</small>}
   {undoNotice}
   {loading?<div className="empty"><LoaderCircle className="spin"/></div>:failed?<div className="empty"><p>{t('Directory unavailable.|Directorio no disponible.')}</p><button className="btn" onClick={()=>setRetry(retry+1)}>{t('Retry|Reintentar')}</button></div>:!visible.length?<div className="empty">{t('No matches. Try another filter.|Sin resultados. Prueba otro filtro.')}</div>:visible.map(r=>{
     const existing=match(r),isOpen=expanded===r._id
     const site=url(r.website),audit=r.audit
     const unchecked=r.checkType==='directory'
     const reasons=audit?evidence(audit,t):[]
     const maps=results.automation.maps
     const draft=message(r)
     const search='https://www.google.com/search?q='+encodeURIComponent(r.name+' '+r.market+' '+(r.phone||r.address))
     return <article className="listing" key={r._id}>
       <div className="listingRow">
        <input aria-label={r.name} type="checkbox" disabled={!!existing||busy} checked={selected.some(p=>p._id===r._id)} onChange={()=>choose(r)}/>
        <button className="business" onClick={()=>expand(isOpen?'':r._id)} aria-expanded={isOpen}><b>{r.name}</b><small>{r.category} · {r.market}{r.distanceMiles?' · '+Number(r.distanceMiles).toFixed(1)+' mi':''}</small>
         <span className="findings">
          {site?<span className="tag purple">{t(audit?.strength==='strong'?'Redesign candidate|Posible rediseño':'Review on mobile|Revisar en móvil')}</span>:unchecked?<span className="tag orange">{t('Needs review|Por revisar')}</span>:<span className="tag green">{t('No site detected|Sin sitio detectado')}</span>}
         </span>{reasons.length>0&&<small>{reasons.slice(0,2).join(' · ')}</small>}
        </button>
        <div className="contacts">{r.email&&<a href={'mailto:'+encodeURIComponent(r.email).replace('%40','@')}><Mail/>{r.email}</a>}{r.phone&&<a href={'tel:'+r.phone.replace(/[^0-9+]/g,'')}><Phone/>{r.phone}</a>}<button className="textLink draftLink" onClick={()=>existing?edit(existing):expand(isOpen?'':r._id)}><MessageSquareText/>{t('Draft|Mensaje')} · {draft.language}</button></div>
        <div>{site?<a className="tag blue" href={site} target="_blank" rel="noreferrer">{t('Website|Sitio web')}</a>:unchecked?
         <button className="textLink verify" title={t('Check likely domains|Revisar dominios probables')} disabled={!!auditing} onClick={()=>scan(r)}>{auditing===r._id?<LoaderCircle className="spin" size={14}/>:<Globe2 size={14}/>} {t('Check|Revisar')}</button>
         :maps?<button className="textLink verify" title={t("Check website on Google Maps|Verificar sitio en Google Maps")} onClick={()=>setReview(r)}><MapPin size={14}/> Maps</button>:<a className="textLink" href={search} target="_blank" rel="noreferrer">{t('Search|Buscar')}</a>}</div>
        {existing?<button className="textLink" onClick={()=>edit(existing)}><Check size={14}/>{t('In CRM|Guardado')}</button>:<button className="btn mini" disabled={busy||isOpen&&writing||auditing===r._id} onClick={()=>request([r])}><Plus/>{t('Lead|Agregar')}</button>}
       </div>
       {isOpen&&<div className="listingDetail"><strong>{r.address||r.market}</strong>
        {unchecked&&<small>{t('No website listed in the directory. Check the business name and address before assuming it needs a first website.|El directorio no incluye sitio web. Confirma el nombre y la dirección antes de ofrecer un primer sitio.')}</small>}
        {r.checkType==='domain'&&<small>{stamp(r.qualifiedAt,t)} · {t('No website listed and no match for likely domains. The business may use a different domain.|Sin sitio en el directorio ni coincidencias en dominios probables. El negocio podría usar otro dominio.')}</small>}
        {r.checkType==='profile'&&<small>{stamp(r.qualifiedAt,t)} · {t('No website link on a matching Google Maps profile. A separate website could still exist.|Perfil coincidente de Google Maps sin enlace. Podría existir otro sitio.')}</small>}
        {site&&<a href={site} target="_blank" rel="noreferrer">{site}</a>}
        {r.discovered&&<small>{t('Discovered|Descubierto')} {stamp(r.discovered,t)}{r.registered&&' · '+t('Registry date|Fecha de registro')+' '+r.registered}</small>}
        {audit&&<section className="auditDetail">
          <div className="between"><strong>{t('Why this site was flagged|Motivos de la selección')}</strong>
           <span className="tag purple">{t('Site health|Puntaje web')} · {r.siteHealth}/100</span></div>
          <small>{stamp(audit.date,t)} · {t('Homepage HTML|HTML de inicio')}</small>
          <ul>{reasons.map(reason=><li key={reason}>{reason}</li>)}</ul>
          <small>{t('Confirm the design on a phone before suggesting a redesign.|Confirma el diseño en un teléfono antes de proponer cambios.')}</small>
        </section>}

        <small>{[r.sourceRelease&&'Overture Maps',r.providers,r.sourceRelease,r.sourceId].filter(Boolean).join(' · ')}</small>
        <div className="row auditBtns">
          {site&&<button className="btn mini" disabled={!!auditing} onClick={()=>scan(r)}>{auditing===r._id?<LoaderCircle className="spin"/>:<Globe2/>}{t(audit?'Recheck site|Revisar de nuevo':'Assess site|Evaluar sitio')}</button>}
          {unchecked&&<button className="btn mini" disabled={!!auditing} onClick={()=>scan(r)}><Globe2/>{t('Check domains|Revisar dominios')}</button>}
          {maps&&<button className="btn mini" onClick={()=>setReview(r)}><MapPin/>{t('Check with Maps|Consultar en Maps')}</button>}
          <a target="_blank" rel="noreferrer" href={search}>{t('Google Search|Buscar en Google')}</a>
          <a target="_blank" rel="noreferrer" href={mapsLink(r)}>{t('Open Google Maps|Abrir Google Maps')}</a>
          {!existing&&<button className="textLink notFit" onClick={()=>dismiss(r)}><Ban size={14}/>{t('Not a fit|No conviene')}</button>}
        </div>
        {!existing&&<Draft row={r} draft={draft} t={t} onPending={setWriting} onChange={d=>updateDrafts(prev=>({...prev,[r._id]:d}))}/>}
       </div>}
     </article>
   })}
   {pages>1&&!failed&&<div className="between paginate"><button className="btn mini" disabled={loading||!page} onClick={()=>move(page-1)}>{t('Previous|Anterior')}</button><small>{page+1} / {format(pages)}</small><button className="btn mini" disabled={loading||page+1>=pages} onClick={()=>move(page+1)}>{t('Next|Siguiente')}</button></div>}
 </section>
 <small>{t('Coast Prospect, Overture Maps, City of San Diego and INEGI DENUE. Adding a lead sends no message.|Coast Prospect, Overture Maps, Ciudad de San Diego e INEGI DENUE. Agregar un prospecto no envía mensajes.')} <a href="/panel/directory-license.txt" target="_blank" rel="noreferrer">{t('Sources & licenses|Fuentes y licencias')}</a></small>
 </>
}
