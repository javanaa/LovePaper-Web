// Only the isolated Moect DemoArchive exports in private/demo. No user data.
import {readdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {inspectFile} from '../src/file.js'
const folder=new URL('../private/demo/',import.meta.url)
const files=readdirSync(folder).filter(f=>/^周末出走计划_feb37d8d\.(jsonl?|csv)$/.test(f))
assert.equal(files.length,3)
for(const name of files) {
  const {summary:s,format,needsReview}=await inspectFile(new Blob([readFileSync(new URL(name,folder))]))
  const csv=format==='moect-csv'
  assert.equal(s.total,9)
  assert.deepEqual(s.kinds,{text:8,image:1})
  assert.deepEqual([s.first,s.last],[1793326200000,1793328120000])
  assert.deepEqual(Object.values(s.authors).sort(),csv?[3,3,3]:[3,6])
  assert.equal(needsReview,csv)
  console.log('PASS Moect synthetic DemoArchive',format,s.total,s.kinds,s.first,s.last,Object.values(s.authors),{needsReview})
}
