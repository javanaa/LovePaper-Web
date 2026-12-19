import {phrases,phraseWords} from './phrases.js'
import {colorsForGraph} from './graphs.js'
import {download} from './draft.js'
import {renderPNG} from './charts.js'
import {getSideLabels} from './overview-view.js'
const $=s=>document.querySelector(s)
function resolvePhraseLabels(){
  const raw=getSideLabels()
  const count=Number(document.documentElement?.dataset?.groupCount||0)
  const customOther=Boolean($('#labelOther')?.value?.trim())
  const other=(count>=3&&!customOther)?`其他 ${count-1} 人`:raw.other
  return {me:raw.me,other}
}
const ns='http://www.w3.org/2000/svg'
const fmt=n=>Number(n||0).toLocaleString('en-US')
const svgEl=(tag,attrs={},text='')=>{
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v))
  if(text!=='') el.textContent=text
  return el
}
let report,seriesReport,topicReport,settings,handlers
export function clearTrack(reset=false){
  report=seriesReport=settings=null
  $('#trackStatus').textContent=''
  $('#trackMonths').replaceChildren()
  $('#trackResult').hidden=true
  if($('#wordSeriesVisual')) $('#wordSeriesVisual').replaceChildren()
  if(reset){
    topicReport=null
    if($('#topicVisual')){$('#topicVisual').replaceChildren();$('#topicVisual').hidden=true}
    $('#phraseSet').selectedIndex=0
    $('#phraseSide').selectedIndex=0
    $('#phraseWords').value=phrases[0][1]
  }
}
function renderSeries(){
  const box=$('#wordSeriesVisual')
  if(!box) return
  box.replaceChildren()
  if(!seriesReport?.series?.length || !seriesReport.periods.length) return
  const [blue,rose]=colorsForGraph()
  const {periods,series,textCount}=seriesReport
  const head=document.createElement('div')
  head.className='visualHeader'
  const h=document.createElement('h3')
  h.textContent='熟悉的话，在什么时候出现？'
  const sub=document.createElement('small')
  sub.textContent='统一指标：含词消息条数 · '+fmt(textCount)+' 条纯文本'
  head.append(h,sub)
  box.append(head)

  const grid=document.createElement('div')
  grid.className='miniSeriesGrid'
  for(const item of series){
    const card=document.createElement('button')
    card.type='button'
    card.className='miniSeriesCard'
    card.title='点击检索「'+item.word+'」'
    card.onclick=()=>handlers.search?.(item.word)
    const title=document.createElement('strong')
    title.textContent=item.word
    const meta=document.createElement('div')
    meta.className='miniMeta'
    meta.textContent=fmt(item.total)+' 条含词 · 字面 '+fmt(item.occurrences)+' 次'
    const split=document.createElement('div')
    split.className='miniSplit'
    const {me:meLabel,other:otherLabel}=resolvePhraseLabels()
    const s1=document.createElement('span')
    s1.style.color=blue
    s1.textContent=meLabel+' '+fmt(item.me)
    const s2=document.createElement('span')
    s2.style.color=rose
    s2.textContent=otherLabel+' '+fmt(item.partner)
    split.append(s1,s2)

    const svg=svgEl('svg',{viewBox:'0 0 220 92',width:220,height:92,'aria-hidden':'true'})
    const maxV=Math.max(1,...item.points.flatMap(([,a,b])=>[a,b]))
    const x0=26,x1=208,y0=72,y1=12
    for(const r of [0,0.5,1]){
      const y=y0-(y0-y1)*r
      svg.append(svgEl('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:'#e5e2d9','stroke-dasharray':'2 2'}))
      svg.append(svgEl('text',{x:x0-4,y:y+3,'text-anchor':'end','font-size':9,fill:'#8a8d89'},Math.round(maxV*r)))
    }
    const pts=(idx)=>item.points.map((p,k)=>{
      const x=periods.length===1?(x0+x1)/2:x0+(x1-x0)*k/(periods.length-1)
      const y=y0-(y0-y1)*(p[idx]/maxV)
      return [x,y]
    })
    const p1=pts(1),p2=pts(2)
    if(p1.length>1){
      svg.append(svgEl('polyline',{points:p1.map(p=>p.join(',')).join(' '),fill:'none',stroke:blue,'stroke-width':1.8}))
      svg.append(svgEl('polyline',{points:p2.map(p=>p.join(',')).join(' '),fill:'none',stroke:rose,'stroke-width':1.8}))
    }
    p1.forEach(([x,y])=>svg.append(svgEl('circle',{cx:x,cy:y,r:2,fill:blue})))
    p2.forEach(([x,y])=>svg.append(svgEl('circle',{cx:x,cy:y,r:2,fill:rose})))
    svg.append(svgEl('text',{x:x0,y:86,'font-size':9,fill:'#8a8d89'},periods[0].slice(2).replace('-','.')))
    if(periods.length>1) svg.append(svgEl('text',{x:x1,y:86,'text-anchor':'end','font-size':9,fill:'#8a8d89'},periods.at(-1).slice(2).replace('-','.')))
    card.append(title,meta,split,svg)
    grid.append(card)
  }
  box.append(grid)

  if(series.length>1){
    const palette=[blue,rose,'#6a9586','#be8e4b','#6b5b8c','#357376','#a85845','#5a6368']
    const dashes=['','4 3','6 2 2 2','2 3','','5 3']
    const multi=svgEl('svg',{viewBox:'0 0 840 260',width:840,height:260,'font-family':'Microsoft YaHei,system-ui,sans-serif',class:'multiTrendSVG',role:'img','aria-label':'多词时间变化折线图'})
    multi.append(svgEl('rect',{width:840,height:260,fill:'#fffdf9',rx:10}))
    const maxAll=Math.max(1,...series.flatMap(s=>s.points.map(p=>p[0])))
    const top=Math.ceil(maxAll/4)*4||4
    const x0=56,x1=808,y0=214,y1=72
    for(let j=0;j<=4;j++){
      const v=top*j/4,y=y0-(y0-y1)*(j/4)
      multi.append(svgEl('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:'#e5e2d9','stroke-dasharray':'3 3'}))
      multi.append(svgEl('text',{x:x0-8,y:y+4,'text-anchor':'end','font-size':11,fill:'#7b807d'},v))
    }
    series.forEach((s,idx)=>{
      const col=idx%3,row=Math.floor(idx/3)
      const lx=56+col*252,ly=24+row*22
      const c=palette[idx%palette.length],d=dashes[idx%dashes.length]
      multi.append(svgEl('line',{x1:lx,y1:ly,x2:lx+22,y2:ly,stroke:c,'stroke-width':2.2,'stroke-dasharray':d}))
      multi.append(svgEl('text',{x:lx+28,y:ly+4,'font-size':12,fill:'#3b4744'},s.word+' · '+fmt(s.total)+' 条'))
      const pts=s.points.map((p,k)=>{
        const x=periods.length===1?(x0+x1)/2:x0+(x1-x0)*k/(periods.length-1)
        const y=y0-(y0-y1)*(p[0]/top)
        return [x,y]
      })
      if(pts.length>1) multi.append(svgEl('polyline',{points:pts.map(p=>p.join(',')).join(' '),fill:'none',stroke:c,'stroke-width':2.2,'stroke-dasharray':d}))
      pts.forEach(([x,y])=>multi.append(svgEl('circle',{cx:x,cy:y,r:2.6,fill:c})))
    })
    const step=Math.max(1,Math.ceil(periods.length/8))
    periods.forEach((p,k)=>{
      if(k%step===0||k===periods.length-1){
        const x=periods.length===1?(x0+x1)/2:x0+(x1-x0)*k/(periods.length-1)
        multi.append(svgEl('text',{x,y:236,'text-anchor':'middle','font-size':11,fill:'#7b807d'},p.slice(2).replace('-','.')))
      }
    })
    box.append(multi)
  }
}

export function renderTopics(data){
  topicReport=data
  const box=$('#topicVisual')
  if(!box) return
  box.replaceChildren()
  if(!data?.textCount){box.hidden=true;return}
  box.hidden=false
  const [blue,rose]=colorsForGraph()
  const {me:meLabel,other:otherLabel}=resolvePhraseLabels()
  const sorted=[...data.topics].sort((a,b)=>b.total-a.total)
  const count=sorted.length
  const head=document.createElement('div')
  head.className='visualHeader'
  const h=document.createElement('h3')
  h.textContent='我们常聊到什么？'
  const sub=document.createElement('small')
  sub.textContent=$('#from').value+' — '+$('#until').value+' · '+count+' 组预设日常话题'
  head.append(h,sub)
  box.append(head)

  const max=Math.max(1,...sorted.map(t=>t.total))
  const rowH=32
  const svgH=62+count*rowH+18
  const svg=svgEl('svg',{viewBox:`0 0 840 ${svgH}`,width:840,height:svgH,'font-family':'Microsoft YaHei,system-ui,sans-serif',role:'img','aria-label':'常聊话题双方构成'})
  svg.append(svgEl('rect',{width:840,height:svgH,fill:'#fffdf9',rx:12}))
  const otherX=Math.max(150,82+Math.min(18,meLabel.length)*13)
  svg.append(svgEl('circle',{cx:48,cy:28,r:5,fill:blue}))
  svg.append(svgEl('text',{x:60,y:33,'font-size':13,fill:'#334441'},meLabel))
  svg.append(svgEl('circle',{cx:otherX,cy:28,r:5,fill:rose}))
  svg.append(svgEl('text',{x:otherX+12,y:33,'font-size':13,fill:'#334441'},otherLabel))
  sorted.forEach((t,idx)=>{
    const y=56+idx*rowH
    const clickable=t.total>0
    const rowAttrs=clickable
      ?{class:'topicBarRow',role:'button',tabindex:0,'aria-label':`查看话题「${t.name}」的 ${fmt(t.total)} 条命中原文`}
      :{class:'topicBarRow is-empty'}
    const g=svgEl('g',rowAttrs)
    if(clickable){
      g.append(svgEl('rect',{class:'topicBarHit',x:24,y:y-6,width:792,height:28,rx:8,fill:'transparent'}))
      const trigger=()=>handlers?.topicRead?.(t.name)
      g.addEventListener('click',trigger)
      g.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();trigger()}
      })
    }
    g.append(svgEl('text',{x:36,y:y+13,'font-size':13.5,fill:clickable?'#2c3d39':'#8a8f8c'},t.name))
    g.append(svgEl('rect',{x:164,y:y,width:576,height:16,rx:8,fill:'#efede6'}))
    const wMe=t.me/max*576, wPartner=t.partner/max*576, wUnk=t.unknown/max*576
    let x=164
    if(wMe>0){g.append(svgEl('rect',{x,y,width:wMe,height:16,rx:wPartner||wUnk?0:8,fill:blue}));x+=wMe}
    if(wPartner>0){g.append(svgEl('rect',{x,y,width:wPartner,height:16,rx:wMe||wUnk?0:8,fill:rose}));x+=wPartner}
    if(wUnk>0){g.append(svgEl('rect',{x,y,width:wUnk,height:16,rx:8,fill:'#8a8f8c'}))}
    g.append(svgEl('text',{x:806,y:y+13,'text-anchor':'end','font-size':13.5,fill:clickable?'#4e5855':'#9aa09c'},fmt(t.total)))
    svg.append(g)
  })
  box.append(svg)
  const note=document.createElement('p')
  note.className='note'
  note.textContent=count+' 组预设关键词逐字匹配，每条每话题计一次，话题可以重叠，已按命中条数降序排列。点击任意有命中的话题条，可在下方展开对应原文与对话气泡。'
  const serializeClean=()=>{
    const clone=svg.cloneNode(true)
    for(const el of clone.querySelectorAll('.topicBarHit')) el.remove()
    for(const el of clone.querySelectorAll('[role],[tabindex]')){el.removeAttribute('role');el.removeAttribute('tabindex')}
    return new XMLSerializer().serializeToString(clone)
  }
  const actions=document.createElement('div')
  actions.className='visualActions'
  const sBtn=document.createElement('button')
  sBtn.type='button';sBtn.className='light';sBtn.textContent='导出 SVG'
  sBtn.onclick=()=>download(new Blob([serializeClean()],{type:'image/svg+xml'}),'LovePaper-常聊话题.svg')
  const pBtn=document.createElement('button')
  pBtn.type='button';pBtn.className='light';pBtn.textContent='导出 PNG'
  pBtn.onclick=async()=>{try{download(await renderPNG(serializeClean()),'LovePaper-常聊话题.png')}catch{}}
  actions.append(sBtn,pBtn)
  box.append(note,actions)
}

function render(){
  if(!report) return
  const {months,total}=report
  const density=$('#unit').value==='percent'
  const amount=m=>density?100*m.direct/m.n:m.direct
  const max=Math.max(0,...months.map(([,m])=>amount(m)))||1
  $('#trackStatus').textContent=total.n?'选区内 '+total.n+' 条纯文本，直接命中 '+total.direct+' 条（'+(100*total.direct/total.n).toFixed(2)+'%），疑似否定 '+total.review+' 条。':'这个方向在选区内没有纯文本。'
  $('#trackResult').hidden=!total.n
  const root=$('#trackMonths')
  root.replaceChildren()
  const row=(label,m,period)=>{
    const el=document.createElement('div')
    const name=document.createElement('span')
    name.textContent=label
    const direct=document.createElement('button')
    const bar=document.createElement('span')
    bar.style.width=Math.min(100,100*amount(m)/max)+'%'
    if(period) direct.append(bar)
    const unit=density?amount(m).toFixed(2)+'%':m.direct+' 条'
    direct.append(document.createTextNode(unit+' / '+m.n+' 条'))
    direct.title=label+' · 直接命中 '+m.direct+' 条，共 '+m.n+' 条纯文本'
    direct.disabled=!m.direct
    direct.onclick=()=>handlers.read({...settings,kind:'direct',period})
    const review=document.createElement('button')
    review.className='light'
    review.disabled=!m.review
    review.textContent='复核 '+m.review
    review.onclick=()=>handlers.read({...settings,kind:'review',period})
    el.append(name,direct,review)
    root.append(el)
  }
  if(total.n) row('合计',total,'')
  for(const [key,m] of months) row(key,m,key)
  renderSeries()
}
export function linkedTrend(data,opts){report=data;seriesReport=data.series??null;settings=opts;render()}
export function setupTrack(actions){
  handlers=actions
  const select=$('#phraseSet'),field=$('#phraseWords')
  phrases.forEach(([name],i)=>select.add(new Option(name,i)))
  select.add(new Option('自定义','custom'))
  clearTrack(true)
  const reset=()=>{clearTrack();actions.cancel()}
  select.onchange=()=>{reset();field.value=phrases[select.value]?.[1]||''}
  field.oninput=()=>{select.value='custom';reset()}
  $('#phraseSide').onchange=reset
  $('#unit').onchange=render
  $('#trackClear').onclick=()=>{actions.cancel(true);clearTrack(true)}
  $('#trackRun').onclick=()=>{
    reset()
    if(!phraseWords(field.value).length){$('#trackStatus').textContent='请先填写有效词语。';return}
    settings={words:field.value,side:Number($('#phraseSide').value)}
    $('#trackStatus').textContent='正在按月统计…'
    actions.run(settings,data=>{report=data;seriesReport=data.series??null;render()},()=>{
      $('#trackStatus').textContent='月度词频统计失败，请重新点击或重新导入文件。'
    })
  }
  if($('#topicRun')) $('#topicRun').onclick=()=>actions.topics?.(renderTopics,()=>{
    if($('#trackStatus')) $('#trackStatus').textContent='常聊话题统计失败，请稍后重试。'
  })
  for(const ev of ['colors-change','labels-change']){
    document.addEventListener(ev,()=>{
      if(topicReport && $('#topicVisual') && !$('#topicVisual').hidden) renderTopics(topicReport)
      if(seriesReport && $('#trackResult') && !$('#trackResult').hidden) renderSeries()
    })
  }
}
