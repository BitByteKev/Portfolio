import {aiEndpoint} from '../server/ai.mjs'
import {draftRequest,homepageContext,writeDraft} from '../server/draft.mjs'

export default aiEndpoint({
  request:draftRequest,scope:'drafts',perMinute:25,perDay:500,
  async generate(data,signal,database){
    const homepage=await homepageContext(database,data,signal)
    return writeDraft(data,homepage,signal)
  }
})
