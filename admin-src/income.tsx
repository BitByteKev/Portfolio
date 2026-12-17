import {useState} from 'react'
import {Calculator,Save,RotateCcw} from 'lucide-react'
import {type Data,type Row} from './plan'
import {calculate} from './income.mjs'
const example:Row={mode:'plan',s0:'1',s1:'0',s2:'0',s3:'5',s4:'6',s5:'3',other:'0',tools:'0',labor:'0',marketing:'0',overhead:'0',reserve:'0'}
const cash=(n:number)=>(n||0).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2})
export function Income({data,month,paid,period,save,busy,t}:{data:Data,month:string,paid:number,period:string,save:(r:Row)=>void,busy:boolean,t:(s:string)=>string}){
 const stored=data.budgets.find(r=>r.id===period)
 const [form,set]=useState<Row>(()=>stored||example)
 const planned=form.mode==='plan'
 const goal=Number(data.options[0].goal)
 const f=calculate(data.services,form,paid,goal)
 const number=(key:string,label:string,caption='',max=1000000,count=false)=><label className="moneyInput" key={key}><span>{t(label)}{caption&&<small>{caption}</small>}</span>
 <span className="num">{!count&&key!=='reserve'&&<i>$</i>}<input type="number" inputMode={count?'numeric':'decimal'} aria-label={t(label)} min="0" max={max} step={count?1:.01} placeholder="0" value={form[key]??''} onChange={e=>set({...form,[key]:e.target.value})}/>{key==='reserve'&&<i>%</i>}</span></label>
 const row=(label:string,value:number)=> <div className="sum"><span>{t(label)}</span><b>{cash(value)}</b></div>
 return <form className="calc" onSubmit={e=>{e.preventDefault();save({...form,id:period})}}>
   <div className="two">
    <div className="stack">
     <section className="card pad">
      <div className="between"><h2>{t('Revenue source|Origen de ingresos')}</h2><button type="button" className="textLink" onClick={()=>set({...example})}><RotateCcw size={14}/>{t('Example|Ejemplo')}</button></div>
      <div className="tabs mode">{[['plan','Sales projection|Proyección de ventas'],['actual','Collected|Cobrado']].map(([id,s])=><button type="button" className={form.mode===id?'selected':''} onClick={()=>set({...form,mode:id})} key={id}>{t(s)}</button>)}</div>
      {planned?<>{['project','plan'].map(kind=><div key={kind}><h3>{t(kind==='plan'?'Monthly clients|Clientes mensuales':'New projects|Proyectos nuevos')}</h3>{data.services.filter(s=>s.kind===kind).map(s=>number(s.id,s.name,cash(+s.usd)+(s.plus==='yes'?'+':'')+t(kind==='plan'?' / month| / mes':' / project| / proyecto'),999,true))}</div>)}
      {number('other','Other revenue|Otros ingresos')}<small>{t('Uses USD prices from Services. Projections are separate from the ledger.|Usa los precios en USD de Servicios. Las proyecciones se guardan por separado.')}</small></>:
      <>{row('Payments received|Pagos recibidos',paid)}<p>{t('Only completed payments for the selected month count. MXN entries use their saved USD equivalents.|Solo se suman los pagos recibidos en el mes. Los pagos en MXN usan su equivalente guardado en USD.')}</p></>}
     </section>
     <section className="card pad"><h2>{t('Expenses & reserves|Gastos y reservas')}</h2>
      {number('tools','Software, hosting & AI|Software, alojamiento e IA')}
      {number('labor','Contractors & delivery|Contratistas y entregas')}
      {number('marketing','Advertising & sales|Publicidad y ventas')}
      {number('overhead','Fees & other costs|Comisiones y otros costos')}
      {number('reserve','Reserve on positive profit|Reserva sobre ganancias',t('Optional planning allowance|Porcentaje opcional'),100)}
     </section>
    </div>
    <section className="card pad summary">
     <div className="between"><h2>{month}</h2><i className="badge green"><Calculator/></i></div>
     <div className="payResult"><span>{t('Estimated take-home|Ingreso neto estimado')}</span><strong>{cash(f.income)}</strong><small>{cash(f.annual)} {t('if repeated for 12 months|si se repite por 12 meses')}</small></div>
     {planned&&row('Project revenue|Proyectos',f.projects)}{planned&&row('Recurring plans|Planes mensuales',f.recurring)}
     {planned&&+form.other>0&&row('Other|Otros',+form.other)}
     {row('Gross revenue|Ingreso bruto',f.gross)}{row('Operating costs|Gastos operativos',-f.costs)}
     {row('Profit before reserve|Utilidad antes de reserva',f.profit)}{row('Set aside|Reserva',-f.reserve)}
     <div className="sum"><span>{t('Operating margin|Margen operativo')}</span><b>{f.margin===null?'—':f.margin.toFixed(1)+'%'}</b></div>
     <div className="micro">{t('Revenue goal|Meta de ingresos')} <b>{cash(goal)}</b></div>
     <div className="track"><i style={{width:(goal>0?Math.max(0,Math.min(100,f.gross/goal*100)):0)+'%'}}/></div>
     <small>{f.remaining?cash(f.remaining)+t(' to go| para llegar a la meta'):t('Goal reached|Meta alcanzada')}</small>
     <button className="btn primary" disabled={busy}><Save/>{t('Save month|Guardar mes')}</button>
     <small>{t('The reserve is your own estimate. Take-home excludes any taxes or costs you haven’t entered.|La reserva es tu estimación. El ingreso neto excluye impuestos y gastos que no hayas ingresado.')}</small>
    </section>
   </div>
 </form>
}
