import {inspectFile} from './file.js'
import {explore} from './memories.js'
let ready
self.onmessage=async({data:{file,id,query}})=>{
  try {
    ready??=inspectFile(file).then(({batch})=>batch.messages.sort((a,b)=>a.at-b.at||a.index-b.index))
    self.postMessage({id,result:explore(await ready,query)})
  } catch { self.postMessage({id,failed:true}) }
}
