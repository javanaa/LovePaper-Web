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

test('badges-core: 42 unique badges, group anonymization, and real unlock rules', async () => {
  const {
    BADGE_CATALOG,
    BADGE_CATEGORIES,
    summarizeParticipants,
    evaluateBadges,
    getGlyphSpecs
  } = await import('../src/badges-core.js')

  assert.ok(BADGE_CATALOG.length>=40,'should define at least 40 badges')
  assert.equal(BADGE_CATALOG.length,42)
  assert.equal(new Set(BADGE_CATALOG.map(b=>b.id)).size,BADGE_CATALOG.length,'badge ids must be unique')
  assert.equal(new Set(BADGE_CATALOG.map(b=>b.glyph)).size,BADGE_CATALOG.length,'badge glyphs must be unique')
  assert.ok(BADGE_CATEGORIES.length>=7)
  for(const def of BADGE_CATALOG){
    assert.ok(getGlyphSpecs(def.glyph).length>=1,`glyph ${def.glyph} must have vector primitives`)
  }

  const grp=summarizeParticipants(new Map([
    ['wxid_secret_1',120],
    ['wxid_secret_2',90],
    ['wxid_secret_3',60],
    ['wxid_secret_4',40],
    ['wxid_secret_5',30],
    ['wxid_secret_6',20],
    ['wxid_secret_7',15],
    ['wxid_secret_8',5]
  ]))
  assert.equal(grp.isGroup,true)
  assert.equal(grp.authorCount,8)
  assert.equal(grp.members.length,6)
  assert.equal(grp.extraCount,2)
  assert.equal(grp.extraMessages,20)
  assert.equal(grp.members[0].label,'成员 01')
  assert.ok(!JSON.stringify(grp).includes('wxid_secret'),'must never leak raw participant ids')

  const duo=summarizeParticipants(new Map([['me',50],['other',45]]))
  assert.equal(duo.isGroup,false)
  assert.equal(duo.authorCount,2)

  const kinds=new Map([['text',250],['image',12],['voice',8],['emoji',15],['voip',2]])
  const badges=evaluateBadges({
    authorCount:5,
    overview:{total:287,personal:287,outgoing:140,unknown:0,activeDays:35,streak:10,peak:42,voiceCount:8,callCount:2,kinds,from:'2025-09-01',until:'2025-11-30'},
    habitData:{
      sessions:24,longest:45,switches:60,median:45,
      lastSender:[12,12],icebreakers:[2,1],followUps:[3,1],
      replyCounts:[30,30],instantReplies:[15,12],instantRate:[50,40],replyAvg:[90,110],
      nightMessages:[60,40],morningMessages:[55,20],monthlyInitiators:[{month:'2025-09'},{month:'2025-10'},{month:'2025-11'}]
    }
  })
  assert.equal(badges.length,42)
  const byId=Object.fromEntries(badges.map(b=>[b.id,b]))
  assert.equal(byId.bond_users.unlocked,true)
  assert.equal(byId.bond_orbit.unlocked,true)
  assert.equal(byId.speed_bolt.unlocked,true)
  assert.equal(byId.express_note.unlocked,true)
  assert.equal(byId.milestone_trophy.unlocked,false,'streak 10 should not unlock 30-day streak badge')
  assert.equal(byId.milestone_gem.unlocked,false,'287 messages should not unlock 1000-message badge')
})

test('phrases: expanded everyday topics (>=16) retain originals and match new groups', async () => {
  const {topicGroups,topicBreakdown}=await import('../src/phrases.js')
  assert.ok(topicGroups.length>=16,'should offer at least 16 everyday topics')
  const t=Date.parse('2026-08-01T10:00:00+08:00')
  const res=topicBreakdown([
    {at:t,kind:'text',outgoing:true,text:'今天加班开会好累，下班去看看小猫'},
    {at:t+1000,kind:'text',outgoing:false,text:'周末去看电影吧，顺便下单拆快递'}
  ])
  assert.equal(res.topics.length,topicGroups.length)
  assert.equal(res.topics.find(x=>x.name==='工作与职场')?.total,1)
  assert.equal(res.topics.find(x=>x.name==='宠物与可爱')?.total,1)
  assert.equal(res.topics.find(x=>x.name==='影音与娱乐')?.total,1)
  assert.equal(res.topics.find(x=>x.name==='购物与好物')?.total,1)
})

