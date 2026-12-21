import {setupCharts,linkedRange,resetCharts,resetAllViews} from './charts.js'
import {journal,clearJournal,setSource,setJournalLoader} from './journal.js'
import {setMedia,showMedia,getMediaSnapshot} from './media-view.js'
import {clearTrack} from './phrase-view.js'
import {clearStories} from './story-view.js'
import {attach,hide,cancelRangeQueries,refreshLinked,requestWrapped,requestAnnual} from './explorer.js'
import {calendar,highlight} from './calendar.js'
import {rhythm} from './rhythm.js'
import {showRhythm} from './rhythm-view.js'
import {habitDetails} from './habits.js'
import {combine} from './distribution.js'
import {importLocal} from './client.js'
import {renderOverviewVisuals,renderDayEdgeAndHabits,getSideLabels} from './overview-view.js'
import {setupWrapped,openWrapped,closeWrapped} from './wrapped.js'
import {createAnnualPosterController} from './annual-poster.js'
import {parseQuickChatText} from './csv.js'
import {summarizeParticipants} from './badges-core.js'
const $=s=>document.querySelector(s)
const status=text=>$('#status').textContent=text
let isDemo,needsReview,job,events,days=[],distribution=new Map(),lastAuthorCount=0
const openFold=el=>{
  let node=el
  while(node){
    const d=node.closest?.('details.appleFold')
    if(!d) break
    d.open=true
    node=d.parentElement
  }
}
const annualPoster=createAnnualPosterController({
  getContext:()=>{const {media,measured}=getMediaSnapshot();return {days,distribution,events,gap:Number($('#gap')?.value||60),media,measured}},
  requestAnnual
})
setJournalLoader((done,fail)=>requestWrapped(done,fail,'journal'))
const PREFS_KEY='lovepaper:prefs:v1'
const HEX_COLOR=/^#[0-9a-fA-F]{6}$/
function loadPrefs(){
  try{
    const raw=localStorage.getItem(PREFS_KEY)
    if(!raw) return
    const p=JSON.parse(raw)
    if(HEX_COLOR.test(p?.primary) && $('#primary')) $('#primary').value=p.primary
    if(HEX_COLOR.test(p?.secondary) && $('#secondary')) $('#secondary').value=p.secondary
    if(typeof p?.me==='string' && $('#labelMe')) $('#labelMe').value=p.me.slice(0,16)
    if(typeof p?.other==='string' && $('#labelOther')) $('#labelOther').value=p.other.slice(0,16)
  }catch{}
}
function savePrefs(){
  try{
    localStorage.setItem(PREFS_KEY,JSON.stringify({
      primary:$('#primary')?.value||'#356a90',
      secondary:$('#secondary')?.value||'#b84969',
      me:($('#labelMe')?.value||'').slice(0,16),
      other:($('#labelOther')?.value||'').slice(0,16)
    }))
  }catch{}
}
loadPrefs()
document.addEventListener('colors-change',savePrefs)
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
  for(const d of document.querySelectorAll('details.appleFold')) d.open=d.hasAttribute('data-default-open')
  const countDetails=$('#counts')?.closest('details');if(countDetails) countDetails.open=false
  $('#bars').replaceChildren()
  for(const id of ['counts','audit','total','active','peak','kpiStreak','kpiVoice','kpiCalls','detail','split','types']) if($('#'+id)) $('#'+id).textContent=''
  for(const id of ['splitVisual','compositionVisual','habitCards','awardsVisual','dayEdgeVisual','sideCompositionVisual']) if($('#'+id)){$('#'+id).replaceChildren();$('#'+id).hidden=true}
  for(const id of ['file','from','until','wrappedHeadline']) if($('#'+id)) $('#'+id).value=''
  if($('#quickTextPanel')) $('#quickTextPanel').hidden=true
  if($('#quickTextStatus')) $('#quickTextStatus').textContent=''
  status('')
}
function range(a,b) {
  $('#from').value=a
  $('#until').value=b
  render()
}
function resolvePageLabels(authorCount){
  const raw=getSideLabels()
  const customOther=Boolean($('#labelOther')?.value?.trim())
  const other=(authorCount>=3&&!customOther)?`其他 ${authorCount-1} 人`:raw.other
  return {me:raw.me,other}
}
function showHabits(authorCount=lastAuthorCount) {
  if(!events) return null
  const start=Date.parse($('#from').value+'T00:00:00+08:00')/1000
  const end=Date.parse($('#until').value+'T00:00:00+08:00')/1000+86400
  if(!(end>start)) { $('#habits').textContent='请选择有效日期'; return null }
  const h=habitDetails(events,Number($('#gap').value),start,end)
  const {me}=resolvePageLabels(authorCount)
  const meLead=me==='我'?'我先发':me+'先发'
  const groupNote=authorCount>=3?` · 群聊模式（${authorCount} 人）`:''
  $('#habits').textContent=h.sessions?h.sessions+' 段 · 最长 '+h.longest+' 条'+
    (h.sentFirst===null?'':' · '+meLead+' '+h.sentFirst+' 段')+
    (h.median===null?' · 暂无可核对的换人间隔':' · 换人 '+h.switches+' 次，间隔中位数 '+h.median+' 秒')+groupNote:'没有非系统消息'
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
  cancelRangeQueries()
  clearTrack()
  clearStories()
  hide()
  highlight($('#from').value,$('#until').value)
  linkedRange($('#from').value,$('#until').value)
  const rows=selection()
  const {hours,authors,kinds,outgoing,unknown}=combine(distribution,rows.map(([date])=>date))
  const groupInfo=summarizeParticipants(authors)
  lastAuthorCount=groupInfo.authorCount
  document.documentElement.dataset.isGroup=groupInfo.isGroup?'yes':'no'
  document.documentElement.dataset.groupCount=String(groupInfo.authorCount||0)
  if($('#labelOther')) $('#labelOther').placeholder=groupInfo.isGroup?`默认：其他 ${groupInfo.authorCount-1} 人`:'默认：收到'
  const habitData=showHabits(groupInfo.authorCount)
  showMedia()
  const rhythmData=rows.length?rhythm(events,Date.parse($('#from').value)/1000-28800,Date.parse($('#until').value)/1000+57600):null
  showRhythm(rhythmData)
  const peak=rows.reduce((n,[,v])=>Math.max(n,v),0)
  const totalCount=rows.reduce((n,[,v])=>n+v,0)
  $('#total').textContent=totalCount.toLocaleString()
  $('#active').textContent=rows.length
  $('#peak').textContent=peak
  const detailMsg=rows.length===1?'已筛选单日 '+rows[0][0]+' · '+rows[0][1]+' 条（点击右上角「全部」返回全部日期）':rows.length?rows[0][0]+' — '+rows.at(-1)[0]:'所选日期没有可统计的消息'
  $('#detail').textContent=detailMsg
  $('#detail').dataset.defaultText=detailMsg
  const system=kinds.get('system')??0
  const personal=totalCount-system
  const ratio=n=>personal?(100*n/personal).toFixed(1)+'%':'—'
  const {me,other}=resolvePageLabels(groupInfo.authorCount)
  const meOutLabel=me==='我'?'我发出':me
  $('#split').textContent='系统记录 '+system+' 条 · 非系统消息 '+personal+' 条'+
    (unknown?' · 仅按发送者分组，无法确定收发方向':personal?' · '+meOutLabel+' '+outgoing+'（'+ratio(outgoing)+'） · '+other+' '+(personal-outgoing)+'（'+ratio(personal-outgoing)+'）':'')
  $('#types').textContent=[['text','文本'],['image','图片'],['voice','语音'],['emoji','动画表情'],['voip','通话记录'],['video','视频']]
    .map(([key,title])=>title+' '+(kinds.get(key)??0)).join(' · ')
  renderOverviewVisuals({
    total:totalCount,personal,outgoing,unknown,activeDays:rows.length,
    streak:calcStreak(rows),peak,voiceCount:kinds.get('voice')??0,callCount:kinds.get('voip')??0,
    kinds,from:$('#from').value,until:$('#until').value,authors
  })
  renderDayEdgeAndHabits({rhythmData,habitData,from:$('#from').value,until:$('#until').value,authors})
  if($('#openWrapped')) $('#openWrapped').disabled=!rows.length
  if($('#annualPosterBtn')) $('#annualPosterBtn').disabled=!days.length
  annualPoster.refresh()
  journal(rows,system,isDemo,needsReview,hours)
  if(rows.length) refreshLinked(links)
  const list=map=>Array.from(map,([k,n])=>k+' × '+n).join('，')
  $('#counts').textContent=rows.length?list(authors)+' ｜ '+list(kinds):'无数据'
  const max=Math.max(...hours)
  $('#hours').replaceChildren()
  const clockMsg=max?'最活跃时段（并列取最早） '+hours.indexOf(max)+' 时 · '+max+' 条':'无数据'
  $('#clock').textContent=clockMsg
  $('#clock').dataset.defaultText=clockMsg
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
  bars.dataset.count=String(rows.length)
  bars.dataset.few=rows.length<=12?'1':'0'
  for(const [date,count] of rows) {
    const bar=document.createElement('button')
    bar.dataset.date=date
    bar.title=date+' · '+count+' 条'
    bar.setAttribute('aria-label',bar.title)
    bar.style.height=Math.max(2,100*count/peak)+'%'
    bar.onclick=()=>{if(barsDragged){barsDragged=false;return}range(date,date)}
    bar.onfocus=bar.onmouseenter=()=>$('#detail').textContent=bar.title
    bars.append(bar)
  }
}
setupCharts(()=>days,range)
setupWrapped(requestWrapped)
annualPoster.setup()
if($('#openWrapped')) $('#openWrapped').onclick=openWrapped
let anchor,barsDragged=false
$('#bars').onpointerdown=e=>{anchor=e.target.dataset.date;barsDragged=false}
$('#bars').onpointercancel=()=>{anchor=null;barsDragged=false}
$('#bars').onpointerup=e=>{
  const end=document.elementFromPoint(e.clientX,e.clientY)?.dataset.date
  if(anchor && end && anchor!==end){barsDragged=true;range(...[anchor,end].sort())}
  anchor=null
}
document.addEventListener('pointerup',e=>{if(!$('#bars')?.contains(e.target)) anchor=null})
document.addEventListener('pointercancel',()=>{anchor=null;barsDragged=false})
window.addEventListener('blur',()=>{anchor=null;barsDragged=false})
document.addEventListener('audio-ready',()=>{
  const rows=selection()
  const {kinds,hours}=combine(distribution,rows.map(([d])=>d))
  journal(rows,kinds.get('system')??0,isDemo,needsReview,hours)
  annualPoster.refresh()
})
$('#reset').onclick=()=>{if(!days.length) return;resetAllViews();range(days[0][0],days.at(-1)[0])}
$('#from').onchange=$('#until').onchange=render
$('#clear').onclick=reset
$('#stop').onclick=()=>job?.cancel()
let labelSyncTimer=null
const syncLabels=()=>{
  clearTimeout(labelSyncTimer)
  labelSyncTimer=null
  savePrefs()
  if(!days.length && !events) return
  const rows=selection()
  const totalCount=rows.reduce((n,[,v])=>n+v,0)
  const {authors,kinds,outgoing,unknown}=combine(distribution,rows.map(([date])=>date))
  const groupInfo=summarizeParticipants(authors)
  lastAuthorCount=groupInfo.authorCount
  if($('#labelOther')) $('#labelOther').placeholder=groupInfo.isGroup?`默认：其他 ${groupInfo.authorCount-1} 人`:'默认：收到'
  showHabits(groupInfo.authorCount)
  const system=kinds.get('system')??0
  const personal=totalCount-system
  const ratio=n=>personal?(100*n/personal).toFixed(1)+'%':'—'
  const {me,other}=resolvePageLabels(groupInfo.authorCount)
  const meOutLabel=me==='我'?'我发出':me
  $('#split').textContent='系统记录 '+system+' 条 · 非系统消息 '+personal+' 条'+
    (unknown?' · 仅按发送者分组，无法确定收发方向':personal?' · '+meOutLabel+' '+outgoing+'（'+ratio(outgoing)+'） · '+other+' '+(personal-outgoing)+'（'+ratio(personal-outgoing)+'）':'')
  document.dispatchEvent(new Event('labels-change'))
}
const scheduleSyncLabels=()=>{
  clearTimeout(labelSyncTimer)
  labelSyncTimer=setTimeout(syncLabels,140)
}
$('#labelMe')?.addEventListener('input',scheduleSyncLabels)
$('#labelOther')?.addEventListener('input',scheduleSyncLabels)
$('#labelMe')?.addEventListener('blur',syncLabels)
$('#labelOther')?.addEventListener('blur',syncLabels)
$('#resetLabels')?.addEventListener('click',()=>{
  if($('#labelMe')) $('#labelMe').value=''
  if($('#labelOther')) $('#labelOther').value=''
  syncLabels()
})
const analysisNav=document.querySelector('article > nav')
const analysisLinks=analysisNav?[...analysisNav.querySelectorAll('a[href^="#"]')]:[]
const backToTopBtn=$('#backToTop')
let navSpyRaf=0
let navClickLockUntil=0
function setActiveNavLink(activeLink,{center=false}={}){
  if(!activeLink) return
  for(const a of analysisLinks){
    if(a===activeLink) a.setAttribute('aria-current','location')
    else a.removeAttribute('aria-current')
  }
  if(center && analysisNav && analysisNav.scrollWidth>analysisNav.clientWidth+4){
    const targetLeft=activeLink.offsetLeft-(analysisNav.clientWidth-activeLink.offsetWidth)/2
    analysisNav.scrollTo({left:Math.max(0,targetLeft),behavior:'smooth'})
  }
}
function syncAnalysisNav(){
  const article=$('article')
  const visible=Boolean(article && !article.hidden)
  if(backToTopBtn) backToTopBtn.hidden=!visible || window.scrollY<420
  if(!visible || !analysisLinks.length) return
  for(const a of analysisLinks){
    const target=document.querySelector(a.getAttribute('href'))
    const hiddenPanel=!target || (target.hidden && !target.closest('details'))
    a.hidden=hiddenPanel
  }
  if(Date.now()<navClickLockUntil) return
  const anchorY=120
  let current=analysisLinks.find(a=>!a.hidden)
  for(const a of analysisLinks){
    if(a.hidden) continue
    const target=document.querySelector(a.getAttribute('href'))
    if(!target) continue
    const fold=target.closest('details.appleFold')
    const el=fold && !fold.open ? fold : target
    const top=el.getBoundingClientRect().top
    if(top<=anchorY) current=a
  }
  if(current && current.getAttribute('aria-current')!=='location'){
    setActiveNavLink(current,{center:true})
  }
}
function scheduleNavSpy(){
  if(navSpyRaf) return
  navSpyRaf=requestAnimationFrame(()=>{
    navSpyRaf=0
    syncAnalysisNav()
  })
}
window.addEventListener('scroll',scheduleNavSpy,{passive:true})
window.addEventListener('resize',scheduleNavSpy,{passive:true})
if(backToTopBtn){
  backToTopBtn.addEventListener('click',()=>{
    window.scrollTo({top:0,behavior:'smooth'})
    setActiveNavLink(analysisLinks[0],{center:true})
  })
}
for(const link of document.querySelectorAll('nav a')){
  link.addEventListener('click',e=>{
    const href=link.getAttribute('href')
    if(!href?.startsWith('#')) return
    const target=document.querySelector(href)
    if(!target) return
    e.preventDefault()
    openFold(target)
    navClickLockUntil=Date.now()+650
    for(const a of document.querySelectorAll('nav a')) a.removeAttribute('aria-current')
    link.setAttribute('aria-current','location')
    if(analysisLinks.includes(link)) setActiveNavLink(link,{center:true})
    target.scrollIntoView({behavior:'smooth',block:'start'})
  })
}
const articleEl=$('article')
if(articleEl && typeof MutationObserver!=='undefined'){
  new MutationObserver(scheduleNavSpy).observe(articleEl,{attributes:true,attributeFilter:['hidden'],subtree:false})
}
const rhythmPanelEl=$('#rhythmPanel')
if(rhythmPanelEl && typeof MutationObserver!=='undefined'){
  new MutationObserver(scheduleNavSpy).observe(rhythmPanelEl,{attributes:true,attributeFilter:['hidden']})
}
document.addEventListener('click',e=>{
  const ctrl=e.target?.closest?.('button,input,select,textarea')
  if(ctrl && !ctrl.closest('summary')) openFold(ctrl)
},true)
$('#choose').onclick=()=>$('#file').click()
$('#file').onchange=e=>{
  const picked=e.target.files?.[0]
  e.target.value=''
  if(picked) load(picked)
}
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
for(const link of document.querySelectorAll('.topNav a[href^="#"]')){
  const section=document.getElementById(link.hash.slice(1))
  if(!section) continue
  if(location.hash===link.hash) section.open=true
  link.addEventListener('click',()=>{section.open=true})
}
for(const btn of document.querySelectorAll('[data-launch-demo]')){
  btn.addEventListener('click',()=>loadRichDemo(btn.dataset.launchDemo||null))
}
{
  const stageTabs=[...document.querySelectorAll('.heroStageTab')]
  const stagePanes=[...document.querySelectorAll('.heroStagePane')]
  const stageTry=$('#heroStageTry')
  const stageLabels={journal:'用样刊打开纪念刊 →',poster:'用样刊生成海报 →',wrapped:'用样刊放映故事 →'}
  const selectStage=key=>{
    for(const t of stageTabs) t.setAttribute('aria-selected',String(t.dataset.stage===key))
    for(const p of stagePanes) p.hidden=p.dataset.stagePane!==key
    if(stageTry){stageTry.dataset.stageTry=key;stageTry.textContent=stageLabels[key]||'用样刊试做此版式 →'}
  }
  for(const tab of stageTabs){
    tab.addEventListener('click',()=>selectStage(tab.dataset.stage))
    tab.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft') return
      const i=stageTabs.indexOf(tab)
      const next=stageTabs[(i+(e.key==='ArrowRight'?1:-1)+stageTabs.length)%stageTabs.length]
      selectStage(next.dataset.stage)
      next.focus()
    })
  }
  stageTry?.addEventListener('click',()=>loadRichDemo(stageTry.dataset.stageTry||'poster'))
}
if($('#footerCreatorBtn')) $('#footerCreatorBtn').onclick=()=>{
  const btn=$('#footerCreatorBtn'),drawer=$('#creatorDrawer')
  if(!btn||!drawer) return
  const show=drawer.hidden
  drawer.hidden=!show
  btn.setAttribute('aria-expanded',String(show))
  if(show) drawer.scrollIntoView({behavior:'smooth',block:'nearest'})
}
function loadRichDemo(targetStudio=null){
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
  load(new Blob([rows.join('\n')]),true,null,targetStudio)
}
if($('#aboutTryDemo')) $('#aboutTryDemo').onclick=()=>loadRichDemo()
if($('#demoRich')) $('#demoRich').onclick=()=>loadRichDemo()
if($('#demoGroup')) $('#demoGroup').onclick=()=>{
  const rows=[JSON.stringify({metadata:{application:'Moect',session:'group-synthetic'}})]
  const base=1756684800 // 2025-09-01T00:00:00Z
  const members=['me_01','friend_a','friend_b','friend_c']
  const topics=[
    '早安大家！今天天气不错☀️，准备出门跑步去',
    '刚到公司加班开会，需求又改了一版有点累',
    '晚上一起去吃火锅还是烤肉？我买了奶茶',
    '周末打算去看电影或者刷剧，有没有好推荐',
    '我刚下单了一个超好用的耳机，性价比不错',
    '昨晚睡太晚了，今天一定要早点晚安休息',
    '我家小猫今天特别可爱，拍了好多照片哈哈',
    '下周三我们约个饭吧，先定一下时间和地点',
    '朋友聚会笑死我了 😂，下次带你们一起去玩',
    '心情有点小低落，幸好有大家听我吐槽抱抱'
  ]
  let seed=2025
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  for(let day=0;day<90;day++){
    if(day===22||day===58) continue
    const count=6+Math.floor(rnd()*12)
    let t=base+day*86400+(day%5===0?82800:28800)+Math.floor(rnd()*3600)
    for(let k=0;k<count;k++){
      const pick=rnd()
      const idx=pick<0.32?0:pick<0.60?1:pick<0.82?2:3
      const sender=members[idx]
      const r=rnd()
      const kind=r<0.74?'text':r<0.84?'emoji':r<0.92?'image':r<0.97?'voice':'voip'
      const text=kind==='text'?topics[(day+k+Math.floor(rnd()*topics.length))%topics.length]:undefined
      rows.push(JSON.stringify({
        create_time:t,
        is_sender:idx===0,
        sender_wxid:sender,
        kind,
        ...(text?{text}:{})
      }))
      t+=k===Math.floor(count/2)?3600+Math.floor(rnd()*4200):(rnd()<0.5?20+Math.floor(rnd()*40):180+Math.floor(rnd()*900))
    }
  }
  load(new Blob([rows.join('\n')]),true)
}
if(/MicroMessenger/i.test(navigator.userAgent) && $('#wechatWarn')) $('#wechatWarn').hidden=false
$('#wechatWarnClose')?.addEventListener('click',()=>{if($('#wechatWarn')) $('#wechatWarn').hidden=true})
$('#quickTextBtn')?.addEventListener('click',()=>{
  const panel=$('#quickTextPanel')
  if(!panel) return
  const show=panel.hidden
  panel.hidden=!show
  if(show) ($('#quickTextInput')?.value.trim()?$('#quickTextInput'):$('#quickMe'))?.focus()
})
$('#quickTextClose')?.addEventListener('click',()=>{if($('#quickTextPanel')) $('#quickTextPanel').hidden=true})
$('#quickTextSample')?.addEventListener('click',()=>{
  if($('#quickMe')) $('#quickMe').value='阿明'
  if($('#quickOther')) $('#quickOther').value='小夏'
  if($('#quickTextInput')) $('#quickTextInput').value=[
    '阿明 2025-05-20 08:15:00',
    '早安！今天出门带伞了吗 ☀️',
    '',
    '小夏 2025-05-20 08:17:00',
    '带啦，刚挤上地铁～晚上想吃热乎的火锅 🍲',
    '',
    '阿明 2025-05-20 12:31:00',
    '[图片]',
    '路过楼下买了你喜欢的草莓大福 🍓',
    '',
    '小夏 2025-05-20 12:33:00',
    '哈哈哈哈太懂我了 😂😂',
    '',
    '小夏 2025-05-20 23:12:00',
    '到家了，晚安好梦 🌙',
    '',
    '阿明 2025-05-20 23:14:00',
    '晚安，明天见 ❤️'
  ].join('\n')
  if($('#quickTextStatus')) $('#quickTextStatus').textContent=''
})
$('#quickTextBuild')?.addEventListener('click',()=>{
  const raw=$('#quickTextInput')?.value??''
  const typedMe=$('#quickMe')?.value.trim()||''
  const typedOther=$('#quickOther')?.value.trim()||''
  const meName=typedMe||$('#labelMe')?.value.trim()||'我'
  const otherName=typedOther||$('#labelOther')?.value.trim()||'对方'
  try {
    const messages=parseQuickChatText(raw,{meName,otherName})
    if($('#quickTextStatus')) $('#quickTextStatus').textContent=''
    const payload=JSON.stringify({metadata:{application:'Moect',session:'quick-text'},messages,count:messages.length})
    const presetLabels=(typedMe||typedOther)?{...(typedMe?{me:typedMe}:{}),...(typedOther?{other:typedOther}:{})}:null
    load(new Blob([payload]),false,presetLabels)
  } catch(e) {
    if($('#quickTextStatus')) $('#quickTextStatus').textContent=e.message==='EMPTY_QUICK_TEXT'?'请先粘贴或输入至少一条聊天内容。':'解析失败：'+e.message
  }
})
const labels={ZIP_LIMIT:'压缩包超出大小、数量或压缩率限制',MULTIPLE_FILES:'有多个候选文件，请在本地解压后单独选择',NO_CHAT_FILE:'未找到 JSON、JSONL 或 CSV',MULTIPLE_SESSIONS:'包含多个会话，请分别导出'}
async function load(file,demo=false,presetLabels=null,targetStudio=null) {
  reset()
  if(presetLabels?.me && $('#labelMe')) $('#labelMe').value=presetLabels.me
  if(presetLabels?.other && $('#labelOther')) $('#labelOther').value=presetLabels.other
  if(presetLabels) savePrefs()
  status('正在本地读取并核对…')
  $('progress').hidden=$('#stop').hidden=false
  $('progress').removeAttribute('value')
  const current=job=importLocal(file,(read,size)=>{if(current===job && size>0) $('progress').value=read/size})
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
    if(targetStudio==='poster') $('#annualPosterBtn')?.click()
    else if(targetStudio==='wrapped') $('#openWrapped')?.click()
    else if(targetStudio==='journal') $('#print')?.click()
  } catch(e) {
    if(current===job) status(e.name==='AbortError'?'已取消':labels[e.message]??'无法导入，请检查文件格式。'+e.message)
  } finally {
    if(current===job) {job=null; $('progress').hidden=$('#stop').hidden=true}
  }
}
