import {domainURL} from './homepage.mjs'

const words=value=>(value||'').normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim().split(/ +/).filter(Boolean)
const digits=s=>(s||'').replace(/\D/g,'').slice(-10)
const terms=s=>words(s).filter(x=>!['llc','inc','corp','of','the','de','la','el','sa','cv'].includes(x))
const road=s=>words(s.split(',')[0]).filter(x=>x.length>2&&!/^\d+$/.test(x)&&
  !['street','avenue','ave','road','boulevard','blvd','calle','avenida','drive','suite','unit'].includes(x))
function confident(row,hit){
  const expected=terms(row.name),candidate=terms(hit.displayName?.text)
  const common=expected.filter(x=>candidate.includes(x))
  if(!common.length||common.length/Math.max(expected.length,candidate.length)<.6)return false
  const addr=words(hit.formattedAddress)
  const city=row.market==='Tijuana'?addr.includes('tijuana'):
    (addr.includes('diego')||addr.includes('jolla')||addr.includes('ysidro'))
  const phone=digits(row.phone)
  const other=digits(hit.internationalPhoneNumber)
  if(phone.length===10&&other.length===10&&phone!==other)return false
  const number=words(row.address?.split(',')[0]).find(w=>/^\d+$/.test(w))
  const matchAddress=number&&addr.includes(number)&&road(row.address).some(w=>addr.includes(w))
  const postal=words(row.address).find(w=>/^\d{5}$/.test(w))
  if(!city&&!(postal&&addr.includes(postal)))return false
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
  try{
    const response=await fetch('https://places.googleapis.com/v1/places:searchText',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(9500),cache:'no-store',
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,
        'X-Goog-FieldMask':'places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.businessStatus,places.websiteUri,places.googleMapsUri,places.attributions'},
      body:JSON.stringify({textQuery:[row.name,row.address||row.market].join(', '),pageSize:4,
        regionCode:mx?'MX':'US',languageCode:mx?'es':'en',
        locationBias:{circle:{center:mx?{latitude:32.5027,longitude:-117.00371}:{latitude:32.71571,longitude:-117.16472},radius:49000}}})
    })
    if(!response.ok){
      const payload=await response.json().catch(()=>null)
      const reason=payload?.error?.details?.find(e=>e.reason)?.reason
      const issues={SERVICE_DISABLED:'disabled',BILLING_DISABLED:'billing',BILLING_NOT_ACTIVE:'billing',
        API_KEY_INVALID:'key',API_KEY_SERVICE_BLOCKED:'restriction',API_KEY_HTTP_REFERRER_BLOCKED:'referrer',
        API_KEY_IP_ADDRESS_BLOCKED:'ip',API_KEY_ANDROID_APP_BLOCKED:'restriction',API_KEY_IOS_APP_BLOCKED:'restriction'}
      const issue=Object.hasOwn(issues,reason)?issues[reason]:''
      console.warn('Places lookup unavailable',response.status,issue||'configuration')
      if(issue)return {status:issue}
      return {status:response.status===429?'limit':[401,403,400].includes(response.status)?'setup':'error'}
    }
    const data=await response.json()
    return interpret(row,data.places||[])
  }catch{return {status:'error'}}
}
