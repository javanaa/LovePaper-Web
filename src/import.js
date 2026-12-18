import {platform} from './platforms.js'
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const string = x => typeof x === 'string' && x.trim().length > 0

function decode(source, line) {
  try { return JSON.parse(source) }
  catch { throw new Error('INVALID_JSON@' + line) }
}

export function collector(metadata, count) {
  if (metadata?.application !== 'Moect' || !string(metadata.session))
    throw new Error('UNSUPPORTED_SCHEMA')
  const issues = []
  const sourceKinds = new Map()
  const sourceAuthors = new Map()
  const tally = (map, key) => map.set(key, (map.get(key) ?? 0) + 1)
  let rows = 0
  const messages = []
  function add(row) {
    const index = ++rows
    const {create_time: seconds, sender_wxid, sender, kind, text} = row ?? {}
    const author = kind==='system' ? 'system' : string(sender_wxid) ? 'id:' + sender_wxid :
      string(sender) ? 'name:' + sender : 'unknown'
    tally(sourceAuthors, author)
    tally(sourceKinds, string(kind) ? kind : '(missing)')
    if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds >= 1e10 ||
        !string(kind) || (kind === 'text' && typeof text !== 'string')) {
      issues.push({index, code:'INVALID_MESSAGE'})
      return
    }
    if (kind!=='system' && !string(sender_wxid)) issues.push({index, code:'WEAK_IDENTITY'})
    // Keep descriptors only. Never dereference paths or remote URLs.
    const resources = Array.isArray(row.resources) ? row.resources.map(item => ({
      kind:string(item?.kind) ? item.kind : 'unknown',
      status:string(item?.status) ? item.status : 'unknown'
    })) : []
    if (row.resources != null && !Array.isArray(row.resources))
      issues.push({index, code:'INVALID_RESOURCES'})
    const audio=kind==='voice' && Array.isArray(row.resources) && row.resources.find(
      x=>x?.kind==='audio' && x.status==='available' && typeof x.path==='string' && /\.wav$/i.test(x.path))
    const wav=audio?audio.path.split(/[\\/]/).pop():undefined
    messages.push({index, resources, wav, outgoing:typeof row.is_sender==='boolean'?row.is_sender:null, at:seconds * 1000, author, kind, text:kind === 'text' ? text : ''})
  }
  function finish(declared=count) {
    if (declared !== undefined && declared !== rows) issues.unshift({code:'COUNT_MISMATCH'})
    return {session:metadata.session, messages, issues, source:{
    declared:declared ?? null, rows,
    authors:Object.fromEntries(sourceAuthors), kinds:Object.fromEntries(sourceKinds)
    }}
  }
  return {add,finish}
}

export const formats = new Map([
  ['moect-json', source => {
    const data = decode(source, 1)
    const other=platform(data,collector)
    if(other) return other
    if (!object(data) || !Array.isArray(data.messages)) throw new Error('UNSUPPORTED_SCHEMA')
    const batch = collector(data.metadata,data.count)
    data.messages.forEach(batch.add)
    return batch.finish()
  }],
  ['moect-jsonl', source => {
    const lines = source.split(/\r?\n/)
    const header = decode(lines[0], 1)
    if (!object(header) || 'messages' in header) throw new Error('INVALID_HEADER')
    const batch = collector(header.metadata)
    for (let i = 1; i < lines.length; i++)
      if (lines[i].trim()) batch.add(decode(lines[i], i + 1))
    return batch.finish()
  }]
])

/** Adapter: UTF-8 decoded string -> {session, messages:[{at,author,kind,text}], issues}. */
export function parse(source, format, registry = formats) {
  const adapter = registry.get(format)
  if (!adapter) throw new Error('UNKNOWN_FORMAT')
  if (typeof source !== 'string') throw new TypeError('EXPECTED_STRING')
  return adapter(source.replace(/^\uFEFF/, ''))
}
