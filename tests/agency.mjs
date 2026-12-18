import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {agencyPlan,categories,collections,metrics} from '../admin-src/plan.ts'

function workspace(){
  const data=Object.fromEntries(collections.map(key=>[key,[]]))
  data.jobs=[{id:'old',name:'Archived quote',amount:'320'}]
  data.projects=[{id:'estimate',name:'AI Estimator · San Diego Hauling & Demo'}]
  data.tasks=[{id:'start9',name:'Collect past hauling quotes and job costs|Reunir presupuestos y costos históricos de acarreo',category:'Estimator|Estimador',group:'launch'}]
  data.ideas=[{id:'idea0',name:'A junk removal estimate from a photo|Un presupuesto de recolección a partir de una foto',stage:'Idea',language:'EN + ES',platform:'Instagram, Facebook, TikTok, YouTube Shorts'}]
  data.goals=Array.from({length:12},(_,i)=>({id:'2027-'+String(i+1).padStart(2,'0'),name:'Agency target',amount:String(250*(i+1))}))
  data.goals[2].name='Build the AI estimator prototype|Crear el prototipo del estimador con IA'
  data.goals[6].name='Test the estimator with another hauling company|Probar el estimador en otra empresa de acarreo'
  data.goals[6].done='yes'
  return data
}

test('the agency plan omits estimator defaults without changing the snapshot for saves and exports',()=>{
  const data=workspace()
  const original=structuredClone(data)
  const plan=agencyPlan(data)
  assert.ok(!('jobs' in plan))
  for(const key of ['projects','tasks','ideas'])assert.deepEqual(plan[key],[])
  assert.doesNotMatch(JSON.stringify(plan),/estimator|estimador|Archived quote/i)
  assert.deepEqual(plan.goals.map(({name,...rest})=>rest),data.goals.map(({name,...rest})=>rest))
  assert.equal(metrics(plan,'2027-03','2027-03-01','2027-03-07').target,750)
  assert.deepEqual(data,original)
})

test('client projects, custom tasks, edited milestones and existing content drafts remain accessible',()=>{
  const data=workspace()
  data.projects.push({...data.projects[0],id:'client'})
  data.projects[0].name='Hauling website'
  data.tasks[0].name='Confirm client budget'
  data.ideas[0].captionES='Borrador del cliente'
  data.goals[2].name='Approve the client campaign'
  const plan=agencyPlan(data)
  assert.deepEqual(plan.projects,data.projects)
  assert.deepEqual(plan.tasks,[{...data.tasks[0],category:'Other|Otra'}])
  assert.equal(data.tasks[0].category,'Estimator|Estimador')
  assert.deepEqual(plan.ideas,data.ideas)
  assert.deepEqual(plan.goals[2],data.goals[2])
})

test('the built admin has no estimator navigation, shortcut or form',()=>{
  assert.ok(!collections.includes('jobs'))
  assert.ok(!categories.includes('Estimator|Estimador'))
  const bundle=readFileSync(new URL('../dist/panel/app.js',import.meta.url),'utf8')
  assert.doesNotMatch(bundle,/Product lab\|Laboratorio|AI Estimator\|Estimador IA|Estimate\|Presupuesto|Prototype workflow|Jobs logged|Low estimate \(\$\)|Job or reference/)
})
