import {mediaIndex} from './audio.js'
import {timeline} from './habits.js'
import {distribute} from './distribution.js'
import {inspectFile} from './file.js'

self.onmessage=async ({data:file})=>{
  try {
    let lastAt=0,lastPct=-1
    const {summary,checks,needsReview,format,batch}=await inspectFile(file,(read,size)=>{
      const now=performance.now()
      const pct=size>0?Math.floor(read/size*100):0
      if(read===size || pct>lastPct || now-lastAt>=60){
        lastAt=now;lastPct=pct
        self.postMessage({type:'progress',read,size})
      }
    })
    const events=timeline(batch.messages)
    self.postMessage({type:'done',events,summary,checks,needsReview,format,
      media:mediaIndex(batch.messages),days:distribute(batch.messages),source:batch.source,issues:[...new Set(batch.issues.map(i=>i.code))]},Object.values(events).map(column=>column.buffer))
  } catch(error) {
    const code=/^(INVALID_JSON@\d+|INVALID_UTF8|UNSUPPORTED_SCHEMA|INVALID_HEADER|INVALID_CSV|EMPTY_CSV|MULTIPLE_SESSIONS|ZIP_LIMIT|INVALID_ZIP|MULTIPLE_FILES|NO_CHAT_FILE)$/.test(error.message)
      ? error.message : 'IMPORT_FAILED'
    self.postMessage({type:'error',code})
  }
}
