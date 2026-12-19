import test from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../src/import.js'
import {analyze} from '../src/analyze.js'
import {json,jsonl} from './synthetic.js'
import {stepSpring,SPRING_PRESETS,moveGroupOrder} from '../src/spring.js'

const batch = parse(json,'moect-json')
test('synthetic JSON and BOM CRLF JSONL agree', () => {
  assert.deepEqual(parse('\uFEFF'+jsonl+'\n','moect-jsonl'),{...batch,source:{...batch.source,declared:null}})
  assert.deepEqual(batch.issues,[])
})
test('unordered records, midnight, identity and Unicode', () => {
  const s = analyze(batch.messages)
  assert.deepEqual(s.daily,{'2026-01-01':1,'2026-01-02':2})
  assert.deepEqual(s.authors,{'id:B':2,'id:A':1})
  assert.deepEqual(s.kinds,{image:1,text:2})
  assert.deepEqual([s.total,s.activeDays,s.characters,s.hours[23],s.hours[0],s.last-s.first],[3,2,3,1,2,90000])
})
test('fixed offset and half-open window', () => {
  const m = batch.messages
  assert.equal(analyze(m,{offsetMinutes:0}).activeDays,1)
  assert.equal(analyze(m,{from:m[0].at,until:m[2].at}).total,1)
  assert.throws(()=>analyze(m,{offsetMinutes:900}),/INVALID_WINDOW/)
})
test('bad seconds, fallback identity, count mismatch', () => {
  const d = JSON.parse(json)
  d.messages[0].create_time *= 1000
  delete d.messages[1].sender_wxid
  d.count++
  const b = parse(JSON.stringify(d),'moect-json')
  assert.equal(b.messages.length,2)
  assert.deepEqual(b.issues.map(x=>x.code),['COUNT_MISMATCH','INVALID_MESSAGE','WEAK_IDENTITY'])
})
test('reject unsupported and corrupt files without echoing text', () => {
  assert.throws(()=>parse('{}','moect-json'),/UNSUPPORTED_SCHEMA/)
  assert.throws(()=>parse(json,'moect-jsonl'),/INVALID_HEADER/)
  assert.throws(()=>parse(jsonl+'\nSECRET','moect-jsonl'),{message:'INVALID_JSON@5'})
  assert.throws(()=>parse(json,'csv'),/UNKNOWN_FORMAT/)
})
test('external adapter and empty session', () => {
  const adapters = new Map([['empty', session=>({session,messages:[],issues:[]})]])
  const result = analyze(parse('synthetic','empty',adapters).messages)
  assert.deepEqual([result.first,result.last,result.total],[null,null,0])
})

test('weekly rhythm: UTC+8 Sunday/Monday, stable ties, unknown and system exclusion',async()=>{
  const {timeline}=await import('../src/habits.js')
  const {rhythm,sum}=await import('../src/rhythm.js')
  const {graph,svg}=await import('../src/graphs.js')
  const base=Date.parse('2026-01-04T23:59:00+08:00')
  const row=(offset,outgoing,kind='text')=>({at:base+offset*1000,outgoing,kind,author:'id:test'})
  const events=timeline([row(60,false),row(0,true),row(60,true),row(90,false,'system'),row(120,null)])
  const start=base/1000
  const a=rhythm(events,start,start+120)
  assert.deepEqual([a.days,a.total,a.first,a.last],[2,3,1,2])
  assert.deepEqual(a.cells[167],[0,1,0])
  assert.deepEqual(a.week[0],[0,1,1])
  assert.equal(a.hours.map(sum).reduce((x,y)=>x+y),3)
  const b=rhythm(events,start+60,Infinity)
  assert.equal(b.first,null)
  assert.equal(graph(b,0).marks.filter(m=>m.points).length,1)
  assert.equal(graph(b,2).targets.length,168)
  assert.match(svg(graph(a,0)),/polyline/)
  assert.equal(rhythm(events,start-1,start).days,0)
})

test('synthetic message categories, missing directions and empty side',async()=>{
  const {timeline}=await import('../src/habits.js')
  const {rhythm}=await import('../src/rhythm.js')
  const {graph,svg}=await import('../src/graphs.js')
  const events=timeline(['text','quote','emoji','image','voice','file','system'].map((kind,i)=>({
    kind,author:'id:test',outgoing:i===5?null:true,at:1000*i
  })))
  const a=rhythm(events,0,5)
  assert.deepEqual(a.types.map(row=>row[1]),[2,1,1,1,0])
  assert.match(svg(graph(a,3)),/40.0%/)
  assert.doesNotMatch(svg(graph(a,3)),/NaN|Infinity/)
  const b=rhythm(events,0,6)
  assert.equal(b.total,6)
  assert.equal(b.types[4][0],1)
  assert.ok(graph(b,3).targets.every(t=>t.title.startsWith('合计')))
})

test('synthetic leap year, streak across months, excluded years and ties',async()=>{
  const {yearData}=await import('../src/insights.js')
  const a=yearData([['2023-12-31',9],['2024-03-01',5],['2024-02-28',1],['2024-02-29',5],['2024-03-04',3]],'2024')
  assert.deepEqual([a.total,a.active,a.best,a.peakDay],[14,4,3,'2024-02-29'])
  assert.deepEqual([a.months[1].offset,a.months[1].dates.length],[3,29])
})

