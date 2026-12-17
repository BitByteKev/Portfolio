import {parse} from 'csv-parse/sync'
import {fromBufferPromise} from 'yauzl'
import {buffer} from 'node:stream/consumers'
import {domainURL,social} from './homepage.mjs'
import {hash} from './security.mjs'

const sdURL='https://seshat.datasd.org/business_tax_certificates/sd_businesses_active_datasd.csv'
const tjURL='https://www.inegi.org.mx/contenidos/masiva/denue/denue_02_csv.zip'
const industries=[
 [/^23821|^23531/,'Electricians'],[/^2356|^23816/,'Roofers'],[/^23822|^23511/,'Plumbers'],
 [/^23832|^23521/,'Painters'],[/^23/,'Contractors & remodeling'],[/^56172/,'Cleaning services'],
 [/^56173/,'Landscaping & tree services'],[/^48421/,'Movers'],[/^5411/,'Legal services'],
 [/^5412/,'Accounting & tax'],[/^5312/,'Real estate'],[/^5413/,'Architecture'],
 [/^6212/,'Dentists'],[/^621[13]/,'Health practices'],[/^722[125]/,'Restaurants'],
 [/^8111/,'Auto repair'],[/^8121/,'Salons & personal care'],[/^81291/,'Pet care'],[/^7211/,'Hotels & resorts']
]
const category=code=>industries.find(([pattern])=>pattern.test(code))?.[1]
const trim=(s='')=>s.replace(/[\u0000-\u001f|]/g,' ').trim().replace(/\s+/g,' ').slice(0,350)
export const normalize=s=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim()
export const dedupe=(name,market)=>market+'-'+normalize(name).replace(/\b(llc|inc|corp|s de rl|sa de cv)\b/g,'').replaceAll(' ','')
const join=parts=>parts.filter(Boolean).join(' ')
const address=parts=>parts.filter(Boolean).join(', ')
function row(id,market,name,street,industry,provider,registered,contact={}){
  name=trim(name)
  if(!industry||name.length<4||!street||!id||/\b(?:sin nombre|no aplica|unknown|n\/a|starbucks|oxxo|walmart|7.eleven|mcdonald|subway|taco bell|autozone|farmacias similares)\b/i.test(name))return
  const website=contact.website||'',phone=contact.phone||'',email=contact.email||''
  const key=provider==='City of San Diego'?'sd-':'mx-'
  const order=parseInt(hash(key+id).slice(0,7),16)
  return {_id:key+id,name,market,category:industry,address:trim(street),website,phone,email,
    providers:provider,sourceId:id,registered:registered||'',sourceRelease:'',order,rank:30+(email?15:0)+(phone?10:0),
    search:normalize([name,industry,street,market,website].join(' '))}
}
// The city publishes active accounts in creation order. Read the header and recent suffix only.
export function cityRows(header,suffix,today){
  const columns=parse(header.split('\n')[0].trim(),{bom:true})[0]
  if(!columns.includes('dba_name')||!columns.includes('account_key'))throw Error('schema')
  const records=parse(suffix.slice(suffix.indexOf('\n')+1),{columns,skip_records_with_error:true,skip_empty_lines:true})
  const rows=[]
  for(const r of records){
    if(r.account_status!=='Active'||!['SAN DIEGO','LA JOLLA','SAN YSIDRO'].includes(r.address_city)||
      r.date_cert_expiration.slice(0,10)<today||!r.address_road||!r.address_no||
      (r.ownership_type==='SOLE'&&normalize(r.dba_name)===normalize(r.business_owner_name)))continue
    const street=join([r.address_no,r.address_pd,r.address_road,r.address_sfx])
    const result=row(r.account_key,'San Diego',r.dba_name,address([street,r.address_city,'CA '+r.address_zip]),
      category(r.naics_code),'City of San Diego',r.date_account_creation.slice(0,10))
    if(!result)continue
    if(+r.lat&&+r.lng){
      result.radius=Number(Math.hypot((+r.lat-32.71571)*69,(+r.lng+117.16472)*58.1).toFixed(2))
      result.distanceMiles=String(result.radius)
    }
    rows.push(result)
  }
  return rows.sort((a,b)=>b.registered.localeCompare(a.registered)||b._id.localeCompare(a._id))
}
function mexicoRow(r){
  if(r.CVE_MUN!=='004'||!/^tijuana$/i.test(r.MUNICIPIO)||!/^tijuana$/i.test(trim(r.LOCALIDAD)))return
  const sector=category(r.CODIGO_ACT)
  if(!sector||!r.NOM_VIAL||!r.NUMERO_EXT||r.NUMERO_EXT==='0')return
  const mail=trim(r.CORREOELEC).toLowerCase()
  const email=/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(mail)?mail:''
  const digits=trim(r.TELEFONO).replace(/\D/g,'')
  const phone=/^(?:52)?\d{10}$/.test(digits)?'+52'+digits.slice(-10):''
  if(!phone&&!email)return
  const web=trim(r.WWW)
  const site=domainURL(/^https?:\/\//i.test(web)?web:'https://'+web)
  const website=site&&!social(site.hostname)?site.href:''
  const street=join([r.TIPO_VIAL,r.NOM_VIAL,r.NUMERO_EXT,r.LETRA_EXT])
  return row(r.ID,'Tijuana',r.NOM_ESTAB,address([street,r.NOMB_ASENT,r.COD_POSTAL,'Tijuana, BC, MX']),
    sector,'INEGI DENUE',r.FECHA_ALTA,{website,email,phone})
}
export async function denueRows(bytes){
  const zip=await fromBufferPromise(bytes)
  try{
    for await(const entry of zip.eachEntry()){
      if(!/^conjunto_de_datos\/denue_inegi_02_?\.csv$/i.test(entry.fileName))continue
      if(entry.uncompressedSize>135000000)throw Error('size')
      const stream=await zip.openReadStreamPromise(entry)
      const raw=await buffer(stream)
      let text
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{text=new TextDecoder('windows-1252').decode(raw)}
      return parse(text,{columns:cols=>cols.map(v=>v.toUpperCase()),bom:true,skip_records_with_error:true,
        skip_empty_lines:true,on_record:r=>mexicoRow(r)||null})
        .sort((a,b)=>b.registered.localeCompare(a.registered)||a.order-b.order)
    }
    throw Error('missing dataset')
  }finally{zip.close()}
}
async function download(url,max,range){
  const res=await fetch(url,{headers:range?{Range:range}:{},redirect:'error',signal:AbortSignal.timeout(65000)})
  if(!res.ok||Number(res.headers.get('content-length'))>max)throw Error('feed')
  const parts=[]
  let size=0
  for await(const chunk of res.body){
    size+=chunk.length
    if(size>max)throw Error('size')
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}
export async function getSanDiego(){
  const [header,suffix]=await Promise.all(['bytes=0-2047','bytes=-2100000'].map(r=>download(sdURL,24000000,r)))
  return cityRows(header.toString(),suffix.toString(),new Date().toISOString().slice(0,10))
}
export const getTijuana=async()=>denueRows(await download(tjURL,30000000))
