import {useEffect,useState,useRef} from 'react'
import {LoaderCircle,ExternalLink,X,MapPin,Search,RefreshCw,Globe2} from 'lucide-react'
import {type Row} from './plan'

export type Audit={date:string,signals:string[],outcome:string,score?:number}
export type Business=Row&{audit?:Audit}
type Translate=(s:string)=>string
type Match={status:string,name?:string,address?:string,website?:string,maps?:string,credits?:{name:string,uri:string}[]}
const signals:Record<string,string>={
  identity:'Check that this website belongs to the business|Confirma que el sitio corresponde al negocio',
  mobile:'No device-width mobile viewport|Falta ajuste al ancho de pantalla móvil',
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
  limit:'Lookup limit reached|Se alcanzó el límite de consultas'
}
export const label=(audit:Audit,t:Translate)=>audit.signals.map(s=>t(signals[s]||s)).join(' · ')
export const stamp=(iso:string,t:Translate)=>new Date(iso).toLocaleString(t('en-US|es-MX'),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Tijuana'})
export const mapsLink=(r:Row)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.name+', '+(r.address||r.market))
export async function check(row:Row,action:string,signal?:AbortSignal){
 const res=await fetch('/api/prospect-review',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:row._id}),cache:'no-store'})
 if(res.status===401)window.dispatchEvent(new Event('kc-expired'))
 if(res.status===429)return {status:'limit'}
 if(!res.ok)throw Error()
 return res.json()
}
export function Verification({queue,ready,t,close,accept,readOnly}:{queue:Business[],ready:Business[],t:Translate,close:()=>void,accept:(rows:Business[])=>void,readOnly:boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [index,go]=useState(0)
 const [approved,set]=useState(ready)
 const [match,show]=useState<Match>()
 const [retry,bump]=useState(0)
 const row=queue[index]
 useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[])
 useEffect(()=>{
   const controller=new AbortController()
   check(row,'maps',controller.signal).then(v=>{if(!controller.signal.aborted)show(v)}).catch(()=>{if(!controller.signal.aborted)show({status:'error'})})
   return ()=>controller.abort()
 },[row,retry])
 const manual=!!match&&!['found','absent','closed'].includes(match.status)
 const last=index===queue.length-1
 function next(include:boolean){
   const all=include?[...approved,row]:approved
   if(last){if(all.length)accept(all);close();return}
   set(all);show(undefined);go(index+1)
 }
 const search='https://www.google.com/search?q='+encodeURIComponent(row.name+' '+row.market+' '+(row.phone||row.address))
 return <dialog ref={dialog} aria-label={t('Check website|Verificar sitio')} onCancel={e=>{e.preventDefault();close()}}>
  <div className="modal checkBusiness">
   <button aria-label={t('Close|Cerrar')} className="icon x" onClick={close}><X/></button>
   <small>{t('Website check|Verificación de sitio')} {queue.length>1&&(' · '+(index+1)+' / '+queue.length)}</small>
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
   {queue.length>1&&<small>{approved.length} {t('selected to add at the end|para agregar al terminar')}</small>}
   <div className="actions">
    {readOnly?<button className="btn primary" onClick={close}>{t('Done|Listo')}</button>:<>
     <button className="btn" onClick={()=>next(false)}>{!last?t('Skip|Omitir'):approved.length?t('Add |Agregar ')+approved.length:t('Cancel|Cancelar')}</button>
     <button className="btn primary" disabled={!match} onClick={()=>next(true)}>{!last?t('Include & next|Incluir y seguir'):approved.length?t('Add |Agregar ')+(approved.length+1):manual?t('Add unverified|Agregar sin verificar'):t('Add to pipeline|Agregar a ventas')}</button>
    </>}
   </div>
   <small className="credit"><a href="/privacy.html#maps" target="_blank" rel="noreferrer">{t('Maps terms & privacy|Términos y privacidad')}</a></small>
  </div>
 </dialog>
}
type Report={at:string,attempted:number,redesign:number,unknown:number,added:number}
export type Automation={counts?:Record<string,number>,running:boolean,error?:boolean,last?:Report,feeds?:{cityOK:boolean,mexicoOK:boolean,added:number},maps:boolean}
export function Scan({job,t,refresh,choose,focus}:{job?:Automation,t:Translate,refresh:()=>void,choose:(k:string)=>void,focus:string}){
 const [busy,setBusy]=useState(false)
 const [error,fail]=useState('')
 async function run(){
   setBusy(true);fail('')
   try{
    const res=await fetch('/api/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(res.status===401)window.dispatchEvent(new Event('kc-expired'))
    if(res.status===429)fail('Daily scan limit reached.|Límite diario de análisis alcanzado.')
    else if(!res.ok)throw Error()
    refresh()
   }catch{fail('Check the scan status shortly.|Revisa el estado en unos minutos.')}
   finally{setBusy(false)}
 }
 const running=busy||job?.running
 const f=job?.feeds,last=job?.last
 const options=[
   ['new',job?.counts?.new??f?.added,'New prospects|Nuevos prospectos'],
   ['checked',job?.counts?.checked??(last?last.attempted-last.unknown:null),'Sites assessed|Sitios evaluados'],
   ['redesign',job?.counts?.redesign??last?.redesign,'Redesign candidates|Posibles rediseños'],
   ['unknown',job?.counts?.unknown??last?.unknown,'Manual checks|Revisión manual']
 ] as const
 return <section className="card pad scanStatus">
   <div className="between">
    <div><h2>{t('Daily discovery|Prospección diaria')}</h2>
     <small>{t('Every morning · San Diego & Tijuana|Cada mañana · San Diego y Tijuana')}{last&&' · '+t('Last scan |Último análisis ')+stamp(last.at,t)}</small></div>
    <button className="btn mini" disabled={running||!job} onClick={run}>{running?<LoaderCircle className="spin"/>:<RefreshCw/>}{t(running?'Scanning…|Analizando…':last?'Scan more sites|Analizar más sitios':'Run discovery|Buscar prospectos')}</button>
   </div>
   <div className="scanStats">{options.map(([key,n,title])=><button key={key} aria-pressed={focus===key} onClick={()=>choose(key)}><b>{n??'—'}</b>{t(title)}</button>)}</div>
   <small>{t('New prospects from the last 7 days · Website assessments from the last 45 days|Prospectos nuevos de los últimos 7 días · Evaluaciones de los últimos 45 días')}</small>
   <small className="mapNote"><MapPin size={15}/>{job&&!job.maps?t('Places API key missing. Use the Maps links below.|Falta la clave de Places API. Usa los enlaces de Maps.'):t('Google Maps checks businesses with no website on file before you add them · 20 checks per day|Consulta en Google Maps antes de agregar negocios sin sitio registrado · 20 consultas al día')}</small>
   {(job?.error||error)&&<p className="error">{t(error||'Previous scan interrupted. Try again.|El último análisis se interrumpió. Reintenta.')}</p>}
   {f&&(!f.cityOK||!f.mexicoOK)&&<p className="error">{[!f.cityOK&&'San Diego',!f.mexicoOK&&'Tijuana'].filter(Boolean).join(', ')} · {t('Source unavailable on the last run.|Fuente no disponible en la última búsqueda.')}</p>}
 </section>
}