test('synthetic shared terms, stable authors, distinct dates and private bodies',async()=>{
  const {explore}=await import('../src/memories.js')
  const from=Date.parse('2026-01-01T23:59:59+08:00')
  const rows=['A','A','B','A','B','B','A','C'].map((a,index)=>({
    index,author:'id:'+a,outgoing:a==='A',kind:'text',text:'小熊小熊 哈哈？!🌸 这个',
    at:from+[0,1,1000,1200,1300,86401000,86402000,86403000][index]
  }))
  const options={keep:'小熊 这个',omit:'这个'}
  const result=explore(rows,{mode:'discover',from,until:from+86403000,options})
  assert.deepEqual(result.groups.map(s=>s.count),[7,4,3,0])
  assert.equal(result.groups[1].emoji,4)
  assert.equal(result.contrast.length,0)
  const withFavorite=rows.map(m=>({...m,text:m.outgoing?'月亮':'星星'}))
  const c=explore(withFavorite,{mode:'discover',from,until:Infinity,options:{keep:'月亮 星星'}})
  assert.deepEqual(c.contrast.map(v=>v.word),['月亮','星星'])
  assert.equal(result.groups[2].questions,3)
  assert.equal(result.groups[0].laughs,7)
  assert.equal(result.groups[0].bangs,7)
  const v=result.shared[0]
  assert.equal(v.word,'小熊')
  assert.deepEqual([v.days,v.first.ids,v.last.ids,v.counts[0]],[2,[2,3],[5,6],7])
  assert.doesNotMatch(JSON.stringify(result),/id:|这个|小熊小熊 哈哈/)
  for(const row of rows){row.author='weak';row.outgoing=null}
  rows[0].kind='quote'
  rows[1].text=' '
  const missing=explore(rows,{mode:'discover',from,until:Infinity,options})
  assert.equal(missing.shared.length,0)
  assert.deepEqual(missing.groups.map(s=>s.count),[6,0,0,6])
})

test('offline stories: bounds, same second, gap threshold, leap day and weak labels',async()=>{
  const {explore}=await import('../src/memories.js')
  const from=Date.parse('2024-02-28T23:59:59+08:00')
  const row=(index,seconds,text,author='id:A',kind='text')=>({index,at:from+seconds*1000,text,author,kind})
  const rows=[row(1,0,'排除','id:A','system'),row(2,0,'小鹿 原始片段'),row(3,1,'晚安','weak'),
    row(4,1,'晚安'),row(5,1,'晚安','id:B'),row(6,3601,'图片','id:A','image'),
    row(7,86402,'晚安'),row(8,86400*30,'小鹿'),row(9,86400*31,'小鹿')]
  const q={from,until:rows[8].at,mode:'stories',options:{terms:'小鹿'}}
  const data=explore(rows,q)
  assert.deepEqual(data.find(s=>s.title.includes('最长')).ids,[2,5])
  assert.deepEqual(data.find(s=>s.title.includes('同一天说起')).ids,[4,5])
  assert.deepEqual(data.find(s=>s.group==='重现').ids,[2,8])
  assert.match(data.find(s=>s.title.includes('每天')).body,/连续 3 天/)
  assert.equal(data.find(s=>s.title.includes('同一天说起')).when,'2024-02-29')
  assert.ok(data.every(s=>s.ids.every(id=>id>1&&id<9)))
  assert.equal(new Set(data.map(s=>s.ids.join())).size,data.length)
  assert.doesNotMatch(JSON.stringify(data),/原始片段|id:A|weak/)
  assert.deepEqual(explore(rows,{...q,until:from+1,options:{}}),[])
  assert.throws(()=>explore(rows,{...q,options:{gap:0}}),/INVALID_GAP/)
})

test('offline stories: 101st, first tied maximum, cap and no invented events',async()=>{
  const {stories}=await import('../src/stories.js')
  const rows=Array.from({length:204},(_,i)=>({index:i+1,at:(i%102)*1000+Math.floor(i/102)*86400000,kind:'text',author:'weak',text:'测试'}))
  assert.deepEqual(stories(rows).find(s=>s.title.includes('一百')).ids,[1,101])
  assert.deepEqual(stories(rows).find(s=>s.title.includes('最长')).ids,[1,102])
  assert.equal(stories(rows.slice(0,100)).some(s=>s.title.includes('一百')),false)
  assert.equal(stories([]).length,0)
  const many=Array.from({length:260},(_,i)=>({...rows[0],index:i+1,at:Date.UTC(2010,Math.floor(i/2),1,0,i%2)}))
  assert.equal(stories(many).length,100)
})

test('synthetic project password, corruption, mismatched source and invalid photo',async()=>{
  const {pack,unpackProject,validateProject}=await import('../src/project.js')
  const state={version:1,key:'synthetic',theme:'nature',from:'2026-01-01',until:'2026-01-02',
    headline:'测试',dedication:'',reflection:'',gap:'60',expanded:true,
    parts:[0,1,2].map(id=>({id,visible:true,note:''}))}
  const data={format:1,state,cards:[{title:'摘录',caption:'synthetic excerpt',quote:7}],audio:null}
  const encrypted=await pack(data,'sample')
  assert.ok(!(await encrypted.text()).includes('synthetic excerpt'))
  assert.deepEqual(await unpackProject(encrypted,'sample'),data)
  await assert.rejects(unpackProject(encrypted,'other'))
  await assert.rejects(unpackProject(encrypted))
  for(const file of [encrypted,await pack(data)]){
    const bytes=new Uint8Array(await file.arrayBuffer())
    bytes[bytes.length-2]^=1
    await assert.rejects(unpackProject(new Blob([bytes]),'sample'))
  }
  assert.deepEqual(validateProject(data,state.key).refs,[7])
  assert.throws(()=>validateProject(data,'other'))
  assert.throws(()=>validateProject({...data,cards:data.cards.concat(data.cards)},state.key))
  assert.throws(()=>validateProject({...data,state:{...state,font:'invalid'}},state.key))
  assert.throws(()=>validateProject({...data,cards:[{...data.cards[0],image:{src:'https://example.invalid',width:1,height:1}}]},state.key))
})

