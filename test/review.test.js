import test from 'node:test'
import assert from 'node:assert/strict'
import {inspect,discover} from '../src/review.js'
import {json,jsonl} from './synthetic.js'

test('content detection, independent totals and stable source indices',()=>{
  const a = inspect(JSON.stringify(JSON.parse(json),null,2))
  assert.deepEqual(a.checks,{declared:true,accounted:true,authors:true,kinds:true})
  assert.equal(inspect('\uFEFF'+jsonl).checks.declared,null)
  assert.deepEqual(inspect(jsonl).summary,a.summary)
  assert.deepEqual(inspect(json),a)
  assert.deepEqual(a.batch.messages.map(m=>m.index),[1,2,3])
})
test('invalid row stays in source census and blocks discoveries',()=>{
  const d = JSON.parse(json)
  d.messages[0].create_time = null
  d.count = 6
  const r = inspect(JSON.stringify(d))
  assert.deepEqual(r.rejected,[1])
  assert.deepEqual(r.checks,{accounted:true,declared:false,authors:false,kinds:false})
  assert.throws(()=>discover(r,'早安'),/REVIEW_REQUIRED/)
})
test('synthetic voice, image and unfamiliar kind survive without paths',()=>{
  const d = JSON.parse(json)
  d.messages[1].kind='voice'
  d.messages[1].resources=[{kind:'voice',status:'missing',path:'SECRET'}]
  d.messages[2].kind='future'
  const r = inspect(JSON.stringify(d))
  assert.deepEqual(r.summary.kinds,{image:1,voice:1,future:1})
  assert.deepEqual(r.batch.messages[1].resources,[{kind:'voice',status:'missing'}])
  assert.equal(JSON.stringify(r).includes('SECRET'),false)
})
test('literal evidence only, same day and distinct authors, ordered by time',()=>{
  const d = JSON.parse(json)
  Object.assign(d.messages[0],{kind:'text',text:'晚安晚安',sender_wxid:'A'})
  d.messages[2].text='晚安'
  const r = inspect(JSON.stringify(d))
  const found = discover(r,'晚安')
  assert.deepEqual(found.shared,{date:'2026-01-02',indices:[1,3]})
  assert.deepEqual(found.peak,found.shared)
  assert.deepEqual(found.matchingMessages,{'id:A':1,'id:B':1})
  assert.equal(discover(r,'星').firstIndex,2)
  assert.equal(discover(r,'星').shared,null)
  assert.equal(discover(r,'早安').firstIndex,null)
  assert.throws(()=>discover(r,' '),/EMPTY_TERM/)
})
test('synthetic 100000 rows with known sender distribution',()=>{
  const d = JSON.parse(json)
  d.count=100000
  d.messages=Array.from({length:d.count},(_,i)=>d.messages[i%3])
  const r=inspect(JSON.stringify(d))
  assert.equal(r.needsReview,false)
  assert.equal(r.summary.total,100000)
  assert.deepEqual(r.summary.authors,{'id:A':33333,'id:B':66667})
})
