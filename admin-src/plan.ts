export const collections=["people","payments","projects","tasks","touches","hours","ideas","jobs","goals","services","schedule","options","budgets"] as const;
export type Key=typeof collections[number]
export type Row=Record<string,string>
export type Data=Record<Key,Row[]>
export const ids=["lead","contact","qualified","proposal","won","lost"] as const
export const stages=["Prospect|Prospecto","Contacted|Contactado","Qualified|Calificado","Proposal|Propuesta","Client|Cliente","Closed|Cerrado"]
export const categories=['Strategy|Estrategia','Finance|Finanzas','Clients|Clientes','Marketing','Sales|Ventas','Estimator|Estimador']
export const training=[
"Sales and customer acquisition|Ventas y captación de clientes","AI-assisted development|Desarrollo con IA","Business automation|Automatización empresarial","UI/UX design|Diseño de interfaces y experiencia de usuario","Copywriting and storytelling|Redacción y narrativa","Architecture and security|Arquitectura y seguridad","Financial management|Gestión financiera"]
export function usd(r:Row){return r.currency==="MXN"?Number(r.equivalent||0):Number(r.amount||0)}
export function total(rows:Row[]){return Math.round(rows.reduce((sum,r)=>sum+usd(r),0)*100)/100}
export function metrics(data:Data,period:string,weekStart:string,weekEnd:string){
 const paid=data.payments.filter(p=>p.status==="paid"&&p.date?.startsWith(period))
 const due=data.payments.filter(p=>p.status==="due")
 const clients=data.people.filter(p=>p.stage==="won")
 const plans=data.people.filter(p=>p.plan&&p.start<=period&&(!p.end||p.end>=period))
 const leads=data.people.filter(p=>!["won","lost"].includes(p.stage))
 const touched=new Set(data.touches.filter(t=>t.date>=weekStart&&t.date<=weekEnd).map(t=>t.person))
 return {revenue:total(paid),balance:total(due),due,plans,mrr:total(plans),clients,leads,touched:touched.size,target:Number(data.goals.find(g=>g.id===period)?.amount||0)}
}