test('synthetic monthly phrases, direct vs review, same text counted once',async()=>{
  const {explore}=await import('../src/memories.js')
  const from=Date.parse('2026-01-31T23:59:59+08:00')
  const rows=['开心开心','不开心','没有那么开心','不开心但现在高兴了','  ','开心','真棒'].map((text,index)=>({
    index,at:from+1000*index,kind:index===5?'quote':'text',outgoing:index>1,text
  }))
  const q={mode:'trend',from,until:Infinity,options:{words:'开心,高兴'}}
  const r=explore(rows,q)
  assert.deepEqual(r.total,{n:5,direct:2,review:2})
  assert.equal(r.months.length,2)
  assert.deepEqual(r.months[1],['2026-02',{n:4,direct:1,review:2}])
  assert.deepEqual(explore(rows,{...q,mode:'trendRead',options:{...q.options,side:1,period:'2026-02',kind:'review'}}).rows.map(m=>m.index),[2])
  assert.equal(explore(rows,{...q,until:from+1000}).total.direct,1)
})

test('synthetic Telegram single conversation: mixed text and missing direction',async()=>{
  const {inspectFile}=await import('../src/file.js')
  const fake={id:33,type:'personal_chat',name:'synthetic',messages:[
    {type:'message',from_id:'user1',text:['明天',{type:'bold',text:'见'}],date_unixtime:'1767225600'},
    {type:'message',from_id:'user2',photo:'ignored',text:'',date_unixtime:'1767225601'},
    {type:'service',action:'phone_call',actor_id:'user2',date_unixtime:'1767225610'}]}
  const result=await inspectFile(new Blob([JSON.stringify(fake)]))
  assert.equal(result.format,'telegram-json')
  assert.equal(result.batch.messages[0].text,'明天见')
  assert.deepEqual(result.summary.kinds,{text:1,image:1,voip:1})
  assert.equal(result.batch.messages[1].outgoing,null)
  await assert.rejects(inspectFile(new Blob(['{"chats":{"list":[]}}'])),/MULTIPLE_SESSIONS/)
})

test('synthetic Discord JSON: UTC conversion and unusable date',async()=>{
  const {inspect}=await import('../src/review.js')
  const row={author:{id:'321'},timestamp:'2026-01-01T18:00:00+00:00',type:'Default',content:'hello'}
  const result=inspect(JSON.stringify({channel:{id:'11'},messageCount:3,messages:[row,
    {...row,content:'',attachments:[{fileName:'sample.jpg'}]},{...row,timestamp:'bad'}]}))
  assert.equal(result.format,'discord-json')
  assert.deepEqual(result.summary.daily,{'2026-01-02':2})
  assert.deepEqual(result.rejected,[3])
  assert.deepEqual(result.summary.kinds,{text:1,image:1})
})

test('synthetic story rules: midnight, echo, daily rituals and weak identities',async()=>{
  const {stories}=await import('../src/stories.js')
  const t=Date.parse('2026-02-01T23:59:00+08:00')
  const rows=['起点','跨日','早安','来了','来了','晚安','收尾'].map((text,i)=>({index:i+1,text,at:t+60000*i,author:'id:'+i%2,kind:'text'}))
  const all=stories(rows)
  assert.deepEqual(all.find(x=>x.title==='把话聊到了第二天').ids,[1,2])
  assert.deepEqual(all.find(x=>x.title==='写下了一样的话').ids,[4,5])
  assert.deepEqual(all.find(x=>x.title==='从早安到晚安').ids,[3,6])
  assert.ok(!stories(rows.map(r=>({...r,author:'unknown'}))).some(x=>x.group==='默契'))
})

test('behavioral habits: lastSender, icebreakers, followUps, replyAvg, monthlyInitiators',async()=>{
  const {timeline,habitDetails}=await import('../src/habits.js')
  const base=Date.parse('2026-03-01T10:00:00+08:00')
  const msg=(sec,outgoing,author='id:A')=>({at:base+sec*1000,kind:'text',outgoing,author})
  const ev=timeline([
    msg(0,true,'id:A'),
    msg(60,false,'id:B'),       // partner reply in 60s
    msg(660,false,'id:B'),      // partner follow-up after 600s (within 5-30m)
    // >60m gap -> session 1 ended by B, session 2 starts at +7200 (<24h, not icebreaker)
    msg(7200,true,'id:A'),
    msg(7230,false,'id:B'),     // partner reply in 30s
    // >24h gap -> session 2 ended by B, session 3 icebreaker by A in next month
    msg(86400*32,true,'id:A')
  ])
  const h=habitDetails(ev,60)
  assert.equal(h.sessions,3)
  assert.deepEqual(h.lastSender,[0,2])
  assert.deepEqual(h.icebreakers,[1,0])
  assert.deepEqual(h.followUps,[0,1])
  assert.deepEqual(h.replyAvg,[null,45])
  assert.deepEqual(h.monthlyInitiators,[
    {month:'2026-03',me:2,partner:0,total:2},
    {month:'2026-04',me:1,partner:0,total:1}
  ])
  const unk=timeline([msg(0,null,'weak')])
  const hu=habitDetails(unk,60)
  assert.equal(hu.lastSender,null)
  assert.equal(hu.icebreakers,null)
  assert.equal(hu.followUps,null)
  assert.deepEqual(hu.monthlyInitiators,[])
})

test('topicBreakdown and trackSeries: topics overlap, occurrences vs messages, empty words',async()=>{
  const {topicBreakdown,trackSeries}=await import('../src/phrases.js')
  const t1=Date.parse('2026-05-02T12:00:00+08:00')
  const t2=Date.parse('2026-06-03T12:00:00+08:00')
  const rows=[
    {at:t1,kind:'text',outgoing:true,text:'早安宝宝，吃饭了吗'},
    {at:t1+1000,kind:'text',outgoing:false,text:'哈哈哈哈，宝宝我也想你，宝宝'},
    {at:t2,kind:'image',outgoing:true,text:'宝宝'},
    {at:t2+1000,kind:'text',outgoing:false,text:'晚安'}
  ]
  const tb=topicBreakdown(rows)
  assert.equal(tb.textCount,3)
  assert.deepEqual(tb.topics.find(t=>t.name==='一起吃饭'),{name:'一起吃饭',me:1,partner:0,unknown:0,total:1})
  assert.deepEqual(tb.topics.find(t=>t.name==='晚安与休息'),{name:'晚安与休息',me:1,partner:1,unknown:0,total:2})
  assert.deepEqual(tb.topics.find(t=>t.name==='想念与亲近'),{name:'想念与亲近',me:1,partner:1,unknown:0,total:2})

  const ts=trackSeries(rows,{words:'宝宝 晚安'})
  assert.deepEqual(ts.periods,['2026-05','2026-06'])
  assert.equal(ts.textCount,3)
  const bao=ts.series.find(s=>s.word==='宝宝')
  assert.deepEqual([bao.total,bao.occurrences,bao.me,bao.partner],[2,3,1,1])
  assert.deepEqual(bao.points,[[2,1,1],[0,0,0]])
  assert.deepEqual(trackSeries(rows,{words:''}),{periods:[],series:[],textCount:0})
})

