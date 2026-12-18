import {useEffect,useState} from 'react'
import {Copy,Mail,RotateCcw,MessageCircle,Sparkles,LoaderCircle,Undo2} from 'lucide-react'
import {generateDraft,mailtoLink,whatsappLink,whatsappBody,draftInput,composeDraft,untouched} from './outreach.mjs'
import {type Row} from './plan'

export type Message={subject:string,body:string,language:string,whatsapp?:string,source?:string,detail?:string}
type Props={row:Row,draft:Message,t:(s:string)=>string,onChange:(d:Message)=>void,inCRM?:boolean,
  generate?:(language:string)=>Message,title?:string,note?:string,onContact?:(channel:string)=>void,
  onPending?:(pending:boolean)=>void,channel?:string,lastDate?:string}
const errors:Record<string,string>={
  limited:'AI limit reached. Try again later.|Límite de IA alcanzado. Intenta más tarde.',
  credits:'Check your Vercel AI Gateway credits.|Revisa tus créditos de Vercel AI Gateway.',
  access:'Check Vercel AI Gateway access.|Revisa el acceso a Vercel AI Gateway.',
  invalid:'AI returned an incomplete draft. Try again.|La IA devolvió un borrador incompleto. Inténtalo de nuevo.',
  unavailable:'AI is unavailable. You can edit the current drafts or retry.|IA no disponible. Puedes editar los borradores o reintentar.'
}
export function Draft({row,draft,t,onChange,inCRM=false,generate,title,note,onContact,onPending,channel,lastDate}:Props){
 const [notice,show]=useState('')
 const [edits,setEdits]=useState<Record<string,Message>>({})
 const [reset,ask]=useState(false)
 const [undo,setUndo]=useState<Message>()
 const [detail,setDetail]=useState(draft.detail||row.brandDetail||'')
 const [open,setOpen]=useState(false)
 const [chatTab,setChat]=useState(!row.email&&!!row.phone)
 const chat=channel==='WhatsApp'||(channel!=='Email'&&chatTab)
 const make=generate||((lang:string)=>generateDraft(row,lang))
 const stock=(d:Message)=>untouched(d,make(d.language))
 const [mode,setMode]=useState<'auto'|'rewrite'|'idle'>(()=>(row.id||row._id)&&stock(draft)?'auto':'idle')
 const pending=mode!=='idle'
 const [error,setError]=useState('')
 const input=draftInput(row,draft.language,!!generate,detail)
 const context=JSON.stringify([row.id||row._id,row.contact,input,draft,lastDate])

 useEffect(()=>{
   if(!pending)return
   onPending?.(true)
   return ()=>onPending?.(false)
 },[pending,onPending])

 // Only the open draft can start a request. Leaving, switching languages or
 // typing cancels it, including the short delay while skipping through leads.
 useEffect(()=>{
   if(mode==='idle')return
   const ctrl=new AbortController()
   const timer=setTimeout(async()=>{
     try{
       const response=await fetch('/api/draft',{method:'POST',headers:{'Content-Type':'application/json'},
         body:JSON.stringify(input),signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(22000)])})
       if(ctrl.signal.aborted)return
       if(response.status===401){window.dispatchEvent(new Event('kc-expired'));return}
       const result=await response.json()
       if(ctrl.signal.aborted)return
       if(!response.ok){setError(errors[result.error]||errors.unavailable);return}
       if(mode==='rewrite')setUndo(draft)
       onChange(composeDraft(row,input,result,lastDate))
     }catch{if(!ctrl.signal.aborted)setError(errors.unavailable)}
     finally{if(!ctrl.signal.aborted)setMode('idle')}
   },mode==='auto'?350:0)
   return ()=>{ctrl.abort();clearTimeout(timer)}
 },[context,mode])

 function change(d:Message){
   setMode('idle');ask(false);show('');setError('');setUndo(undefined);onChange(d)
 }
 function edit(fields:Partial<Message>){
   change({...draft,whatsapp:whatsappBody(draft),...fields,source:'edited'})
 }
 function select(lang:string){
   if(lang===draft.language)return
   setEdits({...edits,[draft.language]:draft})
   const next=edits[lang]||make(lang)
   change(next)
   if(stock(next))setMode('auto')
 }
 function selectChannel(isChat:boolean){
   setChat(isChat);onContact?.(isChat?'WhatsApp':'Email');show('');ask(false)
 }
 const body=chat?whatsappBody(draft):draft.body
 const words=body.trim()?body.trim().split(/\s+/).length:0
 const long=words>(chat?65:120)
 const mail=draft.subject.trim()&&draft.body.trim()?mailtoLink(row,draft):''
 const wa=body.trim()?whatsappLink(row,draft):''
 const ai=draft.source==='ai'||draft.source==='homepage'
 async function copy(subject:boolean){
   try{
     await navigator.clipboard.writeText(subject?draft.subject:body)
     if(!subject)onContact?.(chat?'WhatsApp':'Email')
     show(subject?'Subject copied|Asunto copiado':'Message copied|Mensaje copiado')
   }catch{show('Select the text to copy it manually.|Selecciona el texto para copiarlo manualmente.')}
 }
 return <section className="draftBox wide">
  <div className="between"><strong><Mail size={16}/>{t(title||(row.source==='portfolio'?'Reply draft|Borrador de respuesta':'Outreach draft|Mensaje de presentación'))}</strong>
   <div className="draftLanguages" role="group" aria-label={t('Message language|Idioma del mensaje')}>
    {['EN','ES'].map(l=><button key={l} type="button" aria-pressed={l===draft.language} onClick={()=>select(l)}>{l}</button>)}
   </div>
  </div>
  <div className="between">
   <div className="draftLanguages" role="group" aria-label={t('Message channel|Canal del mensaje')}>
    <button type="button" aria-pressed={!chat} onClick={()=>selectChannel(false)}><Mail size={14}/>{t('Email|Correo')}</button>
    <button type="button" aria-pressed={chat} onClick={()=>selectChannel(true)}><MessageCircle size={14}/>WhatsApp</button>
   </div>
   <div className="draftActions">
    {undo&&!pending&&<button className="textLink" type="button" onClick={()=>{setDetail(undo.detail||'');change(undo)}}><Undo2 size={14}/>{t('Undo|Deshacer')}</button>}
    <button className="textLink" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{t('Brand detail|Detalle de marca')}{detail?' •':''}</button>
    {pending?<button type="button" className="textLink" onClick={()=>setMode('idle')}>{t('Cancel|Cancelar')}</button>:
     <button className="btn mini aiWrite" type="button" onClick={()=>{ask(false);setError('');show('');setMode('rewrite')}}><Sparkles size={14}/>{t(ai||draft.source==='edited'?'Rewrite both|Reescribir ambos':'Write with AI|Escribir con IA')}</button>}
   </div>
  </div>
  {open&&<label>{t('Public fact for the AI to use in both messages|Dato público para la IA en ambos mensajes')}
    <input maxLength={240} placeholder={t('For example, Friday pickups for garden bouquets|Por ejemplo, ramos de jardín para recoger los viernes')}
      value={detail} onChange={e=>{setMode('idle');setDetail(e.target.value)}} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/>
    <small>{t('Generate again to apply. Leave out private information.|Vuelve a generar para aplicar. Omite información privada.')}</small>
  </label>}
  <small role="status" className={'draftState'+(error?' error':'')}>
   {pending?<><LoaderCircle className="spin" size={14}/>{t('Writing email and WhatsApp drafts…|Redactando correo y WhatsApp…')}</>:
    error?t(error):ai?<><Sparkles size={14}/>{t(draft.source==='homepage'?'AI draft based on the business profile and homepage|Borrador de IA basado en el perfil y sitio del negocio':
     row.source==='portfolio'?'AI draft based on the requested service|Borrador de IA basado en el servicio solicitado':'AI draft based on the business profile|Borrador de IA basado en el perfil del negocio')}</>:
     t(stock(draft)||draft.source==='template'?'Standard draft|Borrador estándar':'Custom draft|Borrador personalizado')}
  </small>
  {!generate&&row.source!=='portfolio'&&<small className="draftHint">{t('This message says you already made their site. Have the link ready before you send it.|Este mensaje dice que ya hiciste su sitio. Ten el enlace listo antes de enviarlo.')}</small>}
  {!chat&&<label>{t('Subject|Asunto')}<input lang={draft.language.toLowerCase()} maxLength={300} value={draft.subject} onChange={e=>edit({subject:e.target.value})}/></label>}
  <label><span className="between">{t('Message|Mensaje')}<small className={long?'long':''}>{words} {t(words===1?'word|palabra':'words|palabras')}{long?' · '+t('consider trimming|conviene acortarlo'):''}</small></span>
   <textarea className={chat?'chatBody':''} lang={draft.language.toLowerCase()} rows={chat?5:8} maxLength={4500} value={body}
    onChange={e=>edit(chat?{whatsapp:e.target.value}:{body:e.target.value})}/></label>
  {(!draft.subject.trim()||!draft.body.trim())?<small className="error">{t('Complete the email subject and message to save.|Completa el asunto y el mensaje del correo para guardar.')}</small>:
   !whatsappBody(draft).trim()&&<small className="error">{t('Complete the WhatsApp message to save.|Completa el mensaje de WhatsApp para guardar.')}</small>}
  <div className="draftActions">
    {!pending&&!chat&&mail&&<a className="btn primary mini" href={mail} onClick={()=>onContact?.('Email')}><Mail/>{t('Open in email|Abrir en correo')}</a>}
    {!pending&&chat&&wa&&<a className="btn primary mini" href={wa} target="_blank" rel="noreferrer" onClick={()=>onContact?.('WhatsApp')}><MessageCircle/>{t('Open WhatsApp|Abrir WhatsApp')}</a>}
    <button className={'btn mini'+((chat?wa:mail)?'':' primary')} type="button" disabled={pending||!body.trim()} onClick={()=>copy(false)}><Copy/>{t('Copy message|Copiar mensaje')}</button>
    {!chat&&<button className="btn mini" type="button" disabled={pending||!draft.subject.trim()} onClick={()=>copy(true)}>{t('Copy subject|Copiar asunto')}</button>}
    <button type="button" className="textLink" disabled={pending} onClick={()=>{if(!reset){ask(true);return}setEdits({});change({...make(draft.language),source:'template',detail})}}><RotateCcw size={13}/>{reset?t('Reset both drafts?|¿Restablecer ambos?'):t('Reset|Restablecer')}</button>
  </div>
  <small role="status">{notice?t(notice):t(note||(inCRM?'Saving keeps both drafts in this language. Nothing is sent.|Se guardan ambos borradores en este idioma. No se envía nada.':'Add to the pipeline to keep both drafts. Nothing is sent.|Agrega el prospecto a ventas para guardar ambos borradores. No se envía nada.'))}</small>
 </section>
}
