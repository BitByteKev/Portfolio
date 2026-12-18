"use client"
import {useState} from 'react'
import {ChevronDown} from 'lucide-react'
import {Data,total} from './plan'

export const money=(n:number)=>'$'+Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
export function Chart({data,es,period,select}:{data:Data,es:boolean,period:string,select:(key:string)=>void}){
 const [hover,setHover]=useState<number|null>(null)
 const [quarter,setQuarter]=useState(false)
 const [target,setTarget]=useState(true)
 const [actual,setActual]=useState(true)
 const labels=es?'Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic':'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'
 const monthly=data.goals.map((g,i)=>{
  const receipts=data.payments.filter(p=>p.status==='paid'&&p.date?.startsWith(g.id))
  return {label:labels.split(' ')[i],id:g.id,goal:+g.amount,paid:total(receipts),has:receipts.length>0}
 })
 const vals=quarter?[0,1,2,3].map(i=>{
  const group=monthly.slice(3*i,3*i+3)
  return {label:(es?'T':'Q')+(i+1),id:group[2].id,goal:group.reduce((s,m)=>s+m.goal,0),paid:group.reduce((s,m)=>s+m.paid,0),has:group.some(m=>m.has)}
 }):monthly
 const max=Math.max(...vals.map(m=>Math.max(m.goal,m.paid)),100)
 const step=max<=2500?Math.ceil(max/500)*125:Math.ceil(max/2000)*500
 const x=(i:number)=>i/(vals.length-1)*100
 const y=(v:number)=>100-v/(step*4)*100
 const points=vals.map((v,i)=>[x(i),y(v.goal)])
 function curve(pts:number[][]){
  return pts.map(([X,Y],i)=>{
   if(!i)return 'M'+X+' '+Y
   const [a,b]=pts[i-1], dx=(X-a)*.4
   const tangent=(k:number)=>k===0||k===pts.length-1?0:(pts[k+1][1]-pts[k][1])*(pts[k][1]-pts[k-1][1])>0?(pts[k+1][1]-pts[k-1][1])*.17:0
   return 'C'+(a+dx)+' '+(b+tangent(i-1))+' '+(X-dx)+' '+(Y-tangent(i))+' '+X+' '+Y
  }).join(' ')
 }
 const h=hover!=null?vals[hover]:undefined
 return <section className="card chart">
   <div className="between"><h2>{es?'Ingresos de 2027':'Revenue overview'}</h2>
    <label className="period">{quarter?(es?'Trimestral':'Quarterly'):(es?'Mensual':'Monthly')}<ChevronDown size={14}/><select aria-label="Chart interval" value={String(+quarter)} onChange={e=>{setQuarter(e.target.value==='1');setHover(null)}}><option value="0">{es?'Mensual':'Monthly'}</option><option value="1">{es?'Trimestral':'Quarterly'}</option></select></label>
   </div>
   <div className="legend"><button className={target?'':'off'} onClick={()=>{setTarget(!target);if(target)setActual(true)}}><i/>{es?'Meta 2027':'2027 target'}</button><button className={actual?'':'off'} onClick={()=>{setActual(!actual);if(actual)setTarget(true)}}><i/>{es?'Cobrado':'Collected'}</button></div>
   <div className="plot" onMouseLeave={()=>setHover(null)}>
    {[0,1,2,3,4].map(i=><div key={i} className="rule" style={{top:i*25+'%'}}><span>{money((4-i)*step)}</span></div>)}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="lines">
     <defs><linearGradient id="green" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#12cb85" stopOpacity=".3"/><stop offset="100%" stopColor="#12cb85" stopOpacity=".015"/></linearGradient></defs>
     {target&&<><path d={curve(points)+' L100 100 L0 100 Z'} fill="url(#green)"/><path d={curve(points)} vectorEffect="non-scaling-stroke" stroke="var(--chart-target,#08b87b)" strokeWidth="2.8" fill="none"/></>}
     {actual&&<path d={curve(vals.map((v,i)=>[x(i),y(v.paid)]).filter((_,i)=>vals[i].has))} vectorEffect="non-scaling-stroke" fill="none" stroke="var(--chart-paid,#776be2)" strokeWidth="2.6"/>}
    </svg>
    {vals.map((v,i)=><div key={v.id} className={'column '+(hover===i?'isHover':'')} style={{left:x(i)+'%'}}>
     {target&&<b style={{top:y(v.goal)+'%'}}/>}{actual&&v.has&&<b className="paid" style={{top:y(v.paid)+'%'}}/>}
     {(!(!quarter&&i%2))?<span className={period===v.id?'picked':''}>{v.label}</span>:<span className={'minor '+(period===v.id?'picked':'')}>{v.label}</span>}
     <button style={{width:quarter?'28cqw':'9cqw'}} aria-label={v.label+' '+money(v.goal)} onMouseEnter={()=>setHover(i)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onClick={()=>{if(!quarter)select(v.id);setHover(i)}}/>
    </div>)}
    {hover!==null&&h&&<div className="tip" style={{left:'clamp(56px, '+x(hover)+'%, calc(100% - 60px))',top:'max(24px, '+(y(h.goal)-15)+'%)'}}><b>{h.label} 2027</b><div>{es?'Meta':'Target'} <strong>{money(h.goal)}</strong></div><div>{es?'Cobrado':'Collected'} <strong>{h.has?money(h.paid):'—'}</strong></div></div>}
    {!target&&!vals.some(v=>v.has)&&<div className="chartempty">{es?'Todavía no hay cobros en 2027.':'No payments logged in 2027 yet.'}</div>}
   </div>
 </section>
}