test('topicHits: exact keyword lookup, pagination, and unknown topic safety', async () => {
  const {topicHits}=await import('../src/phrases.js')
  const t=Date.parse('2026-08-02T10:00:00+08:00')
  const rows=[
    {index:1,at:t,kind:'text',outgoing:true,text:'今天的小猫真可爱'},
    {index:2,at:t+1000,kind:'image',outgoing:false,text:'小猫'},
    {index:3,at:t+2000,kind:'text',outgoing:false,text:'我也想去撸猫'},
    {index:4,at:t+3000,kind:'text',outgoing:true,text:'明天去吃火锅'}
  ]
  const page0=topicHits(rows,{name:'宠物与可爱',page:0,size:1})
  assert.equal(page0.count,2)
  assert.deepEqual(page0.rows.map(r=>r.index),[1])
  const page1=topicHits(rows,{name:'宠物与可爱',page:1,size:1})
  assert.equal(page1.count,2)
  assert.deepEqual(page1.rows.map(r=>r.index),[3])
  const missing=topicHits(rows,{name:'不存在的话题'})
  assert.equal(missing.count,0)
  assert.deepEqual(missing.rows,[])
})

test('annual poster badge wall, journal badges label, and draft validation', async () => {
  const {computeAnnualStats,buildAnnualPosterSVG}=await import('../src/annual-poster.js')
  const {distribute}=await import('../src/distribution.js')
  const {timeline}=await import('../src/habits.js')
  const {mediaIndex}=await import('../src/audio.js')
  const {describeSheetLabel}=await import('../src/journal-core.js')
  const {validateDraft}=await import('../src/draft.js')

  const t1=Date.parse('2025-10-01T23:30:00+08:00')
  const msgs=[
    {index:1,at:t1,kind:'text',outgoing:true,author:'id:A',text:'晚安呀'},
    {index:2,at:t1+15000,kind:'text',outgoing:false,author:'id:B',text:'晚安'},
    {index:3,at:t1+30000,kind:'text',outgoing:true,author:'id:C',text:'大家早点睡'},
    {index:4,at:t1+45000,kind:'voice',outgoing:false,author:'id:B',text:''}
  ]
  const dist=distribute(msgs)
  const days=[['2025-10-01',4]]
  const stats=computeAnnualStats({year:'2025',days,distribution:dist,events:timeline(msgs),gap:60,media:mediaIndex(msgs)})
  assert.equal(stats.authors.size,3)

  const withoutBadges=buildAnnualPosterSVG(stats,{sections:{badges:false}})
  const withBadges=buildAnnualPosterSVG(stats,{sections:{badges:true}})
  assert.ok(!withoutBadges.includes('精选群聊互动印记') && !withoutBadges.includes('精选互动印记'))
  assert.ok(withBadges.includes('精选群聊互动印记'))
  assert.ok(!withBadges.includes('NaN'))
  const hWithout=Number(withoutBadges.match(/\bheight="(\d+)"/)?.[1]||0)
  const hWith=Number(withBadges.match(/\bheight="(\d+)"/)?.[1]||0)
  assert.ok(hWith>hWithout,'badge wall should expand poster SVG height dynamically')

  assert.equal(describeSheetLabel({group:'badges'},3),'04 · 印记图版')

  const baseDraft={
    version:1,key:'abc',theme:'nature',headline:'测试',dedication:'',reflection:'',
    from:'2025-10-01',until:'2025-10-02',gap:'60',expanded:true,withRhythm:false,withTypes:false,withBadges:true,
    order:['main','badges','hours','rhythm','types','album'],
    parts:[{id:0,visible:true,note:''},{id:1,visible:true,note:''},{id:2,visible:true,note:''}]
  }
  assert.equal(validateDraft(baseDraft,'abc').withBadges,true)
  assert.throws(()=>validateDraft({...baseDraft,withBadges:'yes'},'abc'))
  assert.equal(validateDraft({...baseDraft,order:['main','hours','rhythm','types','album']},'abc').order.length,5)
})

