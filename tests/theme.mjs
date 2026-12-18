import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

const source=readFileSync('dist/panel/theme.js','utf8')
const key='kc-admin-theme'
function boot({dark=false,saved,blocked=false}={}){
  const window=new EventTarget()
  const device=Object.assign(new EventTarget(),{matches:dark})
  const dataset={}
  const values=new Map([['kc-lang','es'],[key,saved]])
  const localStorage={
    getItem(k){if(blocked)throw Error('disabled');return values.get(k)},
    setItem(k,v){if(blocked)throw Error('disabled');values.set(k,v)},
    removeItem(k){if(blocked)throw Error('disabled');values.delete(k)}
  }
  runInNewContext(source,{window,document:{documentElement:{dataset}},localStorage,Event,matchMedia:()=>device})
  return {dataset,values,
    choose:detail=>window.dispatchEvent(new CustomEvent('kc-set-theme',{detail})),
    changeDevice(matches){device.matches=matches;device.dispatchEvent(new Event('change'))},
    storageChanged(){window.dispatchEvent(Object.assign(new Event('storage'),{key}))}
  }
}

test('Panel loads the saved theme before the stylesheet and includes both illustrations',()=>{
  const html=readFileSync('dist/panel/index.html','utf8')
  assert.match(html,/<script src="\/panel\/theme\.js\?v=\w+"><\/script>\s*<link href="\/panel\/app\.css/)
  for(const image of ['bay.svg','bay-night.svg'])assert.match(readFileSync('dist/panel/'+image,'utf8'),/^<svg/)
  assert.doesNotMatch(readFileSync('dist/index.html','utf8'),/kc-admin-theme|\/panel\/theme\.js/)
})

test('System preference follows device changes until a manual override and can be restored',()=>{
  const {dataset,values,choose,changeDevice}=boot({dark:true})
  assert.equal(dataset.appearance,'system')
  assert.equal(dataset.theme,'dark')
  changeDevice(false)
  assert.equal(dataset.theme,'light')
  choose('dark')
  assert.equal(values.get(key),'dark')
  changeDevice(true)
  changeDevice(false)
  assert.equal(dataset.theme,'dark')
  choose('system')
  assert.equal(dataset.theme,'light')
  assert.equal(values.has(key),false)
  assert.equal(values.get('kc-lang'),'es')
})

test('Manual theme survives reloads and syncs when another tab changes or clears it',()=>{
  const {dataset,values,storageChanged}=boot({saved:'light',dark:true})
  assert.equal(dataset.theme,'light')
  values.set(key,'dark')
  storageChanged()
  assert.equal(dataset.theme,'dark')
  values.delete(key)
  storageChanged()
  assert.equal(dataset.appearance,'system')
  assert.equal(dataset.theme,'dark')
})

test('Invalid settings fall back to system and the toggle works without persistent storage',()=>{
  assert.equal(boot({saved:'invalid'}).dataset.appearance,'system')
  const {dataset,choose}=boot({blocked:true})
  choose('dark')
  assert.equal(dataset.theme,'dark')
  choose('system')
  assert.equal(dataset.theme,'light')
})