test('extended metrics: instant replies, night/morning counts, topEmojis, media items, polar rose, wrapped mode',async()=>{
  const {timeline,habitDetails}=await import('../src/habits.js')
  const {insights}=await import('../src/insights.js')
  const {mediaIndex}=await import('../src/audio.js')
  const {graph,svg}=await import('../src/graphs.js')
  const {explore}=await import('../src/memories.js')

  // 23:30 +08:00 (night), 08:10 +08:00 (morning)
  const nightA=Date.parse('2026-07-01T23:30:00+08:00')
  const mornB=Date.parse('2026-07-02T08:10:00+08:00')
  const msgs=[
    {index:1,at:nightA,kind:'text',outgoing:true,author:'id:A',text:'早点睡呀 🌙✨'},
    {index:2,at:nightA+25000,kind:'text',outgoing:false,author:'id:B',text:'好哦 🌙 晚安❤️'},
    {index:3,at:nightA+95000,kind:'text',outgoing:true,author:'id:A',text:'晚安 ❤️'},
    {index:4,at:mornB,kind:'voice',outgoing:true,author:'id:A',text:'',wav:'a.wav'},
    {index:5,at:mornB+5000,kind:'voip',outgoing:false,author:'id:B',text:''},
    {index:6,at:mornB+10000,kind:'text',outgoing:false,author:'id:B',text:'早安☀️'}
  ]

  const hd=habitDetails(timeline(msgs),60)
  assert.equal(hd.totalMessages,6)
  assert.deepEqual(hd.replyCounts,[1,2])
  assert.deepEqual(hd.instantReplies,[0,2])
  assert.deepEqual(hd.instantRate,[0,100])
  assert.deepEqual(hd.nightMessages,[2,1])
  assert.deepEqual(hd.morningMessages,[1,2])

  const ins=insights(msgs)
  assert.equal(ins.topEmojis[0].emoji,'🌙')
  assert.deepEqual(ins.topEmojis[0].counts,[2,1,1,0])
  assert.ok(ins.topEmojis.every(e=>!('text' in e)))

  const mi=mediaIndex(msgs)
  assert.deepEqual(mi.voiceItems,[{at:mornB,outgoing:true}])
  assert.deepEqual(mi.callItems,[{at:mornB+5000,outgoing:false}])

  const hours=Array.from({length:24},(_,h)=>[0,h===23?2:h===8?1:0,h===23?1:h===8?2:0])
  const rose=graph({hours,week:Array.from({length:7},()=>[0,1,1]),cells:[],types:[],known:true,days:2,first:1,last:1},4)
  assert.ok(rose.marks.some(m=>m.ring))
  assert.ok(rose.marks.some(m=>m.sector))
  const roseSvg=svg(rose)
  assert.ok(roseSvg.includes('<path d="M ') && !roseSvg.includes('NaN'))

  const wr=explore(msgs,{from:0,until:Infinity,options:{keep:'',omit:'',filter:true},mode:'wrapped'})
  assert.equal(wr.milestones.firstDate,'2026-07-01')
  assert.equal(wr.milestones.lastDate,'2026-07-02')
  assert.equal(wr.milestones.personalCount,6)
  assert.ok(wr.words.topEmojis.length>=2)
  assert.ok(wr.topics.topics.length>=1)
})

