export const collections=["people","payments","projects","tasks","touches","hours","ideas","goals","services","schedule","options","budgets"] as const;
export type Key=typeof collections[number]
export type Row=Record<string,string>
// The records API still round-trips historical jobs, but they have no editor.
export type Data=Record<Key,Row[]> & {jobs?:Row[]}
export const ids=["lead","contact","qualified","proposal","won","lost"] as const
export const stages=["Prospect|Prospecto","Contacted|Contactado","Qualified|Calificado","Proposal|Propuesta","Client|Cliente","Closed|Cerrado"]
export const categories=['Strategy|Estrategia','Finance|Finanzas','Clients|Clientes','Marketing','Sales|Ventas','Other|Otra']
export const training=[
"Sales and customer acquisition|Ventas y captación de clientes","AI-assisted development|Desarrollo con IA","Business automation|Automatización empresarial","UI/UX design|Diseño de interfaces y experiencia de usuario","Copywriting and storytelling|Redacción y narrativa","Architecture and security|Arquitectura y seguridad","Financial management|Gestión financiera"]
export function usd(r:Row){return r.currency==="MXN"?Number(r.equivalent||0):Number(r.amount||0)}
export function total(rows:Row[]){return Math.round(rows.reduce((sum,r)=>sum+usd(r),0)*100)/100}
export function planPayment(client:Row){
 return {currency:client.currency,amount:client.amount,equivalent:client.equivalent||'',billing:client.billing||'monthly'}
}
export function planRate(plan:Row,client:Row,currency:string,billing='monthly'){
 // Switching back to a client's original terms restores their agreed rate.
 if(plan.id===client.plan&&currency===client.currency&&billing===(client.billing||'monthly'))return planPayment(client)
 const usd=currency==='USD'
 const amount=billing==='yearly'?(usd?plan.yearlyUsd:plan.yearlyMxn):(usd?plan.usd:plan.mxn)
 return {currency,billing,amount,equivalent:''}
}
// Spread annual fees over twelve months only for recurring revenue.
// Round after summing so three $100/year clients contribute exactly $25.
export function monthlyRevenue(plans:Row[]){
 const cents=plans.reduce((sum,r)=>sum+Math.round(usd(r)*100)*(r.billing==='yearly'?1:12),0)
 return Math.round(cents/12)/100
}
export function metrics(data:Data,period:string,weekStart:string,weekEnd:string){
 const paid=data.payments.filter(p=>p.status==="paid"&&p.date?.startsWith(period))
 const due=data.payments.filter(p=>p.status==="due")
 const clients=data.people.filter(p=>p.stage==="won")
 const plans=data.people.filter(p=>p.plan&&p.start<=period&&(!p.end||p.end>=period))
 const leads=data.people.filter(p=>!["won","lost"].includes(p.stage))
 const touched=new Set(data.touches.filter(t=>t.date>=weekStart&&t.date<=weekEnd).map(t=>t.person))
 return {revenue:total(paid),balance:total(due),due,plans,mrr:monthlyRevenue(plans),clients,leads,touched:touched.size,target:Number(data.goals.find(g=>g.id===period)?.amount||0)}
}

// Only retire the original starter entries. Never filter client work by industry
// or keyword, and keep all twelve monthly revenue targets in the roadmap.
const retiredObjectives:Record<string,string>={
 '2027-03':'Build the AI estimator prototype|Crear el prototipo del estimador con IA',
 '2027-07':'Test the estimator with another hauling company|Probar el estimador en otra empresa de acarreo'
}
export function agencyPlan(data:Data){
 const {jobs,...agency}=data
 return {
   ...agency,
   projects:data.projects.filter(r=>!(r.id==='estimate'&&r.name==='AI Estimator · San Diego Hauling & Demo')),
   tasks:data.tasks.filter(r=>!(r.id==='start9'&&r.name==='Collect past hauling quotes and job costs|Reunir presupuestos y costos históricos de acarreo'))
     .map(r=>r.category==='Estimator|Estimador'?{...r,category:'Other|Otra'}:r),
   ideas:data.ideas.filter(r=>!(r.id==='idea0'&&r.name==='A junk removal estimate from a photo|Un presupuesto de recolección a partir de una foto'
     &&r.stage==='Idea'&&(!r.language||r.language==='EN + ES')
     &&(!r.platform||r.platform==='Instagram, Facebook, TikTok, YouTube Shorts')
     &&!r.brief&&!r.notes&&!r.date&&!r.owner&&!r.scriptEN&&!r.scriptES&&!r.captionEN&&!r.captionES)),
   goals:data.goals.map(r=>r.name&&r.name===retiredObjectives[r.id]?{...r,name:'Monthly revenue target|Meta de ingresos mensuales'}:r)
 }
}
