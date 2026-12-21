import {clearTrack,setupTrack,linkedTrend,renderTopics} from './phrase-view.js'
import {clearStories,setupStories,cancelPending} from './story-view.js'
import {resetDiscovery,setupDiscovery,linkedDiscovery} from './discover.js'
import {quoteButton} from './album.js'
import {evaluateDecisions,formatScoreMeta,isAiEnabled,setupDecisionStudio} from './decision-view.js'
import {resolveChatBubbleSide,formatChatSenderName} from './journal-core.js'
import {getSideLabels} from './overview-view.js'
import {createLaneDispatcher} from './request-lanes.js'
const $=s=>document.querySelector(s)
const stamp=at=>new Date(at+28800000).toISOString().slice(0,19).replace('T',' ')
const openFold=el=>{
  let node=el
  while(node){
    const d=node.closest?.('details.appleFold')
    if(!d) break
    d.open=true
    node=d.parentElement
  }
}
const lanes=createLaneDispatcher()
let source,worker,workerInitialized=false,trend,total=0,page=0,term='',lastExcerptItems=[],lastRendered=null
function disposeWorker(){
  if(worker){
    worker.onmessage=null
    worker.onerror=null
    worker.terminate()
    worker=null
  }
  workerInitialized=false
}
function ensureWorker(){
  if(worker) return worker
  const w=new Worker(new URL('./lookup.js',import.meta.url),{type:'module'})
  worker=w
  workerInitialized=false
  w.onmessage=({data})=>{
    if(worker!==w || !data) return
    if(data.failed){
      if(data.initFailed){
        disposeWorker()
        lanes.reject(data.id,'init-failed')
        lanes.cancelAll({notify:true,reason:'init-failed'})
      } else {
        lanes.reject(data.id,data.error||'failed')
      }
      return
    }
    lanes.resolve(data.id,data.result)
  }
  w.onerror=()=>{
    if(worker!==w) return
    disposeWorker()
    lanes.cancelAll({notify:true,reason:'worker-error'})
  }
  return w
}
export function cancelRangeQueries(){
  lanes.cancelLane('search')
  lanes.cancelLane('linked')
  lanes.cancelLane('trend')
  lanes.cancelLane('topics')
  lanes.cancelLane('discover')
  lanes.cancelLane('stories')
  lanes.cancelLane('wrapped')
}
export function attach(file) {
  disposeWorker()
  lanes.cancelAll()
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
  lanes.cancelLane('search')
  cancelPending()
  $('#query').value=''
  $('#matches').textContent=''
  $('#words').replaceChildren()
  $('#excerpt').replaceChildren()
  $('#reveal').hidden=$('#nav').hidden=true
  if($('#scoreExcerpts')) $('#scoreExcerpts').hidden=true
  if($('#excerptDecisionStatus')) $('#excerptDecisionStatus').textContent=''
  lastExcerptItems=[]
  lastRendered=null
  term=''
  total=0
}
function defaultLaneFor(mode,options){
  if(mode==='linked') return 'linked'
  if(mode==='trend') return 'trend'
  if(mode==='topics') return 'topics'
  if(mode==='discover') return 'discover'
  if(mode==='stories') return 'stories'
  if(mode==='wrapped') return options?.__lane||'wrapped'
  return 'search'
}
function request(mode,show,index,options,fromAt,untilAt,onFailure,laneOverride) {
  if(!source) return onFailure?.('no-source')
  const from=fromAt??Date.parse($('#from').value+'T00:00:00+08:00')
  const until=untilAt??(Date.parse($('#until').value+'T00:00:00+08:00')+86400000)
  const cleanOptions=options && '__lane' in options?Object.fromEntries(Object.entries(options).filter(([k])=>k!=='__lane')):options
  const query={mode,options:cleanOptions,term,page,index,from,until}
  const lane=laneOverride||defaultLaneFor(mode,options)
  const fail=()=>{
    if(onFailure) return onFailure()
    $(mode==='trend'?'#trackStatus':mode==='stories'?'#storyStatus':mode==='discover'?'#insightStatus':'#matches').textContent='本地检索失败，请重新导入文件'
  }
  const id=lanes.issue(lane,show,fail)
  const w=ensureWorker()
  const file=workerInitialized?undefined:source
  workerInitialized=true
  try{
    w.postMessage({id,file,query})
  }catch{
    disposeWorker()
    lanes.reject(id,'post-failed')
  }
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
  },undefined,options,undefined,undefined,()=>{})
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
  lastRendered={rows,context,evidence}
  lastExcerptItems=[]
  if($('#excerptDecisionStatus')) $('#excerptDecisionStatus').textContent=''
  const labels=getSideLabels()
  for(const row of rows) {
    const side=resolveChatBubbleSide(row)
    const rowEl=document.createElement('div')
    rowEl.className='chatMsgRow'
    rowEl.dataset.side=side
    rowEl.dataset.rowIndex=String(row.index)

    const head=document.createElement('div')
    head.className='chatMsgMeta'
    const sender=document.createElement('span')
    sender.className='chatMsgSender'
    sender.textContent=formatChatSenderName(row,labels)
    const time=document.createElement('span')
    time.className='chatMsgTime'
    time.textContent=stamp(row.at)+' · #'+row.index
    head.append(sender,time)

    const line=document.createElement('p')
    line.className='chatBubble'
    line.dataset.rowIndex=String(row.index)
    line.textContent=row.body

    const foot=document.createElement('div')
    foot.className='chatMsgActions'
    if(!context||evidence) foot.append(button('查看前后文',()=>request('context',r=>display(r,true,evidence),row.index)))
    if(row.kind==='text' && row.body.trim()){
      foot.append(quoteButton(row))
      lastExcerptItems.push({id:String(row.index),meta:stamp(row.at)+' · '+sender.textContent,text:row.body})
    }
    const refTag=document.createElement('span')
    refTag.className='chatMsgTag'
    refTag.textContent=side==='unknown'?'方向未知':side==='system'?'系统':''
    foot.append(refTag)

    rowEl.append(head,line,foot)
    box.append(rowEl)
  }
  if($('#scoreExcerpts')) $('#scoreExcerpts').hidden=!isAiEnabled() || !lastExcerptItems.length
  if(context&&!evidence){
    const backBtn=button('返回命中列表',read)
    backBtn.classList.add('excerptReturnBtn')
    box.append(backBtn)
  }
  $('#nav').hidden=context||total<=12
  $('#prev').disabled=page===0
  $('#next').disabled=(page+1)*12>=total
  $('#position').textContent=(page+1)+' / '+Math.ceil(total/12)
}
document.addEventListener('labels-change',()=>{
  if(lastRendered && $('#excerpt')?.childElementCount) display(lastRendered.rows,lastRendered.context,lastRendered.evidence)
})
function read(){
  openFold($('#matches'))
  if(!trend) return request('read',display)
  request('trendRead',data=>{
    total=data.count
    $('#matches').textContent=(trend.period||'整个选区')+' · '+(trend.kind==='review'?'疑似否定':'直接命中')+' · '+total+' 条'
    display(data.rows)
    openFold($('#matches'))
    $('#matches').scrollIntoView({block:'center'})
  },undefined,trend)
}
setupTrack({
  run:(options,done,fail)=>request('trend',done,undefined,options,undefined,undefined,fail),
  topics:(done,fail)=>request('topics',done,undefined,undefined,undefined,undefined,fail),
  topicRead:name=>{
    hide(true)
    page=0
    openFold($('#matches'))
    $('#matches').textContent=`正在展开话题「${name}」的命中原文…`
    request('topicRead',data=>{
      total=data.count
      openFold($('#matches'))
      $('#matches').textContent=data.count
        ?`话题「${name}」· 共 ${data.count} 条命中（展示前 ${data.rows.length} 条）`
        :`话题「${name}」在当前选区内没有命中原文`
      display(data.rows,true,true)
      $('#matches').scrollIntoView({behavior:'smooth',block:'center'})
    },undefined,{name,size:12},undefined,undefined,()=>{
      $('#matches').textContent=`展开话题「${name}」原文失败，请重试或重新导入文件。`
    })
  },
  search:word=>{openFold($('#matches'));search(word,true);$('#matches').scrollIntoView({block:'center'})},
  read:options=>{hide(true);trend=options;page=0;read()},
  cancel:(clearAll=false)=>{
    lanes.cancelLane('trend')
    if(clearAll) lanes.cancelLane('topics')
    if(clearAll || trend) hide(true)
    else lanes.cancelLane('search')
  }
})
function search(value,preserve=false) {
  hide(preserve)
  $('#query').value=term=value.trim()
  $('#matches').textContent='正在本地检索…'
  request('summary',r=>{
    total=r.total
    page=0
    const sharedText=document.documentElement?.dataset?.isGroup==='yes'?' · 同日多位发送者均提及，记录 #':' · 同日两位发送者均提及，记录 #'
    $('#matches').textContent=total?total+' 条 · '+r.counts.map(([k,n])=>k+' '+n).join(' · ')+
      ' · 选区首次 '+stamp(r.first)+(r.shared?sharedText+r.shared.join('、#'):''):'选区内没有匹配记录'
    if(r.shared) $('#matches').append(button('显示 '+stamp(r.sharedAt).slice(0,10)+' 的两条原文',
      ()=>request('pair',rows=>{openFold($('#excerpt'));display(rows,true)},r.shared)))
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
  run:(options,done,fail)=>request('stories',done,undefined,options,undefined,undefined,fail),
  evidence:item=>{
    hide(true)
    openFold($('#matches'))
    $('#matches').textContent=item.title+' · 来源记录'
    if($('#storyStatus')) $('#storyStatus').textContent='已展开下方「共同记忆、词云与全文检索」中的来源记录。'
    request('pair',rows=>{
      openFold($('#excerpt'))
      display(rows,true,true)
      $('#matches').scrollIntoView({block:'center'})
    },item.ids)
  },
  cancel:()=>lanes.cancelLane('stories')
})
setupDiscovery({
  analyze:(options,done,fail)=>request('discover',done,undefined,options,undefined,undefined,fail),
  search:word=>{openFold($('#matches'));search(word,true);$('#matches').scrollIntoView({block:'center'})},
  evidence:(word,pair)=>{
    hide(true)
    openFold($('#matches'))
    $('#matches').textContent=pair.date+' · '+word+' · '+(document.documentElement?.dataset?.isGroup==='yes'?'多位发送者的原文':'两位发送者的原文')
    request('pair',rows=>{
      openFold($('#excerpt'))
      display(rows,true,true)
      $('#excerpt').scrollIntoView({block:'center'})
    },pair.ids)
  },
  cancel:()=>lanes.cancelLane('discover')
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
export function requestWrapped(done,onFailure,lane='wrapped'){
  const options={keep:$('#keep')?.value||'',omit:$('#omit')?.value||'',filter:$('#filter')?.checked??true}
  request('wrapped',done,undefined,options,undefined,undefined,onFailure,lane)
}
export function requestAnnual(year,done,onFailure){
  const options={keep:$('#keep')?.value||'',omit:$('#omit')?.value||'',filter:$('#filter')?.checked??true}
  const fromAt=Date.parse(year+'-01-01T00:00:00+08:00')
  const untilAt=Date.parse((Number(year)+1)+'-01-01T00:00:00+08:00')
  request('wrapped',done,undefined,options,fromAt,untilAt,onFailure,'annual:'+year)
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
