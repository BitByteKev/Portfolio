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
export function assess(html,url){
  if(!/<(?:body|html)\b/i.test(html)||/captcha-delivery|cf-chl-|<title[^>]*>\s*(just a moment|attention required|access denied|robot check|403 forbidden|verify you are human|checking your browser)/i.test(html))
    return {outcome:'unknown',signals:['restricted']}
  const missing=new Set(['mobile','title','description','contact'])
  let legacy=false,title=false,hidden=0,visible=''
  const parser=new Parser({
    onopentag(tag,a){
      if(['script','style','noscript','template'].includes(tag))hidden++
      if(tag==='title')title=true
      if(tag==='meta'){
        if(a.name?.toLowerCase()==='viewport'&&/(?:width\s*=\s*device-width|initial-scale\s*=\s*1(?:\.0*)?(?:\s*[,;]|\s*$))/i.test(a.content))missing.delete('mobile')
        if(a.name?.toLowerCase()==='description'&&a.content?.trim())missing.delete('description')
      }
      if(['frameset','marquee','font','center'].includes(tag))legacy=true
      if(tag==='form'||(tag==='a'&&/^(mailto:|tel:|sms:)|contact|cotiza|quote|estimate|wa\.me|whatsapp|reserv|citas?|book|schedule|call-us/i.test(a.href||'')))missing.delete('contact')
    },
    onclosetag(tag){
      if(tag==='title')title=false
      if(['script','style','noscript','template'].includes(tag))hidden--
    },
    ontext(s){
      if(title&&s.trim())missing.delete('title')
      if(!hidden&&visible.length<80000)visible+=' '+s.trim().slice(0,80000)
    }
  })
  parser.end(html)
  if(/domain (is )?for sale|this (domain|website) (is )?parked|buy this domain|coming soon|under construction|próximamente|sitio en construcción/i.test(visible.slice(0,320)))
    return {outcome:'unknown',signals:['placeholder']}
  if(visible.trim().length<60)return {outcome:'unknown',signals:['limited']}
  if(/[\w.-]+@[\w.-]+\.\w+|(?:\d[\s.()-]*){10}|contact us|contáctanos/i.test(visible))missing.delete('contact')
  const signals=[...missing]
  if(legacy)signals.push('legacy')
  if(new URL(url).protocol==='http:')signals.push('http')
  const score=signals.reduce((n,k)=>n+({mobile:45,legacy:25,contact:20,http:20,title:15,description:5})[k],0)
  return {signals,score:Math.min(score,100),outcome:score>=40?'redesign':signals.length?'minor':'clear'}
}
export async function inspectWebsite(raw){
  const signal=AbortSignal.timeout(10500)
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
