import {insights} from './insights.js'
const stamp=t=>new Date(t+28800000).toISOString().slice(0,16).replace('T',' ')
const date=t=>stamp(t).slice(0,10)
const diff=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const stable=m=>m.author.startsWith('id:')
const kinds={voice:'语音',image:'图片',emoji:'动画表情',video:'视频',voip:'通话记录'}
const busiest=values=>values.reduce((a,b)=>!a||b.n>a.n?b:a,null)
function record(map,key,m){
  if(!map.has(key)) map.set(key,{day:key,first:m,n:0})
  const entry=map.get(key)
  entry.n++
  entry.last=m
  return entry
}
// Input sorted by timestamp and source index in lookup.js. No message bodies in results.
export function stories(rows,{gap=60,terms='',topics=false}={}){
  if(![30,60,120].includes(gap)) throw Error('INVALID_GAP')
  const personal=rows.filter(m=>m.kind!=='system')
  if(!personal.length) return []
  const custom=terms.split(/[\s,，、]+/).filter(t=>t&&Array.from(t).length<=16).slice(0,12)
  const words=new Map([...custom,'早安','晚安','生日快乐','新年快乐','吃饭','睡觉','想你','加油','谢谢','下次见'].map(w=>[w,new Map()]))
  const days=new Map(),media=new Map(),nights=new Map()
  let run,largest,firstHundred,prev
  for(const m of personal){
    const d=date(m.at)
    record(days,d,m)
    if(stamp(m.at).slice(11,13)<'05') record(nights,d,m)
    if(Object.hasOwn(kinds,m.kind)){
      if(!media.has(m.kind)) media.set(m.kind,new Map())
      record(media.get(m.kind),d,m)
    }
    if(!prev||m.at-prev.at>=gap*60000) run={first:m,n:0}
    run.last=m
    run.n++
    if(!largest||run.n>largest.n) largest=run
    if(run.n===101&&!firstHundred) firstHundred={...run}
    prev=m
    if(m.kind!=='text') continue
    for(const [word,byDay] of words){
      if(!m.text.includes(word)) continue
      const v=record(byDay,d,m)
      if(!stable(m)) continue
      v.a??=m
      if(v.a.author!==m.author) v.b??=m
    }
  }
  const out=[],seen=new Set()
  function add(group,title,body,rule,refs,question){
    const ids=[...new Set(refs.map(m=>m.index))]
    const key=[...ids].sort((a,b)=>a-b).join(',')
    if(seen.has(key)||out.length>=100) return
    seen.add(key)
    out.push({group,title,body,rule,ids,when:date(refs[0].at),question})
  }
  const sessionRule='按相邻非系统消息分段，间隔达到 '+gap+' 分钟另起一段。'
  if(largest.n>=2) add('对话','最长的一段对话',
    '从 '+stamp(largest.first.at)+' 到 '+stamp(largest.last.at)+'，这一段共有 '+largest.n+' 条消息。',
    sessionRule+'按条数取最长段。',[largest.first,largest.last],'这段对话里，有哪一句你还记得？')
  if(firstHundred) add('对话','第一次跨过一百条',
    stamp(firstHundred.last.at)+'，选区里第一次有一段对话写到了第 101 条。',
    sessionRule+'展示开头与第 101 条。',[firstHundred.first,firstHundred.last],'那天的话题从哪里开始？')
  const daily=[...days.values()]
  const peak=busiest(daily)
  if(peak.n>=2) add('日历','消息最多的一天',peak.day+' 留下 '+peak.n+' 条消息，从 '+stamp(peak.first.at).slice(11)+' 到 '+stamp(peak.last.at).slice(11)+'。','按自然日计数，展示首末两条。',[peak.first,peak.last],'如果给这一天取个名字，你会选什么？')
  let first=0,best=0,start
  daily.forEach((v,i)=>{
    if(i&&diff(daily[i-1].day,v.day)>1) first=i
    if(i-first+1>best){best=i-first+1;start=first}
  })
  if(best>1){
    const a=daily[start],b=daily[start+best-1]
    add('日历','每天都留下了消息',a.day+' 至 '+b.day+'，连续 '+best+' 天，每天都有消息。','按自然日计算选区内最长连续记录，展示起止记录。',[a.first,b.last],'那段时间里，最习惯说的是什么？')
  }
  const night=busiest([...nights.values()])
  if(night?.n>=2) add('对话','凌晨的几小时',night.day+' 的零点到五点前，留下了 '+night.n+' 条消息。','比较每天 00:00 至 04:59 的记录数。',[night.first,night.last],'你还记得当时在聊什么吗？')
  for(const [word,byDay] of words){
    const list=[...byDay.values()]
    if(!list.length) continue
    const label='「'+word+'」'
    const a=list[0].first
    const pair=list.filter(v=>v.b)
    if(pair.length){
      const v=pair[0]
      add('日常','同一天说起'+label,v.day+'，两位发送者都提到了'+label+'。选区中有 '+pair.length+' 天出现这样的记录。','按字面匹配，取最早同日命中的两个不同稳定标识。',[v.a,v.b],'这句话平时是怎么说出口的？')
    }
    if(custom.includes(word)||['早安','晚安','生日快乐','新年快乐'].includes(word))
      add('日常','第一次写下'+label,stamp(a.at)+'，选区内第一次出现'+label+'。一共有 '+list.length+' 天写到这个词。','只检查纯文本中的连续字串，按自然日去重。',[a],'这个词对你们有什么特别的含义？')
    let span=29,back
    for(let i=1;i<list.length;i++){
      const n=diff(list[i-1].day,list[i].day)
      if(n>span){span=n;back=[list[i-1].last,list[i].first]}
    }
    if(back) add('重现','又见'+label,date(back[0].at)+' 之后，下一次写到'+label+'是 '+date(back[1].at)+'，两个日期相隔 '+span+' 天。','在相邻命中日之间找至少 30 天的最大日期差。',back,'两次说起它的时候，有什么变化？')
  }
  for(const [kind,map] of media){
    const label=kinds[kind],v=busiest([...map.values()])
    if(v.n>=2) add('影音',label+'最多的一天',v.day+' 留下 '+v.n+' 条'+label+'。','按消息类型统计单日条数，不判断通话是否接通。',[v.first,v.last],'哪一条最值得留下？')
    const m=map.values().next().value.first
    add('影音','最早的'+label,stamp(m.at)+'，选区内出现了第一条'+label+'。','按导出类型定位，未读取附件内容。',[m],'你还记得当时的情景吗？')
  }
  // Only count adjacent events with two stable, distinct identities.
  const turns=new Map(),crossings=[],echoes=new Map(),relay=new Map()
  let previous
  for(const m of personal){
    if(previous&&stable(previous)&&stable(m)&&m.author!==previous.author&&m.at-previous.at<gap*60000){
      const d=date(m.at)
      const v=record(turns,d,m)
      if(v.n===1) v.first=previous
      if(date(previous.at)!==d) crossings.push([previous,m])
      const seconds=(m.at-previous.at)/1000
      if(seconds>0&&seconds<=60&&date(previous.at)===d){
        const fast=record(relay,d,m)
        if(fast.n===1) fast.first=previous
      }
      if(m.kind==='text'&&previous.kind==='text'&&m.text.trim().length>=2&&m.text.trim()===previous.text.trim()&&date(previous.at)===d){
        const same=record(echoes,d,m)
        if(same.n===1) same.first=previous
      }
    }
    previous=m
  }
  if(crossings.length){
    const [a,b]=crossings[0]
    add('默契','把话聊到了第二天',stamp(a.at)+' 和 '+stamp(b.at)+'，相邻两条消息跨过了午夜。选区里有 '+crossings.length+' 次这样的换人记录。','不同稳定标识，跨日且间隔少于 '+gap+' 分钟。',[a,b],'那天睡前，最后说了什么？')
  }
  for(const [map,title,rule] of [[echoes,'写下了一样的话','相邻纯文本去除首尾空白后相同，至少两个字符'],[relay,'一分钟以内的接力','同日换人且间隔为 1 至 60 秒'],[turns,'来回最多的日子','换人计在后一条所在日期']]){
    const v=busiest([...map.values()])
    if(v) add('默契',title,v.day+'，有 '+v.n+' 次相邻消息符合这条规则。',rule+'，不同稳定标识，间隔少于 '+gap+' 分钟，取单日最多。',[v.first,v.last],'回看这一天，有没有哪句话让你想笑？')
  }
  const rituals=[]
  for(const [day,v] of words.get('早安')){
    const end=words.get('晚安').get(day)?.last
    if(end&&end.at>v.first.at) rituals.push([v.first,end])
  }
  if(rituals.length){
    const pair=rituals[0]
    add('日常','从早安到晚安',date(pair[0].at)+'，先有早安，后来又有晚安。共有 '+rituals.length+' 天留下了这两个词。','自然日内先后出现两个字串，展示最早一天，不限发送者。',pair,'早安和晚安之间，发生了什么？')
  }
  for(const [word,byDay] of words){
    const matches=[...byDay.values()].filter(v=>v.b)
    if(matches.length<3) continue
    add('日常','反复说起的「'+word+'」',matches[0].day+' 到 '+matches.at(-1).day+'，有 '+matches.length+' 天至少两位发送者都写过这个词。','同日不同稳定标识，展示首末两天各一条。',[matches[0].a,matches.at(-1).b],'第一次和最近一次，语气有什么不同？')
  }
  if(topics){
    const {shared}=insights(personal)
    for(const v of shared){
      add('话题','同一天提到「'+v.word+'」',v.first.date+'，两位发送者都提到了「'+v.word+'」。选区内共有 '+v.days+' 天出现这样的记录。','使用本地分词，按自然日和稳定发送者标识核对。',v.first.ids.map(index=>({at:Date.parse(v.first.date),index})),'这个词让你想起了什么？')
    }
  }
  const months=new Map()
  for(const v of daily){
    const month=v.day.slice(0,7)
    if(!months.has(month)||months.get(month).n<v.n) months.set(month,v)
  }
  for(const [month,v] of [...months].reverse()){
    if(v.n>=2) add('月刊',month+' 的一页',v.day+' 是这个月选区中消息最多的一天，共 '+v.n+' 条。','仅比较该月落在选区内的日期，展示首末记录。',[v.first,v.last],'把这个月的一件小事写在这里。')
  }
  return out
}
