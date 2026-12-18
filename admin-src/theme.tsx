import {useSyncExternalStore} from 'react'
import {Moon,Sun,Monitor} from 'lucide-react'

function subscribe(refresh:()=>void){
  window.addEventListener('kc-theme-changed',refresh)
  return ()=>window.removeEventListener('kc-theme-changed',refresh)
}
function choose(detail:'light'|'dark'|'system'){
  window.dispatchEvent(new CustomEvent('kc-set-theme',{detail}))
}

export function ThemeToggle({es}:{es:boolean}){
  const dark=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.theme==='dark')
  const label=dark?(es?'Activar modo claro':'Switch to light mode'):(es?'Activar modo oscuro':'Switch to dark mode')
  return <button type="button" className="icon themeToggle" aria-label={label} title={label} onClick={()=>choose(dark?'light':'dark')}>
    {dark?<Sun/>:<Moon/>}
  </button>
}

const modes=[['system','System|Sistema',Monitor],['light','Light|Claro',Sun],['dark','Dark|Oscuro',Moon]] as const
export function ThemeChoices({t}:{t:(value:string)=>string}){
  const selected=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.appearance)
  return <fieldset className="themeChoices">
    <legend>{t('Appearance|Apariencia')}</legend>
    <div>{modes.map(([value,label,Icon])=>
      <button key={value} type="button" aria-pressed={selected===value} onClick={()=>choose(value)}>
        <Icon size={16}/>{t(label)}
      </button>
    )}</div>
  </fieldset>
}
