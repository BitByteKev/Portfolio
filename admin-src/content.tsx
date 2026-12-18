import {useLayoutEffect,useRef,useState} from 'react'
import {Check,Copy,LoaderCircle,Pencil,Sparkles,Undo2} from 'lucide-react'
import type {Row} from './plan'
import {aiErrors} from './ai'
import {draftChanges,draftRequest,hasContent,ideaDefaults,ideaFromSuggestion} from './content.mjs'

type Translate=(text:string)=>string
type Suggestion={titleEN:string,titleES:string,brief:string}

function useContent(input:Row,onPending?:(pending:boolean)=>void){
  const [pending,setBusy]=useState(false)
  const [error,setError]=useState('')
  const active=useRef<AbortController|null>(null)
  const body=JSON.stringify(input)
  useLayoutEffect(()=>{
    setBusy(false)
    setError('')
    return ()=>{
      active.current?.abort()
      onPending?.(false)
    }
  },[body,onPending])

  function setPending(value:boolean){
    setBusy(value)
    onPending?.(value)
  }
  function cancel(){
    active.current?.abort()
    setPending(false)
  }
  async function run<T,>(apply:(value:T)=>void){
    active.current?.abort()
    const controller=new AbortController()
    active.current=controller
    setPending(true)
    setError('')
    try{
      const res=await fetch('/api/content',{method:'POST',headers:{'Content-Type':'application/json'},body,
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(23000)])})
      if(controller.signal.aborted)return
      if(res.status===401){window.dispatchEvent(new Event('kc-expired'));return}
      const result=await res.json()
      if(controller.signal.aborted)return
      if(!res.ok){setError(aiErrors[result.error]||aiErrors.unavailable);return}
      apply(result)
    }catch{if(!controller.signal.aborted)setError(aiErrors.unavailable)}
    finally{if(!controller.signal.aborted)setPending(false)}
  }
  return {run,pending,error,cancel}
}

export function Brainstorm({t,edit,add,busy}:{t:Translate,edit:(row:Row)=>void,add:(rows:Row[])=>void,busy:boolean}){
  const [brief,setBrief]=useState('')
  const [platform,setPlatform]=useState(ideaDefaults.platform)
  const [ideas,setIdeas]=useState<Row[]>([])
  const [selected,select]=useState<Row[]>([])
  const {run,pending,error,cancel}=useContent({mode:'ideas',brief,platform,language:t('EN|ES')})
  function generate(){
    run<{ideas:Suggestion[]}>(result=>{
      setIdeas(result.ideas.map(idea=>ideaFromSuggestion(idea,platform)))
      select([])
    })
  }
  function reset(){
    setIdeas([])
    select([])
  }
  return <div className="brainstorm">
    <h2><Sparkles size={20}/>{t('Brainstorm with AI|Generar ideas con IA')}</h2>
    <div className="fields">
      <label className="wide">{t('Topic or audience (optional)|Tema o público (opcional)')}
        <textarea rows={2} maxLength={480} value={brief} disabled={busy}
          placeholder={t('Try “Getting more requests for quotes”|Ejemplo, cómo recibir más solicitudes de cotización')}
          onChange={e=>{setBrief(e.target.value);reset()}}/>
      </label>
      <label className="wide">{t('Platforms|Plataformas')}
        <input maxLength={150} value={platform} disabled={busy} onChange={e=>{setPlatform(e.target.value);reset()}}/>
      </label>
      <small className="wide">{t('Use public details only. Leave the topic blank for ideas about KC Digital.|Usa solo datos públicos. Deja el tema en blanco para obtener ideas sobre KC Digital.')}</small>
      <div className="wide draftActions">
        {pending?<><small role="status" className="draftState"><LoaderCircle className="spin" size={16}/>{t('Finding three angles…|Preparando tres propuestas…')}</small>
          <button type="button" className="textLink" onClick={cancel}>{t('Cancel|Cancelar')}</button></>:
          <button type="button" className={'btn '+(ideas.length?'aiWrite':'primary')} disabled={busy} onClick={generate}>
            <Sparkles/>{t(ideas.length?'Try again|Generar otras':'Generate 3 ideas|Generar 3 ideas')}</button>}
      </div>
      {error&&<small className="wide error" role="alert">{t(error)}</small>}
    </div>
    {!!ideas.length&&<>
      <small className="ideaHint" role="status">{t('Select ideas to save, or choose one to edit and draft.|Selecciona ideas para guardar o elige una para editar y redactar.')}</small>
      {ideas.map(row=><label className="ideaChoice" key={row.name}>
        <input type="checkbox" checked={selected.includes(row)} disabled={busy||pending}
          onChange={e=>select(e.target.checked?[...selected,row]:selected.filter(item=>item!==row))}/>
        <span><strong>{t(row.name)}</strong><small>{row.brief}</small></span>
      </label>)}
      <div className="actions">
        {selected.length===1&&<button type="button" className="btn" disabled={busy||pending} onClick={()=>edit(selected[0])}>
          <Pencil/>{t('Edit & draft|Editar y redactar')}</button>}
        <button type="button" className="btn primary" disabled={busy||pending||!selected.length} onClick={()=>add(selected)}>
          <Check/>{t(busy?'Saving…|Guardando…':'Add selected|Agregar selección')}{selected.length?' ('+selected.length+')':''}</button>
      </div>
    </>}
  </div>
}

