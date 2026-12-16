import {setupCharts,linkedRange,resetCharts} from './charts.js'
import {journal,clearJournal,setSource} from './journal.js'
import {setMedia,showMedia,getMediaSnapshot} from './media-view.js'
import {clearTrack} from './phrase-view.js'
import {clearStories} from './story-view.js'
import {attach,hide,refreshLinked,requestWrapped,requestAnnual} from './explorer.js'
import {calendar,highlight} from './calendar.js'
import {rhythm} from './rhythm.js'
import {showRhythm} from './rhythm-view.js'
import {habitDetails} from './habits.js'
import {combine} from './distribution.js'
import {importLocal} from './client.js'
import {renderOverviewVisuals,renderDayEdgeAndHabits} from './overview-view.js'
import {setupWrapped,openWrapped,closeWrapped} from './wrapped.js'
import {createAnnualPosterController} from './annual-poster.js'
const $=s=>document.querySelector(s)
const status=text=>$('#status').textContent=text
let isDemo,needsReview,job,events,days=[],distribution=new Map()
const annualPoster=createAnnualPosterController({
  getContext:()=>{const {media,measured}=getMediaSnapshot();return {days,distribution,events,gap:Number($('#gap')?.value||60),media,measured}},
  requestAnnual
})
function reset() {
  showRhythm(null)
  setMedia(null)
  closeWrapped()
  annualPoster.clear()
  clearJournal()
  attach(null)
  resetCharts()
  calendar([],range)
  $('#hover').textContent=''
  job?.cancel()
  job=null
  days=[]
  events=null
  $('#habits').textContent=''
  distribution.clear()
  $('#hours').replaceChildren()
  $('#clock').textContent=''
  $('article').hidden=$('progress').hidden=$('#stop').hidden=true
  const countDetails=$('#counts')?.closest('details');if(countDetails) countDetails.open=false
  $('#bars').replaceChildren()
  for(const id of ['counts','audit','total','active','peak','kpiStreak','kpiVoice','kpiCalls','detail','split','types']) if($('#'+id)) $('#'+id).textContent=''
  for(const id of ['splitVisual','compositionVisual','habitCards','awardsVisual','dayEdgeVisual','sideCompositionVisual']) if($('#'+id)){$('#'+id).replaceChildren();$('#'+id).hidden=true}
  for(const id of ['file','from','until']) $('#'+id).value=''
  status('')
}
function range(a,b) {
  $('#from').value=a
  $('#until').value=b
  render()
}
function showHabits() {
  if(!events) return null
  const start=Date.parse($('#from').value+'T00:00:00+08:00')/1000
  const end=Date.parse($('#until').value+'T00:00:00+08:00')/1000+86400
  if(!(end>start)) { $('#habits').textContent='请选择有效日期'; return null }
  const h=habitDetails(events,Number($('#gap').value),start,end)
  $('#habits').textContent=h.sessions?h.sessions+' 段 · 最长 '+h.longest+' 条'+
    (h.sentFirst===null?'':' · 我先发 '+h.sentFirst+' 段')+
    (h.median===null?' · 暂无可核对的换人间隔':' · 换人 '+h.switches+' 次，间隔中位数 '+h.median+' 秒'):'没有非系统消息'
  return h
}
$('#gap').onchange=render
function selection(){
  const from=$('#from').value, until=$('#until').value
  if(!from || !until || from>until || from.length!==10 || until.length!==10) return []
  return days.filter(([date])=>date>=from && date<=until)
}
function calcStreak(rows){
  let cur=0,best=0,prev=null
  for(const [d] of rows){
    const t=Date.parse(d)
    cur=prev!==null&&t-prev===86400000?cur+1:1
    if(cur>best) best=cur
    prev=t
  }
  return best
}
function render() {
  const links=[$('#findings').hidden,$('#trackResult').hidden,$('#side').value,$('#topicVisual')?.hidden??true]
  clearTrack()
  clearStories()
  hide()
  highlight($('#from').value,$('#until').value)
  linkedRange($('#from').value,$('#until').value)
  const habitData=showHabits()
  showMedia()
  const rows=selection()
  const rhythmData=rows.length?rhythm(events,Date.parse($('#from').value)/1000-28800,Date.parse($('#until').value)/1000+57600):null
  showRhythm(rhythmData)
  const peak=rows.reduce((n,[,v])=>Math.max(n,v),0)
  const totalCount=rows.reduce((n,[,v])=>n+v,0)
  $('#total').textContent=totalCount.toLocaleString()
  $('#active').textContent=rows.length
  $('#peak').textContent=peak
  $('#detail').textContent=rows.length?rows[0][0]+' — '+rows.at(-1)[0]:'所选日期没有可统计的消息'
  const {hours,authors,kinds,outgoing,unknown}=combine(distribution,rows.map(([date])=>date))
  const system=kinds.get('system')??0
  const personal=totalCount-system
  const ratio=n=>personal?(100*n/personal).toFixed(1)+'%':'—'
  $('#split').textContent='系统记录 '+system+' 条 · 非系统消息 '+personal+' 条'+
    (unknown?' · 仅按发送者分组，无法确定收发方向':personal?' · 我发出 '+outgoing+'（'+ratio(outgoing)+'） · 收到 '+(personal-outgoing)+'（'+ratio(personal-outgoing)+'）':'')
  $('#types').textContent=[['text','文本'],['image','图片'],['voice','语音'],['emoji','动画表情'],['voip','通话记录'],['video','视频']]
    .map(([key,title])=>title+' '+(kinds.get(key)??0)).join('　')
  renderOverviewVisuals({
    total:totalCount,personal,outgoing,unknown,activeDays:rows.length,
    streak:calcStreak(rows),peak,voiceCount:kinds.get('voice')??0,callCount:kinds.get('voip')??0,
    kinds,from:$('#from').value,until:$('#until').value
  })
  renderDayEdgeAndHabits({rhythmData,habitData,from:$('#from').value,until:$('#until').value})
  if($('#openWrapped')) $('#openWrapped').disabled=!rows.length
  if($('#annualPosterBtn')) $('#annualPosterBtn').disabled=!days.length
  annualPoster.refresh()
  journal(rows,system,isDemo,needsReview,hours)
  if(rows.length) refreshLinked(links)
  const list=map=>Array.from(map,([k,n])=>k+' × '+n).join('，')
  $('#counts').textContent=rows.length?list(authors)+' ｜ '+list(kinds):'无数据'
  const max=Math.max(...hours)
  $('#hours').replaceChildren()
  $('#clock').textContent=max?'最活跃时段（并列取最早） '+hours.indexOf(max)+' 时 · '+max+' 条':'无数据'
  hours.forEach((n,h)=>{
    const button=document.createElement('button')
    button.title=h+' 时 · '+n+' 条'
    button.setAttribute('aria-label',button.title)
    button.style.height=(max?Math.max(3,100*n/max):3)+'%'
    button.dataset.hour=String(h)
    button.onclick=button.onfocus=button.onmouseenter=()=>$('#clock').textContent=button.title
    $('#hours').append(button)
  })
  const bars=$('#bars')
  bars.replaceChildren()
  for(const [date,count] of rows) {
    const bar=document.createElement('button')
    bar.dataset.date=date
    bar.title=date+' · '+count+' 条'
    bar.setAttribute('aria-label',bar.title)
    bar.style.height=Math.max(2,100*count/peak)+'%'
    bar.onclick=()=>range(date,date)
    bar.onfocus=bar.onmouseenter=()=>$('#detail').textContent=bar.title
    bars.append(bar)
  }
}
setupCharts(()=>days,range)
setupWrapped(requestWrapped)
annualPoster.setup()
if($('#openWrapped')) $('#openWrapped').onclick=openWrapped
let anchor
$('#bars').onpointerdown=e=>{anchor=e.target.dataset.date}
$('#bars').onpointercancel=()=>{anchor=null}
$('#bars').onpointerup=e=>{
  const end=document.elementFromPoint(e.clientX,e.clientY)?.dataset.date
  if(anchor && end && anchor!==end) range(...[anchor,end].sort())
  anchor=null
}
document.addEventListener('audio-ready',()=>{
  const rows=selection()
  const {kinds,hours}=combine(distribution,rows.map(([d])=>d))
  journal(rows,kinds.get('system')??0,isDemo,needsReview,hours)
  annualPoster.refresh()
})
$('#reset').onclick=()=>range(days[0][0],days.at(-1)[0])
$('#from').onchange=$('#until').onchange=render
$('#clear').onclick=reset
$('#stop').onclick=()=>job?.cancel()
$('#choose').onclick=()=>$('#file').click()
$('#file').onchange=e=>{if(e.target.files.length) load(e.target.files[0])}
for(const type of ['dragover','dragleave','drop']) {
  $('#drop').addEventListener(type,e=>{
    e.preventDefault()
    $('#drop').classList.toggle('over',type==='dragover')
    if(type==='drop') {
      if(e.dataTransfer.files.length===1) load(e.dataTransfer.files[0])
      else {reset();status('请一次拖入一个文件')}
    }
  })
}
$('#demo').onclick=()=>{
  const rows=[JSON.stringify({metadata:{application:'Moect',session:'synthetic'}})]
  for(let i=0;i<30;i++) for(let j=0;j<1+(i*17)%23;j++) {
    rows.push(JSON.stringify({create_time:1767225600+i*86400+j*1800,is_sender:j%2===1,sender_wxid:j%2?'A':'B',kind:'text',text:'合成样本'}))
  }
  load(new Blob([rows.join('\n')]),true)
}
if($('#aboutOpenBtn')) $('#aboutOpenBtn').onclick=()=>{
  const box=$('#aboutPaper')
  if(!box) return
  box.open=true
  box.scrollIntoView({behavior:'smooth',block:'nearest'})
}
if($('#footerCreatorBtn')) $('#footerCreatorBtn').onclick=()=>{
  const btn=$('#footerCreatorBtn'),drawer=$('#creatorDrawer')
  if(!btn||!drawer) return
  const show=drawer.hidden
  drawer.hidden=!show
  btn.setAttribute('aria-expanded',String(show))
  if(show) drawer.scrollIntoView({behavior:'smooth',block:'nearest'})
}
if($('#aboutTryDemo')) $('#aboutTryDemo').onclick=()=>$('#demoRich')?.click()
if($('#demoRich')) $('#demoRich').onclick=()=>{
  const rows=[JSON.stringify({metadata:{application:'Moect',session:'rich-synthetic'}})]
  const base=1754006400 // 2025-08-01T00:00:00Z
  const phrasesMe=['早安宝宝，今天记得吃早饭 ☀️','哈哈太好笑了 😂😂','晚安，早点休息呀 🌙','吃饭了吗？我刚下班到家 🍚','想你了，周末一起去吃饭吧 ❤️','加油，辛苦了！记得喝水 💪','好呀，等我五分钟出门 🌸','在学习呢，论文快写完了 📖']
  const phrasesPartner=['早安！我已经起床啦 🥰','嗯嗯好呀，我想吃火锅 🍲','哈哈哈哈真的假的 😂','晚安好梦，抱抱 🤗','我也好想你呀，快见面吧 ❤️','路上小心，到了告诉我 🥺','好滴！我带了奶茶在路上 🧋','今天开心吗？抱抱 🌸']
  let seed=42
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  for(let day=0;day<180;day++){
    if(day===45||day===112||day===113) continue // 制造几次 24h+ 沉默以触发破冰达人
    const count=4+Math.floor(rnd()*14)
    let t=base+day*86400+(day%4===0?82800:25200)+Math.floor(rnd()*3600)
    for(let k=0;k<count;k++){
      const me=(day+k)%2===0 ? rnd()<0.55 : rnd()<0.42
      const r=rnd()
      const kind=r<0.74?'text':r<0.85?'emoji':r<0.93?'image':r<0.98?'voice':'voip'
      const pool=me?phrasesMe:phrasesPartner
      const text=kind==='text'?pool[(day+k+Math.floor(rnd()*pool.length))%pool.length]:undefined
      rows.push(JSON.stringify({
        create_time:t,
        is_sender:me,
        sender_wxid:me?'me_01':'partner_02',
        kind,
        ...(text?{text}:{})
      }))
      t+=k===Math.floor(count/2)?3600+Math.floor(rnd()*5400):(rnd()<0.55?18+Math.floor(rnd()*38):120+Math.floor(rnd()*1000))
    }
  }
  load(new Blob([rows.join('\n')]),true)
}
const labels={ZIP_LIMIT:'压缩包超出大小、数量或压缩率限制',MULTIPLE_FILES:'有多个候选文件，请在本地解压后单独选择',NO_CHAT_FILE:'未找到 JSON、JSONL 或 CSV',MULTIPLE_SESSIONS:'包含多个会话，请分别导出'}
async function load(file,demo=false) {
  reset()
  status('正在本地读取并核对…')
  $('progress').hidden=$('#stop').hidden=false
  $('progress').removeAttribute('value')
  const current=job=importLocal(file,(read,size)=>{$('progress').value=read/size})
  try {
    const r=await current.result
    if(current!==job) return
    status((demo?'合成样本 · ':'')+r.format+' · '+(r.needsReview?'需要核对':'内部核对通过'))
    const issues=new Set(r.issues)
    $('#audit').textContent='源记录 '+r.source.rows+' 条，纳入 '+r.summary.total+' 条。'+
      (r.checks.declared===null?'无导出总数可对照。':'声明总数 '+r.source.declared+'。')+
      (issues.has('WEAK_IDENTITY')?'显示名可能重复或变化，不能确定实际人数。':'')+[...issues].join(' / ')
    events=r.events
    distribution=r.days
    days=Object.entries(r.summary.daily)
    isDemo=demo
    needsReview=r.needsReview
    setMedia(r.media)
    setSource(file,days)
    attach(file)
    calendar(days,range)
    $('article').hidden=false
    $('#reset').disabled=!days.length
    if(days.length) $('#reset').click()
    else render()
  } catch(e) {
    if(current===job) status(e.name==='AbortError'?'已取消':labels[e.message]??'无法导入，请检查文件格式。'+e.message)
  } finally {
    if(current===job) {job=null; $('progress').hidden=$('#stop').hidden=true}
  }
}
