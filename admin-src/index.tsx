import {useEffect,useState, type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {Globe2,LockKeyhole,Eye,EyeOff,LoaderCircle} from 'lucide-react'
import Dashboard from './dashboard'
import {ThemeToggle} from './theme'
import './globals.css'
import './tools.css'
import './theme.css'

const setup=new URLSearchParams(location.hash.slice(1)).get('setup')||''
if(setup)history.replaceState(null,'','/admin')
async function sessionRequest(fields:Record<string,string>){
 return fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)})
}
function Access(){
 const [state,setState]=useState<'wait'|'login'|'activate'|'change'|'offline'|'ready'>('wait')
 const [data,setData]=useState<any>()
 const [now,setNow]=useState(()=>new Date())
 useEffect(()=>{
   if(state!=='ready')return
   // Tijuana changes day on a whole UTC hour, even when DST changes.
   let timer:number
   const refresh=()=>{
     const current=new Date()
     setNow(current)
     clearTimeout(timer)
     timer=window.setTimeout(refresh,3600000-current.getTime()%3600000)
   }
   refresh()
   document.addEventListener('visibilitychange',refresh)
   window.addEventListener('focus',refresh)
   return ()=>{
     clearTimeout(timer)
     document.removeEventListener('visibilitychange',refresh)
     window.removeEventListener('focus',refresh)
   }
 },[state])
 const [es,setEs]=useState(localStorage.getItem('kc-lang')==='es')
 const [visible,show]=useState(false)
 const [busy,setBusy]=useState(false)
 const [error,fail]=useState('')
 const [code,setCode]=useState(setup)
 const t=(en:string,mx:string)=>es?mx:en
 async function load(){
   try{
     const res=await fetch('/api/admin',{cache:'no-store'})
     if(!res.ok)throw Error()
     const auth=await res.json()
     if(!auth.signedIn){setData(undefined);setState(auth.activation?'activate':'login');return}
     const records=await fetch('/api/records',{cache:'no-store'})
     if(!records.ok)throw Error()
     setData(await records.json());setState('ready')
   }catch{setState('offline')}
 }
 useEffect(()=>{
   load()
   const expired=()=>{setData(undefined);setState('login');setCode('')}
   const onBack=(e:PageTransitionEvent)=>{if(e.persisted){setState('wait');load()}}
   window.addEventListener('kc-expired',expired)
   window.addEventListener('pageshow',onBack)
   return ()=>{window.removeEventListener('kc-expired',expired);window.removeEventListener('pageshow',onBack)}
 },[])
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault()
   const fields=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>
   if(state!=='login'&&fields.password!==fields.repeat){fail(t('The passwords don’t match.','Las contraseñas no coinciden.'));return}
   setBusy(true);fail('')
   try{
     const response=await sessionRequest({action:state,password:fields.password,current:fields.current,code:code.trim()})
     if(!response.ok){
       fail(response.status===429?t('Too many attempts. Try in 10 minutes.','Demasiados intentos. Prueba en 10 minutos.'):response.status===401?
        state==='activate'?t('Check your setup code. If you already set a password, reload.','Revisa tu código. Si ya creaste tu contraseña, recarga la página.'):
        t('Check your password and try again.','Revisa tu contraseña e intenta de nuevo.'):
        t('Could not sign in. Try again shortly.','No se pudo iniciar sesión. Intenta de nuevo.'))
       return
     }
     setCode('');show(false);await load()
   }catch{fail(t('Check your connection.','Revisa tu conexión.'))}
   finally{setBusy(false)}
 }
 if(state==='ready'&&data){
  const timeZone='America/Tijuana'
  return <Dashboard start={data.data} revision={data.version} day={now.toLocaleDateString('sv-SE',{timeZone})}
   hour={Number(now.toLocaleString('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'}))} capacity={false}
   changePassword={()=>{setEs(localStorage.getItem('kc-lang')==='es');fail('');setState('change')}}
   signOut={async()=>{try{const r=await sessionRequest({action:'logout'});if(!r.ok)throw Error();location.replace('/admin')}catch{alert(t('Sign out failed. Check your connection and try again.','No se pudo cerrar la sesión. Revisa tu conexión.'))}}}/>
 }
 const first=state==='activate',changing=state==='change'
 return <div className="gate">
  <div className="entry card">
   <div className="entryArt"><div className="brand"><img src="/panel/favicon.svg" alt=""/>KC Digital</div>
    <div className="entryTools"><ThemeToggle es={es}/><button className="lang" onClick={()=>{localStorage.setItem('kc-lang',es?'en':'es');setEs(!es)}}><Globe2/>{es?'ES':'EN'}</button></div></div>
   {state==='wait'?<div className="empty"><LoaderCircle className="spin"/></div>:state==='offline'?<div className="empty"><p>{t('The dashboard is temporarily unavailable.','El panel no está disponible.')}</p><button className="btn" onClick={load}>{t('Retry','Reintentar')}</button></div>:
   <form key={state} className="accessForm" onSubmit={submit}>
     <h1>{first?t('Set up your dashboard','Configura tu panel'):changing?t('Change password','Cambiar contraseña'):t('Welcome back','Te damos la bienvenida')}</h1>
     <p>{first?(code?t('Choose a password for your private workspace.','Crea una contraseña para tu espacio privado.'):t('Enter the one-time code from your KC Digital activation file.','Usa el código de tu archivo de activación de KC Digital.')):changing?t('This signs out your other devices.','Se cerrarán las demás sesiones.'):t('Sign in to the KC Digital workspace.','Inicia sesión en el espacio de KC Digital.')}</p>
     <input type="text" autoComplete="username" value="KC Digital" hidden readOnly/>
     {first&&!setup&&<label>{t('Setup code','Código de activación')}<input autoComplete="off" type="password" value={code} onChange={e=>setCode(e.target.value)} required/></label>}
     {changing&&<label>{t('Current password','Contraseña actual')}<input type="password" name="current" autoComplete="current-password" required/></label>}
     <label>{first||changing?t('New password','Nueva contraseña'):t('Password','Contraseña')}
       <div className="pass"><input type={visible?'text':'password'} name="password" minLength={12} maxLength={192} required autoComplete={first||changing?'new-password':'current-password'} placeholder={first||changing?t('At least 12 characters','Mínimo 12 caracteres'):''}/>
        <button type="button" className="icon" aria-label={t('Show or hide password','Mostrar u ocultar contraseña')} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></div>
     </label>
     {(first||changing)&&<label>{t('Confirm password','Confirmar contraseña')}<input type={visible?'text':'password'} name="repeat" autoComplete="new-password" required/></label>}
     {error&&<p role="alert" className="error">{error}</p>}
     <button className="btn primary" disabled={busy}><LockKeyhole/>{busy?'…':first?t('Activate dashboard','Activar panel'):changing?t('Save password','Guardar contraseña'):t('Sign in','Iniciar sesión')}</button>
     {changing&&<button className="textLink" type="button" onClick={()=>setState('ready')}>{t('Cancel','Cancelar')}</button>}
   </form>}
  </div>
 </div>
}
createRoot(document.getElementById('root')!).render(<Access/>)