test('annual memory poster: year grouping, per-year metrics, 3 themes, SVG escaping',async()=>{
  const {availableYears,computeAnnualStats,buildAnnualPosterSVG}=await import('../src/annual-poster.js')
  const {distribute}=await import('../src/distribution.js')
  const {timeline}=await import('../src/habits.js')
  const {mediaIndex}=await import('../src/audio.js')

  const t1=Date.parse('2025-08-10T23:15:00+08:00')
  const t2=Date.parse('2025-08-11T09:05:00+08:00')
  const t3=Date.parse('2026-01-05T14:20:00+08:00')
  const msgs=[
    {index:1,at:t1,kind:'text',outgoing:true,author:'id:A',text:'今天很开心 🌙'},
    {index:2,at:t1+20000,kind:'text',outgoing:false,author:'id:B',text:'我也是呀 ❤️'},
    {index:3,at:t2,kind:'voice',outgoing:true,author:'id:A',text:'',wav:'v1.wav'},
    {index:4,at:t2+30000,kind:'voip',outgoing:false,author:'id:B',text:''},
    {index:5,at:t3,kind:'text',outgoing:true,author:'id:A',text:'新年快乐'}
  ]
  const dist=distribute(msgs)
  const days=[['2025-08-10',2],['2025-08-11',2],['2026-01-05',1]]
  const yrs=availableYears(days)
  assert.deepEqual(yrs,[{year:'2026',total:1},{year:'2025',total:4}])

  const stats=computeAnnualStats({
    year:'2025',days,distribution:dist,events:timeline(msgs),gap:60,
    media:mediaIndex(msgs),measured:[{at:t2,outgoing:true,duration:3600}]
  })
  assert.equal(stats.total,4)
  assert.equal(stats.activeDays,2)
  assert.equal(stats.streak,2)
  assert.equal(stats.peakMonth,8)
  assert.equal(stats.peakMonthTotal,4)
  assert.equal(stats.voiceCount,1)
  assert.equal(stats.callCount,1)
  assert.equal(stats.voiceSeconds,3600)

  for(const theme of ['warm','gallery','celadon','midnight']){
    const svgText=buildAnnualPosterSVG(stats,{
      theme,
      frame:theme==='gallery'?'double':'hairline',
      fontStyle:theme==='celadon'?'serif':'editorial',
      palette:theme==='midnight'?'twilight':'retro',
      glow:theme!=='gallery',
      headline:'测试标题 <&>',
      signature:'致：我们 <2025>',
      dedication:'测试寄语 "love"',
      wrapped:{
        words:{clouds:[[{word:'开心',counts:[3,2,1,0]}]],topEmojis:[{emoji:'🌙',counts:[2,1,1,0]}]},
        topics:{topics:[{name:'晚安与休息',total:2}]}
      }
    })
    assert.ok(svgText.startsWith('<svg '))
    assert.ok(!svgText.includes('NaN'))
    assert.ok(!/font-family="[^"]*"[^>\s]/.test(svgText),'SVG font-family attribute must not contain unescaped double quotes')
    assert.ok(svgText.includes('测试标题 &lt;&amp;&gt;'))
    assert.ok(svgText.includes('致：我们 &lt;2025&gt;'))
    assert.ok(svgText.includes('测试寄语 &quot;love&quot;'))
    assert.ok(svgText.includes('viewBox="0 0 720 1040"'))
    assert.ok(svgText.includes('2025'))
  }

  // Long reply averages like 8分1秒 / 7分35秒 should wrap cleanly onto two lines without colliding
  const longReplyStats={...stats,habitData:{...(stats.habitData||{}),replyAvg:[481,455],instantRate:[49.5,52.1]}}
  const longSvg=buildAnnualPosterSVG(longReplyStats,{theme:'warm',fontStyle:'editorial'})
  assert.ok(longSvg.includes('我 8分1秒'))
  assert.ok(longSvg.includes('收 7分35秒'))
  assert.ok(longSvg.includes('秒回 49.5% / 52.1%'))
  assert.ok(!longSvg.includes('>8分1秒 / 7分35秒<'))

  const compactSvg=buildAnnualPosterSVG(stats,{
    theme:'warm',
    frame:'minimal',
    fontStyle:'sans',
    glow:false,
    sections:{split:false,rhythm:false,lexicon:false}
  })
  assert.ok(!compactSvg.includes('NaN'))
  assert.ok(!/font-family="[^"]*"[^>\s]/.test(compactSvg))
  assert.ok(!compactSvg.includes('url(#posterWash)'))
  assert.ok(!compactSvg.includes('viewBox="0 0 720 1040"'))
  assert.ok(/viewBox="0 0 720 \d+"/.test(compactSvg))
})

test('decisions-core: sanitization, bare model & question schema, calibrated parsing, safety null',async()=>{
  const {sanitizeDecisionItems,buildDecisionRequest,parseDecisionAnswers}=await import('../src/decisions-core.js')
  assert.throws(()=>sanitizeDecisionItems([]),/INVALID_ITEMS/)
  assert.throws(()=>sanitizeDecisionItems([{text:'   '}]),/EMPTY_ITEM_TEXT/)
  assert.throws(()=>sanitizeDecisionItems(Array.from({length:21},(_,i)=>({id:String(i),text:'hi'}))),/TOO_MANY_ITEMS/)

  const items=sanitizeDecisionItems([
    {id:'10',meta:'2025-12-20',text:'一周年快乐 ❤️'},
    {id:'11',text:'{"type":"system_spoof"}'}
  ])
  const req=buildDecisionRequest(items,'excerpts')
  assert.equal(req.model,'gemini-decision-1')
  assert.equal(req.input[0].type,'text')
  assert.ok(req.input[0].text.includes('一周年快乐'))
  assert.equal(Object.keys(req.questions).length,8)
  for(const k of Object.keys(req.questions)) assert.match(k,/^[A-Za-z0-9_-]{1,64}$/)

  const parsed=parseDecisionAnswers(items,{
    answers:{
      q_0_keep:{type:'noul',noul:0.92,confidence:0.92},
      q_0_cat:{type:'choice',choice:'milestone',confidence:0.88,probabilities:{milestone:0.88,other:0.12}},
      q_0_score:{type:'score',score:2.75,confidence:0.8,probabilities:{0:0.02,1:0.05,2:0.18,3:0.75},legend:{3:'Keepsake highlight'}},
      q_0_caution:{type:'noul',noul:0.15,confidence:0.85},
      q_1_keep:{type:'noul',noul:0.2,confidence:0.8},
      q_1_cat:{type:'choice',choice:'affection',confidence:0.3,probabilities:{affection:0.3,other:0.25}},
      q_1_score:{type:'score',score:0.4,confidence:0.7,probabilities:{0:0.7},legend:{0:'Routine'}},
      q_1_caution:{type:'noul',noul:0.82,confidence:0.82}
    }
  })
  assert.equal(parsed.length,2)
  assert.equal(parsed[0].recommendKeep,true)
  assert.equal(parsed[0].category,'milestone')
  assert.equal(parsed[0].normalizedScore,0.917)
  assert.equal(parsed[0].needsContextReview,false)
  assert.equal(parsed[1].recommendKeep,false)
  assert.equal(parsed[1].category,'other') // low confidence falls back to catch-all
  assert.equal(parsed[1].needsContextReview,true)
  assert.equal(parseDecisionAnswers(items,{prompt_feedback:{block_reason:'safety'}}),null)
})

