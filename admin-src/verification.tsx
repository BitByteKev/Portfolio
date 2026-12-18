import {useEffect,useState,useRef} from 'react'
import {LoaderCircle,ScanSearch,ExternalLink,X,MapPin,Search,RefreshCw,Globe2} from 'lucide-react'
import {type Row} from './plan'

export type Audit={date:string,signals:string[],outcome:string,score?:number,strength?:string,copyrightYear?:number}
export type Business=Row&{audit?:Audit}
type Translate=(s:string)=>string
type Match={status:string,name?:string,address?:string,website?:string,maps?:string,credits?:{name:string,uri:string}[]}
const signals:Record<string,string>={
  identity:'Check that this website belongs to the business|Confirma que el sitio corresponde al negocio',
  mobile:'No mobile viewport setting|Falta ajuste para pantallas móviles',
  desktop:'Viewport locked to desktop width|Ancho de pantalla fijo para escritorio',
  fixed:'Wide, fixed-width layout|Diseño ancho de tamaño fijo',
  tables:'Nested tables used for layout|Diseño con tablas anidadas',
  frames:'Old-style frameset|Diseño antiguo con marcos',
  flash:'Embedded Flash content|Contenido Flash incrustado',
  stale:'Old copyright notice|Aviso de derechos de autor antiguo',
  title:'No page title|Página sin título',description:'No search description|Sin descripción para buscadores',
  legacy:'Outdated layout tags|Etiquetas de diseño antiguas',
  contact:'No clear contact or booking option in the HTML|No se detectó contacto o reserva en el HTML',
  http:'Homepage served over HTTP|Inicio en HTTP',
  restricted:'Site blocked the check|El sitio bloqueó la consulta',limited:'Too little content to judge|Contenido insuficiente',
  placeholder:'Possible placeholder page|Posible página en construcción',
  broken:'Page returned 404 or 410|Página con error 404 o 410',
  profile:'Link goes to another platform|El enlace lleva a otra plataforma',
  tooLarge:'Page over the size limit|Página demasiado grande',robots:'Automated access unavailable|Acceso automatizado no disponible',
  unavailable:'Could not load the page|No se pudo cargar la página'
}
export const outcome:Record<string,string>={
  unknown:'Check manually|Revisar manualmente',redesign:'Redesign candidate|Posible rediseño',
  minor:'Minor improvements|Mejoras menores',clear:'No major signals|Sin señales importantes'
}
const statusText:Record<string,string>={
  found:'Website link found|Se encontró un enlace web',
  closed:'Listed as closed|Aparece como cerrado',
  absent:'No website link on this profile|Perfil sin enlace web',
  unmatched:'No matching profile found|No se encontró un perfil',
  uncertain:'Business match needs review|Verifica la identidad del negocio',
  error:'Live check unavailable|Consulta no disponible',
  denied:'Google denied this request (403 ACCESS_DENIED)|Google denegó la consulta (403 ACCESS_DENIED)',
  setup:'Check your Places API settings|Revisa la configuración de Places API',
  disabled:'Enable Places API (New) in Google Cloud|Activa Places API (New) en Google Cloud',
  billing:'Google reports that billing is inactive|Google indica que la facturación está inactiva',
  key:'Check the Places API key in Vercel|Verifica la clave de Places en Vercel',
  restriction:'Allow Places API (New) for this server key|Autoriza Places API (New) para esta clave del servidor',
  referrer:'Google requires a server key for this request|Google requiere una clave de servidor para esta consulta',
  ip:'Server IP is outside the allowed list|La IP del servidor no está autorizada',
  limit:'Maps check limit reached. You can still search and save directory leads.|Se alcanzó el límite de Maps. Puedes seguir buscando y guardando prospectos del directorio.'
}
export const evidence=(audit:Pick<Audit,'signals'|'copyrightYear'>,t:Translate)=>audit.signals.map(s=>
  t(signals[s]||s)+(s==='stale'&&audit.copyrightYear?' ('+audit.copyrightYear+')':''))
