// SYNTHETIC ONLY. Hand-built minimal Moect-shaped fixtures.
const metadata = {application:'Moect', session:'synthetic-only', version:'1.4.0'}
const start = Date.parse('2026-01-01T23:59:00+08:00') / 1000
const messages = [
  {create_time:start+60, sender:'同名', sender_wxid:'B', kind:'image', text:'[图片]'},
  {create_time:start, sender:'同名', sender_wxid:'A', kind:'text', text:'星🌟', quote:{text:'忽略'}},
  {create_time:start+90, sender:'同名', sender_wxid:'B', kind:'text', text:'好'}
]
export const json = JSON.stringify({metadata, messages, count:3})
export const jsonl = [{metadata}, ...messages].map(x => JSON.stringify(x)).join('\r\n')