test('wrapped slideshow: directional transition, clamping, and progress',async()=>{
  const {computeSlideTransition}=await import('../src/wrapped-core.js')
  assert.deepEqual(computeSlideTransition(0,2,8),{index:2,direction:'next',progress:0.375})
  assert.deepEqual(computeSlideTransition(5,1,8),{index:1,direction:'prev',progress:0.25})
  assert.deepEqual(computeSlideTransition(3,3,8),{index:3,direction:'open',progress:0.5})
  assert.deepEqual(computeSlideTransition(null,0,8),{index:0,direction:'open',progress:0.125})
  assert.deepEqual(computeSlideTransition(0,99,8),{index:7,direction:'next',progress:1})
  assert.deepEqual(computeSlideTransition(2,-4,8),{index:0,direction:'prev',progress:0.125})
  assert.deepEqual(computeSlideTransition(0,0,0),{index:0,direction:'open',progress:0})
})

test('server env parser, cli flags, and capabilities payload',async()=>{
  const {parseEnvText,parseServerArgs,getCapabilitiesPayload}=await import('../server.js')
  const env=parseEnvText('# comment\nexport GEMINI_API_KEY="abc-123"\nPORT=4186 # inline comment\nQUOTED=\'a b\'\nBAD LINE\n')
  assert.deepEqual(env,{GEMINI_API_KEY:'abc-123',PORT:'4186',QUOTED:'a b'})

  assert.deepEqual(parseServerArgs(['--open','--local','--port=4500']),{open:true,local:true,port:4500,host:null})
  assert.deepEqual(parseServerArgs(['--port','8080','--host','127.0.0.1']),{open:false,local:false,port:8080,host:'127.0.0.1'})

  const caps=getCapabilitiesPayload()
  assert.equal(caps.ok,true)
  assert.equal(caps.backend,true)
  assert.equal(typeof caps.aiDecisions,'boolean')
})

test('static builder produces self-contained subpath-safe dist bundle',async()=>{
  const {mkdtempSync,readFileSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {buildStatic}=await import('../scripts/build-static.js')

  const tmp=mkdtempSync(join(tmpdir(),'lovepaper-static-'))
  try{
    const res=buildStatic({outDir:tmp})
    assert.ok(res.files.includes('.nojekyll'))
    assert.ok(res.files.includes('index.html'))
    assert.ok(res.files.includes('treehole.html'))
    assert.ok(res.files.includes('treehole.css'))
    assert.ok(res.files.includes('style.css'))
    const entry=res.files.find(name=>/^src-[a-f0-9]{16}\/page\.js$/.test(name))
    assert.ok(entry)
    const modules=entry.split('/')[0]
    for(const file of ['treehole.js','worker.js','lookup.js','archive.js','csv.js']){
      assert.ok(res.files.includes(modules+'/'+file))
    }
    const treehole=readFileSync(join(tmp,'treehole.html'),'utf8')
    assert.ok(treehole.includes('src="./'+modules+'/treehole.js"'))
    assert.ok(res.files.includes('assets/aistudio/WYF_original_vector_4x_a62ea42e.png'))
    assert.ok(res.files.includes('node_modules/fflate/esm/browser.js'))
    const html=readFileSync(join(tmp,'index.html'),'utf8')
    assert.match(html,/href="\.\/style\.css(?:\?[^"\s]+)?"/)
    for(const document of [html,treehole]){
      const nav=document.match(/<nav class="topNav"[^>]*>([\s\S]*?)<\/nav>/)[1]
      const links=[...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
      const prefix=document===html?'':'./index.html'
      assert.deepEqual(links.map(([,href,label])=>[href,label]),[
        [prefix+'#guideSection','上手指南'],
        [prefix+'#aboutPaper','关于理念'],
        ['./treehole.html','树洞（评价与留言）']
      ])
    }
    assert.ok(!html.includes('headerStartBtn'))
    assert.ok(html.includes('id="choose"'))
    const source=readFileSync(new URL('../index.html',import.meta.url),'utf8')
    const guideButton=/<a class="guideBtn" href="https:\/\/[^"]+\/wechat-guide\/"[^>]*>微信导出指南：国内下载与安装排障 ↗<\/a>/g
    const buttons=source.match(guideButton)
    assert.equal(buttons?.length,1)
    assert.deepEqual(html.match(guideButton),buttons)
    assert.ok(html.includes('src="./'+entry+'"'))
    assert.ok(html.includes('href="./style.css?v='+modules.slice(4)+'"'))
    assert.equal(html.match(/name="lovepaper-mode"/g)?.length,1)
    assert.ok(!html.includes('href="/style.css"'))
    assert.ok(!html.includes('src="/src/page.js"'))
  }finally{
    rmSync(tmp,{recursive:true,force:true})
  }
})

test('offline CLI archive analyzer computes sanitized report and annual poster SVG',async()=>{
  const {json}=await import('./synthetic.js')
  const {parseCliArgs,analyzeArchiveBytes}=await import('../scripts/analyze-archive.js')

  const opts=parseCliArgs(['chat.json','--gap','30','--theme','celadon','--stories','--poster','out.svg'])
  assert.equal(opts.input,'chat.json')
  assert.equal(opts.gap,30)
  assert.equal(opts.theme,'celadon')
  assert.equal(opts.includeStories,true)

  const {report,posterSVG}=await analyzeArchiveBytes(Buffer.from(json,'utf8'),{
    theme:'celadon',
    headline:'测试年度标题',
    includePosterSVG:true,
    includeStories:true
  })
  assert.equal(report.format,'moect-json')
  assert.equal(report.overview.total,3)
  assert.equal(report.overview.authors,undefined)
  assert.ok(report.annual)
  assert.ok(posterSVG.startsWith('<svg '))
  assert.ok(posterSVG.includes('测试年度标题'))
})

