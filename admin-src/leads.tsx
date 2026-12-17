import {useEffect,useState,useMemo} from 'react'
import {Search,MapPin,Check,Plus,Mail,Phone,Globe2,LoaderCircle,Download} from 'lucide-react'
import {type Row} from './plan'
const clean=(str='')=>str.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const format=(v:number)=>v.toLocaleString('en-US')
function url(s:string){
 try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function identity(p:Row){return [p.directoryId||p._id,clean(p.name),p.email?.toLowerCase(),p.phone?.replace(/\D/g,'').slice(-10)].map((s,i)=>s?(i+':'+s):'').filter(Boolean)}
type Results={items:Row[],counts:{_id:string,count:number}[],categories:string[],total:number,available:number,page:number,size:number}
const empty={market:'',category:'',focus:'',radius:'',q:'',sort:'rank'}
export function Discovery({people,t,add,busy,edit}:{people:Row[],t:(s:string)=>string,add:(a:Row[])=>void,busy:boolean,edit:(r:Row)=>void}){
 const [filters,setFilters]=useState(empty)
 const [page,setPage]=useState(0)
 const [results,setResults]=useState<Results>()
 const [loading,setLoading]=useState(true)
 const [failed,setFailed]=useState(false)
 const [retry,setRetry]=useState(0)
 const [chosen,pick]=useState<Row[]>([])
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
 const choose=(r:Row)=>pick(selected.some(a=>a._id===r._id)?selected.filter(a=>a._id!==r._id):[...selected,r])
 function send(items:Row[]){
   const ids=new Set<string>()
   const batch:Row[]=[]
   for(const r of items){
     const keys=identity(r)
     if(match(r)||keys.some(k=>ids.has(k)))continue
     keys.forEach(k=>ids.add(k))
     batch.push({id:crypto.randomUUID(),name:r.name,market:r.market,stage:'lead',language:r.market==='Tijuana'?'ES':'EN',source:'coast',directoryId:r._id,
       email:r.email,phone:r.phone,website:url(r.website),address:r.address,industry:r.category,sourceRelease:r.sourceRelease||'',sourceId:r.sourceId||'',providers:r.providers||'',
       notes:[r.category,r.address,url(r.website),r.checked&&r.evidence?r.checked+' · '+r.evidence:''].filter(Boolean).join('\n')})
   }
   if(batch.length)add(batch)
 }
 function csv(){
  const safe=(v:string)=>'"'+(/^\s*[=+@\-\t\r]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'
  const rows=selected.length?selected:results?.items||[]
  const cols=['name','market','category','phone','email','website','address','sourceId','sourceRelease','providers']
  const text=[cols.join(','),...rows.map(item=>cols.map(k=>safe(item[k]||'')).join(','))].join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));a.download='KC-Digital-prospects.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const marketCount=(label:string)=>results?.counts.find(r=>r._id===label)?.count||0
 const field=(k:keyof typeof filters,opts:string[][],title:string)=><select aria-label={t(title)} value={filters[k]} onChange={e=>change(k,e.target.value)}>{opts.map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}</select>
 const pages=Math.ceil((results?.total||0)/12)
 function move(n:number){setPage(n);expand('');document.querySelector('.discover')?.scrollIntoView({block:'start'})}
 return <>
 <section className="card discover pad">
   <div className="between"><h2>{t('Business directory|Directorio comercial')}</h2><button className="textLink" onClick={()=>{setFilters(empty);setPage(0)}}>{t('Clear filters|Quitar filtros')}</button></div>
   <div className="markets">{['','San Diego','Tijuana'].map(m=><button key={m} className={m===filters.market?'on':''} onClick={()=>change('market',m)}>{m?<MapPin/>:<Globe2/>}{m||t('All markets|Ambos mercados')} <b>{results?format(m?marketCount(m):results.available):'…'}</b></button>)}</div>
   <label className="filter tall"><Search/><input type="search" placeholder={t('Business, category, ZIP code or neighborhood…|Negocio, giro, código postal o colonia…')} value={filters.q} onChange={e=>change('q',e.target.value)}/></label>
   <div className="filters">
    {field('category',[['','All industries|Todos los sectores'],...(results?.categories||[]).map(c=>[c,c])],'Industry|Sector')}
    {field('focus',[['','All listings|Todos los registros'],['missing','No listed website|Sin sitio registrado'],['email','Has email|Con correo'],['phone','Has phone|Con teléfono'],['site','Has website|Con sitio web'],['review','Past redesign signals|Señales de rediseño previas']],'Contact filter|Filtro de contacto')}
    {filters.market==='San Diego'&&field('radius',[['','All distances|Cualquier distancia'],['30','Within 30 mi|Hasta 30 mi'],['5','Within 5 mi|Hasta 5 mi'],['15','Within 15 mi|Hasta 15 mi']],'Distance from downtown San Diego|Distancia al centro de San Diego')}
    {field('sort',[['rank','Opportunities first|Oportunidades primero'],['name','Business name|Nombre del negocio'],...(filters.market==='San Diego'?[['near','Nearest downtown|Cerca del centro']]:[])],'Sort|Ordenar')}
   </div>
   <small>{t('Priority favors listed contacts, missing website links and prior redesign signals. Distances are from downtown San Diego.|Se priorizan contactos, sitios sin enlace y señales de rediseño previas. Distancias desde el centro de San Diego.')}</small>
 </section>
 <section className="card pad prospectList">
   <div className="between"><h2>{loading?t('Searching…|Buscando…'):format(results?.total||0)+t(' listings| registros')}</h2>
    <div className="row">
     <button className="btn mini" onClick={csv} disabled={!selected.length&&(loading||failed||!results?.items.length)}><Download/> CSV</button>
     <button className="btn primary mini" disabled={busy||!selected.length} onClick={()=>send(selected)}><Plus/>{t('Add selected|Agregar selección')} ({selected.length})</button>
    </div>
   </div>
   <div className="row pickLine"><button className="textLink" disabled={loading||failed||!results?.items.length} onClick={()=>pick([...selected,...(results?.items||[]).filter(r=>!match(r)&&!selected.some(p=>p._id===r._id))])}>{t('Select page|Seleccionar página')}</button>
    {!!selected.length&&<button className="textLink" onClick={()=>pick([])}>{t('Deselect all|Limpiar selección')}</button>}
    <small>{t('Matched by name, email or phone|Coincidencias por nombre, teléfono o correo')}</small>
   </div>
   {loading?<div className="empty"><LoaderCircle className="spin"/></div>:failed?<div className="empty"><p>{t('Directory unavailable.|Directorio no disponible.')}</p><button className="btn" onClick={()=>setRetry(retry+1)}>{t('Retry|Reintentar')}</button></div>:!results?.items.length?<div className="empty">{t('No matches. Try another filter.|Sin resultados. Prueba otro filtro.')}</div>:results.items.map(r=>{
     const existing=match(r),isOpen=expanded===r._id
     const site=url(r.website)
     return <article className="listing" key={r._id}>
       <div className="listingRow">
        <input aria-label={r.name} type="checkbox" disabled={!!existing||busy} checked={selected.some(p=>p._id===r._id)} onChange={()=>choose(r)}/>
        <button className="business" onClick={()=>expand(isOpen?'':r._id)} aria-expanded={isOpen}><b>{r.name}</b><small>{r.category} · {r.market}{r.distanceMiles?' · '+Number(r.distanceMiles).toFixed(1)+' mi':''}</small></button>
        <div className="contacts">{r.email&&<a href={'mailto:'+encodeURIComponent(r.email).replace('%40','@')}><Mail/>{r.email}</a>}{r.phone&&<a href={'tel:'+r.phone.replace(/[^0-9+]/g,'')}><Phone/>{r.phone}</a>}{!r.phone&&!r.email&&<small>{t('See address|Ver dirección')}</small>}</div>
        <div>{site?<a className="tag blue" href={site} target="_blank" rel="noreferrer">{t('Website|Sitio web')}</a>:<span className="tag orange">{t('No link|Sin enlace')}</span>}</div>
        {existing?<button className="textLink" onClick={()=>edit(existing)}><Check size={14}/>{t('In CRM|Guardado')}</button>:<button className="btn mini" disabled={busy} onClick={()=>send([r])}><Plus/>{t('Lead|Agregar')}</button>}
       </div>
       {isOpen&&<div className="listingDetail"><strong>{r.address||r.market}</strong>
        {site&&<a href={site} target="_blank" rel="noreferrer">{site}</a>}
        {r.evidence&&<p>{r.checked} · {r.evidence}</p>}
        <small>{[r.sourceRelease&&'Overture Maps',r.providers,r.sourceRelease,r.sourceId].filter(Boolean).join(' · ')}</small>
        <a target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.name+' '+(r.address||r.market))}>{t('Check on Google Maps|Consultar en Google Maps')}</a>
       </div>}
     </article>
   })}
   {pages>1&&!failed&&<div className="between paginate"><button className="btn mini" disabled={loading||!page} onClick={()=>move(page-1)}>{t('Previous|Anterior')}</button><small>{page+1} / {format(pages)}</small><button className="btn mini" disabled={loading||page+1>=pages} onClick={()=>move(page+1)}>{t('Next|Siguiente')}</button></div>}
 </section>
 <small>{t('Coast Prospect · November 2026 Overture Maps directory and saved exports. Verify details before outreach. Adding a lead sends no message.|Coast Prospect · Directorio de Overture Maps y archivos de noviembre de 2026. Verifica los datos antes de contactar. Agregar un prospecto no envía mensajes.')} <a href="/panel/directory-license.txt" target="_blank" rel="noreferrer">{t('Sources & licenses|Fuentes y licencias')}</a></small>
 </>
}
