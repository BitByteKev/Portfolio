// Match one reported mailbox, never a domain. Dots and +tags are aliases
// on personal Gmail accounts but can identify different users elsewhere.
export function quoteSender(email){
  const address=email.trim().toLowerCase()
  const [local,domain]=address.split('@')
  if(domain!=='gmail.com'&&domain!=='googlemail.com')return address
  const mailbox=local.split('+')[0].replaceAll('.','')
  return mailbox?mailbox+'@gmail.com':address
}