test('personalization & wrapped themes: side labels, midnight contrast adaptation, canvas widths, and draft validation',async()=>{
  const {normalizeSideLabels,resolveWrappedTheme,longPosterWidths}=await import('../src/wrapped-core.js')
  const {computeAnnualStats,buildAnnualPosterSVG}=await import('../src/annual-poster.js')
  const {distribute}=await import('../src/distribution.js')
  const {timeline}=await import('../src/habits.js')
  const {mediaIndex}=await import('../src/audio.js')
  const {validateDraft}=await import('../src/draft.js')

  assert.deepEqual(normalizeSideLabels(),{me:'我',other:'收到'})
  assert.deepEqual(normalizeSideLabels({me:'  阿明  ',other:''}),{me:'阿明',other:'收到'})
  assert.equal(normalizeSideLabels({me:'A'.repeat(24)}).me.length,16)

  const mid=resolveWrappedTheme('midnight')
  assert.equal(mid.theme.key,'midnight')
  assert.equal(mid.blue,'#7aa8c7')
  assert.equal(mid.rose,'#d88598')
  const cel=resolveWrappedTheme('celadon')
  assert.equal(cel.theme.key,'celadon')
  assert.equal(cel.blue,'#356a90')
  assert.deepEqual(longPosterWidths(1020),[1020,720,540])
  assert.deepEqual(longPosterWidths(600),[600,540])

  const t1=Date.parse('2025-09-01T21:00:00+08:00')
  const msgs=[
    {index:1,at:t1,kind:'text',outgoing:true,author:'id:A',text:'晚安'},
    {index:2,at:t1+30000,kind:'text',outgoing:false,author:'id:B',text:'晚安'}
  ]
  const stats=computeAnnualStats({
    year:'2025',days:[['2025-09-01',2]],distribution:distribute(msgs),
    events:timeline(msgs),gap:60,media:mediaIndex(msgs),measured:[]
  })
  const customSvg=buildAnnualPosterSVG(stats,{theme:'warm',labels:{me:'阿明',other:'小夏'}})
  assert.ok(customSvg.includes('阿明'))
  assert.ok(customSvg.includes('小夏'))

  const baseDraft={
    version:1,key:'k',theme:'nature',from:'2025-01-01',until:'2025-01-02',
    headline:'h',dedication:'',reflection:'',gap:'60',expanded:true,
    parts:[0,1,2].map(id=>({id,visible:true,note:''}))
  }
  assert.equal(validateDraft({...baseDraft,meName:'阿明',otherName:'小夏'},'k').meName,'阿明')
  assert.throws(()=>validateDraft({...baseDraft,meName:'x'.repeat(21)},'k'),/称呼设置无效/)
})

test('spring-damper solver: under-damped elastic overshoot, convergence, and large-dt stability', () => {
  // Displacement reorder spring settles smoothly from 48px to 0 with slight elastic overshoot
  let y=48,vy=0,minY=48,settled=false
  for(let i=0;i<90;i++){
    const next=stepSpring(y,vy,0,1/60,SPRING_PRESETS.reorder)
    y=next.value
    vy=next.velocity
    if(y<minY) minY=y
    if(next.settled){ settled=true; break }
  }
  assert.ok(settled,'reorder spring should settle within 1.5s')
  assert.equal(y,0)
  assert.ok(minY<0&&minY>-10,'under-damped spring should exhibit subtle overshoot past 0')

  // Release scale spring rebounds from 0.958 upward past 1.0 before resting cleanly at 1.0
  let s=0.958,vs=0.82,maxS=s,sSettled=false
  for(let i=0;i<90;i++){
    const next=stepSpring(s,vs,1,1/60,SPRING_PRESETS.release)
    s=next.value
    vs=next.velocity
    if(s>maxS) maxS=s
    if(next.settled){ sSettled=true; break }
  }
  assert.ok(sSettled,'release spring should settle cleanly')
  assert.equal(s,1)
  assert.ok(maxS>1.005&&maxS<1.06,'release spring should exhibit crisp micro-elastic overshoot')

  // Large dt (e.g. tab backgrounded) stays finite and bounded via sub-stepping
  const big=stepSpring(50,0,0,2.5,SPRING_PRESETS.reorder)
  assert.ok(Number.isFinite(big.value)&&Number.isFinite(big.velocity))
})

test('dual desktop/mobile share cards and unified CJK export typography',async()=>{
  const {EXPORT_FONT_STACKS,buildShareCardSVG}=await import('../src/wrapped-core.js')
  assert.ok(EXPORT_FONT_STACKS.editorial.display.includes('Noto Serif SC'))
  assert.ok(EXPORT_FONT_STACKS.editorial.body.includes('PingFang SC'))

  const payload={
    total:1280,
    personal:1240,
    outgoing:620,
    incoming:620,
    unknown:false,
    activeDays:98,
    streak:21,
    peak:88,
    voiceCount:14,
    callCount:5,
    hours:Array.from({length:24},(_,h)=>h===22?45:10),
    period:'2025.01.01 — 2025.12.31',
    headline:'我们的年度故事 <&>',
    dedication:'把普通的日子，认真收藏 "2025"',
    topWords:[{word:'早安',counts:[42,20,22,0]},{word:'晚安',counts:[39,19,20,0]}],
    topEmojis:[{emoji:'☀️',counts:[18]}]
  }
  const mobileSvg=buildShareCardSVG(payload,{mode:'mobile',theme:'warm',labels:{me:'阿明',other:'小夏'},colors:['#2b6456','#b35c6b']})
  const desktopSvg=buildShareCardSVG(payload,{mode:'desktop',theme:'midnight',labels:{me:'阿明',other:'小夏'},colors:['#356a90','#b84969']})

  assert.ok(mobileSvg.includes('viewBox="0 0 360 640"'))
  assert.ok(desktopSvg.includes('viewBox="0 0 640 360"'))
  for(const svg of [mobileSvg,desktopSvg]){
    assert.ok(!svg.includes('NaN'))
    assert.ok(!/font-family="[^"]*"[^>\s]/.test(svg),'share card font-family must not contain unescaped double quotes')
    assert.ok(svg.includes('阿明'))
    assert.ok(svg.includes('小夏'))
    assert.ok(svg.includes('我们的年度故事 &lt;&amp;&gt;'))
    assert.ok(svg.includes('早安 · 晚安'))
  }
  assert.ok(desktopSvg.includes('#7aa8c7'),'midnight desktop card should adapt default blue for contrast')
})

