import {fingerprint} from './security.mjs'

// Quote-form bot checks. The contact page asks /api/quote?token for a signed timestamp when it
// loads and sends it back with the form, which proves the page was opened in a browser and shows
// how long the visitor took to fill it in.
export const MIN_FILL_MS=3000
export const MAX_TOKEN_AGE_MS=24*3600*1000

const sign=time=>fingerprint('quote-token:'+time).slice(0,32)
export const issueToken=(now=Date.now())=>now+'.'+sign(now)

// '' = looks human. 'token' = missing, forged or expired: ask the visitor to refresh.
// Anything else = a bot: answer as if it worked so it doesn't retry, but store and send nothing.
export function spamReason({token,name,message},now=Date.now()){
  const [time,signature]=String(token||'').split('.')
  if(!/^\d{13}$/.test(time||'') || signature!==sign(Number(time)))return 'token'
  const age=now-Number(time)
  if(age>MAX_TOKEN_AGE_MS || age<0)return 'token'
  if(age<MIN_FILL_MS)return 'too_fast'
  if(/https?:\/\/|www\.|\[url|<a\s/i.test(name))return 'link_in_name'
  // Prospects often paste their own site and a competitor or two, so only a pile of links counts.
  if((message.match(/https?:\/\/|www\./gi)||[]).length>3)return 'links_in_message'
  if(/\[url=|<a\s+href/i.test(message))return 'link_markup'
  return ''
}
