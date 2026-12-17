import {domainURL,social} from './homepage.mjs'

const words=value=>(value||'').normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim().split(/ +/).filter(Boolean)
const digits=s=>(s||'').replace(/\D/g,'').slice(-10)
const terms=s=>words(s).filter(x=>!['llc','inc','corp','of','the','de','la','el','sa','cv'].includes(x))
const road=s=>words(s).filter(x=>x.length>2&&!/^\d+$/.test(x)&&
  !['street','avenue','ave','road','boulevard','blvd','calle','avenida','drive','suite','unit'].includes(x))
function confident(row,hit){
  const expected=terms(row.name),candidate=terms(hit.displayName?.text)
  const common=expected.filter(x=>candidate.includes(x))
  if(!common.length||common.length/Math.max(expected.length,candidate.length)<.6)return false
  const addr=words(hit.formattedAddress)
  const city=row.market==='Tijuana'?addr.includes('tijuana'):
    (addr.includes('diego')||addr.includes('jolla')||addr.includes('ysidro'))
  const postal=words(row.address).filter(w=>/^\d{5}$/.test(w)).at(-1)
  if(!city&&!(postal&&addr.includes(postal)))return false
  const host=domainURL(row.website)?.hostname.replace(/^www\./,'')
  const profile=domainURL(hit.websiteUri)?.hostname.replace(/^www\./,'')
  // An independently known official domain can corroborate a positive link,
  // even when the listing still carries an old office phone number.
  if(host&&host===profile&&!social(host)&&common.length/expected.length>=.8)return true
  const phone=digits(row.phone)
  const other=digits(hit.internationalPhoneNumber)
  if(phone.length===10&&other.length===10&&phone!==other)return false
  const street=(row.address||'').split(',').find(fragment=>!/^(piso|oficina|suite|local|depto)\b/i.test(fragment.trim())&&/\d/.test(fragment))
  const number=words(street).find(w=>/^\d+$/.test(w))
  const matchAddress=number&&addr.includes(number)&&road(street).some(w=>addr.includes(w))
  return (phone.length===10&&phone===other)||Boolean(matchAddress&&common.length/expected.length>=.75)
}
// Results are live for this review only. Nothing from Google is added to the directory or CRM.
export function interpret(row,list){
  const matched=list.filter(p=>confident(row,p))
  if(matched.length!==1)return {status:list.length?'uncertain':'unmatched'}
  const p=matched[0]
  const website=domainURL(p.websiteUri)?.href||''
  const maps=domainURL(p.googleMapsUri)
  const status=p.businessStatus==='CLOSED_PERMANENTLY'||p.businessStatus==='CLOSED_TEMPORARILY'?'closed':
    website?'found':p.websiteUri||p.businessStatus!=='OPERATIONAL'?'uncertain':'absent'
  return {status,website,name:p.displayName?.text,address:p.formattedAddress,
    maps:maps&&/(^|\.)google\.com$/.test(maps.hostname)?maps.href:'',
    credits:(p.attributions||[]).map(a=>({name:a.provider,uri:domainURL(a.providerUri)?.href||''})).filter(x=>x.name)}
}
export async function lookupBusiness(row){
  const key=process.env.GOOGLE_PLACES_API_KEY?.trim()
  if(!key)return {status:'setup'}
  const mx=row.market==='Tijuana'
  const address=(row.address||row.market).replace(/US-CA/g,'CA').replace(/MX-BCN/g,'BC').replace(/(\d{5})-\d{4}\b/g,'$1')
  try{
    const response=await fetch('https://places.googleapis.com/v1/places:searchText',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(9500),cache:'no-store',
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,
        'X-Goog-FieldMask':'places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.businessStatus,places.websiteUri,places.googleMapsUri,places.attributions'},
      body:JSON.stringify({textQuery:[row.name,address].join(', '),pageSize:4,
        regionCode:mx?'MX':'US',languageCode:mx?'es':'en',
        locationBias:{circle:{center:mx?{latitude:32.5027,longitude:-117.00371}:{latitude:32.71571,longitude:-117.16472},radius:49000}}})
    })
    if(!response.ok){
      const payload=await response.json().catch(()=>null)
      const issue=explain(payload?.error)
      const code=payload?.error?.details?.find(e=>e.reason)?.reason
      console.warn('Places lookup unavailable',response.status,issue||'configuration',
        /^[A-Z_]{3,60}$/.test(code)?code:'no-reason',payload?.error?.status==='PERMISSION_DENIED'?'denied':'other')
      if(issue)return {status:issue}
      return {status:response.status===429?'limit':[401,403,400].includes(response.status)?'setup':'error'}
    }
    const data=await response.json()
    return interpret(row,data.places||[])
  }catch{return {status:'error'}}
}

// Google sometimes returns a plain PERMISSION_DENIED with no structured detail.
// Translate known errors without reflecting Google's body or credential information.
export function explain(error){
  const text=[error?.details?.find(e=>e.reason)?.reason,error?.message].join(' ').replaceAll('_',' ')
  if(/billing|billingNotEnabled/i.test(text))return 'billing'
  if(/http refer|referrer|referer|browser key/i.test(text))return 'referrer'
  if(/ip address|ip restriction/i.test(text))return 'ip'
  if(/not been used|not enabled|service disabled|activate the api|enable.*places api|disabled.*project/i.test(text))return 'disabled'
  if(/expired|invalid|not valid|unregistered caller|api key not found|key missing/i.test(text))return 'key'
  if(/not authorized|blocked|permission to use|restricted|not allowed|not permitted|not supported|restricted to/i.test(text))return 'restriction'
  if(/quota|rate limit/i.test(text))return 'limit'
  if(/access denied|permission denied/i.test(text))return 'denied'
  return ''
}