type WriterProps={row:Row,t:Translate,onChange:(patch:Row)=>void,onPending:(pending:boolean)=>void,busy:boolean}

export function ContentWriter({row,t,onChange,onPending,busy}:WriterProps){
  const input=draftRequest(row)
  const {run,pending,error,cancel}=useContent(input,onPending)
  const [tab,setTab]=useState(t('EN|ES'))
  const [manual,setManual]=useState(false)
  const [undo,setUndo]=useState<Row>()
  const [notice,setNotice]=useState('')
  const both=input.language==='EN + ES'
  const language=both?tab:input.language
  const script='script'+language,caption='caption'+language
  const filled=hasContent(row)
  const replacing=both?filled:!!(row[script]?.trim()||row[caption]?.trim())
  const show=manual||filled

  function generate(){
    setNotice('')
    run<Row>(result=>{
      const {next,previous}=draftChanges(row,input.language,result)
      setUndo(previous)
      onChange(next)
      setNotice(both?'English and Spanish drafts ready.|Borradores en inglés y español listos.':'Draft ready.|Borrador listo.')
    })
  }
  function change(key:string,value:string){
    cancel()
    setUndo(undefined)
    setNotice('')
    setManual(true)
    onChange({[key]:value})
  }
  async function copy(key:string){
    try{
      await navigator.clipboard.writeText(row[key])
      setNotice(key===script?'Script copied.|Guion copiado.':'Caption copied.|Texto copiado.')
    }catch{setNotice('Select the text to copy it manually.|Selecciona el texto para copiarlo manualmente.')}
  }
  function field(key:string,label:string,rows:number){
    return <div className="copyField">
      <div className="between"><label htmlFor={key}>{t(label)}</label>
        <button type="button" className="textLink" disabled={!row[key]?.trim()}
          aria-label={t(key===script?'Copy script|Copiar guion':'Copy caption|Copiar texto')} onClick={()=>copy(key)}><Copy size={14}/>{t('Copy|Copiar')}</button></div>
      <textarea id={key} lang={language.toLowerCase()} rows={rows} maxLength={4500} value={row[key]||''}
        disabled={busy} onChange={e=>change(key,e.target.value)}/>
    </div>
  }
  return <section className="draftBox contentWriter wide">
    <div className="between">
      <strong><Sparkles size={16}/>{t('Script & caption|Guion y texto para redes')}</strong>
      {show&&both&&<div className="draftLanguages" role="group" aria-label={t('Draft language|Idioma del borrador')}>
        {['EN','ES'].map(lang=><button type="button" key={lang} aria-pressed={tab===lang} onClick={()=>{setTab(lang);setNotice('')}}>{lang}</button>)}
      </div>}
    </div>
    <label>{t('Creative brief (optional)|Descripción creativa (opcional)')}
      <textarea rows={2} value={input.brief} maxLength={480} disabled={busy}
        placeholder={t('Audience, key facts, tone or what to show on camera|Público, datos clave, tono o qué mostrar en cámara')}
        onChange={e=>{setNotice('');onChange({brief:e.target.value})}}/>
    </label>
    <small>{t('AI uses the title, brief, platforms and language. Keep private details in Notes.|La IA usa el título, la descripción, las plataformas y el idioma. Guarda los datos privados en Notas.')}</small>
    <div className="draftActions">
      {pending?<><small role="status" className="draftState"><LoaderCircle className="spin" size={16}/>{t('Writing…|Redactando…')} {input.language}</small>
        <button type="button" className="textLink" onClick={cancel}>{t('Cancel|Cancelar')}</button></>:
        <button type="button" className="btn mini aiWrite" disabled={busy||!input.title.trim()} onClick={generate}>
          <Sparkles size={14}/>{t(replacing?'Regenerate|Volver a generar':'Write with AI|Escribir con IA')} · {input.language}</button>}
      {!show&&!pending&&<button type="button" className="textLink" onClick={()=>setManual(true)}>{t('Write manually|Escribir a mano')}</button>}
      {undo&&!pending&&<button type="button" className="textLink" disabled={busy} onClick={()=>{onChange(undo);setUndo(undefined);setNotice('')}}>
        <Undo2 size={14}/>{t('Undo|Deshacer')}</button>}
    </div>
    {error?<small role="alert" className="error">{t(error)}</small>:
      !input.title.trim()?<small>{t('Enter a title to start writing with AI.|Agrega un título para escribir con IA.')}</small>:
      notice&&<small role="status">{t(notice)}</small>}
    {show&&<>
      {field(script,'Video script|Guion del video',7)}
      {field(caption,'Post caption|Texto de la publicación',4)}
      <small>{t('Review before saving. Nothing is published automatically.|Revisa antes de guardar. No se publica nada automáticamente.')}</small>
    </>}
  </section>
}
