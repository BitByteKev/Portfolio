// Both views and the CSV use the same draft. No contact data leaves the dashboard.
const plain=(s='')=>s.replace(/[\u0000-\u001f|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,180)
export function languageFor(row){
  if(row.market==='Tijuana')return 'ES'
  if(row.market==='San Diego')return 'EN'
  if(/\btijuana\b/i.test(row.address||''))return 'ES'
  if(/\bsan diego\b/i.test(row.address||''))return 'EN'
  return row.language==='ES'?'ES':'EN'
}
const ideas=[
  [/restaurant|steakhouse|café|food|aguas frescas/i,
    'see the menu, check today’s hours and tap to order or get directions',
    'ver el menú, consultar el horario y pedir por WhatsApp o abrir la ubicación'],
  [/carnicer|butcher/i,
    'see your cuts and weekly specials and request a pickup order',
    'ver los cortes y las ofertas de la semana y apartar un pedido por WhatsApp'],
  [/dental|dentist|health|clinic|psycholog/i,
    'compare services, find your office and request an appointment without waiting on hold',
    'consultar los servicios, ubicar el consultorio y pedir una cita por WhatsApp'],
  [/salon|beauty|barber|personal care|microblading|nails/i,
    'browse your work, compare service times and request an appointment',
    'ver fotos de su trabajo, comparar servicios y agendar una cita por WhatsApp'],
  [/pet care|groom/i,
    'check services and request a visit with their pet’s breed and size',
    'consultar los servicios y pedir una cita indicando la raza y el tamaño de su mascota'],
  [/auto repair|mec.ni/i,
    'send their car’s year, make and model and request a repair appointment',
    'enviar el año, la marca y el modelo del auto para pedir una cita en el taller'],
  [/junk|haul|demo/i,
    'send photos of what needs to go, their ZIP code and a preferred pickup date for an estimate',
    'mandar fotos de lo que necesitan retirar, su colonia y la fecha de recolección para cotizar'],
  [/cleaning/i,
    'request a cleaning quote with the number of rooms and how often they need help',
    'pedir una cotización indicando cuántos espacios hay que limpiar y con qué frecuencia'],
  [/landscap|tree service|arborist/i,
    'send photos of their yard and request a site visit with their ZIP code',
    'enviar fotos del jardín y solicitar una visita indicando su colonia'],
  [/plumb|electric|hvac|pest control/i,
    'check your service area, attach a photo of the issue and request a service call',
    'ver las zonas que atienden, mandar una foto del problema y solicitar una visita'],
  [/mover/i,
    'request a moving estimate with both ZIP codes, their move date and any stairs involved',
    'cotizar su mudanza indicando las dos colonias, la fecha y si hay escaleras'],
  [/contractor|roof|paint|remodel|handyman|architecture/i,
    'see examples of your projects and send photos and measurements for an estimate',
    'ver proyectos anteriores y mandar fotos y medidas para solicitar una cotización'],
  [/real estate/i,
    'browse available properties by neighborhood and request a showing',
    'buscar propiedades por colonia y solicitar una visita'],
  [/legal|attorney|law office/i,
    'check which matters you handle and request a consultation with your office',
    'consultar sus áreas de práctica y solicitar una cita con el despacho'],
  [/accounting|tax|financial|insurance|consulting/i,
    'choose the service they need, see what to prepare and schedule a first call',
    'elegir un servicio, consultar qué documentos preparar y agendar una llamada'],
  [/hotel|resort/i,
    'compare rooms, find amenities and ask about availability for their travel dates',
    'comparar habitaciones, ver los servicios y preguntar por disponibilidad para sus fechas'],
  [/.*/,'see your services, check your hours and reach you in one tap',
    'consultar sus servicios y horarios y escribirles por WhatsApp con un toque']
]

export function generateDraft(row,language=languageFor(row)){
  const es=language==='ES'
  const name=plain(row.name)|| (es?'su negocio':'your business')
  const first=plain(row.contact).split(' ')[0]
  const signature='Kevin\nKC Digital · kcdigital.pro'
  const inbound=row.source==='portfolio'
  if(inbound){
    const topic=({website:['website','sitio web'],storefront:['online store','tienda en línea'],
      'custom-software':['software project','proyecto de software'],marketing:['local marketing','marketing local'],
      'local-authority':['local presence','presencia local'],it:['IT needs','proyecto de TI']})[row.requestType]?.[es?1:0]||(es?'proyecto':'project')
    const subject=es?'Tu consulta sobre '+topic:'Your '+topic+' inquiry'
    const body=es?'Hola, '+(first||name)+'.\n\nGracias por escribir a KC Digital. Para preparar una propuesta para tu '+topic+', ¿qué te gustaría resolver primero? Si prefieres platicarlo por teléfono, ¿qué día te queda bien?':
      'Hi '+(first||name)+',\n\nThanks for reaching out to KC Digital. To put together a useful proposal for your '+topic+', what would you like to tackle first? If you prefer to talk it through, what day works for a quick call?'
    return {language,subject,body:body+'\n\n'+signature}
  }
  const location=es?(row.market==='Tijuana'?' en Tijuana':row.market==='San Diego'?' en la zona de San Diego':''):
    row.market==='Tijuana'?' in Tijuana':row.market==='San Diego'?' in the San Diego area':''
  const idea=ideas.find(([re])=>re.test(row.category||row.industry||name))[es?2:1]
  const signals=row.audit?.signals||row.auditSignals?.split(',')||[]
  const recent=Date.parse(row.audit?.date||row.qualifiedAt||'')>Date.now()-45*86400000
  const redesign=!!row.website
  const mobile=redesign&&recent&&signals.includes('mobile')
  const subject=es?(redesign?'Una mejora para el sitio de ':'Una idea de página web para ')+name:
    (redesign?'A mobile update for ':'A website idea for ')+name
  const enIntro=mobile?'I checked the homepage for '+name+' and didn’t see a mobile viewport setting in the page code. I’d start by making the first screen easier to use on a phone.':
    redesign?'I have an idea for simplifying the homepage for '+name+'.':'I had a website idea for '+name+'.'
  const esIntro=mobile?'Al revisar la página de '+name+', no encontré en el código el ajuste de pantalla para celulares. Empezaría por facilitar el uso del sitio desde el celular.':
    redesign?'Tengo una idea para simplificar la página de inicio de '+name+'.':'Se me ocurrió una idea para la página web de '+name+'.'
  const body=es?(first?'Hola, '+first+'.':'¡Hola!')+'\n\nSoy Kevin de KC Digital. '+esIntro+
    ' Con una sola página, sus clientes'+location+' podrían '+idea+'.\n\n¿Les gustaría que les mandara un ejemplo de cómo se vería en el celular?':
    (first?'Hi '+first+',':'Hi there,')+'\n\nI’m Kevin from KC Digital. '+enIntro+
    ' Customers'+location+' could '+idea+', all from one page.\n\nWould it help if I sent over a quick example of how that could look on a phone?'
  return {language,subject,body:body+'\n\n'+signature}
}
export const draftFor=r=>r.outreachLanguage&&r.outreachBody&&r.outreachSubject
  ?{language:r.outreachLanguage,subject:r.outreachSubject,body:r.outreachBody}:generateDraft(r)
export const draftFields=d=>({outreachLanguage:d.language,outreachSubject:d.subject,outreachBody:d.body})
export function asLead(r,draft=draftFor(r)){
  return {id:crypto.randomUUID(),name:r.name,market:r.market,stage:'lead',language:draft.language,
    source:r.discovered?'discovery':'coast',directoryId:r._id,email:r.email||'',phone:r.phone||'',website:r.website||'',
    address:r.address||'',industry:r.category||'',sourceRelease:r.sourceRelease||'',sourceId:r.sourceId||'',providers:r.providers||'',
    qualifiedAt:r.qualifiedAt||r.screenedAt||r.audit?.date||'',siteHealth:r.siteHealth||'',auditSignals:r.audit?.signals.join(',')||'',
    ...draftFields(draft)}
}
