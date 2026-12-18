import test from 'node:test'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from '../node_modules/fflate/esm/browser.js'
import {inspectFile} from '../src/file.js'
import {header,parseQuickChatText} from '../src/csv.js'
import {json,jsonl} from './synthetic.js'

const csv='\uFEFF'+header+'\r\n2026-01-02 00:00:00,合成,A,文本,"a,""b""\r\nc",1\r\n'
const file=value=>new Blob([value])
test('synthetic Moect CSV handles quotes, newlines, weak identity and UTC+8',async()=>{
  const report=await inspectFile(file(csv))
  assert.equal(report.batch.messages[0].text,'a,"b"\r\nc')
  assert.equal(report.summary.first,Date.parse('2026-01-01T16:00Z'))
  assert.equal(report.needsReview,true)
  await assert.rejects(inspectFile(file(csv+'"bad')),/INVALID_CSV/)
  await assert.rejects(inspectFile(file(csv+'2026-01-01 10:00:00,B,C,图片,,2')),/MULTIPLE_SESSIONS/)
})
test('nested ZIP ignores media, checks content and rejects ambiguous archives',async()=>{
  for(const source of [json,jsonl,csv]){
    const packed=zipSync({'目录/CHAT.JSON':strToU8(source),'a.png':new Uint8Array()})
    assert.deepEqual(await inspectFile(file(packed)),await inspectFile(file(source)))
  }
  const entry=strToU8(json)
  await assert.rejects(inspectFile(file(zipSync({'a.json':entry,'b.csv':entry}))),/MULTIPLE_FILES/)
  await assert.rejects(inspectFile(file(zipSync({'a.txt':entry}))),/NO_CHAT_FILE/)
  const bad=zipSync({'a.json':entry},{level:0})
  bad[40]^=1
  await assert.rejects(inspectFile(file(bad)),/INVALID_ZIP/)
  await assert.rejects(inspectFile(file(bad.slice(0,20))),/INVALID_ZIP/)
  await assert.rejects(inspectFile(file(zipSync({'a.json':new Uint8Array(100000)}))),/ZIP_LIMIT/)
})

test('system records never inflate participants, even with a real sender ID',async()=>{
  const {combine,distribute}=await import('../src/distribution.js')
  const d=JSON.parse(json)
  d.messages.forEach((m,i)=>m.is_sender=i===1)
  d.messages.push({...d.messages[0],kind:'system'}, {...d.messages[1],kind:'system',sender_wxid:''})
  d.count=5
  const report=await inspectFile(file(JSON.stringify(d)))
  assert.equal(report.needsReview,false)
  assert.equal(report.summary.authors.system,2)
  const days=distribute(report.batch.messages)
  const stats=combine(days,days.keys())
  assert.deepEqual([...stats.authors.values()].sort(),[1,2])
  assert.equal(stats.outgoing,1)
  assert.equal(stats.unknown,0)
  assert.equal(stats.kinds.get('system'),2)
  assert.equal(combine(days,['2026-01-02']).outgoing,0)
  const partial=await inspectFile(file(csv+'2026-01-02 01:00:00,合成,A,系统消息,,2'))
  assert.equal(partial.summary.authors.system,1)
  assert.equal(partial.summary.authors['name:A'],1)
})

test('conversation gap, date boundary, unknown identity and turn median',async()=>{
  const {timeline,habits}=await import('../src/habits.js')
  const msg=(seconds,id)=>({at:seconds*1000,kind:'text',author:'id:'+id,outgoing:id==='A'})
  const events=timeline([msg(3604,'B'),msg(0,'A'),msg(1,'B'),msg(4,'A'),{...msg(2000,'A'),kind:'system'}])
  assert.deepEqual(habits(events),{sessions:2,longest:3,sentFirst:1,switches:2,median:2})
  assert.equal(habits(events,120).longest,4)
  assert.equal(habits(events,60,1,3604).sentFirst,0)
  assert.equal(habits(events,60,4,3604).median,null)
  assert.equal(habits(timeline([{...msg(0,'A'),author:'unknown'},msg(2,'B')])).median,null)
  assert.throws(()=>habits(events,0),/INVALID_GAP/)
})

test('literal search, shared day, stable indices, context and word counts',async()=>{
  const {explore}=await import('../src/memories.js')
  const rows=['晚安，晚安','晚安','明天','下次','再见'].map((text,i)=>({
    text,kind:'text',index:9-i,author:'id:'+i,at:i*1000,outgoing:i===0
  }))
  const q={from:0,until:4000,term:'晚安'}
  assert.deepEqual(explore(rows,q).shared,[9,8])
  assert.equal(explore(rows,q).total,2)
  assert.deepEqual(explore(rows,{...q,mode:'pair',index:[9,8]}).map(m=>m.index),[9,8])
  assert.equal(explore(rows,{...q,mode:'words'}).find(([w])=>w==='晚安')[1],2)
  assert.deepEqual(explore(rows,{...q,mode:'context',index:8}).map(m=>m.index),[9,8,7,6])
  assert.equal(explore(rows,{...q,until:1000}).shared,undefined)
  assert.equal(explore(rows,{...q,mode:'read',page:1}).length,0)
})

