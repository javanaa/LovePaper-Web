import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectFile} from '../src/file.js'
import {inspect} from '../src/review.js'
import {json,jsonl} from './synthetic.js'

test('synthetic bytes: split emoji, BOM, CRLF, blank lines, JSON fallback',async()=>{
  for (const value of [json,JSON.stringify(JSON.parse(json),null,2),jsonl,'\uFEFF'+jsonl+'\n\n']) {
    const file=new Blob([value])
    let last=0
    const result=await inspectFile(file,(n,size)=>{
      assert.equal(size,file.size)
      assert.equal(n,++last)
    },1)
    assert.deepEqual(result,inspect(value))
    assert.equal(last,file.size)
  }
})
test('stream errors are redacted and preserve physical lines',async()=>{
  await assert.rejects(inspectFile(new Blob([jsonl+'\n\nSECRET']),undefined,7),{message:'INVALID_JSON@6'})
  await assert.rejects(inspectFile(new Blob([new Uint8Array([255])])),/INVALID_UTF8/)
  await assert.rejects(inspectFile(new Blob([])),/INVALID_JSON/)
  await assert.rejects(inspectFile(new Blob([json]),undefined,0),/INVALID_CHUNK/)
})

test('incremental Moect JSON streaming: escaped strings, trailing count mismatch, truncation, and non-Moect fallback',async()=>{
  const obj=JSON.parse(json)
  obj.messages[0].text='包含\\"引号\\"与{}花括号🎉'
  obj.messages[0].extra={nested:{a:[1,2],ok:true}}
  const compact=JSON.stringify(obj)
  for(const chunkSize of [1,7,128]){
    assert.deepEqual(await inspectFile(new Blob([compact]),undefined,chunkSize),inspect(compact))
  }

  const badCount=JSON.stringify({...obj,count:obj.count+2})
  const mismatch=await inspectFile(new Blob([badCount]),undefined,11)
  assert.deepEqual(mismatch.batch.issues.map(x=>x.code),['COUNT_MISMATCH'])

  const truncated=compact.slice(0,compact.indexOf('"count"')-4)
  await assert.rejects(inspectFile(new Blob([truncated]),undefined,13),/INVALID_JSON@1/)

  const telegram=JSON.stringify({id:9,type:'personal_chat',messages:[{type:'message',from_id:'u1',text:'你好',date_unixtime:'1767225600'}]})
  const res=await inspectFile(new Blob([telegram]),undefined,5)
  assert.equal(res.format,'telegram-json')
  assert.equal(res.batch.messages[0].text,'你好')
})
