import {Inbox,CalendarClock,Send,Target,UserRoundSearch,Sparkles,ChevronRight,type LucideIcon} from 'lucide-react'
import {suggestions} from './suggest.mjs'
import {type Data} from './plan'

type Step={id:string,n:number,go:string,person?:string,name?:string,strong?:number,done?:number,goal?:number,daysLeft?:number}
const look:Record<string,[LucideIcon,string]>={reply:[Inbox,'rose'],followup:[CalendarClock,'orange'],new:[Send,'green'],weekly:[Target,'blue'],pipeline:[UserRoundSearch,'purple'],clear:[Sparkles,'green']}
export function NextSteps({data,day,weekStart,weekEnd,t,act}:{data:Data,day:string,weekStart:string,weekEnd:string,t:(s:string)=>string,act:(go:string,person?:string)=>void}){
 const steps=suggestions(data,{day,weekStart,weekEnd}) as Step[]
 const plural=(n:number,one:string,many:string)=>n+' '+t(n===1?one:many)
 function copy(s:Step):[string,string,string]{
  switch(s.id){
   case 'reply':return [plural(s.n,'website inquiry waiting|consulta web en espera','website inquiries waiting|consultas web en espera'),t('Oldest first: |Primero la más antigua: ')+s.name,t('Reply now|Responder')]
   case 'followup':return [plural(s.n,'follow-up due|seguimiento pendiente','follow-ups due|seguimientos pendientes'),t('Includes leads quiet for 10+ days. Start with |Incluye prospectos sin respuesta en 10+ días. Empieza con ')+s.name,t('Write follow-ups|Escribir seguimientos')]
   case 'new':return [plural(s.n,'draft ready to send|borrador listo','drafts ready to send|borradores listos'),s.strong?plural(s.strong,'strong redesign candidate first|posible rediseño con más indicios primero','strong redesign candidates first|posibles rediseños con más indicios primero'):t('Review, send and log each one in a single step.|Revisa, envía y registra cada uno en un solo paso.'),t('Review drafts|Revisar borradores')]
   case 'weekly':return [plural(s.n,'more contact this week|contacto más esta semana','more contacts this week|contactos más esta semana'),s.done+' / '+s.goal+t(' done · | hechos · ')+plural(s.daysLeft||1,'day left|día restante','days left|días restantes'),t(s.go.startsWith('review')?'Start outreach|Empezar':'Find prospects|Buscar prospectos')]
   case 'pipeline':return [plural(s.n,'prospect below your goal|prospecto debajo de tu meta','prospects below your goal|prospectos debajo de tu meta'),t('Start with outdated sites that list an email.|Empieza con sitios desactualizados que tengan correo.'),t('Find best bets|Ver mejores opciones')]
   default:return [t('Weekly goal met|Meta semanal cumplida'),t('Find new prospects for your next round of outreach.|Busca nuevos prospectos para tu próxima ronda de mensajes.'),t('Find prospects|Buscar prospectos')]
  }
 }
 return <section className="card pad nextSteps">
  <div className="between"><h2>{t('Suggested next steps|Siguientes pasos sugeridos')}</h2><small>{t('Based on your pipeline and weekly goal|Según tus ventas y tu meta semanal')}</small></div>
  <div className="stepList">{steps.map(s=>{
    const [Icon,color]=look[s.id]
    const [title,detail,cta]=copy(s)
    return <button key={s.id} onClick={()=>act(s.go,s.person)}>
      <i className={'badge '+color}><Icon/></i>
      <span><b>{title}</b><small>{detail}</small></span>
      <em>{cta}<ChevronRight size={14}/></em>
    </button>
  })}</div>
 </section>
}
