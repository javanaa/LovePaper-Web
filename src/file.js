import {collector} from './import.js'
import {inspect,review} from './review.js'
import {looksLikeCsvHeader} from './csv.js'

const isWs=ch=>ch===' '||ch==='\t'||ch==='\r'||ch==='\n'

// Incrementally streams Moect object JSON (`{"metadata":...,"messages":[...],"count":...}`)
// so multi-hundred-MB single JSON exports do not need a full-file string or JSON.parse buffer.
function createMoectJsonStreamer(){
  let state='init' // init | rootKey | colon | val | afterVal | inMessages | msgObj | afterMsg | done | fallback
  let rawPrefix='', buf='', key='', str=false, esc=false, depth=0
  let metadata=null, declared=undefined, batch=null, sawMessages=false

  function failOrFallback(streaming){
    if(streaming) throw new Error('INVALID_JSON@1')
    state='fallback'
    return false
  }

  function finishKey(){
    try{ key=JSON.parse(buf) }catch{ return failOrFallback(Boolean(batch)) }
    buf=''; state='colon'
    return true
  }

  function finishTopValue(){
    let val
    try{ val=JSON.parse(buf) }catch{ return failOrFallback(Boolean(batch)) }
    buf=''
    if(key==='metadata'){
      if(!val || typeof val!=='object' || Array.isArray(val) || val.application!=='Moect' || typeof val.session!=='string' || !val.session.trim()){
        return failOrFallback(Boolean(batch))
      }
      metadata=val
    }else if(key==='count'){
      declared=val
    }
    state='afterVal'
    return true
  }

  function push(chunk){
    if(state==='fallback') return false
    if(!batch) rawPrefix+=chunk
    let i=0
    if(state==='init' && !rawPrefix.length) return true
    while(i<chunk.length){
      const ch=chunk[i]
      if(state==='init'){
        if(ch==='\uFEFF'||isWs(ch)){i++;continue}
        if(ch!=='{'){state='fallback';return false}
        state='rootKey';i++;continue
      }
      if(state==='rootKey'){
        if(buf){
          buf+=ch;i++
          if(esc){esc=false;continue}
          if(ch==='\\'){esc=true;continue}
          if(ch==='"') if(!finishKey()) return false
          continue
        }
        if(isWs(ch)){i++;continue}
        if(ch==='}'){state='done';i++;continue}
        if(ch!=='"'){return failOrFallback(Boolean(batch))}
        buf='"';esc=false;i++;continue
      }
      if(state==='colon'){
        if(isWs(ch)){i++;continue}
        if(ch!==':'){return failOrFallback(Boolean(batch))}
        state='val';buf='';str=false;esc=false;depth=0;i++;continue
      }
      if(state==='val'){
        if(!buf){
          if(isWs(ch)){i++;continue}
          if(key==='messages' && ch==='[' && !sawMessages){
            if(!metadata) return failOrFallback(false)
            sawMessages=true
            batch=collector(metadata,declared)
            rawPrefix=''
            state='inMessages';i++;continue
          }
          if(ch==='{'||ch==='['){depth=1;buf=ch;str=false;esc=false;i++;continue}
          if(ch==='"'){buf='"';str=true;esc=false;i++;continue}
          buf=ch;i++;continue
        }
        if(str){
          buf+=ch;i++
          if(esc){esc=false;continue}
          if(ch==='\\'){esc=true;continue}
          if(ch==='"'){
            str=false
            if(depth===0 && !finishTopValue()) return false
          }
          continue
        }
        if(depth>0){
          buf+=ch;i++
          if(ch==='"'){str=true;esc=false;continue}
          if(ch==='{'||ch==='[') depth++
          else if(ch==='}'||ch===']'){
            depth--
            if(depth===0 && !finishTopValue()) return false
          }
          continue
        }
        if(ch===','||ch==='}'||isWs(ch)){
          if(!finishTopValue()) return false
          continue // re-process ch in afterVal
        }
        buf+=ch;i++
        continue
      }
      if(state==='afterVal'){
        if(isWs(ch)){i++;continue}
        if(ch===','){state='rootKey';i++;continue}
        if(ch==='}'){state='done';i++;continue}
        return failOrFallback(Boolean(batch))
      }
      if(state==='inMessages'){
        if(isWs(ch)){i++;continue}
        if(ch===']'){state='afterVal';i++;continue}
        if(ch==='{'){buf='{';depth=1;str=false;esc=false;state='msgObj';i++;continue}
        return failOrFallback(true)
      }
      if(state==='msgObj'){
        buf+=ch;i++
        if(str){
          if(esc){esc=false;continue}
          if(ch==='\\'){esc=true;continue}
          if(ch==='"') str=false
          continue
        }
        if(ch==='"'){str=true;esc=false;continue}
        if(ch==='{') depth++
        else if(ch==='}'){
          depth--
          if(depth===0){
            let row
            try{ row=JSON.parse(buf) }catch{ throw new Error('INVALID_JSON@1') }
            buf=''
            batch.add(row)
            state='afterMsg'
          }
        }
        continue
      }
      if(state==='afterMsg'){
        if(isWs(ch)){i++;continue}
        if(ch===','){state='inMessages';i++;continue}
        if(ch===']'){state='afterVal';i++;continue}
        return failOrFallback(true)
      }
      if(state==='done'){
        if(isWs(ch)){i++;continue}
        return failOrFallback(Boolean(batch))
      }
    }
    return true
  }

  function finish(){
    if(state!=='done' || !batch) throw new Error('INVALID_JSON@1')
    return review(batch.finish(declared),'moect-json')
  }

  return {
    push,
    hasStarted:()=>Boolean(batch),
    isDone:()=>state==='done',
    takePrefix:()=>{const s=rawPrefix;rawPrefix='';return s},
    finish
  }
}

