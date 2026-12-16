import {parse} from './import.js'
import {analyze} from './analyze.js'

// Detect a single Moect conversation by content. Never infer format from a filename.
export function inspect(source) {
  if (typeof source !== 'string') throw new TypeError('EXPECTED_STRING')
  const content = source.trimStart()
  let format = 'moect-json'
  const newline = content.indexOf('\n')
  if (newline !== -1) {
    let header
    try { header = JSON.parse(content.slice(0,newline)) }
    catch { /* Pretty-printed JSON may start with an incomplete object. */ }
    if (header?.metadata && !('messages' in header)) format = 'moect-jsonl'
  }
  const batch=parse(content,format)
  return review(batch,batch.format??format)
}

export function review(batch,format) {
  const summary = analyze(batch.messages)
  const rejected = batch.issues.filter(i=>i.code==='INVALID_MESSAGE').map(i=>i.index)
  const sameCounts = (before,after) => Object.keys(before).length===Object.keys(after).length &&
    Object.entries(before).every(([key,value])=>after[key]===value)
  const checks = {
    declared:batch.source.declared===null ? null : batch.source.declared===batch.source.rows,
    accounted:batch.source.rows===summary.total+rejected.length,
    authors:sameCounts(batch.source.authors,summary.authors),
    kinds:sameCounts(batch.source.kinds,summary.kinds)
  }
  const needsReview = !summary.total || batch.issues.length>0 || Object.values(checks).includes(false)
  return {format,batch,summary,rejected,checks,needsReview}
}

// Evidence is scoped to this import. A hit means a literal match, never intent.
export function discover(report, term, offsetMinutes=480) {
  if (report.needsReview) throw new Error('REVIEW_REQUIRED')
  if (typeof term !== 'string' || !term.trim()) throw new Error('EMPTY_TERM')
  const {messages} = report.batch
  const {daily} = analyze(messages,{offsetMinutes})
  const day = m => new Date(m.at+offsetMinutes*60000).toISOString().slice(0,10)
  const peak = Object.keys(daily).reduce((a,b)=>daily[b]>daily[a]?b:a)
  const hits = messages.filter(m=>m.kind==='text' && m.text.includes(term))
    .sort((a,b)=>a.at-b.at || a.index-b.index)
  const participants = new Map()
  let shared = null
  for (const m of hits) {
    if (!m.author.startsWith('id:')) continue
    const date = day(m)
    const first = participants.get(date)
    if (!first) participants.set(date,m)
    else if (first.author!==m.author) {
      shared = {date,indices:[first.index,m.index]}
      break
    }
  }
  return {
    peak:{date:peak,indices:messages.filter(m=>day(m)===peak).map(m=>m.index)},
    term, firstIndex:hits[0]?.index ?? null,
    matchingMessages:analyze(hits,{offsetMinutes}).authors, shared
  }
}
