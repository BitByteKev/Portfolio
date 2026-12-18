import {useEffect,useRef,useState,type ReactNode,type KeyboardEvent} from 'react'
import {X,Plus,SkipForward,ChevronLeft,Ban,Globe2,Mail,Phone,MapPin,Search,LoaderCircle,MessageSquareText,Keyboard} from 'lucide-react'
import {Draft,type Message} from './draft'
import {evidence,mapsLink,stamp,type Business} from './verification'

type Props={item?:Business,position:string,done:boolean,loading:boolean,busy:boolean,t:(s:string)=>string,
  draft?:Message,setDraft:(d:Message)=>void,add:()=>void,skip:()=>void,back?:()=>void,dismiss:()=>void,close:()=>void,notice:ReactNode}
const link=(s='')=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}}
// Keyboard-first review of the current results, one business at a time.
export function Triage({item,position,done,loading,busy,t,draft,setDraft,add,skip,back,dismiss,close,notice}:Props){
 const dialog=useRef<HTMLDialogElement>(null)
 const [writing,setWriting]=useState(false)
 const [generating,setGenerating]=useState(false)
 useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[])
 useEffect(()=>{setWriting(false)},[item?._id])
 const site=link(item?.website)
 function keys(e:KeyboardEvent){
   if((e.target as HTMLElement).closest('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey||!item||busy||loading)return
   const k=e.key.toLowerCase()
   if(k==='a'){e.preventDefault();if(!generating)add()}
   else if(k==='s'||k==='arrowright'){e.preventDefault();skip()}
   else if(k==='arrowleft'&&back){e.preventDefault();back()}
   else if(k==='x'){e.preventDefault();dismiss()}
   else if(k==='o'&&site){e.preventDefault();window.open(site,'_blank','noopener,noreferrer')}
   else if(k==='d'){e.preventDefault();setWriting(w=>!w)}
 }
 const reasons=item?.audit?evidence(item.audit,t):[]
 const unchecked=item?.checkType==='directory'
 const search=item?'https://www.google.com/search?q='+encodeURIComponent(item.name+' '+item.market+' '+(item.phone||item.address)):''
 return <dialog ref={dialog} className="triage" aria-label={t('Review prospects|Revisar prospectos')} onCancel={e=>{e.preventDefault();close()}} onKeyDown={keys}>
  <div className="modal">
   <button aria-label={t('Close|Cerrar')} className="icon x" onClick={close}><X/></button>
   <small>{t('Quick review|Revisión rápida')} · {position}</small>
   {loading?<div className="empty"><LoaderCircle className="spin"/>{t('Loading the next page…|Cargando la siguiente página…')}</div>:
    done||!item?<div className="empty"><h2>{t('That’s every result for these filters.|Revisaste todos los resultados de estos filtros.')}</h2><p>{t('Try another market, industry or preset, or run a new scan.|Prueba otro mercado, sector o filtro, o inicia un nuevo análisis.')}</p><button className="btn primary" onClick={close}>{t('Done|Listo')}</button></div>:<>
    <h2>{item.name}</h2>
    <small>{[item.category,item.market,item.distanceMiles?Number(item.distanceMiles).toFixed(1)+' mi':''].filter(Boolean).join(' · ')}</small>
    <div className="findings">
     {site?<span className="tag purple">{t(item.audit?.strength==='strong'?'Redesign candidate|Posible rediseño':'Review on mobile|Revisar en móvil')}</span>:unchecked?<span className="tag orange">{t('Needs review|Por revisar')}</span>:<span className="tag green">{t('No site detected|Sin sitio detectado')}</span>}
     {item.siteHealth&&<span className="tag gray">{t('Site health|Puntaje web')} · {item.siteHealth}/100</span>}
    </div>
    <div className="reach">
     {item.email&&<span><Mail size={14}/>{item.email}</span>}
     {item.phone&&<span><Phone size={14}/>{item.phone}</span>}
     {site&&<a href={site} target="_blank" rel="noreferrer"><Globe2 size={14}/>{t('Open site|Abrir sitio')} <kbd>O</kbd></a>}
     <a href={search} target="_blank" rel="noreferrer"><Search size={14}/>Google</a>
     <a href={mapsLink(item)} target="_blank" rel="noreferrer"><MapPin size={14}/>Maps</a>
    </div>
    <section className="why">
     {reasons.length?<><strong>{t('Why it was flagged|Motivos de la selección')}</strong><ul>{reasons.map(r=><li key={r}>{r}</li>)}</ul>{item.audit&&<small>{stamp(item.audit.date,t)} · {t('Confirm on a phone before contacting.|Confirma en un teléfono antes de contactar.')}</small>}</>:
      <small>{unchecked?t('No website listed in the directory. Search the name before assuming it needs a first website.|El directorio no incluye sitio web. Busca el nombre antes de ofrecer un primer sitio.'):t('No website found in the last check. The business may use another domain.|No se encontró sitio en la última revisión. El negocio podría usar otro dominio.')}</small>}
     <small>{item.address||item.market}</small>
    </section>
    {writing&&draft?<Draft key={item._id} row={item} draft={draft} t={t} onPending={setGenerating} onChange={setDraft}/>:
     <button className="textLink draftPeek" onClick={()=>setWriting(true)}><span><MessageSquareText size={14}/>{t('Edit draft|Editar mensaje')} · {draft?.language} <kbd>D</kbd></span><small>{draft?.subject}</small></button>}
    {notice}
    <div className="actions triageActions">
     <button className="btn mini" disabled={!back} onClick={back}><ChevronLeft/>{t('Back|Atrás')}</button>
     <span className="grow"/>
     <button className="btn mini" disabled={busy} onClick={dismiss} title={t('Hide this business from future results|Ocultar este negocio en futuras búsquedas')}><Ban/>{t('Not a fit|No conviene')} <kbd>X</kbd></button>
     <button className="btn mini" onClick={skip}><SkipForward/>{t('Skip|Omitir')} <kbd>S</kbd></button>
     <button className="btn primary" disabled={busy||generating} onClick={add}><Plus/>{t(busy?'Adding…|Agregando…':'Add to pipeline|Agregar a ventas')} <kbd>A</kbd></button>
    </div>
    <small className="keys"><Keyboard size={14}/>{t('A add · S skip · X not a fit · O open site · D draft · ← back|A agregar · S omitir · X no conviene · O abrir sitio · D mensaje · ← atrás')}</small>
   </>}
  </div>
 </dialog>
}
