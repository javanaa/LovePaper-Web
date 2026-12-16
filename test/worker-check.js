import {importLocal} from '../src/client.js'
import {jsonl} from './synthetic.js'

export async function verify() {
  const [header,...rows]=jsonl.split('\r\n')
  const file=new File([header+'\n',(rows.join('\n')+'\n').repeat(333333),rows[0]],'synthetic.jsonl')
  let previous=0, events=0
  const start=performance.now()
  const job=importLocal(file,(read,size)=>{
    if (size!==file.size || read<=previous) throw Error('progress')
    previous=read
    events++
  })
  const result=await job.result
  if (events<2 || previous!==file.size || result.needsReview || result.summary.total!==1000000 ||
      result.summary.authors['id:A']!==333333 || result.summary.authors['id:B']!==666667 ||
      'batch' in result) throw Error('summary')
  const elapsed=Math.round(performance.now()-start)
  const stop=importLocal(file,()=>stop.cancel())
  await stop.result.then(()=>{throw Error('cancel')},e=>{if(e.name!=='AbortError') throw e})
  await importLocal(new Blob([jsonl+'\nSECRET'])).result.then(()=>{throw Error('invalid')},
    e=>{if(e.message!=='INVALID_JSON@5') throw e})
  return 'Worker 1000000 rows, '+elapsed+' ms, '+events+' progress events, cancel and malformed input passed'
}
