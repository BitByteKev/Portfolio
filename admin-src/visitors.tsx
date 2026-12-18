import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {ArrowUpRight,Globe2,LoaderCircle,Mail,MapPin,Monitor,Radio,RefreshCw,Smartphone,Tablet,UsersRound} from 'lucide-react'
import {activeSeconds,publicPages} from '../shared/visitors.mjs'
import './visitors.css'

const devices={
  desktop:[Monitor,'Desktop|Computadora'],
  mobile:[Smartphone,'Mobile|Celular'],
  tablet:[Tablet,'Tablet|Tableta']
} as const
type Page=Extract<keyof typeof publicPages,string>
type VisitLocation={city:string,region:string,country:string}
type Visit={id:string,page:Page,language:'EN'|'ES',device:keyof typeof devices,location?:VisitLocation|null,seenAt:number}
type Report={rows:Visit[],pages:{page:Page,count:number}[],checkedAt:number}
const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'America/Tijuana'})

function useVisitors(){
  const [report,setReport]=useState<Report>()
  const [failed,setFailed]=useState(false)
  const [loading,setLoading]=useState(true)
  const refresh=useRef<()=>void>(()=>{})
  useEffect(()=>{
    let pending:AbortController|undefined
    async function load(){
      if(document.hidden||pending)return
      const controller=new AbortController()
      pending=controller
      setLoading(true)
      const timeout=window.setTimeout(()=>controller.abort(),8000)
      try{
        const res=await fetch('/api/visitors',{cache:'no-store',signal:controller.signal})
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
  },[])
  return {report,failed,loading,refresh:()=>refresh.current()}
}

export function Visitors({t,header}:{t:(label:string)=>string,header:(description:string,controls:ReactNode)=>ReactNode}){
  const {report,loading,failed,refresh}=useVisitors()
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
  return <>
    {header('Browsers active on kcdigital.pro in the last '+activeSeconds+' seconds.|Navegadores activos en kcdigital.pro en los últimos '+activeSeconds+' segundos.',<>
      {report&&<small>{t('Updated|Actualizado')} {clock.format(report.checkedAt)}</small>}
      <button className="btn" disabled={loading} onClick={refresh}><RefreshCw className={loading?'spin':''}/>{t('Refresh|Actualizar')}</button>
    </>)}
    {!report?<section className="card pad empty" role="status">
      {failed?<><Radio/><p>{t('Visitor data is unavailable. Retrying automatically.|No se pudieron cargar las visitas. Volveremos a intentarlo automáticamente.')}</p></>:<><LoaderCircle className="spin"/>{t('Checking for visitors…|Buscando visitantes…')}</>}
    </section>:<>
      <div className="visitorStats">
        <section className="card stat"><div className="statTitle"><i className="badge green"><UsersRound size={18}/></i>{t('Active visitors|Visitantes activos')}</div><strong>{total}</strong></section>
        <section className="card stat"><div className="statTitle"><i className="badge blue"><Globe2 size={18}/></i>{t('Pages in view|Páginas abiertas')}</div><strong>{report.pages.length}</strong></section>
        <section className="card stat"><div className="statTitle"><i className="badge purple"><Mail size={18}/></i>{t('On the contact page|En la página de contacto')}</div><strong>{contacts}</strong></section>
      </div>
      <div className={total?'visitorGrid':''}>
        <section className="card pad visitList">
          <div className="between"><h2>{t('Live sessions|Sesiones en vivo')}</h2><span className="liveIndicator">{t('Live|En vivo')}</span></div>
          {!total?<div className="visitorEmpty">
            <i className="badge green"><Radio size={23}/></i>
            <b>{t('No active visitors|No hay visitantes activos')}</b>
            <p>{t('New visits will appear here automatically.|Las nuevas visitas aparecerán aquí automáticamente.')}</p>
            <a className="btn mini" href="/" target="_blank" rel="noopener noreferrer">{t('Open site|Abrir sitio')}<ArrowUpRight/></a>
          </div>:<>
            <table><thead><tr><th>{t('Visitor|Visitante')}</th><th className="locationColumn">{t('Location|Ubicación')}</th><th>{t('Current page|Página actual')}</th><th>{t('Last seen|Última señal')}</th></tr></thead>
              <tbody>{report.rows.map(row=>{
                const [Icon,label]=devices[row.device]
                return <tr key={row.id}>
                  <td><div className="row"><i className="badge blue"><Icon size={17}/></i><div><b>#{row.id.toUpperCase()}</b><small>{t(label)} · {row.language}</small></div></div></td>
                  <td className="locationColumn">{locationLabel(row.location)}</td>
                  <td>{t(publicPages[row.page])}</td>
                  <td><time dateTime={new Date(row.seenAt).toISOString()}>{clock.format(row.seenAt)}</time></td>
                </tr>
              })}</tbody>
            </table>
            {total>report.rows.length&&<small>{t('Showing the 100 most recent sessions.|Se muestran las 100 sesiones más recientes.')}</small>}
          </>}
        </section>
        {!!total&&<section className="card pad pageActivity"><h2>{t('Visitors by page|Visitantes por página')}</h2>
          {report.pages.map(({page,count})=><div key={page}>
            <div className="between"><span>{t(publicPages[page])}</span><b>{count}</b></div>
            <div className="track"><i style={{width:count/total*100+'%'}}/></div>
          </div>)}
        </section>}
      </div>
      <small>{t('Each browser counts once. Locations are approximate. Times are local to Tijuana. Refreshes every 10 seconds.|Cada navegador cuenta una sola vez. Las ubicaciones son aproximadas. Horario de Tijuana. Se actualiza cada 10 segundos.')}</small>
    </>}
  </>
}
