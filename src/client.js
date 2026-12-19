export function importLocal(file,onProgress=()=>{}) {
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  let cancel,settled=false
  const cleanup=()=>{
    worker.onmessage=null
    worker.onerror=null
    worker.onmessageerror=null
    worker.terminate()
  }
  const result=new Promise((resolve,reject)=>{
    const finish=(fn,val)=>{
      if(settled) return
      settled=true
      cleanup()
      fn(val)
    }
    cancel=()=>finish(reject,new DOMException('Cancelled','AbortError'))
    worker.onerror=()=>finish(reject,new Error('WORKER_FAILED'))
    worker.onmessageerror=()=>finish(reject,new Error('MESSAGE_FAILED'))
    worker.onmessage=({data})=>{
      if(settled || !data) return
      if (data.type==='progress') {
        try { onProgress(data.read,data.size) }
        catch(error) { finish(reject,error) }
      } else if (data.type==='done') finish(resolve,data)
      else finish(reject,new Error(data.code||'IMPORT_FAILED'))
    }
    try { worker.postMessage(file) }
    catch(error) { finish(reject,error) }
  })
  return {result,cancel}
}
