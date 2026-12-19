import {track,topicBreakdown,topicHits,trackSeries} from './phrases.js'
import {stories} from './stories.js'
import {insights} from './insights.js'
export function explore(messages,{from,until,options,term='',mode='summary',page=0,index}) {
  const rows=messages.filter(m=>m.at>=from && m.at<until)
  if(mode==='linked') return {
    words:options.words&&insights(rows,options.words),
    trend:options.trend&&{...track(rows,options.trend),series:trackSeries(rows,options.trend)},
    topics:options.topics&&topicBreakdown(rows)
  }
  if(mode==='trend') return {...track(rows,options),series:trackSeries(rows,options)}
  if(mode==='topics') return topicBreakdown(rows)
  if(mode==='series') return trackSeries(rows,options)
  if(mode==='wrapped'){
    const personal=rows.filter(m=>m.kind!=='system')
    const n=personal.length
    const dateOf=at=>new Date(at+28800000).toISOString().slice(0,10)
    const milestones={
      firstDate:n?dateOf(personal[0].at):null,
      lastDate:n?dateOf(personal[n-1].at):null,
      msg1000Date:n>=1000?dateOf(personal[999].at):null,
      msg10000Date:n>=10000?dateOf(personal[9999].at):null,
      personalCount:n
    }
    return {words:insights(rows,options),topics:topicBreakdown(rows),milestones}
  }
  if(mode==='stories') return stories(rows,options)
  if(mode==='discover') return insights(rows,options)
  if(mode==='words') {
    const segmenter=new Intl.Segmenter('zh',{granularity:'word'})
    const counts=new Map()
    for(const m of rows) {
      if(m.kind!=='text') continue
      const seen=new Set()
      for(const {segment,isWordLike} of segmenter.segment(m.text)) {
        if(isWordLike && [...segment].length>=2 && segment.length<=16 && /\p{Script=Han}/u.test(segment))
          seen.add(segment)
      }
      for(const word of seen) counts.set(word,(counts.get(word)??0)+1)
    }
    return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,16)
  }
  const label=m=>m.kind==='system'?'系统':m.outgoing===true?'我':m.outgoing===false?'收到':'方向未知'
  const snippet=m=>({kind:m.kind,index:m.index,at:m.at,outgoing:m.outgoing,label:label(m),body:m.kind==='text'?m.text:'['+m.kind+']'})
  if(mode==='trendRead'){
    const {count,hits}=track(rows,options,page)
    return {count,rows:hits.map(snippet)}
  }
  if(mode==='topicRead'){
    const res=topicHits(rows,{name:options?.name||'',page,size:options?.size||12})
    return {name:res.name,count:res.count,rows:res.rows.map(snippet)}
  }
  if(mode==='project'){
    const wanted=new Set(index)
    return rows.filter(m=>wanted.has(m.index)).map(snippet)
  }
  if(mode==='context') {
    const i=rows.findIndex(m=>m.index===index)
    return i<0?[]:rows.slice(Math.max(0,i-2),i+3).map(snippet)
  }
  if(mode==='pair') return rows.filter(m=>index.includes(m.index)).map(snippet)
  const hits=term?rows.filter(m=>m.kind==='text' && m.text.includes(term)):rows
  if(mode==='read') return hits.slice(page*12,page*12+12).map(snippet)
  const counts=new Map()
  let day,first,shared,sharedAt
  for(const m of hits) {
    counts.set(label(m),(counts.get(label(m))??0)+1)
    if(!term || shared || !m.author.startsWith('id:')) continue
    const date=Math.floor((m.at+28800000)/86400000)
    if(day!==date) {day=date;first=m}
    else if(first.author!==m.author) {shared=[first.index,m.index];sharedAt=m.at}
  }
  return {total:hits.length,counts:[...counts],first:hits[0]?.at,shared,sharedAt}
}
