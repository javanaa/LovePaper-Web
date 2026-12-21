import {arrange,paginate} from './layout.js'
import {applyColors} from './charts.js'
import {getRhythmSnapshot} from './rhythm-view.js'
import {pack,unpackProject,hydrate,validateProject} from './project.js'
import {audioState,validateAudio,restoreAudio} from './media-view.js'
import {appendAlbum,clearAlbum,albumState,replaceAlbum} from './album.js'
import {fingerprint,validateDraft,download} from './draft.js'
import {makeWordAsync} from './word.js'
import {getSideLabels,getBadgeState,getVisualSnapshot} from './overview-view.js'
import {renderBadgeGlyphSVG} from './badges-core.js'
import {stepSpring,SPRING_PRESETS,moveGroupOrder} from './spring.js'
import {normalizeStudioStyle,formatTwoColumnTracks,clampPageIndex,describeSheetLabel,computeSwipeDirection} from './journal-core.js'
import {
  journalPalette,buildOverviewStatsRow,buildFig1OverviewSVG,
  buildFig2TimeFingerprintSVG,buildFig3HabitsSVG,buildFig4MemorySVG,
  buildPaperMeta,buildAbstractParagraph,buildSheet1Prose,
  buildTimeAnalysisProse,buildHabitsAnalysisProse,buildMemoryAnalysisProse,
  buildClosingSections,buildBackCoverCrestSVG,buildBackCoverData
} from './journal-figures.js'
const $=q=>document.querySelector(q)
const fmt=n=>n.toLocaleString('en-US')
function add(parent,tag,text,cls=''){
  const item=document.createElement(tag)
  item.className=cls
  item.textContent=text
  parent.append(item)
  return item
}
function mountSvg(parent,markup){
  const wrap=document.createElement('div')
  wrap.className='natureFigSvg'
  try{
    const doc=new DOMParser().parseFromString(markup,'image/svg+xml')
    const el=doc.documentElement
    if(el && el.nodeName.toLowerCase()==='svg'){
      wrap.append(document.importNode(el,true))
    }
  }catch{}
  parent.append(wrap)
  return wrap
}
function addFigLegend(parent,figNum,title,detail,prefix='Fig.'){
  const p=add(parent,'p','','natureFigLegend')
  const b=document.createElement('strong')
  b.className='natureFigTag'
  b.textContent=`${prefix} ${figNum}｜${title}。`
  p.append(b,document.createTextNode(detail))
  return p
}
function addBookTable(parent,captionText,headers,rows){
  const wrap=add(parent,'div','','natureTableWrap')
  if(captionText) add(wrap,'p',captionText,'natureTableCap')
  const table=document.createElement('table')
  table.className='natureTable'
  const thead=document.createElement('thead')
  const thr=document.createElement('tr')
  for(const h of headers) add(thr,'th',h)
  thead.append(thr)
  table.append(thead)
  const tbody=document.createElement('tbody')
  for(const r of rows){
    const tr=document.createElement('tr')
    r.forEach((cell,i)=>{
      add(tr,'td',cell,i===0?'natureTdKey':i===1?'natureTdVal':'natureTdDesc')
    })
    tbody.append(tr)
  }
  table.append(tbody)
  wrap.append(table)
  return wrap
}
function makeRunningMast(meta,pageNumText){
  const m=document.createElement('div')
  m.className='mast natureRunningMast'
  const left=add(m,'span','','natureRunLeft')
  const b=add(left,'b','LovePaper')
  b.className='natureRunMark'
  add(left,'span',`  |  ${meta.volLine}  |  Conversation Monograph`,'natureRunMeta')
  add(m,'span',`${meta.articleType}  /  ${pageNumText}`,'natureRunRight')
  return m
}
let included={quotes:0,photos:0,stories:0}
let snapshot,source,keyPromise,availableDates
let annualLoader=null,memoryData=null,memoryKey='',memoryLoading=false,memoryReqSeq=0
export function setJournalLoader(fn){
  annualLoader=typeof fn==='function'?fn:null
}
export function setSource(file,dates=[]){
  availableDates=dates
  source=file
  keyPromise=null
  memoryData=null
  memoryKey=''
  memoryLoading=false
  memoryReqSeq++
}
function getCurrentMemoryKey(){
  return `${$('#from')?.value||''}|${$('#until')?.value||''}|${source?.size||0}|${source?.name||''}`
}
function ensureMemoryData(){
  if(!annualLoader || $('#studio')?.hidden) return
  const key=getCurrentMemoryKey()
  if(key!==memoryKey){
    memoryData=null
    memoryLoading=false
    memoryKey=key
    memoryReqSeq++
  }
  if(!$('#withTypes')?.checked) return
  if(memoryData || memoryLoading) return
  memoryLoading=true
  const seq=++memoryReqSeq
  annualLoader(data=>{
    if(seq!==memoryReqSeq) return
    memoryLoading=false
    memoryData=data||null
    if(!memoryData){fit();return}
    refresh()
  },()=>{
    if(seq!==memoryReqSeq) return
    memoryLoading=false
    fit()
  })
}
const getKey=()=>keyPromise??=fingerprint(source)
const original=['时间分布','峰值日期','通话与语音']
const pageNames={main:'卷首总览（Fig. 1）',hours:'时间指纹（Fig. 2）',rhythm:'交流习惯（Fig. 3）',types:'话题记忆（Fig. 4）',badges:'印记图版（Fig. 5）',album:'原话、照片与故事'}
const expandedGroups=new Set()
function makeActionSpan(cls,text,label,handler){
  const el=document.createElement('span')
  el.className=cls
  el.setAttribute('role','button')
  el.tabIndex=0
  if(text)el.textContent=text
  if(label)el.setAttribute('aria-label',label)
  el.onclick=e=>{
    e.stopPropagation()
    handler()
  }
  el.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault()
      e.stopPropagation()
      handler()
    }
  }
  return el
}
function chevronSvg(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 12 12')
  svg.setAttribute('width','11')
  svg.setAttribute('height','11')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d','M2.5 4.25L6 7.75l3.5-3.5')
  path.setAttribute('fill','none')
  path.setAttribute('stroke','currentColor')
  path.setAttribute('stroke-width','1.6')
  path.setAttribute('stroke-linecap','round')
  path.setAttribute('stroke-linejoin','round')
  svg.append(path)
  return svg
}
function pinTopSvg(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 12 12')
  svg.setAttribute('width','12')
  svg.setAttribute('height','12')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d','M2.5 2.5h7M6 4.5v5.5M3.5 7L6 4.5L8.5 7')
  path.setAttribute('fill','none')
  path.setAttribute('stroke','currentColor')
  path.setAttribute('stroke-width','1.45')
  path.setAttribute('stroke-linecap','round')
  path.setAttribute('stroke-linejoin','round')
  svg.append(path)
  return svg
}
let activePageIndex=0,singlePageMode=false,userPickedViewMode=false
function syncJournalPager(){
  const book=$('#journal')
  const pager=$('#journalPager')
  if(!book||!pager) return
  const sheets=[...book.children]
  const total=sheets.length
  pager.hidden=!total
  if(!total) return
  activePageIndex=clampPageIndex(activePageIndex,total)
  sheets.forEach((sheet,idx)=>sheet.classList.toggle('is-active-page',idx===activePageIndex))
  const select=$('#journalPageSelect')
  const strip=$('#journalPageStrip')
  const totalEl=$('#journalPageTotal')
  const prev=$('#journalPrevPage')
  const next=$('#journalNextPage')
  if(totalEl) totalEl.textContent='/ '+String(total).padStart(2,'0')+' 页'
  if(select){
    select.replaceChildren()
    sheets.forEach((sheet,idx)=>{
      const label=describeSheetLabel({
        group:sheet.dataset.group||'',
        isStory:sheet.classList.contains('storyPage'),
        isMemory:sheet.classList.contains('memoryPage'),
        title:sheet.querySelector('h1')?.textContent||''
      },idx)
      select.add(new Option(label,String(idx)))
    })
    select.value=String(activePageIndex)
  }
  if(strip){
    strip.replaceChildren()
    sheets.forEach((sheet,idx)=>{
      const btn=document.createElement('button')
      btn.type='button'
      btn.className='journalPageChip'
      btn.textContent=String(idx+1).padStart(2,'0')
      const desc=describeSheetLabel({
        group:sheet.dataset.group||'',
        isStory:sheet.classList.contains('storyPage'),
        isMemory:sheet.classList.contains('memoryPage'),
        title:sheet.querySelector('h1')?.textContent||''
      },idx)
      btn.title=desc
      btn.setAttribute('aria-label','跳至第 '+desc)
      if(idx===activePageIndex) btn.setAttribute('aria-current','page')
      btn.onclick=()=>jumpToJournalPage(idx)
      strip.append(btn)
    })
  }
  if(prev) prev.disabled=activePageIndex<=0
  if(next) next.disabled=activePageIndex>=total-1
}
function jumpToJournalPage(index,{pulse=true,scroll=true}={}){
  const paper=$('#journal')
  const frame=$('#paperFrame')
  if(!paper||!frame) return
  const sheets=[...paper.children]
  if(!sheets.length) return
  activePageIndex=clampPageIndex(index,sheets.length)
  syncJournalPager()
  const target=sheets[activePageIndex]
  if(singlePageMode) fit()
  if(scroll){
    const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
    if(singlePageMode){
      const top=Math.max(0,frame.getBoundingClientRect().top+window.scrollY-20)
      window.scrollTo({top,behavior:reduce?'auto':'smooth'})
    }else{
      const zoom=Math.min(1,frame.clientWidth/(paper.offsetWidth||1))
      const frameTop=frame.getBoundingClientRect().top+window.scrollY
      const padTop=parseFloat(getComputedStyle(frame).paddingTop)||0
      const destY=Math.max(0,frameTop+padTop+target.offsetTop*zoom-16)
      window.scrollTo({top:destY,behavior:reduce?'auto':'smooth'})
    }
  }
  if(pulse){
    target.classList.remove('is-located')
    void target.offsetWidth
    target.classList.add('is-located')
    setTimeout(()=>target.classList.remove('is-located'),1400)
  }
}
function setViewMode(single){
  singlePageMode=Boolean(single)
  const paper=$('#journal')
  const btn=$('#journalViewMode')
  if(paper) paper.dataset.view=singlePageMode?'single':'flow'
  if(btn){
    btn.setAttribute('aria-pressed',String(singlePageMode))
    btn.textContent=singlePageMode?'连续浏览':'单页聚焦'
  }
  fit()
}
function locatePreview(selector,emptyHint){
  if($('#studio').hidden)return
  const paper=$('#journal')
  const frame=$('#paperFrame')
  const target=paper.querySelector(selector)
  if(!target){
    $('#fit').textContent=emptyHint
    return
  }
  const sheet=target.closest('.sheet')
  const sheetIdx=sheet?[...paper.children].indexOf(sheet):-1
  if(sheetIdx>=0){
    activePageIndex=sheetIdx
    syncJournalPager()
    if(singlePageMode) fit()
  }
  const zoom=Math.min(1,frame.clientWidth/(paper.offsetWidth||1))
  let top=0,el=target
  while(el&&el!==paper){
    top+=el.offsetTop
    el=el.offsetParent
  }
  const frameTop=frame.getBoundingClientRect().top+window.scrollY
  const padTop=parseFloat(getComputedStyle(frame).paddingTop)||0
  const destY=Math.max(0,frameTop+padTop+top*zoom-18)
  const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({top:destY,behavior:reduce?'auto':'smooth'})
  target.classList.remove('is-located')
  void target.offsetWidth
  target.classList.add('is-located')
  setTimeout(()=>target.classList.remove('is-located'),1400)
}
const pageMissingHints={
  main:'请先打开纪念刊预览。',
  hours:'请先勾选下方「交流节奏页」，再点击定位查看。',
  rhythm:'请先勾选「增加一页 · 一周里的每个小时」，再点击定位查看。',
  types:'请先勾选「增加一页 · 消息的不同形式」，再点击定位查看。',
  badges:'请先勾选「增加一页 · 互动印记墙」，再点击定位查看。',
  album:'当前还没有加入故事、照片或聊天摘录页。'
}
function buildGroupDetails(key){
  const wrap=document.createElement('div')
  wrap.className='pageOrderDetails'
  wrap.hidden=!expandedGroups.has(key)
  const meta=document.createElement('span')
  meta.className='pageOrderMeta'
  if(key==='main'){
    const field=document.createElement('label')
    field.className='pageOrderInlineField'
    field.textContent='正文布局'
    const sel=document.createElement('select')
    sel.setAttribute('aria-label','快速切换正文布局')
    sel.add(new Option('单栏','1'))
    sel.add(new Option('双栏','2'))
    sel.value=$('#columns')?.value||'2'
    sel.onchange=()=>{
      $('#columns').value=sel.value
      refresh()
    }
    field.append(sel)
    const jump=makeActionSpan('pageOrderJump','章节列表 ↓','跳转到章节设置',()=>{
      $('#sections')?.scrollIntoView({behavior:'smooth',block:'nearest'})
    })
    wrap.append(field,meta,jump)
    wrap._sync=()=>{
      sel.value=$('#columns')?.value||'2'
      const lines=[...$('#sections').children]
      const on=lines.filter(el=>el.querySelector('input')?.checked).length
      meta.textContent=`已启用 ${on} / ${lines.length} 个章节`
    }
  }else if(key==='hours'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#expanded')?.checked??true
    chk.onchange=()=>{
      $('#expanded').checked=chk.checked
      refresh()
    }
    toggle.append(chk,'显示时间指纹页（Fig. 2）')
    const jump=makeActionSpan('pageOrderJump','编辑后记 ↓','跳转到后记输入框',()=>{
      $('#reflection')?.scrollIntoView({behavior:'smooth',block:'center'})
      $('#reflection')?.focus({preventScroll:true})
    })
    wrap.append(toggle,meta,jump)
    wrap._sync=()=>{
      chk.checked=$('#expanded')?.checked??false
      const chars=$('#reflection')?.value.trim().length||0
      meta.textContent=chars?`后记已写 ${chars} 字`:'热力图 · 玫瑰图 · 日历'
    }
  }else if(key==='rhythm'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#withRhythm')?.checked??true
    chk.onchange=()=>{
      $('#withRhythm').checked=chk.checked
      refresh()
    }
    toggle.append(chk,'显示交流习惯页（Fig. 3）')
    wrap.append(toggle,meta)
    wrap._sync=()=>{
      chk.checked=$('#withRhythm')?.checked??false
      meta.textContent=chk.checked?'小时趋势 · 星期 · 占比 · 指标表':'勾选后加入专刊'
    }
  }else if(key==='types'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#withTypes')?.checked??true
    chk.onchange=()=>{
      $('#withTypes').checked=chk.checked
      if(chk.checked) ensureMemoryData()
      refresh()
    }
    toggle.append(chk,'显示话题记忆页（Fig. 4）')
    wrap.append(toggle,meta)
    wrap._sync=()=>{
      chk.checked=$('#withTypes')?.checked??false
      meta.textContent=chk.checked?'词云 · Top 10 话题 · 常用表情':'勾选后加入专刊'
    }
  }else if(key==='badges'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#withBadges')?.checked??true
    chk.onchange=()=>{
      if($('#withBadges')) $('#withBadges').checked=chk.checked
      refresh()
    }
    toggle.append(chk,'显示互动印记页（Fig. 5）')
    wrap.append(toggle,meta)
    wrap._sync=()=>{
      chk.checked=$('#withBadges')?.checked??false
      const {unlocked,allBadges}=getBadgeState()
      meta.textContent=chk.checked
        ?(allBadges.length?`精选 ${Math.min(12,unlocked.length)} / ${unlocked.length} 枚已点亮印记`:'暂无印记数据')
        :'勾选后加入专刊'
    }
  }else{
    const jump=makeActionSpan('pageOrderJump','管理纪念页 ↓','跳转到照片与摘录管理',()=>{
      $('#albumCards')?.scrollIntoView({behavior:'smooth',block:'nearest'})
    })
    wrap.append(meta,jump)
    wrap._sync=()=>{
      const total=included.quotes+included.photos+included.stories
      meta.textContent=total
        ?`${included.quotes} 条原文 · ${included.photos} 张照片 · ${included.stories} 个故事`
        :'暂未加入故事、照片或聊天摘录'
    }
  }
  wrap._sync()
  return wrap
}
function syncPageOrderDetails(){
  const box=$('#pageOrder')
  if(!box)return
  for(const row of box.children){
    row.querySelector('.pageOrderDetails')?._sync?.()
  }
}
function orderPages(keys=Object.keys(pageNames)){
  const box=$('#pageOrder')
  box.replaceChildren()
  let moving=null,dragLockUntil=0,settleTimer=0,rafId=0,lastTick=0,pointerDrag=null
  const springs=new Map()
  const reduceMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
  const clearIndicators=()=>{
    for(const el of box.children)el.classList.remove('is-drag-over-before','is-drag-over-after')
  }
  const applySpringTransform=(el,s)=>{
    el.style.willChange='transform'
    el.style.transform=`translate3d(0,${s.y.toFixed(2)}px,0) scale(${s.scale.toFixed(4)})`
  }
  const tickSprings=now=>{
    const dt=lastTick?Math.min((now-lastTick)/1000,0.05):1/60
    lastTick=now
    for(const [el,s] of springs){
      if(!el.isConnected||(pointerDrag?.active&&pointerDrag.row===el)){
        springs.delete(el)
        continue
      }
      const ry=stepSpring(s.y,s.vy,0,dt,SPRING_PRESETS.reorder)
      const rs=stepSpring(s.scale,s.vScale,1,dt,SPRING_PRESETS.release)
      s.y=ry.value
      s.vy=ry.velocity
      s.scale=rs.value
      s.vScale=rs.velocity
      if(ry.settled&&rs.settled){
        el.style.transform=''
        el.style.willChange=''
        springs.delete(el)
      }else{
        applySpringTransform(el,s)
      }
    }
    if(springs.size>0)rafId=requestAnimationFrame(tickSprings)
    else{
      rafId=0
      lastTick=0
    }
  }
  const ensureLoop=()=>{
    if(rafId||reduceMotion())return
    lastTick=performance.now()
    rafId=requestAnimationFrame(tickSprings)
  }
  const getSpring=el=>{
    let s=springs.get(el)
    if(!s){
      s={y:0,vy:0,scale:1,vScale:0}
      springs.set(el,s)
    }
    return s
  }
  const impulseRelease=(row,directionBias=0)=>{
    if(!row||reduceMotion())return
    const s=getSpring(row)
    s.scale=0.958
    s.vScale=0.82
    if(directionBias&&Math.abs(s.vy)<45)s.vy+=directionBias*48
    applySpringTransform(row,s)
    ensureLoop()
  }
  const markSettled=row=>{
    if(!row)return
    clearTimeout(settleTimer)
    for(const el of box.children)el.classList.remove('is-dropped')
    void row.offsetWidth
    row.classList.add('is-dropped')
    settleTimer=setTimeout(()=>row.classList.remove('is-dropped'),560)
  }
  const syncOrderControls=()=>{
    const rows=[...box.children]
    const lastIdx=rows.length-1
    rows.forEach((row,i)=>{
      const atTop=i===0
      const atBottom=i===lastIdx
      const topBtn=row.querySelector('.pageOrderTop')
      const upBtn=row.querySelector('[data-move="up"]')
      const downBtn=row.querySelector('[data-move="down"]')
      if(topBtn)topBtn.disabled=atTop
      if(upBtn)upBtn.disabled=atTop
      if(downBtn)downBtn.disabled=atBottom
      row.classList.toggle('is-pinned-top',atTop)
    })
  }
  const flipReorder=(mutate,focusEl=null,skipEl=null)=>{
    const items=[...box.children].filter(el=>el!==skipEl)
    const before=new Map(items.map(el=>[el,el.getBoundingClientRect().top]))
    mutate()
    if(focusEl&&focusEl.isConnected&&!focusEl.disabled)focusEl.focus({preventScroll:true})
    if(reduceMotion())return
    for(const el of items)el.style.transform=''
    let moved=false
    for(const el of items){
      const existing=springs.get(el)
      const dy=(before.get(el)??0)-el.getBoundingClientRect().top
      if(Math.abs(dy)>=0.5){
        const s=getSpring(el)
        s.y=dy
        applySpringTransform(el,s)
        moved=true
      }else if(existing){
        applySpringTransform(el,existing)
      }
    }
    if(moved)ensureLoop()
  }
  const reorderRowAction=(row,action,focusEl=null)=>{
    const current=[...box.children].map(el=>el.dataset.group)
    const key=row.dataset.group
    const next=moveGroupOrder(current,key,action)
    if(next.every((k,i)=>k===current[i]))return false
    const byKey=new Map([...box.children].map(el=>[el.dataset.group,el]))
    const oldIndex=current.indexOf(key)
    const newIndex=next.indexOf(key)
    flipReorder(()=>{
      for(const k of next)box.append(byKey.get(k))
    },focusEl)
    syncOrderControls()
    const afterRow=box.children[newIndex]
    if(focusEl&&focusEl.disabled){
      afterRow?.querySelector('.pageOrderName')?.focus({preventScroll:true})
    }
    impulseRelease(row,newIndex<oldIndex?-1:1)
    markSettled(row)
    refresh()
    return true
  }
  const endPointerDrag=(commit=true)=>{
    if(!pointerDrag)return
    const drag=pointerDrag
    pointerDrag=null
    window.removeEventListener('pointermove',drag.onMove)
    window.removeEventListener('pointerup',drag.onUp)
    window.removeEventListener('pointercancel',drag.onCancel)
    const {row,active,moved,dirBias}=drag
    row.draggable=true
    box.classList.remove('is-sorting')
    row.classList.remove('is-pointer-dragging')
    if(!active)return
    const visualTop=row.getBoundingClientRect().top
    row.style.transform=''
    row.style.willChange=''
    const naturalTop=row.getBoundingClientRect().top
    if(!reduceMotion()){
      const s=getSpring(row)
      s.y=visualTop-naturalTop
      s.scale=1.014
      s.vScale=-0.35
      applySpringTransform(row,s)
      impulseRelease(row,dirBias)
    }
    if(commit&&moved){
      markSettled(row)
      syncOrderControls()
      refresh()
    }else if(moved){
      syncOrderControls()
    }
  }
  for(const key of keys){
    const row=add(box,'div','')
    row.dataset.group=key
    row.draggable=true
    const grip=add(row,'span','','pageOrderGrip')
    grip.setAttribute('aria-hidden','true')
    grip.title='上下拖动调整版面顺序'
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 14 16')
    svg.setAttribute('width','13')
    svg.setAttribute('height','15')
    svg.setAttribute('aria-hidden','true')
    for(const cy of [3.5,8,12.5]){
      for(const cx of [4.25,9.75]){
        const dot=document.createElementNS('http://www.w3.org/2000/svg','circle')
        dot.setAttribute('cx',String(cx))
        dot.setAttribute('cy',String(cy))
        dot.setAttribute('r','1.25')
        dot.setAttribute('fill','currentColor')
        svg.append(dot)
      }
    }
    grip.append(svg)
    grip.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return
      if(pointerDrag)endPointerDrag(false)
      e.preventDefault()
      row.draggable=false
      const rect=row.getBoundingClientRect()
      const startSpring=springs.get(row)
      const startRowTop=rect.top-(startSpring?.y||0)
      const drag={
        row,
        pointerId:e.pointerId,
        startY:e.clientY,
        startRowTop,
        rowHeight:rect.height,
        active:false,
        moved:false,
        dirBias:0,
        onMove:null,
        onUp:null,
        onCancel:null
      }
      drag.onMove=ev=>{
        if(ev.pointerId!==drag.pointerId||pointerDrag!==drag)return
        const dy=ev.clientY-drag.startY
        if(!drag.active){
          if(Math.abs(dy)<3)return
          drag.active=true
          springs.delete(row)
          clearIndicators()
          box.classList.add('is-sorting')
          row.classList.add('is-pointer-dragging')
        }
        const desiredTop=drag.startRowTop+dy
        const settledPos=el=>{
          const r=el.getBoundingClientRect()
          const offset=springs.get(el)?.y||0
          return {top:r.top-offset,height:r.height}
        }
        let swapped=false
        const prev=row.previousElementSibling
        if(prev){
          const p=settledPos(prev)
          if(desiredTop<p.top+p.height*0.45){
            drag.dirBias=-1
            drag.moved=true
            swapped=true
            flipReorder(()=>prev.before(row),null,row)
          }
        }
        if(!swapped){
          const next=row.nextElementSibling
          if(next){
            const n=settledPos(next)
            if(desiredTop+drag.rowHeight>n.top+n.height*0.55){
              drag.dirBias=1
              drag.moved=true
              swapped=true
              flipReorder(()=>next.after(row),null,row)
            }
          }
        }
        row.style.transform=''
        const naturalTop=row.getBoundingClientRect().top
        const offset=(desiredTop-naturalTop).toFixed(2)
        row.style.willChange='transform'
        row.style.transform=`translate3d(0,${offset}px,0) scale(${reduceMotion()?1:1.016})`
        if(swapped)syncOrderControls()
      }
      drag.onUp=ev=>{
        if(ev.pointerId!==drag.pointerId)return
        endPointerDrag(true)
      }
      drag.onCancel=ev=>{
        if(ev.pointerId!==drag.pointerId)return
        endPointerDrag(false)
      }
      pointerDrag=drag
      window.addEventListener('pointermove',drag.onMove)
      window.addEventListener('pointerup',drag.onUp)
      window.addEventListener('pointercancel',drag.onCancel)
    })
    const nameEl=makeActionSpan('pageOrderName',pageNames[key],`定位到「${pageNames[key]}」预览页`,()=>locatePreview(`.sheet[data-group="${key}"]`,pageMissingHints[key]))
    nameEl.title=`点击定位到「${pageNames[key]}」预览页`
    row.append(nameEl)
    const isExpanded=expandedGroups.has(key)
    const details=buildGroupDetails(key)
    row.classList.toggle('is-expanded',isExpanded)
    row.append(details)
    const foldBtn=document.createElement('button')
    foldBtn.type='button'
    foldBtn.className='pageOrderToggle light'
    foldBtn.setAttribute('aria-expanded',String(isExpanded))
    foldBtn.setAttribute('aria-label',`${isExpanded?'收起':'展开'}${pageNames[key]}设置`)
    foldBtn.title='展开或收起详细设置'
    foldBtn.append(chevronSvg())
    row.append(foldBtn)
    const topBtn=document.createElement('button')
    topBtn.type='button'
    topBtn.className='pageOrderTop light'
    topBtn.setAttribute('aria-label',`将${pageNames[key]}置顶`)
    topBtn.title='置顶到最前'
    topBtn.append(pinTopSvg())
    topBtn.onclick=e=>{
      e.stopPropagation()
      reorderRowAction(row,'top',topBtn)
    }
    row.append(topBtn)
    foldBtn.onclick=e=>{
      e.stopPropagation()
      const open=!expandedGroups.has(key)
      if(open)expandedGroups.add(key)
      else expandedGroups.delete(key)
      row.classList.toggle('is-expanded',open)
      details.hidden=!open
      foldBtn.setAttribute('aria-expanded',String(open))
      foldBtn.setAttribute('aria-label',`${open?'收起':'展开'}${pageNames[key]}设置`)
      details._sync?.()
    }
    row.ondragstart=e=>{
      if(pointerDrag||e.target.closest('.pageOrderDetails')){
        e.preventDefault()
        return
      }
      moving=row
      dragLockUntil=0
      if(e.dataTransfer){
        e.dataTransfer.effectAllowed='move'
        e.dataTransfer.setData('text/plain',key)
      }
      box.classList.add('is-sorting')
      requestAnimationFrame(()=>{
        if(moving===row){
          springs.delete(row)
          row.style.transform=''
          row.style.willChange=''
          row.classList.add('is-dragging')
        }
      })
    }
    row.ondragover=e=>{
      if(!moving)return
      e.preventDefault()
      if(e.dataTransfer)e.dataTransfer.dropEffect='move'
      if(moving===row)return
      const rect=row.getBoundingClientRect()
      const before=e.clientY<rect.top+rect.height/2
      const alreadyPlaced=before?row.previousElementSibling===moving:row.nextElementSibling===moving
      clearIndicators()
      if(alreadyPlaced)return
      if(performance.now()<dragLockUntil){
        row.classList.add(before?'is-drag-over-before':'is-drag-over-after')
        return
      }
      dragLockUntil=performance.now()+140
      flipReorder(()=>{
        if(before)row.before(moving)
        else row.after(moving)
      })
      syncOrderControls()
    }
    row.ondragleave=()=>row.classList.remove('is-drag-over-before','is-drag-over-after')
    const finishDrag=(droppedRow=null,bias=0)=>{
      clearIndicators()
      box.classList.remove('is-sorting')
      const released=droppedRow||moving
      if(moving)moving.classList.remove('is-dragging')
      if(released){
        impulseRelease(released,bias)
        markSettled(released)
      }
      syncOrderControls()
      moving=null
    }
    row.ondragend=()=>finishDrag()
    row.ondrop=e=>{
      if(!moving)return
      e.preventDefault()
      e.stopPropagation()
      const dragged=moving
      let bias=0
      if(dragged!==row){
        const rect=row.getBoundingClientRect()
        const before=e.clientY<rect.top+rect.height/2
        const alreadyPlaced=before?row.previousElementSibling===dragged:row.nextElementSibling===dragged
        if(!alreadyPlaced){
          bias=dragged.compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING?1:-1
          flipReorder(()=>{
            if(before)row.before(dragged)
            else row.after(dragged)
          })
        }
      }
      finishDrag(dragged,bias)
      refresh()
    }
    for(const up of [true,false]){
      const b=add(row,'button',up?'↑':'↓','light')
      b.type='button'
      b.dataset.move=up?'up':'down'
      b.title=up?'上移一位':'下移一位'
      b.setAttribute('aria-label',pageNames[key]+(up?'上移':'下移'))
      b.onclick=()=>reorderRowAction(row,up?'up':'down',b)
    }
  }
  syncOrderControls()
  box.ondragover=e=>{if(moving)e.preventDefault()}
  box.ondrop=e=>{
    if(!moving)return
    e.preventDefault()
    const dragged=moving
    clearIndicators()
    box.classList.remove('is-sorting')
    dragged.classList.remove('is-dragging')
    moving=null
    syncOrderControls()
    impulseRelease(dragged,0)
    markSettled(dragged)
    refresh()
  }
}
orderPages()
function controls(){
  $('#sections').replaceChildren()
  original.forEach((title,i)=>createLine(title,i))
}
function createLine(title,i){
    const custom=i>=3
    const line=add($('#sections'),'div','','row')
    line.dataset.id=i
    const label=add(line,'label','')
    const box=add(label,'input','')
    box.type='checkbox'
    box.checked=true
    box.onchange=refresh
    if(custom){
      const name=add(label,'input','','blockTitle')
      name.type='text'
      name.maxLength=50
      name.value=title
      name.setAttribute('aria-label','文字块标题')
      name.oninput=refresh
    }else label.append(title)
    const text=add(line,'textarea','')
    text.maxLength=12000
    text.rows=2
    text.style.order=1
    text.placeholder='补充正文（可选）'
    text.setAttribute('aria-label',title+'补充正文')
    text.autocomplete='off'
    text.oninput=refresh
    arrange(line,refresh)
    const locate=makeActionSpan('partLocate','定位',`${title}：定位到预览`,()=>locatePreview(`[data-part-id="${line.dataset.id}"]`,'该章节当前已隐藏，勾选后即可在预览中定位。'))
    locate.title='点击定位到预览中的此章节'
    const fold=makeActionSpan('partFoldBtn','',`收起或展开${title}设置`,()=>{
      const collapsed=line.classList.toggle('is-collapsed')
      fold.setAttribute('aria-expanded',String(!collapsed))
      fold.title=collapsed?'展开详细设置':'收起详细设置'
    })
    fold.setAttribute('aria-expanded','true')
    fold.title='收起或展开详细设置'
    fold.append(chevronSvg())
    line.append(locate,fold)
    if(custom){
      const del=add(line,'button','移除','light')
      del.onclick=()=>{line.remove();refresh()}
    }
    for(const [symbol,delta] of [['↑',-1],['↓',1]]) {
      const button=add(line,'button',symbol,'light')
      button.setAttribute('aria-label',title+(delta<0?'上移':'下移'))
      button.onclick=()=>{
        const neighbor=delta<0?line.previousElementSibling:line.nextElementSibling
        if(neighbor) {
          if(delta<0) neighbor.before(line)
          else neighbor.after(line)
          refresh()
        }
      }
    }
    return line
}
controls()
$('#primary').oninput=$('#secondary').oninput=()=>{applyColors();refresh()}
$('#defaultColors').onclick=()=>{
  $('#primary').value='#356a90'
  $('#secondary').value='#b84969'
  applyColors()
  refresh()
}
let dirty=false,refreshTimer=null,exportingWord=false
function refresh(){
  clearTimeout(refreshTimer)
  refreshTimer=null
  if(!snapshot) return
  if($('#studio')?.hidden){dirty=true;return}
  journal(...snapshot)
}
function scheduleRefresh(){
  if(!snapshot) return
  if($('#studio')?.hidden){dirty=true;return}
  clearTimeout(refreshTimer)
  refreshTimer=setTimeout(()=>{refreshTimer=null;if(snapshot && !$('#studio')?.hidden) journal(...snapshot)},120)
}
function fit(){
  if($('#studio').hidden) return
  const paper=$('#journal')
  const wasSingle=singlePageMode
  if(wasSingle) paper.dataset.measuring='1'
  const zoom=Math.min(1,$('#paperFrame').clientWidth/paper.offsetWidth)
  paper.style.transform='scale('+zoom+')'
  const overflow=[...paper.children].some(p=>p.scrollHeight>p.clientHeight+1 || p.scrollWidth>p.clientWidth+1)
  if(wasSingle) delete paper.dataset.measuring
  $('#paperFrame').style.height=Math.ceil(paper.offsetHeight*zoom)+'px'
  // Figure 4 is computed in the background. Never export its loading text.
  const pending=$('#withTypes').checked && annualLoader && !memoryData
  const unavailable=overflow || Boolean(pending)
  $('#docx').disabled=unavailable || exportingWord
  $('#docx').textContent=exportingWord?'生成 Word 中…':pending && memoryLoading?'正在统计话题…':'导出 Word'
  $('#reflection').disabled=!$('#expanded').checked
  $('#fit').textContent=overflow?'有页面超出纸张，请缩短文字或隐藏章节。':'A4 · '+paper.children.length+' 页 · 含 '+included.quotes+' 条原文、'+included.photos+' 张照片、'+included.stories+' 个故事'
  if(pending) $('#fit').textContent=memoryLoading
    ?'正在整理话题和词云，完成后即可导出 Word 和 PDF。'
    :'话题统计失败，请返回分析后重试，或取消勾选话题页。'
  $('#export').disabled=unavailable
}
function closeEditor(){
  $('#studio').hidden=true
  $('main').hidden=false
}
export function clearJournal(){
  closeEditor()
  clearProject()
  clearAlbum()
  snapshot=null
  dirty=false
  clearTimeout(refreshTimer)
  refreshTimer=null
  memoryData=null
  memoryKey=''
  memoryLoading=false
  memoryReqSeq++
  setSource(null)
  $('#draftStatus').textContent=''
  $('#reflection').value=''
  if($('#acknowledgement')) $('#acknowledgement').value=''
  $('#expanded').checked=true
  $('#withRhythm').checked=true
  $('#withTypes').checked=true
  if($('#withBadges')) $('#withBadges').checked=true
  if($('#withColophon')) $('#withColophon').checked=true
  $('#journal').replaceChildren()
  $('#headline').value='有消息的那些天'
  $('#dedication').value=''
  $('#theme').value='nature'
  $('#font').value=$('#accent').value='auto'
  $('#size').value='11'
  if($('#coverStyle')) $('#coverStyle').value='classic'
  if($('#photoFrameStyle')) $('#photoFrameStyle').value='clean'
  if($('#quoteDensity')) $('#quoteDensity').value='editorial'
  $('#columns').value='2'
  $('#inset').value='18'
  $('#splitWidth').value='50'
  activePageIndex=0
  userPickedViewMode=false
  setViewMode(false)
  syncJournalPager()
  expandedGroups.clear()
  orderPages()
  controls()
}
export function journal(rows,system,demo,restricted,hours) {
  const colTracks=formatTwoColumnTracks($('#splitWidth')?.value)
  const isTwoCol=($('#columns')?.value||'2')==='2'
  $('#splitLabel').textContent=isTwoCol?`${colTracks.leftPct}% / ${colTracks.rightPct}%`:'单栏模式'
  if($('#splitWidth')) $('#splitWidth').disabled=!isTwoCol
  snapshot=[rows,system,demo,restricted,hours]
  $('#print').disabled=!rows.length
  if(!rows.length){dirty=false;$('#journal').replaceChildren();syncJournalPager();return}
  if($('#studio')?.hidden){dirty=true;return}
  dirty=false
  ensureMemoryData()
  const book=$('#journal')
  book.replaceChildren()
  const from=$('#from').value,until=$('#until').value
  const span=1+(Date.parse(until)-Date.parse(from))/86400000
  const total=rows.reduce((n,[,v])=>n+v,0)
  const [date,max]=rows.reduce((best,r)=>r[1]>best[1]?r:best)
  for(const k of ['theme','font','size','accent']) book.dataset[k]=$('#'+k).value
  const studioStyle=normalizeStudioStyle({
    coverStyle:$('#coverStyle')?.value,
    photoFrameStyle:$('#photoFrameStyle')?.value,
    quoteDensity:$('#quoteDensity')?.value
  })
  book.dataset.cover=studioStyle.coverStyle
  book.dataset.frame=studioStyle.photoFrameStyle
  book.dataset.quoteDensity=studioStyle.quoteDensity
  book.style.setProperty('--nature-col-left',colTracks.leftTrack)
  book.style.setProperty('--nature-col-right',colTracks.rightTrack)
  book.dataset.view=singlePageMode?'single':'flow'

  const {overview,edge}=getVisualSnapshot()
  const {allBadges,unlocked,isGroup}=getBadgeState()
  const authorCount=overview?.authors?.size||(isGroup?3:2)
  const rhythmData=getRhythmSnapshot()||edge?.rhythmData||null
  const habitData=edge?.habitData||null
  const labels=getSideLabels()
  const memWords=(memoryData?.words?.clouds?.[0]??[]).map(w=>({word:w.word,count:w.counts?.[0]??w.count??1}))
  const memTopics=memoryData?.topics?.topics??[]
  const memEmojis=memoryData?.words?.topEmojis??[]
  const gapMin=$('#gap')?.value||'60'
  const pal=journalPalette(
    $('#theme')?.value||'nature',
    $('#primary')?.value||'#356a90',
    $('#secondary')?.value||'#b84969'
  )
  const meta=buildPaperMeta({
    from,until,span,activeDays:rows.length,total,
    isGroup,authorCount,demo,restricted,labels,
    topics:memTopics,headline:$('#headline').value
  })

  // ---------- Sheet 1: Nature Article Front Page (Abstract + 2-Col Intro + Fig. 1) ----------
  const page=add(book,'div','','sheet natureSheet natureFrontPage')
  page.dataset.group='main'
  const top=add(page,'div','','mast natureFrontMast')
  add(top,'b','LovePaper')
  add(top,'span',meta.articleType+'  /  01','natureArticleBadge')

  const metaBar=add(page,'div','','natureMetaBar')
  metaBar.dataset.layout='full'
  add(metaBar,'span',meta.volLine,'natureMetaItem')
  add(metaBar,'span','Archive ID: '+meta.archiveId,'natureMetaItem')
  add(metaBar,'span',from+' — '+until,'natureMetaItem')

  const titleEl=add(page,'h1',meta.title)
  titleEl.dataset.layout='full'
  const subEl=add(page,'p',meta.subtitle,'natureSubtitle')
  subEl.dataset.layout='full'

  const byline=add(page,'div','','natureByline')
  byline.dataset.layout='full'
  add(byline,'p',meta.authors,'natureAuthors')
  add(byline,'p',meta.affiliation,'natureAffil')
  const note=$('#dedication').value.trim()
  if(note){
    const ded=add(page,'p',note,'dedication')
    ded.dataset.layout='full'
  }

  // Dedicated Nature Abstract Box (摘要)
  const absBox=add(page,'section','','natureAbstractBox')
  absBox.dataset.layout='full'
  add(absBox,'div','ABSTRACT · 摘要','natureAbstractLabel')
  add(absBox,'p',buildAbstractParagraph({
    from,until,span,activeDays:rows.length,total,system,
    overview,rhythmData,habitData,hours,
    memoryWords:memWords,memoryTopics:memTopics,memoryEmojis:memEmojis,
    labels,isGroup,authorCount,peakDate:date,peakCount:max
  }),'natureAbstractText')

  // Compact Nature summary metrics strip
  const kpiItems=buildOverviewStatsRow(overview||{total,activeDays:rows.length,peak:max},habitData,rows)
  const kpiRow=add(page,'div','','natureKpiStrip')
  kpiRow.dataset.layout='full'
  for(const item of kpiItems){
    const cell=add(kpiRow,'div','','natureKpiCell')
    add(cell,'span',item.label,'natureKpiLabel')
    const val=add(cell,'strong',item.value,'natureKpiVal')
    add(val,'small',item.unit,'natureKpiUnit')
  }

  // Dense 2-column academic opening prose (Introduction + Findings)
  const s1Prose=buildSheet1Prose({
    span,activeDays:rows.length,total,system,overview,
    peakDate:date,peakCount:max,habitData,hours,labels,isGroup,authorCount,
    callsText:$('#calls')?.textContent||'',
    voiceText:$('#voiceTime')?.textContent||''
  })
  const twoCol1=add(page,'div','','natureTwoCol natureFrontCols')
  twoCol1.dataset.layout='full'
  const c1=add(twoCol1,'div','','natureCol')
  add(c1,'h2',s1Prose.introTitle)
  add(c1,'p',s1Prose.introText)
  const c2=add(twoCol1,'div','','natureCol')
  add(c2,'h2',s1Prose.findingsTitle)
  add(c2,'p',s1Prose.findingsText)
  add(c2,'p',s1Prose.compositionText)

  // Embedded full-width Fig. 1 at lower portion of Page 1
  const fig1Box=add(page,'section','','figure natureFigureBlock')
  fig1Box.dataset.layout='full'
  mountSvg(fig1Box,buildFig1OverviewSVG({rows,from,until,overview,labels,palette:pal}))
  addFigLegend(fig1Box,1,'对话总览与构成',`a，${from} 至 ${until} 期间的每日消息量趋势（虚线为分组均值，重点色标示峰值）。b，参与者消息份额构成。c，各类消息形式的频次与占比。`)

  // Render any user-authored notes/custom blocks cleanly below Fig. 1
  const customParts=[]
  let customNum=0
  for(const line of $('#sections').children){
    if(!line.querySelector('input').checked) continue
    const id=Number(line.dataset.id)
    const nText=line.querySelector('textarea').value.trim()
    const customTitle=line.querySelector('.blockTitle')?.value?.trim()
    if(id>=3 || nText){
      const part=document.createElement('div')
      part.className='natureCustomNote'
      part.dataset.layout=line.querySelector('select').value
      part.dataset.partId=String(id)
      const labelTitle=customTitle||original[id]||'编者补充'
      add(part,'h2',`${String(++customNum).padStart(2,'0')}　${labelTitle}`)
      if(nText) add(part,'p',nText,'authored')
      customParts.push(part)
    }
  }
  for(const part of customParts) page.append(part)

  const kwRow=add(page,'div','','natureKeywordsRow')
  kwRow.dataset.layout='full'
  add(kwRow,'strong','关键词：')
  add(kwRow,'span',meta.keywords.join(' · '))

  add(page,'footer',`LovePaper · ${meta.volLine} · ${meta.archiveId} · 按北京时间（UTC+8）整理\nEvery Message Tells a Story.`)

  // ---------- Sheet 2: Results I — Time Fingerprint (Fig. 2 + 2-Col Analysis + Table 1) ----------
  if($('#expanded').checked){
    const second=add(book,'div','','sheet natureSheet natureFigurePage')
    second.dataset.group='hours'
    second.append(makeRunningMast(meta,'02'))
    add(second,'p','RESULTS I     ·     TEMPORAL ARCHITECTURE','period natureSecTag')
    add(second,'h1','时间指纹与日历密度')

    const fig2Box=add(second,'section','','figure natureFigureBlock')
    mountSvg(fig2Box,buildFig2TimeFingerprintSVG({rhythmData,rows,from,until,labels,palette:pal}))
    addFigLegend(fig2Box,2,'时间指纹与日历分布','a，星期 × 小时活跃热力图，颜色越深表示该时段累计消息越多。b，24 小时昼夜玫瑰图，径向按平方根缩放，内外环分别对应双方份额。c，选区内的每日密度日历，浅灰表示无记录日。')

    const tProse=buildTimeAnalysisProse({rows,span,total,hours,rhythmData,overview,peakDate:date,peakCount:max})
    const twoCol2=add(second,'div','','natureTwoCol')
    const tc1=add(twoCol2,'div','','natureCol')
    add(tc1,'h2','昼夜节律与周内特征')
    add(tc1,'p',tProse.circadian)
    add(tc1,'h2','日历连续性与峰值事件')
    add(tc1,'p',tProse.calendar)
    const tc2=add(twoCol2,'div','','natureCol')
    addBookTable(tc2,'表 1｜时间分布关键指标',['指标','数值','补充说明'],tProse.tableRows)

    const body=$('#reflection').value.trim()
    if(body){
      const refBox=add(second,'div','','natureReflection')
      add(refBox,'h2','编者后记（Editor’s Note）')
      add(refBox,'p',body,'authored')
    }else{
      const noteP=add(tc2,'p','注：日历与小时矩阵均严格依北京时间（UTC+8）聚合；无记录日不代表联系中断，亦可能反映线下相处或切换其他沟通方式。','natureSmallNote')
      noteP.dataset.role='method-note'
    }
    add(second,'footer',`LovePaper · ${meta.volLine} · Results I (Fig. 2, Table 1)\nEvery Message Tells a Story.`)
  }

  // ---------- Sheet 3: Results II — Habits & Rhythm (Fig. 3 + 2-Col Analysis + Table 2) ----------
  if($('#withRhythm')?.checked){
    const third=add(book,'div','','sheet natureSheet natureFigurePage')
    third.dataset.group='rhythm'
    third.append(makeRunningMast(meta,'03'))
    add(third,'p','RESULTS II     ·     CONVERSATIONAL DYNAMICS','period natureSecTag')
    add(third,'h1','交流习惯与对话动力学')

    const fig3Box=add(third,'section','','figure natureFigureBlock')
    mountSvg(fig3Box,buildFig3HabitsSVG({rhythmData,hours,habitData,labels,palette:pal}))
    addFigLegend(fig3Box,3,'交流习惯与节律面板','a，24 小时双线趋势对比。b，周一至周日分组柱状分布。c，按参与组统计的 100% 堆叠消息形式占比。d，按月统计的对话先发比例（虚线标示 50% 均衡线）。')

    const hProse=buildHabitsAnalysisProse({habitData,rhythmData,gapMin,labels,isGroup})
    const twoCol3=add(third,'div','','natureTwoCol')
    const hc1=add(twoCol3,'div','','natureCol')
    add(hc1,'h2','对话分段与响应节奏')
    add(hc1,'p',hProse.dynamics)
    add(hc1,'h2','消息载体偏好')
    add(hc1,'p',hProse.formPreference)
    const hc2=add(twoCol3,'div','','natureCol')
    addBookTable(hc2,'表 2｜交流习惯与对话动力学统计',['指标','数值','口径说明'],hProse.tableRows)
    add(third,'footer',`LovePaper · ${meta.volLine} · Results II (Fig. 3, Table 2)\nEvery Message Tells a Story.`)
  }

  // ---------- Sheet 4: Results III — Shared Memory, Words, Topics & Emojis (Fig. 4 + 2-Col + Table 3) ----------
  if($('#withTypes')?.checked){
    const fourth=add(book,'div','','sheet natureSheet natureFigurePage')
    fourth.dataset.group='types'
    fourth.append(makeRunningMast(meta,'04'))
    add(fourth,'p','RESULTS III     ·     SHARED LEXICON & MEMORY','period natureSecTag')
    add(fourth,'h1','共同记忆、高频语义与情感符号')

    const fig4Box=add(fourth,'section','','figure natureFigureBlock')
    mountSvg(fig4Box,buildFig4MemorySVG({words:memWords,topics:memTopics,emojis:memEmojis,labels,palette:pal}))
    addFigLegend(fig4Box,4,'共同词汇、话题与表情面板',memoryLoading
      ?'正在从当前选区提取高频词语、话题与表情数据，完成后自动刷新。'
      :'a，选区内高频词云（字体大小按词频平方根缩放）。b，命中最高的 10 组预设常聊话题及双方占比。c，最常用的 Unicode 表情印记。')

    const mProse=buildMemoryAnalysisProse({words:memWords,topics:memTopics,emojis:memEmojis,labels,loading:memoryLoading})
    const twoCol4=add(fourth,'div','','natureTwoCol')
    const mc1=add(twoCol4,'div','','natureCol')
    add(mc1,'h2','高频词簇与主题结构')
    add(mc1,'p',mProse.lexicon)
    add(mc1,'h2','表情符号与语言温度')
    add(mc1,'p',mProse.emojiNote)
    const mc2=add(twoCol4,'div','','natureCol')
    if(mProse.topicTableRows.length){
      addBookTable(mc2,'表 3｜高频常聊话题明细（Top 6）',['话题','命中','双方构成'],mProse.topicTableRows)
    }else{
      add(mc2,'h2','话题统计说明')
      add(mc2,'p',memoryLoading?'正在计算各主题命中分布…':'当前选区文本较短或未命中预设话题关键词，词表仍可在分析页自定义筛选词继续探索。','natureSmallNote')
    }
    add(fourth,'footer',`LovePaper · ${meta.volLine} · Results III (Fig. 4, Table 3)\nEvery Message Tells a Story.`)
  }

  // ---------- Sheet 5: Extended Data Fig. 1 + Methods + Discussion + Citation ----------
  appendBadgesPage(book,meta,{from,until,gapMin,total,span,labels,isGroup,authorCount,allBadges,unlocked})

  // ---------- Sheet 6+: Album, Stories, Quotes & Photos ----------
  included=appendAlbum(book,top)

  // ---------- Final Sheet: Dedicated Back Cover & Acknowledgements ----------
  appendBackCoverPage(book,meta,{
    from,until,span,activeDays:rows.length,total,labels,isGroup,authorCount,
    theme:$('#theme')?.value||'nature',palette:pal
  })

  if(singlePageMode) book.dataset.measuring='1'
  paginate(book)
  if(singlePageMode) delete book.dataset.measuring
  syncPageOrderDetails()
  syncJournalPager()
  fit()
}
function appendBackCoverPage(book,meta,{from,until,span,activeDays,total,labels,isGroup,authorCount,theme,palette}){
  if($('#withColophon') && !$('#withColophon').checked) return
  const page=add(book,'div','','sheet natureSheet colophonPage')
  page.dataset.group='colophon'
  const m=document.createElement('div')
  m.className='mast natureRunningMast'
  const left=add(m,'span','','natureRunLeft')
  const b=add(left,'b','LovePaper')
  b.className='natureRunMark'
  add(left,'span',`  |  ${meta.volLine}  |  Back Cover`,'natureRunMeta')
  add(m,'span','BACK COVER & COLOPHON  /  06','natureRunRight')
  page.append(m)

  const figCount=1+($('#expanded')?.checked?1:0)+($('#withRhythm')?.checked?1:0)+($('#withTypes')?.checked?1:0)
  const tblCount=($('#expanded')?.checked?1:0)+($('#withRhythm')?.checked?1:0)+($('#withTypes')?.checked?1:0)+($('#withBadges')?.checked?1:0)
  const data=buildBackCoverData({
    from,until,span,activeDays,total,labels,isGroup,authorCount,theme,
    figureCount:figCount,tableCount:tblCount,
    customNote:$('#acknowledgement')?.value||'',
    archiveId:meta.archiveId,volLine:meta.volLine
  })

  const center=add(page,'div','','backCoverHero')
  const crest=add(center,'div','','backCoverCrest')
  try{
    const doc=new DOMParser().parseFromString(buildBackCoverCrestSVG(palette),'image/svg+xml')
    if(doc.documentElement?.nodeName.toLowerCase()==='svg') crest.append(document.importNode(doc.documentElement,true))
  }catch{}
  add(center,'p','ACKNOWLEDGEMENTS & COLOPHON','period natureSecTag backCoverCenter')
  add(center,'h1','致谢与封底','backCoverTitle')
  add(center,'p',data.acknowledgements,'backCoverLead'+(data.isCustom?' authored':''))
  add(center,'p',`“${data.quote}”`,'backCoverQuote')

  const two=add(page,'div','','natureTwoCol backCoverCols')
  const c1=add(two,'div','','natureCol')
  add(c1,'h2','致谢声明（Acknowledgements）')
  add(c1,'p','本刊记录的一切文字、时间分布、话题印记与画面，均由读者所选定的原始对话整理而成。向每一个在日常里认真回应、愿意把普通一天说给彼此听的瞬间致谢。')
  add(c1,'p','愿这本纸刊在未来的某一天被重新翻开时，仍能带回彼时的语气、季节与温度。')
  const c2=add(two,'div','','natureCol')
  addBookTable(c2,'出版与编印信息（Colophon）',['项目','记录'],data.colophonRows)

  const sign=add(page,'div','','backCoverSign')
  add(sign,'strong','LovePaper · Conversation Monograph')
  add(sign,'span',`${meta.archiveId}  ·  ${from} — ${until}`)

  add(page,'footer',`LovePaper · ${meta.volLine} · Back Cover & Acknowledgements\nEvery Message Tells a Story.`)
}
function appendBadgesPage(book,meta,{from,until,gapMin,total,span,labels,isGroup,authorCount,allBadges,unlocked}){
  if(!$('#withBadges')?.checked) return
  if(!allBadges.length) return
  const page=add(book,'div','','sheet natureSheet badgesPage')
  page.dataset.group='badges'
  page.append(makeRunningMast(meta,String(book.children.length+1).padStart(2,'0')))
  add(page,'p','EXTENDED DATA & DISCUSSION     ·     METHODS & CITATION','period natureSecTag')
  add(page,'h1',isGroup?'互动印记、方法说明与讨论（群聊版）':'互动印记、方法说明与讨论')
  const curated=unlocked.slice(0,12)
  add(page,'p',unlocked.length
    ?`在选区记录里，共点亮 ${unlocked.length} / ${allBadges.length} 枚互动印记。以下精选 ${curated.length} 枚排成扩展数据图版，并附本刊统计口径与局限说明。`
    :`当前选区暂未点亮互动印记（共 ${allBadges.length} 枚图鉴）。以下附本刊统计口径与局限说明。`,'lead')
  if(curated.length){
    const grid=add(page,'div','','journalBadgeGrid')
    const colorMap={blue:'#356a90',rose:'#a74662',ink:'#2d4540'}
    for(const aw of curated){
      const card=add(grid,'div','','journalBadgeCard')
      const emb=add(card,'div','','journalBadgeEmblem')
      emb.append(renderBadgeGlyphSVG(aw.glyph,colorMap[aw.color]||'#2d4540',30))
      const text=add(card,'div','','journalBadgeText')
      add(text,'span',aw.kicker,'journalBadgeKicker')
      add(text,'h3',aw.displayTitle)
      add(text,'p',aw.metric,'caption')
    }
    addFigLegend(page,1,'精选互动印记图版',`基于选区内统计规则自动判定，收录前 ${curated.length} 枚已解锁徽章（总计点亮 ${unlocked.length} / ${allBadges.length} 枚）。`,'Extended Data Fig.')
    if(unlocked.length>curated.length){
      const extra=add(page,'p','','natureBadgeIndex')
      const lbl=add(extra,'strong',`其余已解锁印记（+${unlocked.length-curated.length} 枚）：`)
      lbl.className='natureInlineStrong'
      extra.append(document.createTextNode(unlocked.slice(curated.length).map(aw=>aw.displayTitle).join(' · ')))
    }
  }

  // Dense Nature closing sections: Methods + Discussion + Table 4 + Citation
  const closing=buildClosingSections({
    from,until,gapMin,total,span,
    unlockedCount:unlocked.length,totalBadges:allBadges.length,
    labels,title:meta.title,year:meta.year,isGroup,authorCount
  })
  const twoCol5=add(page,'div','','natureTwoCol natureClosingCols')
  const mc=add(twoCol5,'div','','natureCol')
  add(mc,'h2','方法（Methods）')
  add(mc,'p',closing.methods)
  const dc=add(twoCol5,'div','','natureCol')
  add(dc,'h2','讨论与局限（Discussion）')
  add(dc,'p',closing.discussion)

  addBookTable(page,'表 4｜本刊档案与生成参数（Colophon）',['项目','记录','说明'],[
    ['档案编号',meta.archiveId,`${meta.volLine}`],
    ['选区与时区',`${from} — ${until}`,'统一换算至北京时间（UTC+8）'],
    ['消息与印记',`${fmt(total)} 条 · ${unlocked.length}/${allBadges.length} 枚`,isGroup?`群聊模式（${fmt(authorCount)} 人）`:`双人对话（${labels.me} / ${labels.other}）`],
    ['分段与导出',`间隔 ≥ ${gapMin} 分钟`,'纯矢量 SVG 图表 · 无损 PDF 打印'],
  ])

  const citeBox=add(page,'div','','natureCitationBox')
  add(citeBox,'strong','引用格式与数据说明（How to cite & Data availability）')
  add(citeBox,'p',closing.citation)
  add(citeBox,'p','原始聊天记录均由读者自行保管；本刊统计图与正文完全基于选区记录实时生成，不上传或留存任何对话原文。','natureCiteNote')

  add(page,'footer',`LovePaper · ${meta.volLine} · Extended Data & Methods\nEvery Message Tells a Story.`)
}
document.addEventListener('album-change',refresh)
document.addEventListener('labels-change',refresh)
for(const id of ['splitWidth','columns','inset','font','accent','size','theme','coverStyle','photoFrameStyle','quoteDensity','expanded','withRhythm','withTypes','withBadges','withColophon']) $('#'+id)?.addEventListener('input',refresh)
for(const id of ['headline','dedication','reflection','acknowledgement']){
  $('#'+id)?.addEventListener('input',scheduleRefresh)
  $('#'+id)?.addEventListener('change',refresh)
}
$('#journalPrevPage')?.addEventListener('click',()=>jumpToJournalPage(activePageIndex-1))
$('#journalNextPage')?.addEventListener('click',()=>jumpToJournalPage(activePageIndex+1))
$('#journalPageSelect')?.addEventListener('change',e=>jumpToJournalPage(Number(e.target.value)))
$('#journalViewMode')?.addEventListener('click',()=>{
  userPickedViewMode=true
  setViewMode(!singlePageMode)
})
;(()=>{
  const frame=$('#paperFrame')
  if(!frame) return
  let sx=0,sy=0,tracking=false
  frame.addEventListener('touchstart',e=>{
    if(!singlePageMode||e.touches.length!==1) return
    sx=e.touches[0].clientX
    sy=e.touches[0].clientY
    tracking=true
  },{passive:true})
  frame.addEventListener('touchend',e=>{
    if(!tracking||!singlePageMode||!e.changedTouches.length) return
    tracking=false
    const dir=computeSwipeDirection(e.changedTouches[0].clientX-sx,e.changedTouches[0].clientY-sy)
    if(dir) jumpToJournalPage(activePageIndex+dir,{scroll:false})
  },{passive:true})
})()
$('#print').onclick=()=>{
  $('main').hidden=true
  $('#studio').hidden=false
  if(!userPickedViewMode && window.innerWidth<=760 && !singlePageMode) setViewMode(true)
  window.scrollTo(0,0)
  ensureMemoryData()
  if(dirty || !$('#journal').childElementCount) refresh()
  else fit()
}
$('#back').onclick=()=>{closeEditor();$('#print').focus()}
$('#export').onclick=()=>window.print()
window.addEventListener('resize',fit)

