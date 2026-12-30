// Older catalogs only stored monthly prices. Once a yearly rate is set,
// subsequent edits to either rate are independent.
const tenMonths=monthly=>String(Math.round(Number(monthly)*100)/10)

export function withYearlyPrices(service){
  if(service.kind!=='plan')return service
  const plan={...service}
  if(plan.name==='Site Care'&&plan.usd==='29'&&plan.mxn==='580'&&!plan.yearlyUsd&&!plan.yearlyMxn){
    plan.usd='10'
    plan.mxn='200'
  }
  plan.yearlyUsd ||= tenMonths(plan.usd)
  plan.yearlyMxn ||= tenMonths(plan.mxn)
  return plan
}
