import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {ArrowUpRight,Globe2,LoaderCircle,Mail,MapPin,Monitor,Radio,RefreshCw,Smartphone,Tablet,UsersRound} from 'lucide-react'
import {activeSeconds,publicPages,visitorMinutes,visitorPageSize} from '../shared/visitors.mjs'
import {VisitorMap,type Place,type VisitLocation} from './visitor-map'
import './visitors.css'

const devices={
  desktop:[Monitor,'Desktop|Computadora'],
  mobile:[Smartphone,'Mobile|Celular'],
  tablet:[Tablet,'Tablet|Tableta']
} as const
type Page=Extract<keyof typeof publicPages,string>
type Visit={id:string,page:Page,language:'EN'|'ES',device:keyof typeof devices,location?:VisitLocation|null,seenAt:number}
type Report={minutes:number,offset:number,active:number,places:Place[],rows:Visit[],pages:{page:Page,count:number}[],checkedAt:number}
const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Tijuana'})

const date=new Intl.DateTimeFormat('en-CA',{month:'2-digit',day:'2-digit',timeZone:'America/Tijuana'})
function useVisitors(minutes:number,offset:number){
  const [report,setReport]=useState<Report>()
  const [failed,setFailed]=useState(false)
  const [loading,setLoading]=useState(true)
  const refresh=useRef<()=>void>(()=>{})
  useEffect(()=>{
    setFailed(false)
    setLoading(true)
    let pending:AbortController|undefined
    async function load(){
      if(document.hidden||pending)return
      const controller=new AbortController()
      pending=controller
      setLoading(true)
      const timeout=window.setTimeout(()=>controller.abort(),8000)
      try{
        const res=await fetch('/api/visitors?minutes='+minutes+'&offset='+offset,{cache:'no-store',signal:controller.signal})
        if(pending!==controller)return
        if(res.status===401){window.dispatchEvent(new Event('kc-expired'));return}
        if(!res.ok)throw Error()
        const next=await res.json() as Report
        if(pending!==controller)return
        setReport(next)
        setFailed(false)
      }catch{
        if(pending===controller){setReport(undefined);setFailed(true)}
      }finally{
        clearTimeout(timeout)
        if(pending===controller){pending=undefined;setLoading(false)}
      }
    }
    function stop(){
      pending?.abort()
      pending=undefined
    }
    function onVisibility(){
      if(document.hidden){stop();setReport(undefined);setLoading(true)}
      else load()
    }
    refresh.current=load
    load()
    const timer=window.setInterval(load,10000)
    document.addEventListener('visibilitychange',onVisibility)
    return ()=>{
      stop()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',onVisibility)
    }
  },[minutes,offset])
  const current=report?.minutes===minutes&&report.offset===offset
  return {report:current?report:undefined,failed,loading,refresh:()=>refresh.current()}
}

