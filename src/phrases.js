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
  ['日常关心','加油 辛苦 休息 喝水 没关系 开心 难过 身体 照顾 注意'],
  ['工作与职场','工作 上班 下班 加班 老板 同事 工资 绩效 辞职 面试 项目'],
  ['影音与娱乐','电影 追剧 综艺 音乐 演唱会 游戏 王者 剧透 好看 刷剧'],
  ['天气与季节','天气 下雨 晴天 台风 下雪 降温 好冷 好热 太阳 风大 带伞'],
  ['购物与好物','快递 淘宝 拼多多 京东 拆箱 优惠 打折 折扣 链接 下单'],
  ['健康与运动','生病 发烧 感冒 医院 跑步 健身 锻炼 减肥 瑜伽 散步 吃药'],
  ['计划与约定','预算 存钱 报销 转账 红包 房租 计划 安排 约定 下次 周末'],
  ['情绪与倾诉','委屈 焦虑 压力 崩溃 吐槽 心疼 感动 幸福 幸运 烦死'],
  ['宠物与可爱','小猫 小狗 狗狗 宠物 撸猫 毛孩子 遛狗 猫咪 小家伙'],
  ['拍照与回忆','照片 拍照 截图 相机 相册 视频 录屏 回忆 以前 当年 纪念'],
  ['家庭与朋友','家里 过年 朋友 同学 聚会 聚餐 生日 礼物 爸妈 放假']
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

export function topicHits(rows,{name='',page=0,size=12}={}){
  const group=topicGroups.find(([n])=>n===name)
  if(!group) return {name,count:0,rows:[]}
  const terms=group[1].split(' ')
  const hits=[]
  let count=0
  const start=Math.max(0,Math.trunc(page))*size
  const end=start+size
  for(const m of rows){
    if(m.kind!=='text'||!m.text.trim()) continue
    if(terms.some(w=>m.text.includes(w))){
      if(count>=start&&count<end) hits.push(m)
      count++
    }
  }
  return {name,count,rows:hits}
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
