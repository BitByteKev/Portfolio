const cents=v=>Math.round(Number(v||0)*100)
export function calculate(services,form,paid,goal){
  const sum=kind=>services.filter(s=>s.kind===kind).reduce((n,s)=>n+cents(s.usd)*Math.floor(Number(form[s.id]||0)),0)
  const recurring=sum('plan'), projects=sum('project')
  const gross=form.mode==='actual'?cents(paid):recurring+projects+cents(form.other)
  const costs=cents(form.tools)+cents(form.labor)+cents(form.marketing)+cents(form.overhead)
  const profit=gross-costs, reserve=Math.max(0,Math.round(profit*Number(form.reserve||0)/100))
  const income=profit-reserve
  return {recurring:recurring/100,projects:projects/100,gross:gross/100,costs:costs/100,profit:profit/100,
    reserve:reserve/100,income:income/100,annual:income*12/100,margin:gross?profit/gross*100:null,
    remaining:Math.max(0,cents(goal)-gross)/100}
}