test('formatTwoColumnTracks clamps splitWidth into 35..65 and outputs complementary CSS tracks',async()=>{
  const {formatTwoColumnTracks}=await import('../src/journal-core.js')
  assert.deepEqual(formatTwoColumnTracks(50),{leftPct:50,rightPct:50,leftTrack:'50fr',rightTrack:'50fr'})
  assert.deepEqual(formatTwoColumnTracks('42'),{leftPct:42,rightPct:58,leftTrack:'42fr',rightTrack:'58fr'})
  assert.deepEqual(formatTwoColumnTracks(10),{leftPct:35,rightPct:65,leftTrack:'35fr',rightTrack:'65fr'})
  assert.deepEqual(formatTwoColumnTracks(95),{leftPct:65,rightPct:35,leftTrack:'65fr',rightTrack:'35fr'})
  assert.deepEqual(formatTwoColumnTracks(NaN),{leftPct:50,rightPct:50,leftTrack:'50fr',rightTrack:'50fr'})
})

test('colophon back cover, swipe gesture math, and draft validation',async()=>{
  const {computeSwipeDirection,describeSheetLabel}=await import('../src/journal-core.js')
  const {buildBackCoverCrestSVG,buildBackCoverData}=await import('../src/journal-figures.js')
  const {validateDraft}=await import('../src/draft.js')

  assert.equal(computeSwipeDirection(-80,10),1)
  assert.equal(computeSwipeDirection(80,10),-1)
  assert.equal(computeSwipeDirection(-30,5),0)
  assert.equal(computeSwipeDirection(-60,55),0)
  assert.equal(describeSheetLabel({group:'colophon'},5),'06 · 封底致谢')

  const svg=buildBackCoverCrestSVG()
  assert.ok(svg.startsWith('<svg')&&svg.endsWith('</svg>'))
  assert.ok(!svg.includes('style='),'crest SVG must stay CSP-safe without inline styles')

  const autoBack=buildBackCoverData({from:'2025-08-01',until:'2026-01-01',span:154,activeDays:120,total:1500,theme:'story',archiveId:'LP-1'})
  assert.equal(autoBack.isCustom,false)
  assert.ok(autoBack.acknowledgements.includes('1,500'))
  assert.equal(autoBack.colophonRows[0][1],'Love Story · 温情画册')

  const customBack=buildBackCoverData({customNote:'谢谢你陪我走过这一年。'})
  assert.equal(customBack.isCustom,true)
  assert.equal(customBack.acknowledgements,'谢谢你陪我走过这一年。')

  const baseDraft={
    version:1,key:'abc',theme:'nature',headline:'测试',dedication:'',reflection:'',
    from:'2025-10-01',until:'2025-10-02',gap:'60',expanded:true,withRhythm:true,withTypes:true,withBadges:true,
    withColophon:true,acknowledgement:'致谢测试',
    order:['main','hours','rhythm','types','badges','album'],
    parts:[{id:0,visible:true,note:''},{id:1,visible:true,note:''},{id:2,visible:true,note:''}]
  }
  assert.equal(validateDraft(baseDraft,'abc').withColophon,true)
  assert.throws(()=>validateDraft({...baseDraft,withColophon:'yes'},'abc'))
  assert.throws(()=>validateDraft({...baseDraft,acknowledgement:'a'.repeat(2001)},'abc'))
})