export async function draft(){
  const fields=['columns','inset','primary','secondary','font','size','accent','coverStyle','photoFrameStyle','quoteDensity','from','until','theme','headline','dedication','reflection','gap']
  const state=Object.fromEntries(fields.map(k=>[k,$('#'+k).value]))
  const {me,other}=getSideLabels()
  if($('#labelMe')?.value.trim()) state.meName=me
  if($('#labelOther')?.value.trim()) state.otherName=other
  state.order=Array.from($('#pageOrder').children,e=>e.dataset.group)
  state.splitWidth=Number($('#splitWidth').value)
  state.withTypes=$('#withTypes').checked
  state.withRhythm=$('#withRhythm').checked
  state.withBadges=$('#withBadges')?.checked??false
  state.withColophon=$('#withColophon')?.checked??true
  state.acknowledgement=$('#acknowledgement')?.value??''
  state.expanded=$('#expanded').checked
  state.parts=[...$('#sections').children].map(line=>({
    layout:line.querySelector('select').value,title:line.querySelector('.blockTitle')?.value,
    id:Number(line.dataset.id),visible:line.querySelector('input').checked,note:line.querySelector('textarea').value
  }))
  return {...state,key:await getKey(),version:1}
}
export async function restore(data){
  const originalFile=source
  const state=validateDraft(data,await getKey())
  if(!availableDates.some(([d])=>d>=state.from && d<=state.until)) throw Error('草稿日期没有可用记录')
  if(source!==originalFile) throw Error('文件已变更')
  if($('#albumCards').childElementCount) throw Error('请先导出或移除当前故事、照片与摘录页，再载入草稿')
  applyState(state)
}
function applyState(state){
  $('#primary').value=state.primary??'#356a90'
  $('#secondary').value=state.secondary??'#b84969'
  applyColors()
  $('#font').value=state.font??'auto'
  $('#size').value=state.size??'11'
  $('#accent').value=state.accent??'auto'
  const studioStyle=normalizeStudioStyle(state)
  if($('#coverStyle')) $('#coverStyle').value=studioStyle.coverStyle
  if($('#photoFrameStyle')) $('#photoFrameStyle').value=studioStyle.photoFrameStyle
  if($('#quoteDensity')) $('#quoteDensity').value=studioStyle.quoteDensity
  orderPages(state.order)
  $('#splitWidth').value=state.splitWidth??50
  $('#columns').value=state.columns??'2'
  $('#inset').value=state.inset??'18'
  controls()
  const lines=[...$('#sections').children]
  for(const p of state.parts){
    const line=lines.find(el=>Number(el.dataset.id)===p.id)??createLine(p.title,p.id)
    line.querySelector('select').value=p.layout??'auto'
    line.querySelector('input').checked=p.visible
    line.querySelector('textarea').value=p.note
    $('#sections').append(line)
  }
  for(const k of ['from','until','theme','headline','dedication','reflection','gap']) $('#'+k).value=state[k]
  if($('#labelMe')) $('#labelMe').value=state.meName??''
  if($('#labelOther')) $('#labelOther').value=state.otherName??''
  $('#expanded').checked=state.expanded
  $('#withRhythm').checked=state.withRhythm===true
  $('#withTypes').checked=state.withTypes===true
  if($('#withBadges')) $('#withBadges').checked=state.withBadges===true
  if($('#withColophon')) $('#withColophon').checked=state.withColophon!==false
  if($('#acknowledgement')) $('#acknowledgement').value=state.acknowledgement??''
  $('#from').dispatchEvent(new Event('change'))
}
$('#saveDraft').onclick=async()=>{
  const file=source
  try {
    const state=await draft()
    if(file!==source) return
    download(new Blob([JSON.stringify(state)],{type:'application/json'}),'LovePaper-draft.json')
    $('#draftStatus').textContent='已请求下载草稿。故事、照片、摘录页及其说明不在草稿中。'
  } catch { $('#draftStatus').textContent='草稿生成失败，请检查源文件。' }
}
$('#restore').onclick=()=>$('#draftFile').click()
$('#draftFile').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  try {
    if(file.size>4194304) throw Error('草稿超过 4 MiB')
    await restore(JSON.parse(await file.text()))
    $('#draftStatus').textContent='草稿已恢复。语音时长依当前已测文件重新统计。'
  } catch(err) { $('#draftStatus').textContent=err instanceof SyntaxError?'无效的 JSON 草稿':err.message }
}
$('#docx').onclick=async()=>{
  exportingWord=true
  fit()
  try{
    const blob=await makeWordAsync($('#journal'))
    download(blob,'LovePaper.docx')
  }catch{
    exportingWord=false
    fit()
    $('#fit').textContent='Word 导出失败，请重试或改用打印 / 保存 PDF。'
    return
  }
  exportingWord=false
  fit()
}