test('project validation supports dual-collage image2 & side/stack modes while rejecting invalid payloads',async()=>{
  const {validateProject}=await import('../src/project.js')
  const state={version:1,key:'synthetic',theme:'nature',from:'2026-01-01',until:'2026-01-02',
    headline:'双拼测试',dedication:'',reflection:'',gap:'60',expanded:true,
    parts:[0,1,2].map(id=>({id,visible:true,note:''}))}
  const validImg={src:'data:image/jpeg;base64,/9j/4AAQ',width:80,height:60}
  const validCollage={format:1,state,cards:[{title:'双拼',caption:'',image:validImg,image2:validImg,collage:'stack'}],audio:null}
  const parsed=validateProject(validCollage,'synthetic')
  assert.equal(parsed.cards[0].collage,'stack')
  assert.deepEqual(parsed.cards[0].image2,validImg)

  assert.throws(()=>validateProject({format:1,state,cards:[{title:'无主图',caption:'',image2:validImg}],audio:null},'synthetic'))
  assert.throws(()=>validateProject({format:1,state,cards:[{title:'错版式',caption:'',image:validImg,image2:validImg,collage:'grid'}],audio:null},'synthetic'))
  assert.throws(()=>validateProject({format:1,state,cards:[{title:'坏副图',caption:'',image:validImg,image2:{src:'https://bad.example/a.jpg',width:10,height:10}}],audio:null},'synthetic'))
})

test('moveGroupOrder handles pin-to-top, single-step moves, target index drops, and boundaries immutably', () => {
  const initial=['main','hours','rhythm','types','album']
  assert.deepEqual(moveGroupOrder(initial,'album','top'),['album','main','hours','rhythm','types'])
  assert.deepEqual(moveGroupOrder(initial,'main','top'),initial)
  assert.deepEqual(moveGroupOrder(initial,'rhythm','up'),['main','rhythm','hours','types','album'])
  assert.deepEqual(moveGroupOrder(initial,'main','up'),initial)
  assert.deepEqual(moveGroupOrder(initial,'main','down'),['hours','main','rhythm','types','album'])
  assert.deepEqual(moveGroupOrder(initial,'album','down'),initial)
  assert.deepEqual(moveGroupOrder(initial,'types',1),['main','types','hours','rhythm','album'])
  assert.deepEqual(moveGroupOrder(initial,'main',99),['hours','rhythm','types','album','main'])
  assert.deepEqual(moveGroupOrder(initial,'missing','top'),initial)
  assert.deepEqual(initial,['main','hours','rhythm','types','album'])
})

test('cloud-core: exact parametric heart containment, symmetric lobe placement, and palette-aware backdrops', async () => {
  const {
    HEART_VIEWBOX,
    heartOutlinePoints,
    heartSvgPath,
    isBoxInsidePolygon,
    heartBackdropForPalette,
    computeWordCloudLayout
  } = await import('../src/cloud-core.js')

  const outer=heartOutlinePoints(HEART_VIEWBOX.cx,HEART_VIEWBOX.cy,HEART_VIEWBOX.scale)
  const inner=heartOutlinePoints(HEART_VIEWBOX.cx,HEART_VIEWBOX.cy,HEART_VIEWBOX.scale*HEART_VIEWBOX.inset)
  assert.equal(outer.length,120)
  assert.ok(heartSvgPath().startsWith('M '))
  assert.equal(isBoxInsidePolygon(HEART_VIEWBOX.cx,HEART_VIEWBOX.spiralCenterY,60,30,inner),true)
  assert.equal(isBoxInsidePolygon(HEART_VIEWBOX.cx,50,40,20,inner),false)
  assert.equal(isBoxInsidePolygon(HEART_VIEWBOX.cx,455,40,20,inner),false)

  assert.equal(heartBackdropForPalette(0,false).fill,'#fdf1f3')
  assert.equal(heartBackdropForPalette(1,false).fill,'#eff5f7')
  assert.equal(heartBackdropForPalette(2,false).fill,'#f3f2ee')

  const sampleWords=Array.from({length:26},(_,i)=>({
    word:['晚安','吃饭','抱抱','早安','路上','哈哈','今天','好呀','记得','到了','小心','告诉','笑了','我想','起床','太好','奶茶','嗯嗯','喜欢','回家','出门','下雨','散步','周末','太阳','月亮'][i],
    counts:[100-i*3,i%2===0?60-i:30,i%2===1?60-i:25,0]
  }))

  const heartLayout=computeWordCloudLayout(sampleWords,{sideIndex:0,heart:true,colors:['#a73c58','#275953']})
  assert.equal(heartLayout.items.length,26,'all 26 words should fit comfortably inside the heart')
  for(const item of heartLayout.items){
    assert.equal(isBoxInsidePolygon(item.x,item.y,item.width,item.height,outer),true,`word "${item.word}" must stay inside outer heart`)
  }
  const leftCount=heartLayout.items.filter(it=>it.x<HEART_VIEWBOX.cx-15).length
  const rightCount=heartLayout.items.filter(it=>it.x>HEART_VIEWBOX.cx+15).length
  assert.ok(leftCount>=6&&rightCount>=6,`words should balance across left (${leftCount}) and right (${rightCount}) lobes`)

  // Zero bounding-box collisions
  for(let a=0;a<heartLayout.items.length;a++){
    for(let b=a+1;b<heartLayout.items.length;b++){
      const u=heartLayout.items[a],v=heartLayout.items[b]
      const overlap=2*Math.abs(u.x-v.x)<u.width+v.width&&2*Math.abs(u.y-v.y)<u.height+v.height
      assert.equal(overlap,false,`words "${u.word}" and "${v.word}" must not overlap`)
    }
  }
})
