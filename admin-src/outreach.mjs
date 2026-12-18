// Local templates stay available offline and for exports before a draft is opened.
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
export function generateDraft(row,language=languageFor(row)){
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
  // One short offer: Kevin built them a site and asks if they want to see it.
  // Site findings stay in Kevin's review, out of the message.
  const fresh=!!row.website
  const subject=es?'Hice un sitio web '+(fresh?'nuevo ':'')+'para '+name:'I made a '+(fresh?'new ':'')+'website for '+name
  const body=es?'Hola'+(first?', '+first:'')+'.\n\nSoy Kevin de KC Digital. Hice un sitio web '+(fresh?'nuevo ':'')+'para '+name+'. ¿Les gustaría verlo?':
    'Hi '+(first||'there')+',\n\nI’m Kevin from KC Digital. I made a '+(fresh?'new ':'')+'website for '+name+'. Would you want to take a look?'
  return {language,subject,body:body+'\n\n'+signature}
}
// Drafts saved under the retired brand line and customer trust openings switch to
// the current message. Anything Kevin rewrote himself is kept.
const retired=/That’s how I’d introduce|Así presentaría a|If a friend recommended|Si alguien me recomendara a/
const legacy=r=>r.source!=='portfolio'&&(retired.test(r.outreachBody)||(!!r.outreachBody&&(r.outreachBody===r.brandBody||r.outreachBody===r.trustBody)))
export function draftFor(r){
  if(!r.outreachLanguage||r.outreachBody==null||r.outreachSubject==null)return generateDraft(r)
  if(!r.outreachSource&&legacy(r))return generateDraft(r,r.outreachLanguage)
  return {language:r.outreachLanguage,subject:r.outreachSubject,body:r.outreachBody,
    ...(r.outreachSource?{source:r.outreachSource}:{}),
    ...(r.brandDetail?{detail:r.brandDetail}:{})}
}
// Email and WhatsApp share one editable body. A previous custom WhatsApp
// version can still be recovered, but is never used automatically.
export const previousWhatsApp=r=>r.previousWhatsApp||
  (r.outreachSource==='edited'&&r.outreachWhatsApp!==r.outreachBody?r.outreachWhatsApp:'')
export const draftFields=(d,row={})=>({
  outreachLanguage:d.language,outreachSubject:d.subject,outreachBody:d.body,
  outreachSource:d.source||'',brandDetail:d.detail||'',
  ...(row.outreachWhatsApp?{outreachWhatsApp:'',previousWhatsApp:previousWhatsApp(row)||''}:{})
})
export const completeDraft=d=>!!d.subject.trim()&&!!d.body.trim()
export const untouched=(d,base)=>!d.source&&d.subject===base.subject&&d.body===base.body

// Allow-list the public facts needed for the message. Contacts, private notes,
// the original inquiry and the actual draft text stay out of model requests.
export function draftInput(row,language,followup,detail=''){
  const inbound=row.source==='portfolio'
  return {language,followup,detail:detail.trim().slice(0,240),
    business:inbound?'':plain(row.name),market:inbound?'':plain(row.market?.split('|')[0]).slice(0,60),
    industry:inbound?'':plain(row.industry||row.category).slice(0,140),
    hasSite:!inbound&&!!row.website,directoryId:!inbound&&row.website?(row.directoryId||row._id||''):'',
    inquiry:inbound?(Object.hasOwn(topics,row.requestType)?row.requestType:'other'):''}
}

const contactDate=(lastDate,es)=>/^\d{4}-\d{2}-\d{2}$/.test(lastDate)?new Date(lastDate+'T12:00:00Z').toLocaleDateString(es?'es-MX':'en-US',{month:es?'long':'short',day:'numeric',timeZone:'UTC'}):''
export function composeDraft(row,input,result,lastDate=''){
  const {language,followup,inquiry,detail}=input
  const es=language==='ES'
  const first=plain(row.contact).split(' ')[0]
  const greeting=es?'Hola'+(first?', '+first:'')+'.':'Hi '+(first||'there')+','
  const intro=es?'Soy Kevin de KC Digital. ':'I’m Kevin from KC Digital. '
  const when=contactDate(lastDate,es)
  const reminder=followup&&!inquiry?(es?'Les escribo de nuevo'+(when?' por mi mensaje del '+when:'')+'. ':
    'Just following up on my note'+(when?' from '+when:'')+'. '):''
  const optOut=followup&&!inquiry?(es?'Si no es buen momento, avísenme y no vuelvo a escribir.':
    'If the timing isn’t right, just let me know and I won’t follow up again.'):''
  return {language,subject:result.subject,source:result.usedHomepage?'homepage':'ai',...(detail?{detail}:{}),
    body:[greeting,(!followup&&!inquiry?intro:reminder)+result.email,optOut,signature].filter(Boolean).join('\n\n')}
}
export function asLead(r,draft=draftFor(r)){
  return {id:crypto.randomUUID(),name:r.name,market:r.market,stage:'lead',language:draft.language,
    source:r.discovered?'discovery':'coast',directoryId:r._id,email:r.email||'',phone:r.phone||'',website:r.website||'',
    address:r.address||'',industry:r.category||'',sourceRelease:r.sourceRelease||'',sourceId:r.sourceId||'',providers:r.providers||'',
    checkType:r.checkType||'',qualifiedAt:r.qualifiedAt??r.screenedAt??r.audit?.date??'',siteHealth:r.siteHealth||'',auditSignals:r.audit?.signals.join(',')||'',
    auditStrength:r.audit?.strength||'',copyrightYear:String(r.audit?.copyrightYear||''),
    ...draftFields(draft)}
}

// A short, polite second note about the same site, with an easy way to say no.
export function followupDraft(row,language=languageFor(row),lastDate=''){
  const es=language==='ES'
  const name=plain(row.name)||(es?'su negocio':'your business')
  const first=plain(row.contact).split(' ')[0]
  const when=contactDate(lastDate,es)
  if(row.source==='portfolio'){
    const topic=topicFor(row,es)
    const subject=es?'Seguimiento a tu consulta sobre '+topic:'Following up on your '+topic+' inquiry'
    const body=es?'Hola'+(first?', '+first:'')+'.\n\nTe escribo para dar seguimiento a tu consulta sobre tu '+topic+'. ¿Tienes unos minutos esta semana para platicar lo que necesitas? Si prefieres, te mando un resumen por correo.':
      'Hi'+(first?' '+first:'')+',\n\nFollowing up on your '+topic+' inquiry. Do you have a few minutes this week to talk through what you need? I can also send a short outline by email if that’s easier.'
    return {language,subject,body:body+'\n\n'+signature}
  }
  const subject=es?'Seguimiento: el sitio web para '+name:'Following up: the website for '+name
  const body=es?(first?'Hola, '+first+'.\n\n':'Hola.\n\n')+'Les escribo para dar seguimiento a mi mensaje'+(when?' del '+when:'')+' sobre el sitio web que hice para '+name+'. ¿Les mando el enlace para que lo vean?\n\nSi no es buen momento, avísenme y no vuelvo a escribir.':
    (first?'Hi '+first+',\n\n':'Hi there,\n\n')+'Following up on my note'+(when?' from '+when:'')+' about the website I made for '+name+'. Want me to send you the link?\n\nIf the timing isn’t right, just let me know and I won’t follow up again.'
  return {language,subject,body:body+'\n\n'+signature}
}
// A bounce belongs to the saved address. Entering a new email clears it.
export const undeliverable=r=>!!r.email&&r.bouncedEmail===r.email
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