export function Visitors({t,header}:{t:(label:string)=>string,header:(description:string,controls:ReactNode)=>ReactNode}){
  const [minutes,choose]=useState(activeSeconds/60)
  const [offset,skip]=useState(0)
  const list=useRef<HTMLElement>(null)
  const live=minutes===activeSeconds/60
  const {report,loading,failed,refresh}=useVisitors(minutes,offset)
  const duration=(m:number)=>m<60?m+' min':m/60+' h'
  const locale=t('en|es')
  const countries=useMemo(()=>new Intl.DisplayNames(locale,{type:'region',fallback:'none'}),[locale])
  function locationLabel(location:Visit['location']){
    const {city,region,country}=location??{}
    const place=[city,region].filter(Boolean).join(', ')
    const name=country&&countries.of(country)
    return <div className="visitorPlace"><MapPin size={14} aria-hidden="true"/><div>
      {place||name||t('Unavailable|No disponible')}
      {place&&name&&<small>{name}</small>}
    </div></div>
  }
  const total=report?.pages.reduce((n,p)=>n+p.count,0)??0
  const contacts=report?.pages.find(p=>p.page==='contact.html')?.count??0
  useEffect(()=>{
    if(report&&offset>0&&offset>=total)skip(0)
  },[report,offset,total])
  const paging=useRef(false)
  function showPage(next:number){
    paging.current=true
    skip(next)
  }
  useEffect(()=>{
    if(report&&paging.current){
      paging.current=false
      list.current?.scrollIntoView({block:'start'})
    }
  },[report])
  return <>
    {header(live?'Browsers active on kcdigital.pro in the last '+activeSeconds+' seconds.|Navegadores activos en kcdigital.pro en los últimos '+activeSeconds+' segundos.':
      'Sessions seen on kcdigital.pro in the last '+duration(minutes)+'.|Visitas a kcdigital.pro durante '+(minutes<60?'los últimos ':'las últimas ')+duration(minutes)+'.',<>
      {report&&<small>{t('Updated|Actualizado')} {clock.format(report.checkedAt)}</small>}
      <button className="btn" disabled={loading} onClick={refresh}><RefreshCw className={loading?'spin':''}/>{t('Refresh|Actualizar')}</button>
    </>)}
    <div className="visitRanges" role="group" aria-label={t('Time range|Periodo')}>
      {visitorMinutes.map((m:number)=><button key={m} aria-pressed={minutes===m} onClick={()=>{choose(m);skip(0)}}>
        {m===activeSeconds/60?t('Live|En vivo'):duration(m)}
      </button>)}
    </div>
    {!report?<section className="card pad empty" role="status">
      {failed?<><Radio/><p>{t('Visitor data is unavailable. Retrying automatically.|No se pudieron cargar las visitas. Volveremos a intentarlo automáticamente.')}</p></>:<><LoaderCircle className="spin"/>{t('Checking for visitors…|Buscando visitantes…')}</>}
    </section>:<>
      <div className="visitorStats">
        <section className="card stat"><div className="statTitle"><i className="badge green"><UsersRound size={18}/></i>{t(live?'Active visitors|Visitantes activos':'Visits|Visitas')}</div><strong>{total}</strong></section>
        <section className="card stat"><div className="statTitle"><i className="badge blue"><Globe2 size={18}/></i>{t(live?'Pages in view|Páginas abiertas':'Mapped locations|Ubicaciones en el mapa')}</div><strong>{live?report.pages.length:report.places.length}</strong></section>
        <section className="card stat"><div className="statTitle"><i className="badge purple">{live?<Mail size={18}/>:<Radio size={18}/>}</i>{t(live?'On the contact page|En la página de contacto':'Active now|Activos ahora')}</div><strong>{live?contacts:report.active}</strong></section>
      </div>
      <VisitorMap key={minutes} places={report.places} total={total} live={live} t={t} countries={countries}/>
      <div className={total?'visitorGrid':''}>
        <section ref={list} className="card pad visitList">
          <div className="between"><h2>{t(live?'Live sessions|Sesiones en vivo':'Visit history|Historial de visitas')}</h2>{live?<span className="liveIndicator">{t('Live|En vivo')}</span>:<small>{duration(minutes)}</small>}</div>
          {!total?<div className="visitorEmpty">
            <i className="badge green"><Radio size={23}/></i>
            <b>{t(live?'No active visitors|No hay visitantes activos':'No visits in this period|Sin visitas en este periodo')}</b>
            <p>{t('New visits will appear here automatically.|Las nuevas visitas aparecerán aquí automáticamente.')}</p>
            <a className="btn mini" href="/" target="_blank" rel="noopener noreferrer">{t('Open site|Abrir sitio')}<ArrowUpRight/></a>
          </div>:<>
            <table><thead><tr><th>{t('Visitor|Visitante')}</th><th className="locationColumn">{t('Location|Ubicación')}</th><th>{t(live?'Current page|Página actual':'Last page|Última página')}</th><th>{t('Last seen|Última señal')}</th></tr></thead>
              <tbody>{report.rows.map(row=>{
                const [Icon,label]=devices[row.device]
                return <tr key={row.id}>
                  <td><div className="row"><i className="badge blue"><Icon size={17}/></i><div><b>#{row.id.toUpperCase()}</b><small>{t(label)} · {row.language}</small></div></div></td>
                  <td className="locationColumn">{locationLabel(row.location)}</td>
                  <td>{t(publicPages[row.page])}</td>
                  <td><time dateTime={new Date(row.seenAt).toISOString()}>{clock.format(row.seenAt)}</time>
                    {!live&&<small className={row.seenAt>report.checkedAt-activeSeconds*1000?'activeVisit':''}>
                      {row.seenAt>report.checkedAt-activeSeconds*1000?t('Live|En vivo'):
                        date.format(row.seenAt)===date.format(report.checkedAt)?t('Today|Hoy'):t('Yesterday|Ayer')}
                    </small>}
                  </td>
                </tr>
              })}</tbody>
            </table>
            {total>visitorPageSize&&<div className="between visitorPager">
              <button className="btn mini" disabled={!offset||loading} onClick={()=>showPage(offset-visitorPageSize)}>{t('Previous|Anterior')}</button>
              <small>{offset+1}–{offset+report.rows.length} / {total}</small>
              <button className="btn mini" disabled={offset+visitorPageSize>=total||loading} onClick={()=>showPage(offset+visitorPageSize)}>{t('Next|Siguiente')}</button>
            </div>}
          </>}
        </section>
        {!!total&&<section className="card pad pageActivity"><h2>{t(live?'Visitors by page|Visitantes por página':'Visits by last page|Visitas por última página')}</h2>
          {report.pages.map(({page,count})=><div key={page}>
            <div className="between"><span>{t(publicPages[page])}</span><b>{count}</b></div>
            <div className="track"><i style={{width:count/total*100+'%'}}/></div>
          </div>)}
        </section>}
      </div>
      <small>{t('Each visit counts once. After a minute of inactivity, a return counts as a new visit. Locations are approximate. Tijuana time. Refreshes every 10 seconds.|Cada visita cuenta una vez. Al volver tras un minuto de inactividad se registra otra visita. Las ubicaciones son aproximadas. Horario de Tijuana. Se actualiza cada 10 segundos.')}</small>
    </>}
  </>
}