test('request-lanes: concurrent lanes never drop callbacks, same-lane supersedes, and scoped cancel isolates features',async()=>{
  const {createLaneDispatcher}=await import('../src/request-lanes.js')
  const lanes=createLaneDispatcher()
  const events=[]

  // Issue concurrent requests on distinct lanes (mirrors load() -> refreshLinked + openWrapped + poster 2025 + poster 2026 + search)
  const idLinked=lanes.issue('linked',v=>events.push(['linked',v]),()=>events.push(['linked-fail']))
  const idWrapped=lanes.issue('wrapped',v=>events.push(['wrapped',v]),()=>events.push(['wrapped-fail']))
  const idAnnual25=lanes.issue('annual:2025',v=>events.push(['2025',v]),()=>events.push(['2025-fail']))
  const idAnnual26=lanes.issue('annual:2026',v=>events.push(['2026',v]),()=>events.push(['2026-fail']))
  const idSearch1=lanes.issue('search',v=>events.push(['search1',v]),()=>events.push(['search1-fail']))

  assert.equal(lanes.size(),5)

  // Supersede same lane: search2 replaces search1 so search1's late response is ignored
  const idSearch2=lanes.issue('search',v=>events.push(['search2',v]),()=>events.push(['search2-fail']))
  assert.equal(lanes.size(),5)
  assert.equal(lanes.resolve(idSearch1,'stale'),false)
  assert.equal(lanes.resolve(idSearch2,'fresh'),true)

  // Cancelling 'search' must never cancel 'linked', 'wrapped', or 'annual:*'
  const idSearch3=lanes.issue('search',v=>events.push(['search3',v]),()=>events.push(['search3-fail']))
  assert.equal(lanes.cancelLane('search'),true)
  assert.equal(lanes.resolve(idSearch3,'cancelled'),false)

  // Out-of-order completion on remaining concurrent lanes ALL succeed
  assert.equal(lanes.resolve(idAnnual26,'y26'),true)
  assert.equal(lanes.resolve(idWrapped,'w'),true)
  assert.equal(lanes.resolve(idLinked,'l'),true)
  assert.equal(lanes.resolve(idAnnual25,'y25'),true)
  assert.equal(lanes.size(),0)

  assert.deepEqual(events,[
    ['search2','fresh'],
    ['2026','y26'],
    ['wrapped','w'],
    ['linked','l'],
    ['2025','y25']
  ])

  // cancelAll({notify:true}) notifies all pending failure handlers (e.g. worker error / initFailed)
  const errs=[]
  lanes.issue('wrapped',()=>{},r=>errs.push(['w',r]))
  lanes.issue('annual:2025',()=>{},r=>errs.push(['a',r]))
  assert.equal(lanes.cancelAll({notify:true,reason:'worker-error'}),2)
  assert.equal(lanes.size(),0)
  assert.deepEqual(errs,[['w','worker-error'],['a','worker-error']])
})