let pendingProject,revision=0
function clearProject(){
  revision++
  pendingProject=null
  $('#projectPass').value=''
  $('#projectStatus').textContent=''
  $('#applyBox').hidden=true
}
export async function saveWork(password){
  const original=source
  const cards=albumState(),audio=audioState()
  const state=await draft()
  if(source!==original) throw Error('聊天文件已更换，请重新保存工程')
  const data={format:1,state,cards,audio}
  validateProject(data,state.key)
  return pack(data,password)
}
export async function readWork(file,password){
  const original=source
  const data=await unpackProject(file,password)
  if(source!==original) throw Error('聊天文件已更换')
  const project=validateProject(data,await getKey())
  if(!availableDates.some(([d])=>d>=project.state.from&&d<=project.state.until)) throw Error('工程日期没有可用记录')
  const audio=validateAudio(project.audio)
  await hydrate(project,original)
  if(source!==original) throw Error('聊天文件已更换')
  return {source:original,state:project.state,cards:project.cards,audio}
}
async function work(file){
  const password=$('#projectPass').value
  clearProject()
  const id=revision,box=$('#projectStatus')
  box.textContent=file?'正在核对来源和照片…':'正在打包当前编辑…'
  try{
    if(!file){
      const blob=await saveWork(password)
      if(id!==revision) return
      download(blob,'LovePaper.lovepaper')
      box.textContent='已请求下载'+(password?'加密':'未加密')+'工程。请妥善保管原聊天文件。'
      return
    }
    const project=await readWork(file,password)
    if(id!==revision) return
    pendingProject=project
    const {cards,state}=project
    const count=k=>cards.filter(c=>c[k]).length
    const photoCount=cards.reduce((n,c)=>n+(c.image?1:0)+(c.image2?1:0),0)
    box.textContent=state.from+' 至 '+state.until+' · '+count('story')+' 个故事、'+count('row')+' 条摘录、'+photoCount+' 张照片。替换前请保存未导出的编辑。'
    $('#applyBox').hidden=false
  }catch(e){
    if(id===revision) box.textContent=(e instanceof DOMException?'无法处理工程文件或照片':e.message)+'。当前编辑未变更。'
  }
}
$('#saveProject').onclick=()=>work(null)
$('#openProject').onclick=()=>$('#projectFile').click()
$('#projectFile').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file) work(file)
}
$('#discardProject').onclick=clearProject
$('#applyProject').onclick=()=>{
  if(!pendingProject||source!==pendingProject.source) return
  const {state,cards,audio}=pendingProject
  clearProject()
  restoreAudio(audio)
  replaceAlbum(cards)
  applyState(state)
  $('#projectStatus').textContent='已恢复工程，导出前请确认选区及纪念内容。'
}
