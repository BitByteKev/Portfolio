import http from 'node:http'
import https from 'node:https'
import {lookup} from 'node:dns/promises'
import {isIP} from 'node:net'
import ipaddr from 'ipaddr.js'
import robotsParser from 'robots-parser'
import {Parser} from 'htmlparser2'

const agent='KCDigital/1.0 (+https://kcdigital.pro/contact.html)'
export function domainURL(value){
  try{
    const url=new URL(value)
    if(!['https:','http:'].includes(url.protocol)||url.port||url.username||url.password||
      !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname)||isIP(url.hostname)||/^www\.[^.]+$/.test(url.hostname)||
      /\.(?:local|internal|localhost|arpa|test|invalid)$/.test(url.hostname))return null
    return url
  }catch{return null}
}
export const publicIPv4=ip=>isIP(ip)===4&&ipaddr.parse(ip).range()==='unicast'&&!ip.startsWith('168.63.129.16')
export const social=hostname=>/(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|linkedin\.com|x\.com|tiktok\.com|linktr\.ee|wa\.me|whatsapp\.com|youtube\.com|google\.com|goo\.gl|yelp\.com|twitter\.com)$/.test(hostname)
const problem=reason=>{throw new Error(reason)}
// Pin each hop to a validated public address. No cookies, client headers or script execution.
async function page(url,signal,limit){
  const addresses=await lookup(url.hostname,{all:true,family:4})
  signal.throwIfAborted()
  if(!addresses.length||addresses.some(a=>!publicIPv4(a.address)))problem('unavailable')
  const choice=addresses[0]
  return new Promise((resolve,reject)=>{
    const req=(url.protocol==='https:'?https:http).get(url,{
      agent:false,signal,family:4,headers:{'User-Agent':agent,Accept:'text/html, text/plain, application/xhtml+xml','Accept-Encoding':'identity'},
      lookup(_h,options,callback){options.all?callback(null,[choice]):callback(null,choice.address,4)}
    },res=>{
      const status=res.statusCode
      if([301,302,303,307,308].includes(status)&&res.headers.location){
        resolve({redirect:res.headers.location,status});res.destroy();return
      }
      if(status!==200){resolve({status});res.destroy();return}
      if(!/^(text\/(html|plain)|application\/xhtml\+xml)\b/i.test(res.headers['content-type']||'')||
         (res.headers['content-encoding']&&res.headers['content-encoding']!=='identity')){
        reject(Error('unavailable'));res.destroy();return
      }
      let bytes=0
      const chunks=[]
      res.on('data',chunk=>{
        bytes+=chunk.length
        if(bytes>limit){reject(Error('tooLarge'));res.destroy();return}
        chunks.push(chunk)
      })
      res.on('end',()=>resolve({status,html:Buffer.concat(chunks).toString()}))
      res.on('error',reject)
    })
    req.on('error',reject)
  })
}
async function allowed(url,signal){
  let target=new URL('/robots.txt',url)
  for(let n=0;n<4;n++){
    const r=await page(target,signal,256000)
    if(r.redirect){
      target=domainURL(new URL(r.redirect,target).href)
      if(!target)break
      continue
    }
    if([404,410].includes(r.status))return true
    if(r.status!==200||/<html\b/i.test(r.html))return false
    return robotsParser(new URL('/robots.txt',url).href,r.html).isAllowed(url.href,'KCDigital')!==false
  }
  return false
}
export const auditVersion=3
export const auditTTL=45*86400000
const penalties={flash:65,frames:65,desktop:60,mobile:45,fixed:35,tables:30,legacy:25,
  stale:15,http:20,contact:15,title:10,description:5}
