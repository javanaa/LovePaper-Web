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
