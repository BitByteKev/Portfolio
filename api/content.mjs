import {aiEndpoint} from '../server/ai.mjs'
import {contentRequest,writeContent} from '../server/content.mjs'

export default aiEndpoint({
  request:contentRequest,scope:'content',perMinute:10,perDay:120,generate:writeContent
})