const hiddenTags=new Set(['script','style','noscript','template'])
const wide=value=>/^(?:[89]\d{2}|[1-9]\d{3,})(?:px)?$/i.test(value?.trim()||'')
function fixedLayout(tag,a){
  const wrapper=tag==='body'||tag==='main'||tag==='table'||
    (tag==='div'&&/\b(?:wrapper|container|page|site|layout)\b/i.test([a.id,a.class].join(' ')))
  if(!wrapper||/\bmax-width\s*:/i.test(a.style||''))return false
  return wide(a.width)||wide(a.style?.match(/(?:^|;)\s*(?:min-)?width\s*:\s*(\d+px)\s*(?:!important\s*)?(?:;|$)/i)?.[1])
}
function copyrightYear(text){
  let latest=0
  // Use the last year of a range. Ignore arbitrary dates in posts and titles.
  for(const marker of text.matchAll(/(?:©|\bcopyright\b|\(c\)|derechos reservados)[^0-9]{0,45}((?:19|20)\d{2})\b(?:\s*[-–—/]\s*((?:19|20)?\d{2})\b)?/gi)){
    const year=marker[2]||marker[1]
    latest=Math.max(latest,year.length===2?2000+Number(year):Number(year))
  }
  return latest
}
export function assess(html,url){
  if(!/<(?:body|html)\b/i.test(html)||/captcha-delivery|cf-chl-|<title[^>]*>\s*(just a moment|attention required|access denied|robot check|403 forbidden|verify you are human|checking your browser|domain for sale|404\b|page not found)/i.test(html))
    return {outcome:'unknown',signals:['restricted']}
  const missing=new Set(['title','description','contact'])
  let mobile=false,desktop=false,legacy=false,fixed=false,flash=false,frames=false
  let depth=0,layoutTables=0,nested=false,title=false,hidden=0,visible=''
  let heading=false,headings='',pageTitle='',description=''
  const parser=new Parser({
    onopentag(tag,a){
      if(hiddenTags.has(tag))hidden++
      if(hidden)return
      if(tag==='title')title=true
      if(tag==='h1'||tag==='h2')heading=true
      if(tag==='meta'){
        const content=a.content||''
        if(a.name?.trim().toLowerCase()==='viewport'){
          const width=content.match(/\bwidth\s*=\s*([\w.-]+)/i)?.[1]
          if(wide(width))desktop=true
          if(width?width.toLowerCase()==='device-width':/initial-scale\s*=\s*1(?:\.0*)?(?:\s*[,;]|\s*$)/i.test(content))mobile=true
        }
        if(a.name?.toLowerCase()==='description'&&content.trim())missing.delete('description')
        if(content.trim()&&/^(?:description|og:description)$/i.test(a.name||a.property||'')&&!description)description=content.slice(0,320)
      }
      if(tag==='frameset')frames=true
      if(['marquee','font','center','blink'].includes(tag))legacy=true
      if((tag==='object'||tag==='embed')&&/shockwave-flash|\.swf(?:[?#\s]|$)/i.test([a.type,a.data,a.src].join(' ')))flash=true
      if(fixedLayout(tag,a))fixed=true
      if(tag==='table'){
        if(++depth>1)nested=true
        if(a.cellpadding!=null||a.cellspacing!=null||a.bgcolor||a.align||a.role==='presentation')layoutTables++
      }
      if(tag==='form'||(tag==='a'&&/^(mailto:|tel:|sms:)|contact|cotiza|quote|estimate|wa\.me|whatsapp|reserv|citas?|book|schedule|call-us/i.test(a.href||'')))missing.delete('contact')
    },
    onclosetag(tag){
      if(hiddenTags.has(tag)){hidden--;return}
      if(hidden)return
      if(tag==='title')title=false
      if(tag==='h1'||tag==='h2')heading=false
      if(tag==='table')depth--
    },
    ontext(s){
      if(hidden)return
      if(title){if(s.trim())missing.delete('title');pageTitle=(pageTitle+s).slice(0,120);return}
      if(heading&&headings.length<220)headings+=(' '+s.trim()).slice(0,220-headings.length)
      if(visible.length<80000&&s.trim())visible+=' '+s.trim().slice(0,80000-visible.length)
    }
  })
  parser.end(html)
  const text=visible.trim().replace(/\s+/g,' ')
  if(/domain (is )?for sale|this (domain|website) (is )?parked|buy this domain|coming soon|under construction|próximamente|sitio en construcción|default (web )?page|future home of|sitio (web )?en mantenimiento|website (is )?currently unavailable/i.test(text.slice(0,320)))
    return {outcome:'unknown',signals:['placeholder']}
  if(text.length<60)return {outcome:'unknown',signals:['limited']}
  if(/[\w.-]+@[\w.-]+\.\w+|(?:\d[\s.()-]*){10}|contact us|contáctanos/i.test(text))missing.delete('contact')

  const year=copyrightYear(text)
  const stale=year>=1990&&year<=new Date().getUTCFullYear()-4
  const http=new URL(url).protocol==='http:'
  const tables=nested&&layoutTables>=2
  const design=[flash&&'flash',frames&&'frames',desktop?'desktop':!mobile&&'mobile',
    fixed&&'fixed',tables&&'tables',legacy&&'legacy'].filter(Boolean)
  // Missing metadata, HTTP or a copyright year cannot qualify a site on their own.
  // Keep a single mobile warning distinct from corroborated redesign opportunities.
  const strong=flash||frames||desktop||design.length>=2||(design.length>0&&(stale||http))
  const strength=strong?'strong':!mobile?'possible':''
  const signals=[...design,...(stale?['stale']:[]),...(http?['http']:[]),...missing]
  const score=Math.min(100,signals.reduce((sum,key)=>sum+penalties[key],0))
  const brand=[pageTitle,description,headings].map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean).join(' · ')
  return {signals,score,brand,...(stale?{copyrightYear:year}:{}),...(strength?{strength}:{}),
    outcome:strength?'redesign':signals.length?'minor':'clear'}
}
export async function inspectWebsite(raw,signal=AbortSignal.timeout(10500)){
  try{
    let target=domainURL(raw)
    for(let hop=0;hop<5;hop++){
      if(!target)problem('unavailable')
      if(social(target.hostname))problem('profile')
      if(!await allowed(target,signal))problem('robots')
      const r=await page(target,signal,1800000)
      if(r.redirect){
        target=domainURL(new URL(r.redirect,target).href)
        continue
      }
      if(r.status!==200)problem([404,410].includes(r.status)?'broken':'restricted')
      return assess(r.html,target.href)
    }
    problem('unavailable')
  }catch(e){
    const reason=['robots','profile','tooLarge','broken','restricted'].includes(e.message)?e.message:'unavailable'
    return {outcome:'unknown',signals:[reason]}
  }
}
