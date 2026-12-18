import {arrange,paginate} from './layout.js'
import {applyColors} from './charts.js'
import {rhythmPage} from './rhythm-view.js'
import {pack,unpackProject,hydrate,validateProject} from './project.js'
import {audioState,validateAudio,restoreAudio} from './media-view.js'
import {appendAlbum,clearAlbum,albumState,replaceAlbum} from './album.js'
import {fingerprint,validateDraft,download} from './draft.js'
import {makeWord} from './word.js'
import {getSideLabels} from './overview-view.js'
import {stepSpring,SPRING_PRESETS,moveGroupOrder} from './spring.js'
const $=q=>document.querySelector(q)
const fmt=n=>n.toLocaleString('en-US')
function add(parent,tag,text,cls=''){
  const item=document.createElement(tag)
  item.className=cls
  item.textContent=text
  parent.append(item)
  return item
}
let included={quotes:0,photos:0,stories:0}
let snapshot,source,keyPromise,availableDates
export function setSource(file,dates=[]){
  availableDates=dates
  source=file
  keyPromise=null
}
const getKey=()=>keyPromise??=fingerprint(source)
const original=['时间分布','峰值日期','通话与语音']
const pageNames={main:'标题与正文',hours:'交流节奏',rhythm:'星期与小时',types:'消息形式',album:'故事与相册'}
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
function locatePreview(selector,emptyHint){
  if($('#studio').hidden)return
  const paper=$('#journal')
  const frame=$('#paperFrame')
  const target=paper.querySelector(selector)
  if(!target){
    $('#fit').textContent=emptyHint
    return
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
    sel.value=$('#columns')?.value||'1'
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
      sel.value=$('#columns')?.value||'1'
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
    toggle.append(chk,'显示交流节奏页')
    const jump=makeActionSpan('pageOrderJump','编辑后记 ↓','跳转到后记输入框',()=>{
      $('#reflection')?.scrollIntoView({behavior:'smooth',block:'center'})
      $('#reflection')?.focus({preventScroll:true})
    })
    wrap.append(toggle,meta,jump)
    wrap._sync=()=>{
      chk.checked=$('#expanded')?.checked??false
      const chars=$('#reflection')?.value.trim().length||0
      meta.textContent=chars?`后记已写 ${chars} 字`:'尚未填写后记'
    }
  }else if(key==='rhythm'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#withRhythm')?.checked??false
    chk.onchange=()=>{
      $('#withRhythm').checked=chk.checked
      refresh()
    }
    toggle.append(chk,'包含「一周里的每个小时」页')
    wrap.append(toggle,meta)
    wrap._sync=()=>{
      chk.checked=$('#withRhythm')?.checked??false
      meta.textContent=chk.checked?'已随选区生成独立图表页':'勾选后附加到纪念刊'
    }
  }else if(key==='types'){
    const toggle=document.createElement('label')
    toggle.className='pageOrderInlineCheck'
    const chk=document.createElement('input')
    chk.type='checkbox'
    chk.checked=$('#withTypes')?.checked??false
    chk.onchange=()=>{
      $('#withTypes').checked=chk.checked
      refresh()
    }
    toggle.append(chk,'包含「消息的不同形式」页')
    wrap.append(toggle,meta)
    wrap._sync=()=>{
      chk.checked=$('#withTypes')?.checked??false
      meta.textContent=chk.checked?'已随选区统计消息构成':'勾选后附加到纪念刊'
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
$('#newBlock').onclick=()=>{
  const ids=[...$('#sections').children].map(el=>Number(el.dataset.id))
  if(ids.length>=43){$('#draftStatus').textContent='最多添加 40 个文字块';return}
  createLine('我的章节',Math.max(...ids)+1).querySelector('.blockTitle').select()
  refresh()
}
controls()
$('#primary').oninput=$('#secondary').oninput=()=>{applyColors();refresh()}
$('#defaultColors').onclick=()=>{
  $('#primary').value='#356a90'
  $('#secondary').value='#b84969'
  applyColors()
  refresh()
}
function refresh(){
  if(snapshot) journal(...snapshot)
}
function fit(){
  if($('#studio').hidden) return
  const paper=$('#journal')
  const zoom=Math.min(1,$('#paperFrame').clientWidth/paper.offsetWidth)
  paper.style.transform='scale('+zoom+')'
  $('#paperFrame').style.height=Math.ceil(paper.offsetHeight*zoom)+'px'
  const overflow=[...paper.children].some(p=>p.scrollHeight>p.clientHeight+1 || p.scrollWidth>p.clientWidth+1)
  $('#docx').disabled=overflow
  $('#reflection').disabled=!$('#expanded').checked
  $('#fit').textContent=overflow?'有页面超出纸张，请缩短文字或隐藏章节。':'A4 · '+paper.children.length+' 页 · 含 '+included.quotes+' 条原文、'+included.photos+' 张照片、'+included.stories+' 个故事'
  $('#export').disabled=overflow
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
  setSource(null)
  $('#draftStatus').textContent=''
  $('#reflection').value=''
  $('#expanded').checked=true
  $('#withRhythm').checked=false
  $('#withTypes').checked=false
  $('#journal').replaceChildren()
  $('#headline').value='有消息的那些天'
  $('#dedication').value=''
  $('#theme').value='nature'
  $('#font').value=$('#accent').value='auto'
  $('#size').value='11'
  $('#columns').value='1'
  $('#inset').value='18'
  $('#splitWidth').value='50'
  expandedGroups.clear()
  orderPages()
  controls()
}
export function journal(rows,system,demo,restricted,hours) {
  $('#splitLabel').textContent=$('#splitWidth').value+'% / '+(100-Number($('#splitWidth').value))+'%'
  snapshot=[rows,system,demo,restricted,hours]
  const book=$('#journal')
  book.replaceChildren()
  $('#print').disabled=!rows.length
  if(!rows.length) return
  const from=$('#from').value,until=$('#until').value
  const span=1+(Date.parse(until)-Date.parse(from))/86400000
  const total=rows.reduce((n,[,v])=>n+v,0)
  const [date,max]=rows.reduce((best,r)=>r[1]>best[1]?r:best)
  for(const k of ['theme','font','size','accent']) book.dataset[k]=$('#'+k).value
  const page=add(book,'div','','sheet')
  page.dataset.group='main'
  const top=add(page,'div','','mast')
  add(top,'b','LovePaper')
  add(top,'span',demo?'合成样本':restricted?'待核对样张':'PERSONAL JOURNAL    /    01')
  add(page,'p',from+'     /     '+until,'period')
  add(page,'h1',$('#headline').value.trim()||'有消息的那些天')
  const note=$('#dedication').value.trim()
  if(note) add(page,'p',note,'dedication')
  add(page,'p','在这 '+fmt(span)+' 个自然日里，有 '+fmt(rows.length)+' 天留下了记录。'+
    '除去 '+fmt(system)+' 条系统记录，导出中还有 '+fmt(total-system)+' 条消息。','lead')
  const parts=original.map(()=>document.createElement('div'))
  const chart=add(parts[0],'section','','figure')
  add(chart,'h2','01　消息在时间里的分布')
  const step=Math.ceil(span/64)
  const bins=Array(Math.ceil(span/step)).fill(0)
  for(const [day,n] of rows) bins[Math.floor((Date.parse(day)-Date.parse(from))/86400000/step)]+=n
  const plot=add(chart,'div','','plot')
  const peak=Math.max(...bins)
  for(const v of bins) {
    const bar=add(plot,'div','')
    bar.style.height=v/peak*100+'%'
    if(v===peak) bar.className='high'
  }
  const axis=add(chart,'div','','axis')
  add(axis,'span',from)
  add(axis,'span','最高一组 '+fmt(peak)+' 条')
  add(axis,'span',until)
  add(chart,'p','从选区首日开始，每 '+step+' 天一组，末组按实际天数计算。含系统记录。','caption')
  add(parts[1],'h2','02　翻到 '+date)
  add(parts[1],'p','这一天留下了 '+max+' 条记录，是选区内记录最多的一天。'+
    '按有记录的日期计算，平均每天有 '+(total/rows.length).toFixed(1)+' 条。')
  add(parts[2],'h2','03　留在语音里的时间')
  add(parts[2],'p',$('#calls').textContent.replace('个有记录的日期','天有通话记录')+'。')
  const voice=$('#voiceTime').textContent.split(' · ')
  add(parts[2],'p',voice.length>2?voice[0]+'。'+voice.slice(2).join('，')+'。':voice[0]+'。')
  let number=0
  for(const line of $('#sections').children){
    if(!line.querySelector('input').checked) continue
    const part=parts[line.dataset.id]||document.createElement('div')
    part.dataset.layout=line.querySelector('select').value
    part.dataset.partId=String(line.dataset.id)
    if(line.querySelector('.blockTitle')) add(part,'h2','00　'+(line.querySelector('.blockTitle').value||'我的章节'))
    const title=part.querySelector('h2')
    title.textContent=String(++number).padStart(2,'0')+title.textContent.slice(2)
    const note=line.querySelector('textarea').value.trim()
    if(note) add(part,'p',note,'authored')
    page.append(part)
  }
  add(page,'footer','按 UTC+8 统计，峰值并列取最早。通话记录不代表接通，语音消息时长仅计已测音频。\nLovePaper     /     Every Message Tells a Story.')
  if($('#expanded').checked){
    const second=add(book,'div','','sheet')
    second.dataset.group='hours'
    const mast=top.cloneNode(true)
    mast.lastChild.textContent=demo?'合成样本 · 02':restricted?'待核对样张 · 02':'PERSONAL JOURNAL    /    02'
    second.append(mast)
    add(second,'p',from+'     /     '+until,'period')
    add(second,'h1','一天里的对话')
    add(second,'p',$('#split').textContent,'lead')
    const figure=add(second,'section','','figure')
    add(figure,'h2','按小时看消息量')
    const bars=add(figure,'div','','plot')
    const high=Math.max(...hours)
    for(const n of hours){
      const bar=add(bars,'div','')
      bar.style.height=n/high*100+'%'
      if(n===high) bar.className='high'
    }
    const ticks=add(figure,'div','','axis')
    for(const tick of ['00','06','12','18','23']) add(ticks,'span',tick)
    const best=hours.flatMap((n,i)=>n===high?[String(i).padStart(2,'0')]:[])
    add(figure,'p','按 UTC+8 汇总，含系统记录。'+best.join('、')+' 时的记录最多，每个峰值时段有 '+high+' 条。','caption')
    add(second,'h2','相邻消息之间')
    add(second,'p',$('#habits').textContent)
    add(second,'p','排除系统记录。相邻消息间隔至少 '+$('#gap').value+' 分钟时另起一段。换人间隔不代表实际回复用时。','caption')
    const body=$('#reflection').value.trim()
    if(body){add(second,'h2','后记');add(second,'p',body,'authored')}
    add(second,'footer','LovePaper     /     Every Message Tells a Story.')
  }
  rhythmPage(book,top)
  included=appendAlbum(book,top)
  paginate(book)
  syncPageOrderDetails()
  fit()
}
document.addEventListener('album-change',refresh)
document.addEventListener('labels-change',refresh)
for(const id of ['splitWidth','columns','inset','font','accent','size','theme','headline','dedication','expanded','reflection','withRhythm','withTypes']) $('#'+id).oninput=refresh
$('#print').onclick=()=>{
  $('main').hidden=true
  $('#studio').hidden=false
  window.scrollTo(0,0)
  refresh()
}
$('#back').onclick=()=>{closeEditor();$('#print').focus()}
$('#export').onclick=()=>window.print()
window.addEventListener('resize',fit)

export async function draft(){
  const fields=['columns','inset','primary','secondary','font','size','accent','from','until','theme','headline','dedication','reflection','gap']
  const state=Object.fromEntries(fields.map(k=>[k,$('#'+k).value]))
  const {me,other}=getSideLabels()
  if($('#labelMe')?.value.trim()) state.meName=me
  if($('#labelOther')?.value.trim()) state.otherName=other
  state.order=Array.from($('#pageOrder').children,e=>e.dataset.group)
  state.splitWidth=Number($('#splitWidth').value)
  state.withTypes=$('#withTypes').checked
  state.withRhythm=$('#withRhythm').checked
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
  orderPages(state.order)
  $('#splitWidth').value=state.splitWidth??50
  $('#columns').value=state.columns??'1'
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
$('#docx').onclick=()=>download(makeWord($('#journal')),'LovePaper.docx')

let pendingProject,revision=0
function clearProject(){
  revision++
  pendingProject=null
  $('#projectPass').value=''
  $('#projectStatus').textContent=''
  $('#applyBox').hidden=true
}
export async function saveWork(password){
  const cards=albumState(),audio=audioState()
  const state=await draft()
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
