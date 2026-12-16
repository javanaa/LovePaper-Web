const fillers=new Set('这个 那个 这样 那样 你们 我们 他们 自己 什么 怎么 就是 一个 还有 不是 没有 可以 现在 然后 所以 但是 因为 如果 已经 知道 时候 好像 真的 还是 可能 觉得 那么 一下 一点'.split(' '))
const list=s=>new Set((s||'').split(/[\s,，、]+/u).filter(w=>w&&[...w].length<=16).slice(0,20))
const stats=()=>({count:0,chars:0,questions:0,bangs:0,laughs:0,emoji:0})
function add(s,text){
  s.count++
  s.chars+=Array.from(text.replace(/\s/g,'')).length
  if(/[?？]/.test(text)) s.questions++
  if(/[!！]/.test(text)) s.bangs++
  if(/哈{2}|嘿{2}|嘻{2}|呵{2}/.test(text)) s.laughs++
  if(/\p{Extended_Pictographic}/u.test(text)) s.emoji++
}
const emojiRe=/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu
// Rows sorted by time and source index by lookup.js. Never return bodies or sender IDs.
export function insights(rows,{keep='',omit='',filter=true}={}){
  const pin=list(keep),skip=list(omit)
  const segmenter=new Intl.Segmenter('zh',{granularity:'word'})
  const words=new Map(),emojis=new Map(),groups=[stats(),stats(),stats(),stats()]
  for(const m of rows){
    if(m.kind!=='text'||!m.text.trim()) continue
    const side=m.outgoing===true?1:m.outgoing===false?2:3
    add(groups[0],m.text)
    add(groups[side],m.text)
    for(const match of m.text.matchAll(emojiRe)){
      const em=match[0]
      let ec=emojis.get(em)
      if(!ec){ec={emoji:em,counts:[0,0,0,0]};emojis.set(em,ec)}
      ec.counts[0]++
      ec.counts[side]++
    }
    const day=Math.floor((m.at+28800000)/86400000)
    const seen=new Set()
    for(const {segment:w,isWordLike} of segmenter.segment(m.text)){
      if(isWordLike && w.length<=16 && [...w].length>=2 && /[\p{Script=Han}\p{Script=Latin}]/u.test(w)
        && !(filter&&fillers.has(w))) seen.add(w)
    }
    for(const w of pin) if(m.text.includes(w)) seen.add(w)
    for(const word of seen){
      if(skip.has(word)) continue
      let v=words.get(word)
      if(!v){
        v={word,counts:[0,0,0,0],days:0,pinned:pin.has(word)}
        words.set(word,v)
      }
      v.counts[0]++
      v.counts[side]++
      if(!m.author.startsWith('id:')) continue
      if(day!==v.day){
        v.day=day
        v.author=m.author
        v.index=m.index
        v.matched=false
      }else if(!v.matched && v.author!==m.author){
        v.days++
        v.matched=true
        const pair={date:new Date(day*86400000).toISOString().slice(0,10),ids:[v.index,m.index]}
        v.first??=pair
        v.last=pair
      }
    }
  }
  const all=Array.from(words.values(),({word,counts,days,first,last,pinned})=>({word,counts,days,first,last,pinned}))
  const clouds=groups.map((_,i)=>all.filter(v=>v.counts[i])
    .sort((a,b)=>b.pinned-a.pinned||b.counts[i]-a.counts[i]).slice(0,50))
  const shared=all.filter(v=>v.days).sort((a,b)=>b.pinned-a.pinned||b.days-a.days||b.counts[0]-a.counts[0]).slice(0,30)
  const contrast=[]
  if(groups[1].count&&groups[2].count){
    const delta=v=>v.counts[1]/groups[1].count-v.counts[2]/groups[2].count
    for(const sign of [1,-1]){
      const top=all.filter(v=>v.counts[1]+v.counts[2]>=3&&sign*delta(v)>0)
        .sort((a,b)=>sign*(delta(b)-delta(a))).slice(0,5)
      contrast.push(...top)
    }
  }
  const topEmojis=Array.from(emojis.values()).sort((a,b)=>b.counts[0]-a.counts[0]).slice(0,12)
  return {groups,clouds,shared,contrast,topEmojis}
}

export function yearData(days,year){
  const entries=days.filter(([d])=>d.startsWith(year+'-')).sort(([a],[b])=>a.localeCompare(b))
  const values=new Map(entries)
  let streak=0,best=0,prev,total=0,peak=0,peakDay
  for(const [d,n] of entries){
    const t=Date.parse(d)
    streak=t-prev===86400000?streak+1:1
    best=Math.max(best,streak)
    prev=t
    total+=n
    if(n>peak){peak=n;peakDay=d}
  }
  const months=Array.from({length:12},(_,i)=>{
    const prefix=year+'-'+String(i+1).padStart(2,'0')+'-'
    const start=Date.parse(prefix+'01')
    const dates=[]
    for(let t=start;;t+=86400000){
      const date=new Date(t).toISOString().slice(0,10)
      if(!date.startsWith(prefix)) break
      dates.push([date,values.get(date)||0])
    }
    return {offset:(new Date(start).getUTCDay()+6)%7,dates}
  })
  return {months,total,active:entries.length,best,peak,peakDay}
}
