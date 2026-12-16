import {collector} from './import.js'
import {inspect,review} from './review.js'

export async function inspectFile(file, progress=()=>{}, chunkSize=256*1024) {
  if (!Number.isSafeInteger(chunkSize) || chunkSize<1) throw new Error('INVALID_CHUNK')
  const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer())
  if(prefix.join(',')==='80,75,3,4') {
    const {unpack}=await import('./archive.js')
    file=await unpack(file)
  }
  const decoder = new TextDecoder('utf-8',{fatal:true})
  let pending='', batch, line=0, whole=false
  function consume(value) {
    line++
    if (!value.trim()) return
    let row
    try { row=JSON.parse(value) }
    catch {
      if (!batch) { whole=true; return }
      throw new Error('INVALID_JSON@'+line)
    }
    if (batch) batch.add(row)
    else if (row?.metadata && !('messages' in row)) batch=collector(row.metadata)
    else whole=true
  }
  for (let start=0; start<file.size; start+=chunkSize) {
    const end=Math.min(file.size,start+chunkSize)
    const bytes=await file.slice(start,end).arrayBuffer()
    try { pending+=decoder.decode(bytes,{stream:end<file.size}) }
    catch { throw new Error('INVALID_UTF8') }
    if (!whole) {
      let pos=0, next
      while ((next=pending.indexOf('\n',pos))!==-1) {
        consume(pending.slice(pos,next))
        if (whole) break
        pos=next+1
      }
      pending=pending.slice(pos)
    }
    progress(end,file.size)
  }
  if (!whole && pending.trim()) consume(pending)
  if (!batch && pending.trimStart().startsWith('时间,')) {
    const {csv}=await import('./csv.js')
    return csv(pending.trimStart())
  }
  return batch ? review(batch.finish(),'moect-jsonl') : inspect(pending)
}
