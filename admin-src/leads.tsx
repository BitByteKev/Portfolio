import {useEffect,useState,useMemo} from 'react'
import {Search,MapPin,Check,Plus,Mail,Phone,Globe2,LoaderCircle,Download} from 'lucide-react'
import {Verification,Scan,label,stamp,check,mapsLink,outcome,type Automation,type Business} from './verification'
import {type Row} from './plan'
const clean=(str='')=>str.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const format=(v:number)=>v.toLocaleString('en-US')
function url(s:string){
 try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function identity(p:Row){return [p.directoryId||p._id,clean(p.name),p.email?.toLowerCase(),p.phone?.replace(/\D/g,'').slice(-10)].map((s,i)=>s?(i+':'+s):'').filter(Boolean)}
type Results={automation:Automation,items:Business[],counts:{_id:string,count:number}[],categories:string[],total:number,available:number,page:number,size:number}
const empty={market:'',category:'',focus:'',radius:'',q:'',sort:'rank'}
export function Discovery({people,t,add,busy,edit}:{people:Row[],t:(s:string)=>string,add:(a:Row[])=>void,busy:boolean,edit:(r:Row)=>void}){
 const [filters,setFilters]=useState(empty)
 const [page,setPage]=useState(0)
 const [results,setResults]=useState<Results>()
 const [loading,setLoading]=useState(true)
 const [failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)
 const [chosen,pick]=useState<Business[]>([])
 const [review,setReview]=useState<{queue:Business[],ready:Business[],readOnly:boolean}>()
 const [auditing,inspect]=useState('')
 const [auditError,error]=useState('')
 const refresh=()=>setRetry(n=>n+1)
 useEffect(()=>{
   if(!results?.automation?.running)return
   const timer=setTimeout(refresh,12000)
   return ()=>clearTimeout(timer)
 },[results])
 async function scan(row:Business){
  inspect(row._id);error('')
  try{
   const r=await check(row,'homepage')
   if(r.status==='limit'){error(t('Daily site check limit reached.|Límite diario alcanzado.'));return}
   const update=(v:Business)=>v._id===row._id?{...v,audit:r.audit}:v
   pick(a=>a.map(update));setResults(a=>a&&({...a,items:a.items.map(update)}))
  }catch{error(t('Site check failed. Try again.|Falló la consulta. Reintenta.'))}
  finally{inspect('')}
 }
 const [expanded,expand]=useState('')
 function change(key:string,value:string){
   const next={...filters,[key]:value}
   if(key==='market'){next.radius='';if(next.sort==='near')next.sort='rank'}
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
     setResults(await res.json())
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
 function request(items:Business[]){
   if(!items.length)return
   const queue=items.filter(r=>!url(r.website))
   if(queue.length)setReview({queue,ready:items.filter(r=>url(r.website)),readOnly:false})
   else send(items)
 }
 function send(items:Business[]){
   const ids=new Set<string>()
   const batch:Row[]=[]
   for(const r of items){
     const keys=identity(r)
     if(match(r)||keys.some(k=>ids.has(k)))continue
     keys.forEach(k=>ids.add(k))
     batch.push({id:crypto.randomUUID(),name:r.name,market:r.market,stage:'lead',language:r.market==='Tijuana'?'ES':'EN',source:r.discovered?'discovery':'coast',directoryId:r._id,
       email:r.email,phone:r.phone,website:url(r.website),address:r.address,industry:r.category,sourceRelease:r.sourceRelease||'',sourceId:r.sourceId||'',providers:r.providers||'',
       notes:[r.category,r.address,url(r.website),r.audit?[r.audit.date.slice(0,10),t(outcome[r.audit.outcome]),label(r.audit,t)].filter(Boolean).join(' · '):r.checked&&r.evidence?r.checked+' · '+r.evidence:''].filter(Boolean).join('\n')})
   }
   if(batch.length)add(batch)
 }
 function csv(){
  const safe=(v:string)=>'"'+(/^\s*[=+@\-\t\r]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'
  const rows=selected.length?selected:results?.items||[]
  const cols=['name','market','category','phone','email','website','address','sourceId','sourceRelease','providers','discovered','reviewDate','assessment','signals']
  const text=[cols.join(','),...rows.map(item=>cols.map(k=>safe(k==='reviewDate'?item.audit?.date||'':k==='assessment'?item.audit?.outcome||'':k==='signals'&&item.audit?label(item.audit,t):item[k]||'')).join(','))].join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));a.download='KC-Digital-prospects.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const marketCount=(label:string)=>results?.counts.find(r=>r._id===label)?.count||0
 const field=(k:keyof typeof filters,opts:string[][],title:string)=><select aria-label={t(title)} value={filters[k]} onChange={e=>change(k,e.target.value)}>{opts.map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}</select>
 const pages=Math.ceil((results?.total||0)/12)
 function move(n:number){setPage(n);expand('');document.querySelector('.discover')?.scrollIntoView({block:'start'})}
 return <>
 {review&&<Verification {...review} t={t} accept={send} close={()=>setReview(undefined)}/>}
 <Scan t={t} job={results?.automation} refresh={refresh} focus={filters.focus} choose={focus=>{setPage(0);setFilters({...empty,focus:filters.focus===focus?'':focus});expand('')}}/>
 <section className="card discover pad">
   <div className="between"><h2>{t('Business directory|Directorio comercial')}</h2><button className="textLink" onClick={()=>{setFilters(empty);setPage(0)}}>{t('Clear filters|Quitar filtros')}</button></div>
   <div className="markets">{['','San Diego','Tijuana'].map(m=><button key={m} className={m===filters.market?'on':''} onClick={()=>change('market',m)}>{m?<MapPin/>:<Globe2/>}{m||t('All markets|Ambos mercados')} <b>{results?format(m?marketCount(m):results.available):'…'}</b></button>)}</div>
   <label className="filter tall"><Search/><input type="search" placeholder={t('Business, category, ZIP code or neighborhood…|Negocio, giro, código postal o colonia…')} value={filters.q} onChange={e=>change('q',e.target.value)}/></label>
   <div className="filters">
    {field('category',[['','All industries|Todos los sectores'],...(results?.categories||[]).map(c=>[c,c])],'Industry|Sector')}
    {field('focus',[['','All listings|Todos los registros'],['new','Added in 7 days|Últimos 7 días'],['redesign','Redesign candidates|Posibles rediseños'],['unknown','Manual review|Revisión manual'],['checked','Checked in 45 days|Revisados en 45 días'],['missing','No link · check on Maps|Sin enlace · verificar'],['email','Has email|Con correo'],['phone','Has phone|Con teléfono'],['site','Has website|Con sitio web'],['review','Past redesign signals|Señales de rediseño previas']],'Contact filter|Filtro de contacto')}
    {filters.market==='San Diego'&&field('radius',[['','All distances|Cualquier distancia'],['30','Within 30 mi|Hasta 30 mi'],['5','Within 5 mi|Hasta 5 mi'],['15','Within 15 mi|Hasta 15 mi']],'Distance from downtown San Diego|Distancia al centro de San Diego')}
    {field('sort',[['rank','Opportunities first|Oportunidades primero'],['new','Newest first|Más recientes'],['name','Business name|Nombre del negocio'],...(filters.market==='San Diego'?[['near','Nearest downtown|Cerca del centro']]:[])],'Sort|Ordenar')}
   </div>
   <small>{t('New means added in the past 7 days. Site checks cover 45 days. A missing link still needs verification.|Nuevos en los últimos 7 días. Análisis de los últimos 45 días. Verifica siempre los enlaces ausentes.')}</small>
 </section>
 <section className="card pad prospectList">
   <div className="between"><h2>{loading?t('Searching…|Buscando…'):format(results?.total||0)+t(' listings| registros')}</h2>
    <div className="row">
     <button className="btn mini" onClick={csv} disabled={!selected.length&&(loading||failed||!results?.items.length)}><Download/> CSV</button>
     <button className="btn primary mini" disabled={busy||!selected.length} onClick={()=>request(selected)}><Plus/>{t('Add selected|Agregar selección')} ({selected.length})</button>
    </div>
   </div>
   <div className="row pickLine"><button className="textLink" disabled={loading||failed||!results?.items.length} onClick={()=>pick([...selected,...(results?.items||[]).filter(r=>!match(r)&&!selected.some(p=>p._id===r._id))])}>{t('Select page|Seleccionar página')}</button>
    {!!selected.length&&<button className="textLink" onClick={()=>pick([])}>{t('Deselect all|Limpiar selección')}</button>}
    <small>{t('Matched by name, email or phone|Coincidencias por nombre, teléfono o correo')}</small>
   </div>
   {loading?<div className="empty"><LoaderCircle className="spin"/></div>:failed?<div className="empty"><p>{t('Directory unavailable.|Directorio no disponible.')}</p><button className="btn" onClick={()=>setRetry(retry+1)}>{t('Retry|Reintentar')}</button></div>:!results?.items.length?<div className="empty">{t('No matches. Try another filter.|Sin resultados. Prueba otro filtro.')}</div>:results.items.map(r=>{
     const existing=match(r),isOpen=expanded===r._id
     const site=url(r.website),audit=r.audit
     const verify=()=>setReview({queue:[r],ready:[],readOnly:!!existing})
     return <article className="listing" key={r._id}>
       <div className="listingRow">
        <input aria-label={r.name} type="checkbox" disabled={!!existing||busy} checked={selected.some(p=>p._id===r._id)} onChange={()=>choose(r)}/>
        <button className="business" onClick={()=>expand(isOpen?'':r._id)} aria-expanded={isOpen}><b>{r.name}</b><small>{r.category} · {r.market}{r.distanceMiles?' · '+Number(r.distanceMiles).toFixed(1)+' mi':''}</small>
         <span className="findings">
          {r.discovered&&Date.parse(r.discovered)>Date.now()-7*86400000&&<span className="tag green">{t('New|Nuevo')}</span>}
          {audit&&<span className={'tag '+(audit.outcome==='redesign'?'purple':audit.outcome==='unknown'?'orange':'blue')}>{t(outcome[audit.outcome])}</span>}
         </span>{audit&&audit.signals.length>0&&<small>{t(label(audit,t).split(' · ')[0])}</small>}
        </button>
        <div className="contacts">{r.email&&<a href={'mailto:'+encodeURIComponent(r.email).replace('%40','@')}><Mail/>{r.email}</a>}{r.phone&&<a href={'tel:'+r.phone.replace(/[^0-9+]/g,'')}><Phone/>{r.phone}</a>}{!r.phone&&!r.email&&<small>{t('See address|Ver dirección')}</small>}</div>
        <div>{site?<a className="tag blue" href={site} target="_blank" rel="noreferrer">{t('Website|Sitio web')}</a>:<button className="textLink verify" title={t("Check website on Google Maps|Verificar sitio en Google Maps")} onClick={verify}><MapPin size={14}/> {t('Check|Verificar')}</button>}</div>
        {existing?<button className="textLink" onClick={()=>edit(existing)}><Check size={14}/>{t('In CRM|Guardado')}</button>:<button className="btn mini" disabled={busy} onClick={()=>request([r])}><Plus/>{t('Lead|Agregar')}</button>}
       </div>
       {isOpen&&<div className="listingDetail"><strong>{r.address||r.market}</strong>
        {site&&<a href={site} target="_blank" rel="noreferrer">{site}</a>}
        {r.discovered&&<small>{t('Discovered|Descubierto')} {stamp(r.discovered,t)}{r.registered&&' · '+t('Registry date|Fecha de registro')+' '+r.registered}</small>}
        {audit&&<section className="auditDetail">
          <strong>{t(outcome[audit.outcome])}</strong><small>{stamp(audit.date,t)} · {t('Homepage HTML|HTML de inicio')}</small>
          <p>{label(audit,t)||t('No major issues detected in the page markup.|No se detectaron problemas importantes en el HTML.')}</p>
          <small>{t('Confirm the design on a phone before suggesting a redesign.|Confirma el diseño en un teléfono antes de proponer cambios.')}</small>
        </section>}
        {!audit&&r.evidence&&<p>{r.checked} · {r.evidence}</p>}
        <small>{[r.sourceRelease&&'Overture Maps',r.providers,r.sourceRelease,r.sourceId].filter(Boolean).join(' · ')}</small>
        <div className="row auditBtns">
          {site&&<button className="btn mini" disabled={!!auditing} onClick={()=>scan(r)}>{auditing===r._id?<LoaderCircle className="spin"/>:<Globe2/>}{t(audit?'Recheck site|Revisar de nuevo':'Assess site|Evaluar sitio')}</button>}
          <button className="btn mini" onClick={verify}><MapPin/>{t('Verify website|Verificar sitio')}</button>
          <a target="_blank" rel="noreferrer" href={mapsLink(r)}>{t('Open Google Maps|Abrir Google Maps')}</a>
        </div>
        {auditError&&<small className="error">{auditError}</small>}
       </div>}
     </article>
   })}
   {pages>1&&!failed&&<div className="between paginate"><button className="btn mini" disabled={loading||!page} onClick={()=>move(page-1)}>{t('Previous|Anterior')}</button><small>{page+1} / {format(pages)}</small><button className="btn mini" disabled={loading||page+1>=pages} onClick={()=>move(page+1)}>{t('Next|Siguiente')}</button></div>}
 </section>
 <small>{t('Coast Prospect, Overture Maps, City of San Diego and INEGI DENUE. Adding a lead sends no message.|Coast Prospect, Overture Maps, Ciudad de San Diego e INEGI DENUE. Agregar un prospecto no envía mensajes.')} <a href="/panel/directory-license.txt" target="_blank" rel="noreferrer">{t('Sources & licenses|Fuentes y licencias')}</a></small>
 </>
}