export const label=(audit:Audit,t:Translate)=>evidence(audit,t).join(' · ')
export const stamp=(iso:string,t:Translate)=>new Date(iso).toLocaleString(t('en-US|es-MX'),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Tijuana'})
export const mapsLink=(r:Row)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.name+', '+(r.address||r.market))
export async function check(row:Row,action:string,signal?:AbortSignal){
 const res=await fetch('/api/prospect-review',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:row._id}),cache:'no-store'})
 if(res.status===401)window.dispatchEvent(new Event('kc-expired'))
 if(res.status===429)return {status:'limit'}
 if(!res.ok)throw Error()
 return res.json()
}
export function Verification({row,t,close}:{row:Business,t:Translate,close:(changed:boolean)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [match,show]=useState<Match>()
 const [retry,bump]=useState(0)
 useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[])
 useEffect(()=>{
   const controller=new AbortController()
   check(row,'maps',controller.signal).then(v=>{if(!controller.signal.aborted)show(v)}).catch(()=>{if(!controller.signal.aborted)show({status:'error'})})
   return ()=>controller.abort()
 },[row,retry])
 const manual=!!match&&!['found','absent','closed'].includes(match.status)
 const finish=()=>close(!row.website&&!!match&&!manual)
 const search='https://www.google.com/search?q='+encodeURIComponent(row.name+' '+row.market+' '+(row.phone||row.address))
 return <dialog ref={dialog} aria-label={t('Check website|Verificar sitio')} onCancel={e=>{e.preventDefault();finish()}}>
  <div className="modal checkBusiness">
   <button aria-label={t('Close|Cerrar')} className="icon x" onClick={finish}><X/></button>
   <small>{t('Website check|Verificación de sitio')} </small>
   <h2>{row.name}</h2><small>{row.address||row.market}</small>
   <section aria-live="polite" className="liveResult">
    <div className="between"><b translate="no">Google Maps</b><a href={match?.maps||mapsLink(row)} rel="noreferrer" target="_blank">{t('Open Maps|Abrir Maps')} <ExternalLink size={14}/></a></div>
    {!match?<div className="row"><LoaderCircle className="spin" size={17}/>{t('Checking this location…|Verificando ubicación…')}</div>:<>
      <strong>{t(statusText[match.status])}</strong>
      {match.name&&<div>{match.name}<small>{match.address}</small></div>}
      {match.website&&<a className="verifiedUrl" href={match.website} target="_blank" rel="noreferrer"><Globe2 size={16}/>{match.website}</a>}
      {match.credits?.map((c,i)=>c.uri?<a key={i} href={c.uri} rel="noreferrer" target="_blank">{c.name}</a>:<small key={i}>{c.name}</small>)}
      {manual&&<a className="btn mini" target="_blank" rel="noreferrer" href={mapsLink(row)}>{t('Review this location in Google Maps|Revisar la ubicación en Google Maps')} <ExternalLink size={14}/></a>}
      {['error','denied','setup','restriction','billing','disabled','referrer','ip','key'].includes(match.status)&&<button className="textLink" onClick={()=>{show(undefined);bump(retry+1)}}><RefreshCw size={14}/>{t('Try again|Reintentar')}</button>}
    </>}
   </section>
   {match&&<p>{match.status==='found'?t('Open the link to confirm it belongs to this business. Consider a redesign instead of a first website.|Abre el enlace para confirmar el negocio. Evalúa un rediseño si ya tiene sitio.'):
     manual?t('No automatic match confirmed. Compare the name and address in Maps and check for a website before outreach.|No se confirmó la coincidencia. Compara el nombre y la dirección en Maps y revisa si hay un sitio antes de contactar.'):
     match.status==='closed'?t('Confirm the location is open before contacting it.|Confirma que el negocio sigue abierto.'):
     t('A missing link does not prove there is no website. Verify the address and search the business name before outreach.|Un enlace ausente no confirma que no haya sitio. Verifica la dirección y busca el negocio antes de contactarlo.')}</p>}
   <a className="webSearch" href={search} target="_blank" rel="noreferrer"><Search size={15}/>{t('Search the web|Buscar en la web')}</a>
   <small>{t('Live check only. Only the original business record goes into your pipeline.|Consulta en vivo. Solo se guarda la ficha original en ventas.')}</small>
   <div className="actions">
    <button className="btn primary" onClick={finish}>{t('Done|Listo')}</button>
   </div>
   <small className="credit"><a href="/privacy.html#maps" target="_blank" rel="noreferrer">{t('Maps terms & privacy|Términos y privacidad')}</a></small>
  </div>
 </dialog>
}
type Report={domains?:{attempted:number,passed:number,unknown:number},at:string,attempted:number,redesign:number,strong:number,unknown:number,scope?:{market:string,category:string}}
export type Automation={counts?:Record<string,number>,running:boolean,error?:boolean,last?:Report,lastAudit?:Report,feeds?:{cityOK:boolean,mexicoOK:boolean,added:number},maps:boolean,mapsLimit:number}
type ScanProps={job?:Automation,t:Translate,refresh:()=>void,choose:(k:string)=>void,focus:string,market:string,category:string}
export function Scan({job,t,refresh,choose,focus,market,category}:ScanProps){
 const [busy,setBusy]=useState('')
 const [error,fail]=useState('')
 async function run(sites:boolean){
   setBusy(sites?'sites':'all');fail('')
   if(sites)choose('redesign')
   try{
    const query=sites?'?'+new URLSearchParams({mode:'outdated',market,category}):''
    const res=await fetch('/api/discover'+query,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(res.status===401)window.dispatchEvent(new Event('kc-expired'))
    else if(res.status===429)fail('Wait a minute before scanning again. Your results are still available.|Espera un minuto antes de volver a buscar. Tus resultados siguen disponibles.')
    else if(!res.ok)throw Error()
    else if((await res.json()).skipped)fail('A scan is already running. Results will refresh automatically.|Ya hay un análisis en curso. Los resultados se actualizarán automáticamente.')
   }catch{fail('Check the scan status shortly.|Revisa el estado en unos minutos.')}
   finally{setBusy('');refresh()}
 }
 const running=!!busy||!!job?.running
 const f=job?.feeds,last=job?.last,audit=job?.lastAudit
 const options=[
   ['all','All prospects|Todos los prospectos'],
   ['missing','No site detected|Sin sitio detectado'],
   ['redesign','Outdated sites|Sitios desactualizados'],
   ['directory','Needs review|Por revisar']
 ] as const
 const scope=[audit?.scope?.market,audit?.scope?.category].filter(Boolean).join(' · ')
 return <section className="card pad scanStatus">
   <div className="between">
    <div><h2>{t('Daily discovery|Prospección diaria')}</h2>
     <small>{t('Every morning · San Diego & Tijuana|Cada mañana · San Diego y Tijuana')}{last&&' · '+t('Last scan |Último análisis ')+stamp(last.at,t)}</small></div>
    <div className="row scanActions">
     <button className="btn mini" disabled={running||!job} onClick={()=>run(false)}>{busy==='all'?<LoaderCircle className="spin"/>:<RefreshCw/>}{t(last?'Check more leads|Revisar más prospectos':'Run discovery|Buscar prospectos')}</button>
     <button className="btn primary mini" disabled={running||!job} onClick={()=>run(true)}>{busy==='sites'?<LoaderCircle className="spin"/>:<ScanSearch/>}{t(busy==='sites'?'Checking sites…|Revisando sitios…':'Find outdated sites|Buscar sitios desactualizados')}</button>
    </div>
   </div>
   <div className="scanStats">{options.map(([key,title])=><button key={key} aria-pressed={(focus||'all')===key} onClick={()=>choose(key==='all'?'':key)}><b>{job?.counts?.[key]?.toLocaleString(t('en-US|es-MX'))??'—'}</b>{t(title)}</button>)}</div>
   <small>{t('Site scans use the selected market and industry. They check public homepages for dated layouts and mobile issues.|El análisis usa el mercado y el sector elegidos. Busca diseños antiguos y problemas de pantalla móvil en páginas de inicio públicas.')}</small>
   <div role="status">
    {running?<small className="scanReport">{t('Scan in progress. You can keep browsing.|Análisis en curso. Puedes seguir explorando.')}</small>:audit&&<small className="scanReport">
      {t('Last site scan|Último análisis web')}{scope&&' · '+scope} · {stamp(audit.at,t)} · {audit.attempted===0?t('No more sites due for review in this selection.|No quedan sitios pendientes en esta selección.'):
      <>{audit.attempted} {t('checked|revisados')} · <b>{audit.redesign} {t('flagged|detectados')}</b> · {audit.unknown} {t('inconclusive|sin resultado')}</>}
    </small>}
   </div>
   <small className="mapNote"><MapPin size={15}/>{job?.maps?t('Optional Google Maps checks per day|Consultas opcionales de Google Maps al día')+' · '+job.mapsLimit:t('Discovery works without Google Maps.|La prospección funciona sin Google Maps.')}</small>
   {(job?.error||error)&&<p className="error">{t(error||'Previous scan interrupted. Try again.|El último análisis se interrumpió. Reintenta.')}</p>}
   {f&&(!f.cityOK||!f.mexicoOK)&&<p className="error">{[!f.cityOK&&'San Diego',!f.mexicoOK&&'Tijuana'].filter(Boolean).join(', ')} · {t('Source unavailable on the last run.|Fuente no disponible en la última búsqueda.')}</p>}
 </section>
}