test('PCM header only, missing or ambiguous resources and call separation',async()=>{
  const {seconds,measure,mediaIndex}=await import('../src/audio.js')
  const wav=new Uint8Array(44+16000)
  const view=new DataView(wav.buffer)
  for(const [offset,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
    wav.set(new TextEncoder().encode(s),offset)
  for(const [offset,v] of [[4,wav.length-8],[16,16],[24,8000],[28,16000],[40,16000]])
    view.setUint32(offset,v,true)
  for(const [offset,v] of [[20,1],[22,1],[32,2],[34,16]]) view.setUint16(offset,v,true)
  const f=new File([wav],'voice.wav')
  assert.equal(await seconds({size:f.size,slice:(a,b)=>{assert.ok(b<=44);return f.slice(a,b)}}),1)
  await assert.rejects(seconds(f.slice(0,45)),/INVALID_WAV/)
  const rows=JSON.parse(json)
  Object.assign(rows.messages[0],{kind:'voice',resources:[{kind:'audio',status:'available',path:'folder/voice.wav'}]})
  rows.messages[1].kind='voip'
  rows.messages[2].kind='voice'
  const media=mediaIndex((await inspectFile(file(JSON.stringify(rows)))).batch.messages)
  assert.equal(media.calls.length,1)
  assert.equal(media.voiceDates.length,2)
  assert.equal(media.voices.length,1)
  const run=files=>measure(media.voices,files,()=>{},new AbortController().signal)
  assert.equal((await run([f]))[0].duration,1)
  assert.deepEqual(await run([f,f]),[])
  assert.deepEqual(await run([]),[])
})

test('MemoTrace CSV, MemoTrace JSON, WeFlow JSON and generic CSV preserve bilateral structure',async()=>{
  const memoCsv=[
    'localId,TalkerId,Type,SubType,IsSender,CreateTime,Status,StrContent,StrTime,Remark,NickName,Sender',
    '1,wxid_alice,1,0,1,1747702800,2,早安呀,2025-05-20 09:00:00,Alice,Alice,wxid_me',
    '2,wxid_alice,3,0,0,1747702860,2,,2025-05-20 09:01:00,Alice,Alice,wxid_alice',
    '3,wxid_alice,34,0,0,1747702920,2,,2025-05-20 09:02:00,Alice,Alice,wxid_alice'
  ].join('\n')
  const memoCsvReport=await inspectFile(file(memoCsv))
  assert.equal(memoCsvReport.format,'memotrace-csv')
  assert.equal(memoCsvReport.needsReview,false)
  assert.equal(memoCsvReport.summary.total,3)
  assert.deepEqual(memoCsvReport.batch.messages.map(m=>m.kind),['text','image','voice'])
  assert.deepEqual(memoCsvReport.batch.messages.map(m=>m.outgoing),[true,false,false])

  const memoJson=JSON.stringify([
    {CreateTime:1747702800,StrContent:'晚上吃什么',IsSender:1,Type:1,TalkerId:'wxid_bob',NickName:'Bob'},
    {CreateTime:1747702900,StrContent:'',IsSender:0,Type:47,TalkerId:'wxid_bob',NickName:'Bob'}
  ])
  const memoJsonReport=await inspectFile(file(memoJson))
  assert.equal(memoJsonReport.format,'memotrace-json')
  assert.equal(memoJsonReport.needsReview,false)
  assert.deepEqual(memoJsonReport.batch.messages.map(m=>m.kind),['text','emoji'])

  const weflowJson=JSON.stringify({
    session:'小夏',
    count:2,
    messages:[
      {isSelf:true,createTime:1747702800,localType:1,content:'在吗',sender:'我'},
      {isSelf:false,createTime:1747702900,localType:50,content:'通话',sender:'小夏'}
    ]
  })
  const weflowReport=await inspectFile(file(weflowJson))
  assert.equal(weflowReport.format,'weflow-json')
  assert.equal(weflowReport.needsReview,false)
  assert.equal(weflowReport.batch.messages[1].kind,'voip')

  const genericCsv='\uFEFF时间,发送者,类型,内容\n2025-05-20 10:00:00,阿明,文本,https://example.com\n2025-05-20 10:05:00,小夏,图片,\n'
  const genericReport=await inspectFile(file(genericCsv))
  assert.equal(genericReport.format,'chat-csv')
  assert.equal(genericReport.summary.total,2)
  assert.deepEqual(genericReport.batch.messages.map(m=>m.kind),['text','image'])
})

test('parseQuickChatText parses merged-forward blocks, placeholders, URLs and alternating fallback',()=>{
  const parsed=parseQuickChatText([
    '阿明 2025-05-20 08:15:00',
    '看这个链接 https://example.com/a:b',
    '',
    '小夏 2025-05-20 08:17:00',
    '[图片]',
    '[语音]',
    '[动画表情]',
    '[语音通话]',
    '',
    '阿明: 晚安'
  ].join('\n'),{meName:'阿明',otherName:'小夏'})
  assert.equal(parsed.length,6)
  assert.equal(parsed[0].is_sender,true)
  assert.equal(parsed[0].kind,'text')
  assert.equal(parsed[0].text,'看这个链接 https://example.com/a:b')
  assert.deepEqual(parsed.slice(1,5).map(r=>r.kind),['image','voice','emoji','voip'])
  assert.equal(parsed[1].is_sender,false)
  assert.equal(parsed[5].is_sender,true)
  assert.equal(parsed[5].text,'晚安')

  const freeform=parseQuickChatText('第一句\n第二句',{meName:'A',otherName:'B'})
  assert.deepEqual(freeform.map(r=>r.is_sender),[true,false])
  assert.ok(freeform[1].create_time>freeform[0].create_time)
  assert.throws(()=>parseQuickChatText('   \n  '),/EMPTY_QUICK_TEXT/)
})
