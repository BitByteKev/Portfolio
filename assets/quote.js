(() => {
  const form=document.querySelector('#quote form');
  if (!form) return;
  const button=form.querySelector('button[type=submit]');
  const status=form.querySelector('[role=status]');
  // Signed timestamp from the server; /api/quote rejects forms sent without one or sent too fast.
  let token='';
  const loadToken=()=>fetch(form.action+'?token',{headers:{Accept:'application/json'},cache:'no-store'})
    .then(r=>r.ok?r.json():{}).then(d=>{token=d.token||'';}).catch(()=>{token='';});
  const tokenAge=()=>Date.now()-Number(token.split('.')[0]);
  loadToken();
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(button.disabled)return;
    const es=document.documentElement.lang.startsWith('es');
    const fields=new URLSearchParams(new FormData(form));
    fields.set('language',es?'ES':'EN');
    button.disabled=true;
    form.setAttribute('aria-busy','true');
    status.textContent=es?'Enviando…':'Sending…';
    status.dataset.state='pending';
    try{
      if(!token || tokenAge()>20*3600*1000){
        await loadToken();
        if(!token)throw new Error('offline');
        await new Promise(r=>setTimeout(r,3100)); // fresh token must be 3 s old to be accepted
      }
      fields.set('_token',token);
      const response=await fetch(form.action,{method:'POST',body:fields,headers:{Accept:'application/json'},signal:AbortSignal.timeout(22000)});
      if(!response.ok || !(await response.json()).ok){
        if(response.status===422 || response.status===413)throw new Error('fields');
        if(response.status===429)throw new Error('limit');
        if(response.status===403)throw new Error('refresh');
        throw new Error('offline');
      }
      form.reset();
      status.dataset.state='success';
      status.textContent=es?'Gracias. Kevin recibió tu solicitud y te responderá por correo.':'Thank you. Kevin received your request and will reply by email.';
    }catch(error){
      status.dataset.state='error';
      if(error.message==='fields')status.textContent=es?'Revisa los datos y usa un correo válido.':'Check the fields and enter a valid email address.';
      else if(error.message==='refresh')status.textContent=es?'Actualiza la página e inténtalo de nuevo.':'Please refresh the page and try again.';
      else if(error.message==='limit')status.textContent=es?'Demasiados intentos. Inténtalo más tarde o escríbenos por correo.':'Too many attempts. Try later or email us directly.';
      else status.textContent=es?'No se pudo confirmar el envío. Inténtalo de nuevo o escribe a cromleyk@icloud.com.':'We couldn’t confirm delivery. Try again or email cromleyk@icloud.com.';
    }finally{
      form.removeAttribute('aria-busy');
      button.disabled=false;
      status.focus();
    }
  });
})();