test('static build includes request-lanes module and hashed entry matching source modules',async()=>{
  const {buildStatic}=await import('../scripts/build-static.js')
  const {mkdtempSync,readFileSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const dir=mkdtempSync(join(tmpdir(),'lovepaper-static-'))
  try{
    const built=buildStatic({outDir:dir})
    const html=readFileSync(join(dir,'index.html'),'utf8')
    const match=html.match(/src="\.\/(src-[a-f0-9]+)\/page\.js"/)
    assert.ok(match,'index.html should reference hashed module directory')
    const modDir=match[1]
    assert.ok(built.files.includes(`${modDir}/request-lanes.js`))
    assert.ok(built.files.includes('src/request-lanes.js'))
    assert.ok(built.files.includes(`${modDir}/lookup.js`))
    assert.ok(built.files.includes(`${modDir}/worker.js`))
    assert.ok(built.files.includes(`${modDir}/archive.js`))
    assert.ok(built.files.includes(`${modDir}/csv.js`))
    assert.ok(built.files.includes('node_modules/fflate/esm/browser.js'))
    assert.ok(built.files.includes('.nojekyll'))
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
})

test('deployment manifests include every reachable ES module and worker from index.html and treehole.html',async()=>{
  const {readFileSync,existsSync}=await import('node:fs')
  const {dirname,resolve,relative}=await import('node:path')
  const root=resolve('.')
  const toRel=p=>relative(root,p).replace(/\\/g,'/')

  const queue=[]
  for(const html of ['index.html','treehole.html']){
    const text=readFileSync(resolve(root,html),'utf8')
    for(const m of text.matchAll(/<script[^>]+src="\.?\/?([^"?#]+\.js)"/g)){
      queue.push(resolve(root,m[1]))
    }
  }
  const visited=new Set()
  const edgeRe=/(?:from\s*['"](\.[^'"]+)['"]|import\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|new\s+URL\(\s*['"](\.[^'"]+)['"]\s*,\s*import\.meta\.url\s*\))/g
  while(queue.length){
    const file=queue.pop()
    if(visited.has(file)) continue
    assert.ok(existsSync(file),`reachable module missing on disk: ${toRel(file)}`)
    visited.add(file)
    const rel=toRel(file)
    if(!rel.startsWith('src/')) continue
    const code=readFileSync(file,'utf8')
    for(const m of code.matchAll(edgeRe)){
      const spec=m[1]||m[2]||m[3]||m[4]
      if(!spec) continue
      const next=resolve(dirname(file),spec)
      if(next.endsWith('.js')) queue.push(next)
    }
  }

  const reachable=[...visited].map(toRel).sort()
  const reachableSrc=reachable.filter(f=>f.startsWith('src/'))
  assert.ok(reachableSrc.length>=30,`expected >=30 reachable src modules, got ${reachableSrc.length}`)
  assert.ok(reachable.includes('node_modules/fflate/esm/browser.js'),'archive dependency fflate should be reachable')

  const {assets}=await import('../server.js')
  const serverMissing=reachable.filter(f=>!assets.has('/'+f))
  assert.deepEqual(serverMissing,[],'server.js assets allowlist is missing reachable modules')

  const {buildStatic}=await import('../scripts/build-static.js')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const outDir=mkdtempSync(resolve(tmpdir(),'lovepaper-modules-'))
  try{
    const {files}=buildStatic({outDir})
    const html=readFileSync(resolve(outDir,'index.html'),'utf8')
    const modules=html.match(/src="\.\/(src-[0-9a-f]+)\/page\.js"/)[1]
    for(const file of reachable){
      const target=file.replace(/^src\//,modules+'/')
      assert.ok(files.includes(target),'Missing deployed module: '+target)
    }
  }finally{
    rmSync(outDir,{recursive:true,force:true})
  }
})

test('timing and lifecycle guardrails stay intact across treehole, journal, client, and project',async()=>{
  const {readFileSync}=await import('node:fs')
  const treehole=readFileSync('src/treehole.js','utf8')
  // No top-level await before module finishes evaluating
  const topAwaitLines=treehole.split(/\r?\n/).filter(line=>/^await\s+/.test(line))
  assert.deepEqual(topAwaitLines,[],'treehole.js must not use top-level await')
  assert.match(treehole,/function resetBridge\(/)
  assert.match(treehole,/function getDeviceHash\(/)
  assert.match(treehole,/loadMessages\(\{\s*force:\s*true\s*\}\)/)
  assert.match(treehole,/item\.liking/)

  const journal=readFileSync('src/journal.js','utf8')
  assert.match(journal,/if\(\$\('#studio'\)\?\.hidden\)\{dirty=true;return\}/)
  assert.match(journal,/export function clearJournal\(\)\{[\s\S]*?dirty=false[\s\S]*?clearTimeout\(refreshTimer\)/)

  const client=readFileSync('src/client.js','utf8')
  assert.match(client,/let cancel,settled=false/)
  assert.match(client,/worker\.terminate\(\)/)
  assert.match(client,/cancel=\(\)=>finish\(reject/)

  const project=readFileSync('src/project.js','utf8')
  assert.match(project,/data\.id!==reqId/)
  assert.match(project,/timeoutMs=30000/)
  assert.match(project,/signal\?\.addEventListener\('abort'/)

  const bridge=readFileSync('cloudbase/treehole-bridge/bridge.html','utf8')
  assert.doesNotMatch(bridge,/postMessage\([^)]*,\s*['"]\*['"]\)/)
})

test('journal-figures SVG renderers produce well-formed multi-panel Nature figures and escape XML',async()=>{
  const {
    escSvg,mixHex,journalPalette,buildOverviewStatsRow,
    buildFig1OverviewSVG,buildFig2TimeFingerprintSVG,buildFig3HabitsSVG,buildFig4MemorySVG
  }=await import('../src/journal-figures.js')

  assert.equal(escSvg(`<a & "b"> 'c'`),'&lt;a &amp; &quot;b&quot;&gt; &#39;c&#39;')
  assert.match(mixHex('#000000','#ffffff',0.5),/^#808080$/)

  for(const theme of ['nature','story','minimal','data']){
    const pal=journalPalette(theme,'#123456','#abcdef')
    assert.equal(pal.primary,'#123456')
    assert.equal(pal.secondary,'#abcdef')
    assert.match(pal.paper,/^#[0-9a-f]{6}$/i)
  }
  const fallbackPal=journalPalette('nature','invalid','nope')
  assert.equal(fallbackPal.primary,'#356a90')
  assert.equal(fallbackPal.secondary,'#b84969')

  const stats=buildOverviewStatsRow({total:1901,activeDays:134,streak:18,peak:88},{sessions:354,median:54.5},[])
  assert.equal(stats.length,6)
  assert.equal(stats[0].value,'1,901')
  assert.equal(stats[5].value,'54.5')

  const rows=[['2025-08-02',15],['2025-09-03',32],['2026-01-27',12]]
  const kinds=new Map([['text',1200],['emoji',300],['image',200],['voice',150],['voip',51]])
  const overview={total:1901,personal:1901,outgoing:895,unknown:false,activeDays:134,streak:18,peak:32,kinds}
  const rhythmData={
    known:true,days:134,first:60,last:74,
    cells:Array.from({length:168},(_,i)=>[0,i%5,i%3]),
    hours:Array.from({length:24},(_,i)=>[0,i*2,i]),
    week:Array.from({length:7},(_,i)=>[0,20+i*5,15+i*3]),
    types:[[0,600,600],[0,150,150],[0,100,100],[0,75,75],[0,26,25]]
  }
  const habitData={
    sessions:354,longest:9,sentFirst:154,switches:804,median:54.5,
    monthlyInitiators:[{month:'2025-08',me:20,partner:18},{month:'2025-09',me:25,partner:30}]
  }
  const labels={me:'<我>&"',other:'对方'}

  const f1=buildFig1OverviewSVG({rows,from:'2025-08-02',until:'2026-01-27',overview,labels,palette:fallbackPal})
  assert.match(f1,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 680 264"/)
  assert.match(f1,/>a<\/text>[\s\S]*>b<\/text>[\s\S]*>c<\/text>/)
  assert.doesNotMatch(f1,/<我>&"/)
  assert.match(f1,/&lt;我&gt;&amp;&quot;/)

  const f2=buildFig2TimeFingerprintSVG({rhythmData,rows,from:'2025-08-02',until:'2026-01-27',labels,palette:fallbackPal})
  assert.match(f2,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 680 438"/)
  assert.match(f2,/>a<\/text>[\s\S]*>b<\/text>[\s\S]*>c<\/text>/)

  const f3=buildFig3HabitsSVG({rhythmData,hours:Array(24).fill(5),habitData,labels,palette:fallbackPal})
  assert.match(f3,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 680 416"/)
  assert.match(f3,/>a<\/text>[\s\S]*>b<\/text>[\s\S]*>c<\/text>[\s\S]*>d<\/text>/)
  // Ensure panel d renders non-zero partner share rects
  const panelD=f3.slice(f3.indexOf('月度开场发起比例'))
  assert.match(panelD,new RegExp(`fill="${fallbackPal.secondary}"[^>]*>`))
  assert.doesNotMatch(panelD,/height="0\.0"/)

  const f4=buildFig4MemorySVG({
    words:[{word:'晚安',count:80},{word:'吃饭',count:55},{word:'<script>',count:10}],
    topics:[{name:'日常问候',total:120,me:60,partner:60,unknown:0}],
    emojis:[{emoji:'😊',counts:[42,20,22]}],
    labels,palette:fallbackPal
  })
  assert.match(f4,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 680 434"/)
  assert.match(f4,/晚安/)
  assert.match(f4,/日常问候/)
  assert.match(f4,/😊/)
  assert.match(f4,/>42<\/text>/)
  assert.doesNotMatch(f4,/<script>/)

  // Empty-data safety
  assert.match(buildFig1OverviewSVG({}),/<\/svg>$/)
  assert.match(buildFig2TimeFingerprintSVG({}),/<\/svg>$/)
  assert.match(buildFig3HabitsSVG({}),/<\/svg>$/)
  assert.match(buildFig4MemorySVG({}),/<\/svg>$/)
})

test('journal-figures Nature article prose, metadata, abstract, and table builders',async()=>{
  const {
    buildPaperMeta,buildAbstractParagraph,buildSheet1Prose,
    buildTimeAnalysisProse,buildHabitsAnalysisProse,buildMemoryAnalysisProse,
    buildClosingSections
  }=await import('../src/journal-figures.js')

  const meta=buildPaperMeta({
    from:'2025-08-02',until:'2026-01-27',span:179,activeDays:134,total:1901,
    isGroup:false,authorCount:2,demo:true,labels:{me:'小蓝',other:'小红'},
    topics:[{name:'晚安与休息',total:354},{name:'一起吃饭',total:374}],headline:'有消息的那些天'
  })
  assert.equal(meta.articleType,'ARTICLE · SYNTHETIC SAMPLE')
  assert.match(meta.volLine,/Vol\. 2026/)
  assert.match(meta.archiveId,/LP-2026-179D-1901/)
  assert.equal(meta.authors,'小蓝、小红')
  assert.ok(meta.keywords.includes('一起吃饭'))

  const abs=buildAbstractParagraph({
    from:'2025-08-02',until:'2026-01-27',span:179,activeDays:134,total:1901,system:0,
    overview:{personal:1901,outgoing:895,unknown:false},
    habitData:{sessions:354,longest:9,median:54.5},
    hours:Array.from({length:24},(_,i)=>i===15?607:10),
    memoryWords:[{word:'晚安',count:80},{word:'吃饭',count:55}],
    memoryTopics:[{name:'想念与亲近',total:444}],
    memoryEmojis:[{emoji:'😂',counts:[284,120,164]}],
    labels:{me:'小蓝',other:'小红'},peakDate:'2025-09-03',peakCount:32
  })
  assert.match(abs,/1,901 条消息/)
  assert.match(abs,/小蓝发出 895 条/)
  assert.match(abs,/354 段/)
  assert.match(abs,/54\.5 秒/)
  assert.match(abs,/想念与亲近/)
  assert.match(abs,/😂（284 次）/)
  assert.doesNotMatch(abs,/undefined|NaN/)

  const s1=buildSheet1Prose({
    span:179,activeDays:134,total:1901,overview:{streak:12,kinds:new Map([['text',1424]])},
    peakDate:'2025-09-03',peakCount:32,habitData:{sessions:354},hours:Array(24).fill(5),
    labels:{me:'小蓝',other:'小红'},callsText:'41 条通话记录 · 34 天有通话记录',voiceText:'语音消息 88 条'
  })
  assert.equal(s1.introTitle,'引言')
  assert.match(s1.findingsText,/12 天/)

  const tProse=buildTimeAnalysisProse({
    rows:[['2025-09-03',32]],span:179,total:1901,
    hours:Array.from({length:24},(_,i)=>i===15?607:10),
    rhythmData:{week:Array.from({length:7},()=>[0,100,120])},
    overview:{streak:12},peakDate:'2025-09-03',peakCount:32
  })
  assert.equal(tProse.tableRows.length,4)
  assert.match(tProse.circadian,/15:00/)

  const hProse=buildHabitsAnalysisProse({
    habitData:{sessions:354,longest:9,totalMessages:1901,sentFirst:154,switches:804,median:54.5,instantRate:[50.2,54]},
    rhythmData:{known:true,days:134,first:64,last:59,types:[[0,600,600],[0,90,90],[0,80,80],[0,40,40],[0,20,20]]},
    gapMin:'60',labels:{me:'小蓝',other:'小红'}
  })
  assert.ok(hProse.tableRows.length>=5)
  assert.match(hProse.dynamics,/小蓝先发 154 次/)

  const mProse=buildMemoryAnalysisProse({
    words:[{word:'晚安',count:80}],
    topics:[{name:'一起吃饭',total:374,me:180,partner:194}],
    emojis:[{emoji:'❤️',counts:[190,90,100]}],
    labels:{me:'小蓝',other:'小红'},loading:false
  })
  assert.equal(mProse.topicTableRows.length,1)
  assert.match(mProse.emojiNote,/❤️（190）/)

  const closing=buildClosingSections({
    from:'2025-08-02',until:'2026-01-27',gapMin:'60',total:1901,span:179,
    unlockedCount:31,totalBadges:42,labels:{me:'小蓝',other:'小红'},title:'有消息的那些天',year:'2026'
  })
  assert.match(closing.methods,/UTC\+8/)
  assert.match(closing.discussion,/31 \/ 42/)
  assert.match(closing.citation,/LovePaper Conversation Monograph 2026/)

  // Empty-data safety
  assert.doesNotMatch(buildAbstractParagraph({}),/undefined|NaN/)
  assert.doesNotMatch(buildTimeAnalysisProse({}).circadian,/undefined|NaN/)
  assert.doesNotMatch(buildHabitsAnalysisProse({}).dynamics,/undefined|NaN/)
  assert.doesNotMatch(buildMemoryAnalysisProse({}).lexicon,/undefined|NaN/)
})
