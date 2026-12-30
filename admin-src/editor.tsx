"use client"
import {contactType,dailyTarget,firstLogs,outcome,outreachChannels} from './conversions.mjs'
import {evidence} from './verification'
import {Draft} from './draft'
import {ContentWriter} from './content'
import {draftFor,draftFields,generateDraft,completeDraft,untouched,undeliverable} from './outreach.mjs'
import {serviceLabels,timelineLabels} from './portfolio'
import {useState} from 'react'
import {Trash2,Check} from 'lucide-react'
import {type Key,type Data,type Row,ids,stages,categories,planRate,planPayment} from './plan'

export type Edit={key:Key,row:Row}
export const names:Record<Key,string>={
  budgets:"Budget|Presupuesto",people:"Contact|Contacto",payments:"Payment|Pago",projects:"Project|Proyecto",tasks:"Task|Tarea",touches:"Outreach|Contacto de ventas",hours:"Time entry|Registro de tiempo",ideas:"Content idea|Idea de contenido",goals:"Milestone|Objetivo",services:"Service|Servicio",schedule:"Weekly schedule|Horario semanal",options:"Settings|Configuración"
}
export function Editor({edit,data,t,save,close,day,busy}:{edit:Edit,data:Data,t:(s:string)=>string,save:(key:Key,row:Row,remove?:boolean)=>void,close:()=>void,day:string,busy:boolean}){
 const {key,row}=edit
 const client=key==='people'&&row.stage==='won'
 const [r,update]=useState<Row>(()=>{
   if(key==='options')return {dailyChannel:'all',...row,daily:String(dailyTarget(row.daily))}
   if(key==='people'&&row.stage==='lost')return {...row,closedOutcome:outcome(row)}
   if(key==='touches'&&row.person){
     const activity={...row,channel:row.channel?.split('|')[0]}
     if(row.contactType)return activity
     if(!row.id)return {...activity,contactType:contactType(data,row)}
     const first=firstLogs(data.touches,day).get(row.person)
     return {...activity,contactType:first?.id===row.id?'first':'followup'}
   }
   return key==='ideas'&&!row.language?{...row,language:'EN + ES'}:{...row}
 })
 const [confirm,setConfirm]=useState(false)
 const [writing,setWriting]=useState(false)
 const [error,setError]=useState('')
 const plans=data.services.filter(x=>x.kind==='plan')
 const packages=data.services.filter(x=>x.kind==='project')
 const owners=['Kevin',data.options[0].partner,'Both|Ambos'].filter(Boolean)
 const activePlan=plans.find(x=>x.id===r.plan)
 const immutable=['services','goals','schedule','options'].includes(key)
 const linked=key==='people'&&!!row.id&&[...data.payments,...data.projects,...data.touches].some(p=>p.person===row.id)
 function set(k:string,value:string){
   const a={...r,[k]:value}
   if(key==='touches'&&(k==='person'||!r.id&&k==='date'))a.contactType=contactType(data,a)
   if(key==='people'){
     if(k==='stage'){
       if(value==='lost')a.closedOutcome=outcome(row)
       else delete a.closedOutcome
     }
     if(k==='plan'||k==='currency'||k==='billing'){
       const chosen=plans.find(p=>p.id===a.plan)
       if(chosen){
         const currency=a.currency||(r.market==='Tijuana'?'MXN':'USD')
         Object.assign(a,planRate(chosen,row,currency,a.billing))
         a.start=a.start||day.slice(0,7)
       }else delete a.billing
     }
     if(['market','name','contact','language','industry'].includes(k)&&r.outreachLanguage){
       const auto=generateDraft(r,r.outreachLanguage)
       // Don't keep an automatically written pitch addressed to a previous
       // business or recipient. Hand edits stay intact.
       if(untouched(draftFor(r),auto)||['ai','homepage','template'].includes(r.outreachSource)){
         const next=generateDraft(a,k==='language'&&['EN','ES'].includes(value)?value:k==='market'?undefined:r.outreachLanguage)
         Object.assign(a,draftFields({...next,detail:r.brandDetail,source:r.outreachSource==='template'?'template':''},r))
       }
     }
     if(k==='market'&&['Tijuana','San Diego'].includes(value))a.language=value==='Tijuana'?'ES':'EN'
   }
   if(key==='projects'&&(k==='service'||k==='currency')){
     const service=packages.find(p=>p.id===a.service)
     if(service)a.amount=service[(a.currency||'USD').toLowerCase()]
   }
   if(key==='payments'&&k==='status'&&value==='paid')a.date=day
   if(key==='payments'&&['person','kind','billing','currency'].includes(k)){
      const p=data.people.find(p=>p.id===a.person)
      if(a.kind!=='plan')delete a.billing
      else if(p?.plan){
        const chosen=plans.find(plan=>plan.id===p.plan)
        if(k==='person'||k==='kind')Object.assign(a,planPayment(p))
        else if(chosen)Object.assign(a,planRate(chosen,p,a.currency,a.billing))
      }
   }
   if(k==='name')delete a.original
   update(a);setError('')
 }
 function input(k:string,label:string,type='text',required=false,full=false,min=0){
   const v=r[k]||''
   return <label className={full?'wide':''}>{t(label)}{required?' *':''}<input type={type} autoComplete="off" required={required} value={type==='text'?t(v):v} onChange={e=>set(k,e.target.value)} min={type==='number'?min:undefined} step={type==='number'?k==='daily'?'1':'0.01':undefined} max={type==='date'&&(['touches','hours'].includes(key)||k==='date'&&key==='payments'&&r.status==='paid')?day:undefined} maxLength={150}/></label>
 }
 function select(k:string,label:string,list:(string|string[])[],required=false,full=false){
  return <label className={full?'wide':''}>{t(label)}{required?' *':''}<select required={required} value={r[k]||(k==='billing'?'monthly':'')} onChange={e=>set(k,e.target.value)}>
   <option value="" disabled={required}>{required?t('Choose…|Seleccionar…'):'—'}</option>
   {list.map(it=>{const [value,label]=typeof it==='string'?[it,it]:it;return <option key={value} value={value}>{t(label)}</option>})}</select></label>
 }
 const who=(required=false)=>select('person','Business|Empresa',data.people.map(p=>[p.id,p.name]),required,true)
 const billing=()=>select('billing','Billing cycle|Frecuencia de cobro',[['monthly','Monthly|Mensual'],['yearly','Yearly|Anual']],true,true)
 const owner=select('owner','Owner|Responsable',owners)
 const title=(label:string)=>input('name',label,'text',true,true)
 const date=(label:string,required=false)=>input('date',label,'date',required)
 const amount=(label='Amount|Importe',required=true,convert=true)=><>{select('currency','Currency|Moneda',['USD','MXN'],true)}{input('amount',label,'number',required,false,required ? .01 : 0)}
 {r.currency==='MXN'&&convert&&<>{input('equivalent','USD equivalent for reporting|Equivalente en USD para informes','number',true,true,.01)}<small className="wide">{t('Enter the USD value agreed for this record. No automatic conversion.|Ingresa el valor en USD acordado. No hay conversión automática.')}</small></>}</>
 const check=(k:string,label:string)=><label className="checkLine wide"><input type="checkbox" checked={!!r[k]} onChange={e=>set(k,e.target.checked?'yes':'')}/>{t(label)}</label>
 const type=key==='people'?(client?'Client|Cliente':row.id?'Contact|Contacto':'Lead|Prospecto'):names[key]
 function commit(){
    if(writing)return
    if(confirm){save(key,r,true);return}
    if(!r.name?.trim()&&['people','tasks','projects','payments','ideas','options','services','goals','schedule'].includes(key)){setError(t('Enter a name.|Escribe un nombre.'));return}
    if(key==='ideas'&&r.name.split('|').some(part=>!part.trim())){setError(t('Complete both titles.|Completa ambos títulos.'));return}
    if(key==='people'&&r.plan&&r.end&&r.end<r.start){setError(t('End month must be on or after the start month.|Revisa el mes final.'));return}
    if(key==='people'&&r.plan&&r.stage!=='won'&&!r.end){setError(t('Set a last billing month or remove the plan before moving this client.|Indica el último mes de cobro o quita el plan antes de mover al cliente.'));return}
    if(key==='hours'&&+r.amount>24){setError(t('Use 24 hours or less.|Ingresa 24 horas o menos.'));return}
    if(key==='people'&&r.outreachLanguage&&!completeDraft(draftFor(r))){
      setError(t('Complete the message or reset the draft.|Completa el mensaje o restablece el borrador.'));return
    }
    save(key,r)
 }
 return <form className={key==='ideas'?'ideaEditor':undefined} onSubmit={e=>{e.preventDefault();commit()}}>
   <h2>{!immutable?t(row.id?'Edit |Editar ':'Add |Agregar ')+t(type).toLowerCase():t(type)}</h2>
   {confirm?<div className="confirm">{t('Delete this record permanently?|¿Eliminar este registro de forma permanente?')} <b>{t(r.name||r.date)}</b></div>:<div className="fields">
   {key==='people'&&<>
      {r.source==='portfolio'&&<section className="webQuote wide">
        <div className="between"><b>kcdigital.pro</b><time>{new Date(r.received).toLocaleString(t('en-US|es-MX'),{timeZone:'America/Tijuana',dateStyle:'medium',timeStyle:'short'})}</time></div>
        <strong>{t(serviceLabels[r.requestType])} · {t(timelineLabels[r.timeline])}</strong>
        <p dir="auto">{r.inquiry}</p>
        {r.email&&<a href={'mailto:'+encodeURIComponent(r.email).replace('%40','@')}>{r.email}</a>}
      </section>}
      {(r.source==='coast'||r.source==='discovery')&&<section className="webQuote wide">
        <div className="between"><b>{r.source==='coast'?'Coast Prospect':t('Daily discovery|Prospección diaria')}</b><small>{r.sourceRelease}</small></div>
        <strong>{r.industry}</strong><p>{r.address}</p>
        {r.checkType==='directory'&&<small>{t('Website needs review · No site listed in the directory|Sitio por revisar · Sin sitio en el directorio')}</small>}
        {r.qualifiedAt&&<small>{r.website?t('Site health|Puntaje web')+' · '+r.siteHealth+'/100':t('No site detected|Sin sitio detectado')} · {r.qualifiedAt.slice(0,10)}</small>}
        {r.website&&r.auditSignals&&<small>{evidence({signals:r.auditSignals.split(','),copyrightYear:Number(r.copyrightYear)},t).join(' · ')}</small>}
        {/^https?:\/\//i.test(r.website)&&<a href={r.website} target="_blank" rel="noreferrer">{r.website}</a>}
        <small>{[r.sourceRelease&&'Overture Maps',r.providers,r.sourceId].filter(Boolean).join(' · ')}</small>
      </section>}
      {r.name?.trim()&&!['won','lost'].includes(r.stage)&&<Draft row={r} draft={draftFor(r)} t={t} inCRM onPending={setWriting} onChange={d=>update(prev=>({...prev,...draftFields(d,prev)}))}/>}
      {title('Business name|Empresa')}
      {!r.directoryId&&r.source!=='portfolio'&&input('industry','Industry|Sector','text',false,true)}
      {select('stage','Stage|Etapa',ids.map((id,i)=>[id,stages[i]]),true)}
      {r.stage==='lost'&&select('closedOutcome','Before closing|Antes del cierre',[['none','No interest recorded|Sin interés registrado'],['qualified','Qualified|Calificado'],['won','Client|Cliente']],true)}
      {select('market','Market|Mercado',['San Diego','Tijuana','Other|Otro'])}
      {input('contact','Contact name|Nombre de contacto')}{select('language','Language|Idioma',['EN','ES','EN + ES'])}
      {input('email','Email|Correo','email')}{input('phone','Phone or WhatsApp|Teléfono o WhatsApp','tel')}
      {r.email&&<label className="checkLine wide"><input type="checkbox" checked={undeliverable(r)} onChange={e=>set('bouncedEmail',e.target.checked?r.email:'')}/>{t('Email undeliverable|Correo no entregable')}</label>}
      {owner}{date('Next follow-up|Próximo seguimiento')}
      {select('service','Service interest|Servicio de interés',packages.map(s=>[s.id,s.name]),false,true)}
      {(r.stage==='won'||r.plan)&&<>
      {select('plan','Service plan|Plan de servicio',plans.map(s=>[s.id,s.name]),false,true)}
      {activePlan&&<>{billing()}{amount(r.billing==='yearly'?'Yearly fee|Cuota anual':'Monthly fee|Cuota mensual')}
        {input('start','First month|Primer mes','month',true)}{input('end','Last month (optional)|Último mes (opcional)','month')}
        <small className="wide">{t('Yearly fees count toward monthly recurring revenue at 1/12 of the fee. Log the full payment when collected.|Cada mes se cuenta 1/12 de la cuota anual como ingreso recurrente. Registra el pago completo al cobrarlo.')}</small></>}
      </>}
    </>}
   {key==='payments'&&<>
     {title('Description|Descripción')}
     {select('kind','Type|Tipo',[['project','Project|Proyecto'],['plan','Service plan|Plan de servicio'],['other','Other|Otro']],true)}
     {select('status','Status|Estado',[['due','Outstanding|Pendiente'],['paid','Collected|Cobrado']],true)}
     {who()}{r.kind==='plan'&&billing()}{amount()}{date(r.status==='due'?'Due date|Vencimiento':'Payment date|Fecha de pago',r.status==='paid')}
   </>}
   {key==='projects'&&<>
     {title('Project name|Nombre del proyecto')}{who()}
     {select('service','Package|Paquete',packages.map(p=>[p.id,p.name]))}
     {select('stage','Status|Estado',['Planned|Planeado','In progress|En curso','In review|En revisión','Delivered|Entregado','On hold|En pausa'],true)}
     {amount('Budget|Presupuesto',false,false)}{date('Due date|Fecha límite')}{owner}
   </>}
   {key==='tasks'&&<>
     {title('Task|Tarea')}{select('category','Category|Categoría',categories,true)}{owner}{date('Due date|Fecha límite')}
     {select('group','List|Lista',[['launch','First 30 days|Primeros 30 días'],['regular','Ongoing|En curso']],true)}{check('done','Completed|Completada')}
   </>}
   {key==='touches'&&<>
    {who(true)}{date('Contact date|Fecha de contacto',true)}{select('channel','Channel|Canal',outreachChannels,true)}
    {r.person&&data.people.find(p=>p.id===r.person)?.source!=='portfolio'&&select('contactType','Contact type|Tipo de contacto',[['first','First outreach|Primer contacto'],['followup','Follow-up or client work|Seguimiento o servicio al cliente']],true,true)}
    {owner}{input('next','Next follow-up|Próximo seguimiento','date')}
    <small className="wide">{t('Logs a completed conversation or message. No messages will be sent.|Registra una conversación o un mensaje previo. No se enviarán mensajes.')}</small>
   </>}
   {key==='hours'&&<>{date('Date|Fecha',true)}{input('amount','Hours|Horas','number',true,false,.01)}{input('name','Activity|Actividad','text',true,true)}</>}
   {key==='ideas'&&<>
     {r.name?.includes('|')?r.name.split('|').slice(0,2).map((part,i)=>
       <label key={i}>{t('Title|Título')} · {i?'ES':'EN'} *
         <input required maxLength={150} lang={i?'es':'en'} value={part} onChange={e=>{
           const pair=r.name.split('|')
           pair[i]=e.target.value.replaceAll('|','')
           set('name',pair.join('|'))
         }}/>
       </label>):title('Video or post title|Título del video o publicación')}
     {select('stage','Status|Estado',['Idea','Scripting|Guion','Recorded|Grabado','Scheduled|Programado','Published|Publicado'],true)}
     {date('Publish date|Fecha de publicación')}
     {select('language','Language|Idioma',['EN','ES','EN + ES'],true)}{owner}
     {input('platform','Platforms|Plataformas','text',false,true)}
     <ContentWriter row={r} t={t} busy={busy} onPending={setWriting}
       onChange={patch=>{update(prev=>({...prev,...patch}));setError('')}}/>
   </>}
   {key==='services'&&<>
    {title('Service name|Nombre del servicio')}
    {r.kind==='plan'?<>
      {input('usd','Monthly · USD|Mensual · USD','number',true)}{input('mxn','Monthly · MXN|Mensual · MXN','number',true)}
      {input('yearlyUsd','Yearly · USD|Anual · USD','number',true)}{input('yearlyMxn','Yearly · MXN|Anual · MXN','number',true)}
    </>:<>{input('usd','San Diego · USD','number',true)}{input('mxn','Tijuana · MXN','number',true)}</>}
    {select('plus','Pricing|Precio',[['no','Fixed|Fijo'],['yes','Starting at|Desde']],true)}
    {r.kind==='plan'&&input('limit','Support hours per month|Horas de soporte al mes','number')}
   </>}
   {key==='goals'&&<>{title('Objective|Objetivo')}{input('amount','Target · USD|Meta · USD','number',true,true)}{check('done','Completed|Completado')}</>}
   {key==='schedule'&&<>{title('Activity|Actividad')}{input('amount','Planned hours|Horas previstas','number',true,true)}</>}
   {key==='options'&&<>{input('name','Your first name|Tu nombre','text',true)}{input('partner','Partner name|Nombre de tu pareja','text',true)}
     {input('goal','Monthly goal · USD|Meta mensual · USD','number',true,true,1)}
     {input('daily','New contacts per day|Contactos nuevos por día','number',true,false,1)}
     {select('dailyChannel','Daily goal channel|Canal de la meta diaria',[['all','All channels|Todos los canales'],['Email','Email only|Solo email']],true)}
     <small className="wide">{t('The daily goal counts first outreach only and resets at midnight in Tijuana. The weekly goal includes follow-ups.|La meta diaria cuenta solo primeros contactos y se reinicia a la medianoche en Tijuana. La meta semanal incluye seguimientos.')}</small>
     {input('weekly','Contacts per week|Contactos por semana','number',true,false,1)}{input('prospects','Prospect goal|Meta de prospectos','number',true,false,1)}
     <small className="wide">{t('Assignments are for planning. Only you have access to this dashboard.|Las asignaciones son para planear. Solo tú tienes acceso a este panel.')}</small>
   </>}
   {key!=='options'&&<label className="wide">{t(key==='projects'?'Scope & notes|Alcance y notas':key==='services'?'Included services|Servicios incluidos':'Notes|Notas')}<textarea maxLength={4000} rows={3} value={t(r.notes||'')} onChange={e=>set('notes',e.target.value)}/></label>}
   {linked&&<small className="wide">{t('Linked records exist. To archive this contact, set the stage to Closed.|Hay registros vinculados. Para archivar el contacto selecciona Cerrado.')}</small>}
   </div>}
   {error&&<p role="alert" className="error">{error}</p>}
   <div className="actions">
    {!immutable&&row.id&&!linked&&!confirm&&<button type="button" aria-label={t("Delete|Eliminar")} className="icon danger" onClick={()=>setConfirm(true)}><Trash2/></button>}
    <span style={{flex:1}}/><button type="button" className="btn" onClick={()=>confirm?setConfirm(false):close()}>{t("Cancel|Cancelar")}</button>
    <button disabled={busy||writing} className={'btn '+(confirm?'delete':'primary')} type="submit">{confirm?<Trash2/>:<Check/>}{t(confirm?'Delete|Eliminar':busy?'Saving…|Guardando…':'Save|Guardar')}</button>
   </div>
 </form>
}
