import {build} from 'esbuild'
import {publicPages} from '../shared/visitors.mjs'
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

rmSync('dist',{recursive:true,force:true})
mkdirSync('dist/panel',{recursive:true})
// Only the existing website and the compiled login shell are public.
for(const entry of readdirSync('.', {withFileTypes:true})){
  const name=entry.name
  if((entry.isFile() && /\.(?:html|ico|png|pdf|txt|xml)$/i.test(name)) ||
     (entry.isDirectory() && ['assets','cinematic','js','html','.well-known','KC-Digital-Brand-Kit'].includes(name))){
    cpSync(name,'dist/'+name,{recursive:true,filter:path=>!path.endsWith('.DS_Store')})
  }
}
// Add presence only to the public portfolio pages, never privacy or admin.
const visitTag=createHash('sha256').update(readFileSync('dist/assets/visitors.js')).digest('hex').slice(0,12)
for(const page of Object.keys(publicPages)){
  const file='dist/'+page
  const script='<script defer src="/assets/visitors.js?v='+visitTag+'" data-page="'+page+'" referrerpolicy="origin"></script>'
  writeFileSync(file,readFileSync(file,'utf8').replace('</head>',script+'\n</head>'))
}
cpSync('admin-src/media','dist/panel',{recursive:true})
await import('./bay.mjs')
await import('./visitor-map.mjs')
await build({
 entryPoints:['admin-src/index.tsx'],bundle:true,minify:true,jsx:'automatic',format:'esm',
 outfile:'dist/panel/app.js',target:'es2022',define:{'process.env.NODE_ENV':'"production"'},
 external:['/panel/*'],legalComments:'eof'
})
const tag=createHash('sha256').update(readFileSync('dist/panel/theme.js')).update(readFileSync('dist/panel/app.js')).update(readFileSync('dist/panel/app.css')).digest('hex').slice(0,12)
const html=`<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>KC Digital | Agency dashboard</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer"><link rel="icon" href="/panel/favicon.svg"><script src="/panel/theme.js?v=${tag}"></script>
<link href="/panel/app.css?v=${tag}" rel="stylesheet">
<script type="module" src="/panel/app.js?v=${tag}"></script></head><body><div id="root"><noscript>Enable JavaScript to open the dashboard.</noscript></div></body></html>`
writeFileSync('dist/panel/index.html',html)
