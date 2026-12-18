import {positioning} from './positioning.mjs'
// Both views and the CSV use the same draft. No contact data leaves the dashboard.
const plain=(s='')=>s.replace(/[\u0000-\u001f|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,180)
export function languageFor(row){
  if(row.market==='Tijuana')return 'ES'
  if(row.market==='San Diego')return 'EN'
  if(/\btijuana\b/i.test(row.address||''))return 'ES'
  if(/\bsan diego\b/i.test(row.address||''))return 'EN'
  return row.language==='ES'?'ES':'EN'
}
const topics={website:['website','sitio web'],storefront:['online store','tienda en línea'],
  'custom-software':['software project','proyecto de software'],marketing:['local marketing','marketing local'],
  'local-authority':['local presence','presencia local'],it:['IT needs','proyecto de TI']}
const topicFor=(row,es)=>topics[row.requestType]?.[es?1:0]||(es?'proyecto':'project')
const signature='Kevin\nKC Digital · kcdigital.pro'
export function generateDraft(row,language=languageFor(row),angle='brand'){
  const es=language==='ES'
  const name=plain(row.name)|| (es?'su negocio':'your business')
  const first=plain(row.contact).split(' ')[0]
  const inbound=row.source==='portfolio'
  if(inbound){
    const topic=topicFor(row,es)
    const subject=es?'Tu consulta sobre '+topic:'Your '+topic+' inquiry'
    const body=es?'Hola, '+(first||name)+'.\n\nGracias por escribir a KC Digital. Para preparar una propuesta para tu '+topic+', ¿qué te gustaría resolver primero? Si prefieres platicarlo por teléfono, ¿qué día te queda bien?':
      'Hi '+(first||name)+',\n\nThanks for reaching out to KC Digital. To put together a useful proposal for your '+topic+', what would you like to tackle first? If you prefer to talk it through, what day works for a quick call?'
    return {language,subject,body:body+'\n\n'+signature}
  }
  const city=['San Diego','Tijuana'].includes(row.market)?(es?' en ':' in ')+row.market:''
  const {line,question,evidence}=positioning(row,language)
  const hello=first?(es?'Hola, '+first+'.\n\n':'Hi '+first+',\n\n'):''
  const brand=angle!=='trust'
  const preset=brand?'brand':'trust'
  // Owner-reviewed copy is tied to one business and language. A reset can
  // recover the researched original without overwriting the active edit.
  if(row.outreachFor===row.name&&row.outreachLocale===language&&row[preset+'Body']&&row[preset+'Subject']){
    return {language,angle:preset,subject:row[preset+'Subject'],body:row[preset+'Body']}
  }
  const subject=es?(brand?'La primera impresión de '+name:'Cuando alguien recomienda a '+name)
    :(brand?'What people remember about '+name:'When someone recommends '+name)
  // A real-world question or a proposed line earns the introduction.
  // Keep technical findings in Kevin’s review, away from the sales pitch.
  let copy
  if(brand){
    copy=es?[
      '“'+line+'”',
      'Así presentaría a '+name+city+'. Soy Kevin de KC Digital. Para que esa frase se asocie con su marca, empezaría por mostrar '+evidence+'.',
      '¿Así les gustaría que los recomendaran?'
    ]:[
      '“'+line+'”',
      'That’s how I’d introduce '+name+city+'. I’m Kevin from KC Digital. I’d build your brand around that promise, starting with '+evidence+'.',
      'Is that what you’d like to be known for?'
    ]
  }else{
    copy=es?[
      '“'+question+'”',
      'Si alguien me recomendara a '+name+city+', esa sería mi primera pregunta.',
      'Soy Kevin de KC Digital. Para que la gente llegue con confianza, yo mostraría '+evidence+'.',
      '¿Qué les gustaría que la gente supiera de ustedes antes de llamar?'
    ]:[
      '“'+question+'”',
      'If a friend recommended '+name+city+', that’s what I’d want to know first.',
      'I’m Kevin at KC Digital. I’d give people a reason to trust that recommendation by showing '+evidence+'.',
      'What do you wish every new customer knew about you before the first call?'
    ]
  }
  return {language,angle:preset,subject,body:hello+copy.join('\n\n')+'\n\n'+signature}
}
export const draftFor=r=>r.outreachLanguage&&r.outreachBody!=null&&r.outreachSubject!=null
  ?{language:r.outreachLanguage,subject:r.outreachSubject,body:r.outreachBody,
    ...(r.source==='portfolio'?{}:{angle:r.outreachAngle==='trust'?'trust':'brand'})}
  :generateDraft(r)
export const draftFields=d=>({outreachLanguage:d.language,outreachSubject:d.subject,outreachBody:d.body,
  ...(d.angle?{outreachAngle:d.angle}:{})})
export function asLead(r,draft=draftFor(r)){
  return {id:crypto.randomUUID(),name:r.name,market:r.market,stage:'lead',language:draft.language,
    source:r.discovered?'discovery':'coast',directoryId:r._id,email:r.email||'',phone:r.phone||'',website:r.website||'',
    address:r.address||'',industry:r.category||'',sourceRelease:r.sourceRelease||'',sourceId:r.sourceId||'',providers:r.providers||'',
    checkType:r.checkType||'',qualifiedAt:r.qualifiedAt??r.screenedAt??r.audit?.date??'',siteHealth:r.siteHealth||'',auditSignals:r.audit?.signals.join(',')||'',
    auditStrength:r.audit?.strength||'',copyrightYear:String(r.audit?.copyrightYear||''),
    ...draftFields(draft)}
}

// A short, polite second note. Like the first message, it keeps site
// diagnostics out of the copy and offers an easy way to say no.
export function followupDraft(row,language=languageFor(row),lastDate=''){
  const es=language==='ES'
  const name=plain(row.name)||(es?'su negocio':'your business')
  const first=plain(row.contact).split(' ')[0]
  const when=/^\d{4}-\d{2}-\d{2}$/.test(lastDate)?new Date(lastDate+'T12:00:00Z').toLocaleDateString(es?'es-MX':'en-US',{month:es?'long':'short',day:'numeric',timeZone:'UTC'}):''
  if(row.source==='portfolio'){
    const topic=topicFor(row,es)
    const subject=es?'Seguimiento a tu consulta sobre '+topic:'Following up on your '+topic+' inquiry'
    const body=es?'Hola'+(first?', '+first:'')+'.\n\nTe escribo para dar seguimiento a tu consulta sobre tu '+topic+'. ¿Tienes unos minutos esta semana para platicar lo que necesitas? Si prefieres, te mando un resumen por correo.':
      'Hi'+(first?' '+first:'')+',\n\nFollowing up on your '+topic+' inquiry. Do you have a few minutes this week to talk through what you need? I can also send a short outline by email if that’s easier.'
    return {language,subject,body:body+'\n\n'+signature}
  }
  const subject=es?'Seguimiento para '+name:'A quick follow-up for '+name
  const body=es?(first?'Hola, '+first+'.\n\n':'Hola.\n\n')+'Les escribo para dar seguimiento a mi mensaje'+(when?' del '+when:' anterior')+'. Si les sirve, con gusto les comparto una idea concreta para '+name+'.\n\nSi no es buen momento, avísenme y no vuelvo a escribir.':
    (first?'Hi '+first+',\n\n':'Hi there,\n\n')+'I wanted to follow up on my note'+(when?' from '+when:'')+'. If it would help, I’m happy to share one concrete idea for '+name+'.\n\nIf the timing isn’t right, just let me know and I won’t follow up again.'
  return {language,subject,body:body+'\n\n'+signature}
}
// Prefilled links only open the owner's own apps. Nothing is sent from the panel.
export function mailtoLink(row,draft){
  const to=(row.email||'').trim()
  if(!/^[^\s@,;?&]+@[^\s@,;?&]+\.[a-z]{2,}$/i.test(to))return ''
  const crlf=s=>s.replace(/\r?\n/g,'\r\n')
  return 'mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent(draft.subject)+'&body='+encodeURIComponent(crlf(draft.body))
}
export function whatsappLink(row,draft){
  let n=(row.phone||'').replace(/\D/g,'')
  if(n.length===10)n=row.market==='Tijuana'?'52'+n:row.market==='San Diego'?'1'+n:''
  else if(!(n.length===11&&n[0]==='1')&&!(n.length===12&&n.startsWith('52'))&&!(n.length===13&&n.startsWith('521')))n=''
  return n?'https://wa.me/'+n+'?text='+encodeURIComponent(draft.body):''
}
