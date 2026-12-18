// The build, API and dashboard share one allowlist. Never accept a raw URL.
export const publicPages={
  'index.html':'Home|Inicio',
  'portfolio.html':'Portfolio|Portafolio',
  'contact.html':'Contact|Contacto',
  'case-study-sdhd.html':'SD Hauling case study|Caso de SD Hauling',
  'projects.html':'Projects|Proyectos',
  'certificates.html':'Certificates|Certificados',
  'resume.html':'Résumé|Currículum',
  'classic.html':'Classic portfolio|Portafolio clásico',
  'cinematic/index.html':'Cinematic portfolio|Portafolio cinematográfico'
}
export const activeSeconds=60

// Durations are rolling windows measured from the session's latest check-in.
export const visitorMinutes=[activeSeconds/60,5,15,30,60,120,360,720,1440]
export const historySeconds=24*60*60
export const visitorPageSize=100

// Match the equirectangular projection in scripts/visitor-map.mjs.
export function projectPoint(lat,lng){
  return {x:(lng+180)/360,y:(90-lat)/180}
}
