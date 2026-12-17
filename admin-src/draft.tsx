import {useState} from 'react'
import {Copy,Mail,RotateCcw,ExternalLink} from 'lucide-react'
import {generateDraft,languageFor} from './outreach.mjs'
import {type Row} from './plan'

export type Message={subject:string,body:string,language:string,angle?:string}
export function Draft({row,draft,t,onChange,inCRM=false}:{row:Row,draft:Message,t:(s:string)=>string,onChange:(d:Message)=>void,inCRM?:boolean}){
 const [notice,show]=useState('')
 const [edits,setEdits]=useState<Record<string,Message>>({})
 const [reset,ask]=useState(false)
 const change=(d:Message)=>{ask(false);show('');onChange(d)}
 const angle=draft.angle||'brand'
 function select(lang:string,nextAngle:string){
   if(lang===draft.language&&nextAngle===angle)return
   setEdits({...edits,[draft.language+angle]:draft})
   change(edits[lang+nextAngle]||generateDraft(row,lang,nextAngle))
 }
 async function copy(subject:boolean){
   try{
     await navigator.clipboard.writeText(subject?draft.subject:draft.body)
     show(subject?'Subject copied|Asunto copiado':'Message copied|Mensaje copiado')
   }catch{show('Select the text to copy it manually.|Selecciona el texto para copiarlo manualmente.')}
 }
 const language=languageFor(row)
 const source=row.outreachFor===row.name&&/^https:\/\//.test(row.outreachSource||'')?row.outreachSource:''
 return <section className="draftBox wide">
  <div className="between"><strong><Mail size={16}/>{t(row.source==='portfolio'?'Reply draft|Borrador de respuesta':'Outreach draft|Mensaje de presentación')}</strong>
   <div className="draftLanguages" role="group" aria-label={t('Message language|Idioma del mensaje')}>
    {['EN','ES'].map(l=><button key={l} type="button" aria-pressed={l===draft.language} onClick={()=>select(l,angle)}>{l}</button>)}
   </div>
  </div>
  {row.source!=='portfolio'&&<div className="draftAngles" role="group" aria-label={t('Opening|Enfoque')}>
    <button type="button" aria-pressed={angle==='brand'} onClick={()=>select(draft.language,'brand')}>{t('Brand line|Frase de marca')}</button>
    <button type="button" aria-pressed={angle==='trust'} onClick={()=>select(draft.language,'trust')}>{t('Customer trust|Confianza del cliente')}</button>
  </div>}
  {source&&<a href={source} target="_blank" rel="noreferrer" className="textLink draftSource"><ExternalLink size={14}/>{t('Check source|Ver fuente')}</a>}
  <label>{t('Subject|Asunto')}<input lang={draft.language.toLowerCase()} maxLength={300} value={draft.subject} onChange={e=>change({...draft,subject:e.target.value})}/></label>
  <label>{t('Message|Mensaje')}<textarea lang={draft.language.toLowerCase()} rows={9} maxLength={4500} value={draft.body} onChange={e=>change({...draft,body:e.target.value})}/></label>
  <div className="draftActions">
    <button className="btn primary mini" type="button" disabled={!draft.body.trim()} onClick={()=>copy(false)}><Copy/>{t('Copy message|Copiar mensaje')}</button>
    <button className="btn mini" type="button" disabled={!draft.subject.trim()} onClick={()=>copy(true)}>{t('Copy subject|Copiar asunto')}</button>
    <button type="button" className="textLink" onClick={()=>{if(!reset){ask(true);return}setEdits({});change(generateDraft(row,draft.language||language,angle))}}><RotateCcw size={13}/>{reset?t('Discard edits?|¿Descartar cambios?'):t('Reset|Restablecer')}</button>
  </div>
  <small role="status">{notice?t(notice):t(inCRM?'Saving keeps the selected draft only. Nothing is sent.|Solo se guarda el borrador seleccionado. No se envía nada.':'Add to the pipeline to keep this draft. Nothing is sent.|Agrega el prospecto a ventas para guardar este borrador. No se envía nada.')}</small>
 </section>
}
