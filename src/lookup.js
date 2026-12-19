import {inspectFile} from './file.js'
import {explore} from './memories.js'
let ready
self.onmessage=async({data:{file,id,query}})=>{
  let initializing=false
  try {
    if(!ready){
      if(!file) throw new Error('NO_FILE')
      initializing=true
      ready=inspectFile(file).then(({batch})=>batch.messages.sort((a,b)=>a.at-b.at||a.index-b.index))
    }
    const messages=await ready
    initializing=false
    self.postMessage({id,result:explore(messages,query)})
  } catch(err) {
    if(initializing){
      ready=undefined
      self.postMessage({id,failed:true,initFailed:true,error:err?.message||''})
    } else {
      self.postMessage({id,failed:true,error:err?.message||''})
    }
  }
}
