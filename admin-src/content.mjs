export const ideaDefaults={language:'EN + ES',stage:'Idea',platform:'Instagram, Facebook, TikTok, YouTube Shorts'}

export function ideaFromSuggestion({titleEN,titleES,brief},platform){
  return {...ideaDefaults,name:titleEN+'|'+titleES,brief,platform}
}

// The planner also contains notes, assignments and dates. Send only public input.
export function draftRequest(row){
  const language=row.language||'EN + ES'
  const [en,es]=(row.name||'').split('|')
  const title=language==='EN + ES'&&en&&es?en+' / '+es:language==='ES'?es||en:en||es||''
  return {mode:'draft',title,platform:row.platform||'',brief:row.brief||'',language}
}

export const draftKeys=language=>(language==='EN + ES'?['EN','ES']:[language])
  .flatMap(lang=>['script'+lang,'caption'+lang])

export function hasContent(row){
  return draftKeys('EN + ES').some(key=>row[key]?.trim())
}

// Only replace the requested language(s). Preserve the rest of the record,
// and keep a snapshot of these fields for undo until the next edit.
export function draftChanges(row,language,result){
  const next={},previous={}
  for(const key of draftKeys(language)){
    if(typeof result[key]!=='string'||!result[key].trim())throw Error('Incomplete content')
    next[key]=result[key]
    previous[key]=row[key]||''
  }
  return {next,previous}
}
