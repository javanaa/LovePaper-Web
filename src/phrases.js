export const phrases=[
  ['问候','早安 早上好 晚安 晚上好'],
  ['吃饭','吃饭 吃了没 吃了吗 早餐 午饭 晚饭 夜宵'],
  ['作息','起床 睡觉 睡了 醒了 熬夜'],
  ['出行','出门 到家 到了 路上 回家 出发'],
  ['想念','想你 想念 好想你 惦记'],
  ['愉快','开心 高兴 快乐 幸福 太棒了'],
  ['感谢与鼓励','谢谢 感谢 辛苦了 加油 真棒'],
  ['难过','难过 伤心 委屈 不开心 失落'],
  ['担心','担心 害怕 紧张 焦虑'],
  ['生气','生气 气死 烦死 讨厌']
]
const negative=/(?:不|没|无|别|不要|不是|没有)(?:很|太|再|那么|怎么|会|想|要)?$/u
export function phraseWords(value){
  return [...new Set(value.split(/[\s,，、]+/u).filter(w=>w&&[...w].length<=16))].slice(0,16).sort((a,b)=>b.length-a.length)
}
export function phraseHit(text,words){
  let possible=false
  for(const word of words){
    let start=0,i
    while((i=text.indexOf(word,start))!==-1){
      if(!negative.test(text.slice(Math.max(0,i-6),i))) return 'direct'
      possible=true
      start=i+word.length
    }
  }
  return possible?'review':''
}
const month=at=>new Date(at+28800000).toISOString().slice(0,7)
const direction=m=>m.outgoing===true?1:m.outgoing===false?2:3
const empty=()=>({n:0,direct:0,review:0})
export function track(rows,{words,side=0,period='',kind='direct'},page){
  const terms=phraseWords(words),months=new Map(),total=empty(),hits=[]
  if(!terms.length) throw Error('EMPTY_TERMS')
  let count=0
  for(const m of rows){
    if(m.kind!=='text'||!m.text.trim()||side&&direction(m)!==side) continue
    const key=month(m.at)
    if(period&&key!==period) continue
    const hit=phraseHit(m.text,terms)
    if(page!==undefined){
      if(hit===kind){
        if(Math.floor(count/12)===page) hits.push(m)
        count++
      }
      continue
    }
    if(!months.has(key)) months.set(key,empty())
    const stats=months.get(key)
    stats.n++
    total.n++
    if(hit){stats[hit]++;total[hit]++}
  }
  if(page!==undefined) return {count,hits}
  return {total,months:[...months]}
}

export const topicGroups=[
  ['学习与研究','学习 作业 考试 论文 复习 上课 考研 英语 开会 实习'],
  ['一起吃饭','吃饭 好吃 早餐 午饭 晚饭 夜宵 外卖 火锅 奶茶 咖啡'],
  ['出门与旅行','出门 回家 到家 路上 出发 地铁 火车 机场 酒店 旅行'],
  ['晚安与休息','早安 晚安 睡觉 睡了 起床 醒了 困了 休息 睡吧 熬夜'],
  ['想念与亲近','想你 好想你 喜欢你 爱你 抱抱 亲亲 在一起 见面 宝宝 宝贝'],
  ['日常关心','加油 辛苦 休息 喝水 没关系 开心 难过 身体 照顾 注意']
]

export function topicBreakdown(rows){
  const groups=topicGroups.map(([name,raw])=>({name,terms:raw.split(' '),me:0,partner:0,unknown:0,total:0}))
  let textCount=0
  for(const m of rows){
    if(m.kind!=='text'||!m.text.trim()) continue
    textCount++
    const d=direction(m)
    for(const g of groups){
      if(g.terms.some(w=>m.text.includes(w))){
        g.total++
        if(d===1) g.me++
        else if(d===2) g.partner++
        else g.unknown++
      }
    }
  }
  return {textCount,topics:groups.map(({name,me,partner,unknown,total})=>({name,me,partner,unknown,total}))}
}

function weekKey(at){
  const t=at+28800000
  const d=new Date(t)
  const day=(d.getUTCDay()+6)%7
  const mon=new Date(t-day*86400000)
  return mon.toISOString().slice(0,10)
}

export function trackSeries(rows,{words='',granularity='month'}={}){
  const terms=phraseWords(words).slice(0,8)
  if(!terms.length) return {periods:[],series:[],textCount:0}
  const buckets=new Map()
  const stats=terms.map(word=>({word,total:0,occurrences:0,me:0,partner:0,unknown:0,byPeriod:new Map()}))
  let textCount=0
  for(const m of rows){
    if(m.kind!=='text'||!m.text.trim()) continue
    textCount++
    const p=granularity==='week'?weekKey(m.at):month(m.at)
    if(!buckets.has(p)) buckets.set(p,0)
    buckets.set(p,buckets.get(p)+1)
    const d=direction(m)
    for(const s of stats){
      let count=0,pos=0
      while((pos=m.text.indexOf(s.word,pos))!==-1){count++;pos+=s.word.length}
      if(!count) continue
      s.total++
      s.occurrences+=count
      if(d===1) s.me++
      else if(d===2) s.partner++
      else s.unknown++
      let b=s.byPeriod.get(p)
      if(!b){b=[0,0,0];s.byPeriod.set(p,b)}
      b[0]++
      if(d===1) b[1]++
      else if(d===2) b[2]++
    }
  }
  const periods=[...buckets.keys()].sort()
  const series=stats.map(({word,total,occurrences,me,partner,unknown,byPeriod})=>({
    word,total,occurrences,me,partner,unknown,
    points:periods.map(p=>byPeriod.get(p)??[0,0,0])
  }))
  return {periods,series,textCount}
}
