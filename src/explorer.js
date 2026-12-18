import {clearTrack,setupTrack,linkedTrend,renderTopics} from './phrase-view.js'
import {clearStories,setupStories,cancelPending} from './story-view.js'
import {resetDiscovery,setupDiscovery,linkedDiscovery} from './discover.js'
import {quoteButton} from './album.js'
import {evaluateDecisions,formatScoreMeta,isAiEnabled,setupDecisionStudio} from './decision-view.js'
const $=s=>document.querySelector(s)
const stamp=at=>new Date(at+28800000).toISOString().slice(0,19).replace('T',' ')
let source,worker,trend,serial=0,total=0,page=0,term='',lastExcerptItems=[]
export function attach(file) {
  worker?.terminate()
  worker=null
  clearTrack(true)
  clearStories(true)
  source=file
  resetDiscovery(true)
  if(!file) decisionStudio?.reset()
  hide()
}
export function hide(preserve=false) {
  if(preserve!==true) resetDiscovery()
  trend=null
  if($('#trackStatus').textContent==='正在按月统计…') clearTrack()
  cancelPending()
  serial++
  $('#query').value=''
  $('#matches').textContent=''
  $('#words').replaceChildren()
  $('#excerpt').replaceChildren()
  $('#reveal').hidden=$('#nav').hidden=true
  if($('#scoreExcerpts')) $('#scoreExcerpts').hidden=true
  if($('#excerptDecisionStatus')) $('#excerptDecisionStatus').textContent=''
  lastExcerptItems=[]
  term=''
  total=0
}
function request(mode,show,index,options,fromAt,untilAt,onFailure) {
  if(!source) return onFailure?.()
  const from=fromAt??Date.parse($('#from').value+'T00:00:00+08:00')
  const until=untilAt??(Date.parse($('#until').value+'T00:00:00+08:00')+86400000)
  const query={mode,options,term,page,index,from,until}
  const id=++serial
  const file=worker?undefined:source
  worker??=new Worker(new URL('./lookup.js',import.meta.url),{type:'module'})
  const fail=()=>{
    if(id!==serial) return
    if(onFailure) return onFailure()
    $(mode==='trend'?'#trackStatus':mode==='stories'?'#storyStatus':mode==='discover'?'#insightStatus':'#matches').textContent='本地检索失败，请重新导入文件'
  }
  worker.onerror=fail
  worker.onmessage=({data})=>{
    if(data.id!==serial) return
    if(data.failed) fail()
    else show(data.result)
  }
  worker.postMessage({id,file,query})
}
export function refreshLinked([skipWords,skipTrend,side,skipTopics]){
  if(skipWords&&skipTrend&&skipTopics) return
  const options={}
  if(!skipWords) options.words={keep:$('#keep').value,omit:$('#omit').value,filter:$('#filter').checked}
  if(!skipTrend) options.trend={words:$('#phraseWords').value,side:Number($('#phraseSide').value)}
  if(!skipTopics) options.topics=true
  request('linked',data=>{
    if(data.words) linkedDiscovery(data.words,side)
    if(data.trend) linkedTrend(data.trend,options.trend)
    if(data.topics) renderTopics(data.topics)
  },undefined,options)
}
function button(text,click) {
  const b=document.createElement('button')
  b.className='light'
  b.textContent=text
  b.onclick=click
  return b
}
function display(rows,context=false,evidence=false) {
  const box=$('#excerpt')
  box.replaceChildren()
  box.scrollTop=0
  lastExcerptItems=[]
  if($('#excerptDecisionStatus')) $('#excerptDecisionStatus').textContent=''
  for(const row of rows) {
    const line=document.createElement('p')
    line.dataset.rowIndex=String(row.index)
    line.textContent=stamp(row.at)+' · '+row.label+' · #'+row.index+'\n'+row.body
    box.append(line)
    if(!context||evidence) box.append(button('查看前后文',()=>request('context',r=>display(r,true,evidence),row.index)))
    if(row.kind==='text' && row.body.trim()){
      box.append(quoteButton(row))
      lastExcerptItems.push({id:String(row.index),meta:stamp(row.at)+' · '+row.label,text:row.body})
    }
  }
  if($('#scoreExcerpts')) $('#scoreExcerpts').hidden=!isAiEnabled() || !lastExcerptItems.length
  if(context&&!evidence) box.append(button('返回命中列表',read))
  $('#nav').hidden=context||total<=12
  $('#prev').disabled=page===0
  $('#next').disabled=(page+1)*12>=total
  $('#position').textContent=(page+1)+' / '+Math.ceil(total/12)
}
function read(){
  if(!trend) return request('read',display)
  request('trendRead',data=>{
    total=data.count
    $('#matches').textContent=(trend.period||'整个选区')+' · '+(trend.kind==='review'?'疑似否定':'直接命中')+' · '+total+' 条'
    display(data.rows)
    $('#matches').scrollIntoView({block:'center'})
  },undefined,trend)
}
setupTrack({
  run:(options,done)=>request('trend',done,undefined,options),
  topics:done=>request('topics',done),
  search:word=>{search(word,true);$('#matches').scrollIntoView({block:'center'})},
  read:options=>{hide(true);trend=options;page=0;read()},
  cancel:()=>hide(true)
})
function search(value,preserve=false) {
  hide(preserve)
  $('#query').value=term=value.trim()
  $('#matches').textContent='正在本地检索…'
  request('summary',r=>{
    total=r.total
    page=0
    $('#matches').textContent=total?total+' 条 · '+r.counts.map(([k,n])=>k+' '+n).join(' · ')+
      ' · 选区首次 '+stamp(r.first)+(r.shared?' · 同日两位发送者均提及，记录 #'+r.shared.join('、#'):''):'选区内没有匹配记录'
    if(r.shared) $('#matches').append(button('显示 '+stamp(r.sharedAt).slice(0,10)+' 的两条原文',
      ()=>request('pair',rows=>display(rows,true),r.shared)))
    $('#reveal').hidden=!total
  })
}
$('#search').onclick=()=>search($('#query').value)
$('#query').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing) search(e.target.value)}
$('#query').oninput=e=>{const s=e.target.value;hide();e.target.value=s}
$('#reveal').onclick=read
$('#prev').onclick=()=>{page--;read()}
$('#next').onclick=()=>{page++;read()}
$('#conceal').onclick=()=>{hide();resetDiscovery(true)}
setupStories({
  run:(options,done)=>{hide(true);request('stories',done,undefined,options)},
  evidence:item=>{
    hide(true)
    $('#matches').textContent=item.title+' · 来源记录'
    request('pair',rows=>{
      display(rows,true,true)
      $('#matches').scrollIntoView({block:'center'})
    },item.ids)
  },
  cancel:()=>hide(true)
})
setupDiscovery({
  analyze:(options,done)=>{hide();request('discover',done,undefined,options)},
  search:word=>{search(word,true);$('#matches').scrollIntoView({block:'center'})},
  evidence:(word,pair)=>{
    hide(true)
    $('#matches').textContent=pair.date+' · '+word+' · 两位发送者的原文'
    request('pair',rows=>{
      display(rows,true,true)
      $('#excerpt').scrollIntoView({block:'center'})
    },pair.ids)
  },
  cancel:()=>hide()
})
$('#popular').onclick=()=>{
  hide()
  $('#matches').textContent='正在本地分词…'
  request('words',words=>{
    $('#matches').textContent=words.length?'按分词命中的消息数排序，点击后按字面子串检索。':'没有符合条件的词'
    for(const [word,n] of words) $('#words').append(button(word+' · '+n,()=>search(word)))
  })
}
for(const b of document.querySelectorAll('[data-term]')) b.onclick=()=>search(b.dataset.term)
export function requestWrapped(done,onFailure){
  const options={keep:$('#keep')?.value||'',omit:$('#omit')?.value||'',filter:$('#filter')?.checked??true}
  request('wrapped',done,undefined,options,undefined,undefined,onFailure)
}
export function requestAnnual(year,done){
  const options={keep:$('#keep')?.value||'',omit:$('#omit')?.value||'',filter:$('#filter')?.checked??true}
  const fromAt=Date.parse(year+'-01-01T00:00:00+08:00')
  const untilAt=Date.parse((Number(year)+1)+'-01-01T00:00:00+08:00')
  request('wrapped',done,undefined,options,fromAt,untilAt)
}
const decisionStudio=setupDecisionStudio({getExcerptItems:()=>lastExcerptItems})
$('#scoreExcerpts')?.addEventListener('click',async()=>{
  if(!lastExcerptItems.length) return
  const btn=$('#scoreExcerpts'), statusEl=$('#excerptDecisionStatus')
  btn.disabled=true
  if(statusEl) statusEl.textContent=`正在对当前显示的 ${lastExcerptItems.length} 条原文进行主题归类与纪念评分…`
  try{
    const results=await evaluateDecisions(lastExcerptItems.slice(0,20),'excerpts')
    for(const old of document.querySelectorAll('#excerpt .decisionNote')) old.remove()
    results.forEach((dec,idx)=>{
      const item=lastExcerptItems[idx]
      const p=document.querySelector(`#excerpt p[data-row-index="${item.id}"]`)
      if(p && dec){
        const note=document.createElement('div')
        note.className='decisionNote'
        note.textContent=formatScoreMeta(dec)
        p.after(note)
      }
    })
    const keepCnt=results.filter(r=>r.recommendKeep).length
    if(statusEl) statusEl.textContent=`已完成 ${results.length} 条原文评估：建议入选纪念刊 ${keepCnt} 条。`
  }catch(err){
    if(statusEl) statusEl.textContent=err.message||'原文评分失败'
  }finally{
    btn.disabled=false
  }
})
