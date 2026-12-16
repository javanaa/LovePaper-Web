export function importLocal(file,onProgress=()=>{}) {
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  let cancel
  const result=new Promise((resolve,reject)=>{
    cancel=()=>reject(new DOMException('Cancelled','AbortError'))
    worker.onerror=()=>reject(new Error('WORKER_FAILED'))
    worker.onmessageerror=()=>reject(new Error('MESSAGE_FAILED'))
    worker.onmessage=({data})=>{
      if (data.type==='progress') {
        try { onProgress(data.read,data.size) }
        catch(error) { reject(error) }
      } else if (data.type==='done') resolve(data)
      else reject(new Error(data.code))
    }
    worker.postMessage(file)
  }).finally(()=>worker.terminate())
  return {result,cancel}
}