export async function inspectFile(file, progress=()=>{}, chunkSize=256*1024) {
  if (!Number.isSafeInteger(chunkSize) || chunkSize<1) throw new Error('INVALID_CHUNK')
  const prefix=new Uint8Array(await file.slice(0,4).arrayBuffer())
  if(prefix.join(',')==='80,75,3,4') {
    const {unpack}=await import('./archive.js')
    file=await unpack(file)
  }
  const decoder = new TextDecoder('utf-8',{fatal:true})
  let pending='', batch, line=0, whole=false, jsonStream=null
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
    let textChunk
    try { textChunk=decoder.decode(bytes,{stream:end<file.size}) }
    catch { throw new Error('INVALID_UTF8') }

    if (jsonStream) {
      if (!jsonStream.push(textChunk)) {
        pending=jsonStream.takePrefix()
        jsonStream=null
        whole=true
      }
    } else if (!whole) {
      pending+=textChunk
      let pos=0, next
      while ((next=pending.indexOf('\n',pos))!==-1) {
        consume(pending.slice(pos,next))
        if (whole) break
        pos=next+1
      }
      pending=pending.slice(pos)
      if (!batch && (whole || pending.includes('"messages"')) && pending.trimStart().startsWith('{')) {
        jsonStream=createMoectJsonStreamer()
        const carry=pending
        pending=''
        whole=false
        if (!jsonStream.push(carry)) {
          pending=jsonStream.takePrefix()
          jsonStream=null
          whole=true
        }
      }
    } else {
      pending+=textChunk
    }
    progress(end,file.size)
  }
  if (jsonStream) {
    if (!jsonStream.hasStarted()) {
      pending=jsonStream.takePrefix()
      jsonStream=null
      whole=true
    } else {
      return jsonStream.finish()
    }
  }
  if (!whole && pending.trim()) consume(pending)
  if (!batch && looksLikeCsvHeader(pending)) {
    const {csv}=await import('./csv.js')
    return csv(pending.trimStart())
  }
  return batch ? review(batch.finish(),'moect-jsonl') : inspect(pending)
}
