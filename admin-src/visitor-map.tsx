import {useEffect,useMemo,useRef,useState} from 'react'
import {Globe2,MapPin,Minus,Plus} from 'lucide-react'
import {projectPoint} from '../shared/visitors.mjs'

export type VisitLocation={city:string,region:string,country:string}
export type Place={location:VisitLocation,point:{lat:number,lng:number},count:number,active:number}
type View={x:number,y:number,zoom:number}
type Pin={x:number,y:number,items:Place[],count:number,active:number}
const world={x:.5,y:.5,zoom:1}
const maxZoom=16
const clamp=(n:number,limit:number)=>Math.max(limit,Math.min(1-limit,n))
const center=({x,y,zoom}:View)=>({x:clamp(x,.5/zoom),y:clamp(y,.5/zoom),zoom})
const placeKey=({location:l}:Place)=>[l.city,l.region,l.country].join('|')

// Merge nearby markers in screen space, then split them as the map zooms in.
function pinsFor(places:Place[],view:View,width:number){
  const pins:Pin[]=[]
  for(const place of places){
    const point=projectPoint(place.point.lat,place.point.lng)
    const x=.5+(point.x-view.x)*view.zoom
    const y=.5+(point.y-view.y)*view.zoom
    if(x<0||x>1||y<0||y>1)continue
    const pin=pins.find(p=>Math.hypot(x-p.x,(y-p.y)/2)*width<35)
    if(pin){
      pin.count+=place.count
      pin.active+=place.active
      pin.items.push(place)
    }else pins.push({x,y,items:[place],count:place.count,active:place.active})
  }
  return pins
}

export function VisitorMap({places,total,live,t,countries}:{
  places:Place[],total:number,live:boolean,t:(s:string)=>string,countries:Intl.DisplayNames
}){
  const frame=useRef<HTMLDivElement>(null)
  const drag=useRef<{x:number,y:number,view:View}|null>(null)
  const [width,setWidth]=useState(640)
  const [view,setView]=useState(world)
  const [selected,select]=useState('')
  const current=places.find(p=>placeKey(p)===selected)
  useEffect(()=>{
    if(selected&&!current){select('');setView(world)}
  },[selected,current])
  const pins=useMemo(()=>pinsFor(places,view,width),[places,view,width])
  const mapped=places.reduce((sum,p)=>sum+p.count,0)
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width))
    observer.observe(frame.current!)
    return ()=>observer.disconnect()
  },[])
  function title(p:Place){
    const {city,region,country}=p.location
    return [city,region,country&&countries.of(country)].filter(Boolean).join(', ')
  }
  function activity({active,count}:{active:number,count:number}){
    return active===0?'':active===count?'online':'online mixed'
  }
  function summary({active,count}:{active:number,count:number}){
    return live?String(count):active+t(' live, | en vivo, ')+(count-active)+t(' earlier| anteriores')
  }
  function focus(place:Place,zoom:number){
    select(placeKey(place))
    setView(center({...projectPoint(place.point.lat,place.point.lng),zoom}))
  }
  function reset(){select('');setView(world)}
  const move=(x:number,y:number)=>setView(center({...view,x:view.x+x/view.zoom,y:view.y+y/view.zoom}))
  const zoom=(factor:number)=>setView(center({...view,zoom:view.zoom*factor}))
  return <div className="visitorGrid mapGrid">
    <section className="card visitorMap">
      <div className="between mapHeader">
        <h2>{t('Visitor map|Mapa de visitas')}</h2>
        <div className="row mapControls">
          <button className="icon" aria-label={t('Zoom out|Alejar')} disabled={view.zoom===1} onClick={()=>zoom(.5)}><Minus/></button>
          <button className="icon" aria-label={t('World view|Vista mundial')} onClick={reset}><Globe2/></button>
          <button className="icon" aria-label={t('Zoom in|Acercar')} disabled={view.zoom===maxZoom} onClick={()=>zoom(2)}><Plus/></button>
        </div>
      </div>
      <div ref={frame} tabIndex={0} className={'worldFrame'+(view.zoom>1?' zoomed':'')}
        role="group" aria-label={t('Approximate locations. Use arrow keys to pan when zoomed in.|Ubicaciones aproximadas. Usa las flechas para desplazarte al ampliar.')}
        onKeyDown={e=>{
          const delta:Record<string,[number,number]>={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowDown:[0,.15],ArrowUp:[0,-.15]}
          if(e.key==='Escape')reset()
          if(view.zoom>1&&delta[e.key]){e.preventDefault();move(...delta[e.key])}
        }}
        onPointerDown={e=>{
          if(view.zoom===1||e.button!==0||e.target!==e.currentTarget)return
          drag.current={x:e.clientX,y:e.clientY,view}
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          const start=drag.current
          if(!start||!e.currentTarget.hasPointerCapture(e.pointerId))return
          const {x,y,zoom}=start.view
          setView(center({x:x-(e.clientX-start.x)/width/zoom,y:y-(e.clientY-start.y)*2/width/zoom,zoom}))
        }}
        onLostPointerCapture={()=>{drag.current=null}}
        style={{backgroundSize:view.zoom*100+'% '+view.zoom*100+'%',backgroundPosition:
          (50-view.x*view.zoom*100)*width/100+'px '+(50-view.y*view.zoom*100)*width/200+'px'}}>
        {pins.map(pin=>{
          const picked=current&&pin.items.includes(current)
          const place=picked?current:pin.items[0]
          const label=pin.items.slice(0,3).map(title).join(' · ')+(pin.items.length>3?' …':'')+' ('+summary(pin)+')'
          return <button key={placeKey(place)} aria-label={label} title={label}
            className={'visitorPin '+activity(pin)+(picked?' picked':'')}
            style={{left:clamp(pin.x,17/width)*100+'%',top:clamp(pin.y,34/width)*100+'%'}}
            onClick={()=>focus(place,Math.min(maxZoom,Math.max(4,view.zoom*2)))}>
            {pin.count}
            {picked&&<span aria-hidden="true" className={'mapName'+(pin.y<.25?' below':'')}
              style={{left:Math.max(0,Math.min(width-150,pin.x*width-75))-pin.x*width+15}}>
              {place.location.city||title(place)} · {place.count}
            </span>}
          </button>
        })}
      </div>
      <div className="mapKey">
        <span><i/>{t('Live|En vivo')}</span>
        {!live&&<span><i/>{t('Earlier|Anteriores')}</span>}
        <span>{mapped} / {total} {t('mapped|en el mapa')}</span>
        <small>Natural Earth</small>
      </div>
    </section>
    <section className="card mapLocations">
      <h2>{t('Locations|Ubicaciones')}</h2>
      {!mapped?<div className="mapQuiet"><MapPin size={24}/><p>{total?t('No map coordinates available.|Sin coordenadas disponibles.'):t('No visits in this period.|Sin visitas en este periodo.')}</p></div>:
        <div className="placeList">{places.map(place=>
          <button key={placeKey(place)} title={summary(place)} aria-pressed={current===place} onClick={()=>current===place?reset():focus(place,8)}>
            <i className={activity(place)}/><span>{title(place)}</span><b>{place.count}</b>
          </button>)}
        </div>}
    </section>
  </div>
}
