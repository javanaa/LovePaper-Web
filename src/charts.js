import {download} from './draft.js'
import {colorsForGraph,tint} from './graphs.js'
import {rhythmSVG,paint} from './rhythm-view.js'
import {cloud} from './discover.js'
import {EXPORT_FONT_STACKS} from './wrapped-core.js'
const $=s=>document.querySelector(s)
const titles={calendar:'日历热力图',months:'年度日历',hours:'小时分布',callHours:'通话时段',bars:'每日消息量',contrast:'用词差异',trackMonths:'月度表达',cloud:'词云',rhythmChart:'节奏'}
const ns='http://www.w3.org/2000/svg'
const node=(tag,attrs={},text='')=>{
  const el=document.createElementNS(ns,tag)
  for(const [key,v] of Object.entries(attrs)) el.setAttribute(key,v)
  el.textContent=text
  return el
}
const fmt=n=>n.toLocaleString('en-US')
export function artwork(id){
  const root=$('#'+id)
  if(id==='rhythmChart') return rhythmSVG()
  if(id==='cloud'){
    const s=root.querySelector('svg')?.cloneNode(true)
    if(!s) return ''
    for(const el of s.querySelectorAll('text')){el.removeAttribute('role');el.removeAttribute('tabindex')}
    return new XMLSerializer().serializeToString(s)
  }
  if(!root.children.length) return ''
  const [a,b]=colorsForGraph()
  const s=node('svg',{'font-family':EXPORT_FONT_STACKS.editorial.body})
  const rect=(x,y,width,height,fill)=>s.append(node('rect',{x,y,width,height,fill,rx:2}))
  const label=(x,y,text,size=15,fill='#233c38',anchor='start')=>s.append(node('text',{x,y,'font-size':size,fill,'text-anchor':anchor},text))
  const children=[...root.children]
  let h=400,w=1120
  label(32,39,titles[id],24)
  label(32,69,$('#from').value+' — '+$('#until').value+(id==='trackMonths'?' · '+$('#phraseSet').selectedOptions[0].text+' · '+$('#phraseSide').selectedOptions[0].text:''),16)
  if(id==='calendar'){
    const offset=(new Date(children[0].dataset.day).getUTCDay()+6)%7
    const span=52*7
    h=95+Math.ceil((children.length+offset)/span)*188
    children.forEach((c,i)=>{
      const k=i+offset,x=65+Math.floor(k%span/7)*20,y=118+Math.floor(k/span)*188
      if(!i||k%span===0) label(32,y-10,c.dataset.day)
      if(!i||k%span===0) Array.from('一二三四五六日').forEach((v,j)=>label(35,y+15+j*20,v))
      rect(x,y+k%7*20,18,18,getComputedStyle(c).backgroundColor)
      s.lastChild.append(node('title',{},c.title))
      if(c.classList.contains('dim')) s.lastChild.setAttribute('opacity','.25')
    })
  }else if(id==='months'){
    h=1110
    label(1088,39,$('#year').value+' 年',20,a,'end')
    children.forEach((m,j)=>{
      const x=30+j%4*270,y=111+Math.floor(j/4)*332
      label(x,y,m.firstChild.textContent,18)
      const tiles=[...m.querySelectorAll('[data-annual]')]
      const shift=(new Date(tiles[0].dataset.annual).getUTCDay()+6)%7
      Array.from('一二三四五六日').forEach((v,i)=>label(x+i*36+14,y+30,v,14,a,'middle'))
      tiles.forEach((c,i)=>{
        const px=x+(shift+i)%7*36,py=y+43+Math.floor((shift+i)/7)*38
        rect(px,py,32,33,getComputedStyle(c).backgroundColor)
        s.lastChild.append(node('title',{},c.title))
        if(c.classList.contains('inRange')&&!c.classList.contains('shade0')) s.lastChild.setAttribute('stroke',a)
        label(px+16,py+22,c.textContent,15,getComputedStyle(c).color,'middle')
      })
    })
  }else if(id==='contrast'||id==='trackMonths'){
    const contrast=id==='contrast'
    const rows=children.filter(c=>c.tagName==='DIV')
    if(!rows.length) return ''
    h=110+rows.length*(contrast?66:35)
    rows.forEach((r,i)=>{
      const y=100+i*(contrast?66:35)
      label(32,y+15,r.firstChild.textContent,14)
      if(contrast){
        r.querySelectorAll('span').forEach((bar,k)=>{
          rect(290,y+k*26,550*parseFloat(bar.style.width)/100,15,k?b:a)
          label(860,y+k*26+14,r.querySelectorAll('small')[k].textContent)
        })
      }else{
        const bar=r.querySelector('button span')
        if(bar) rect(140,y,605*parseFloat(bar.style.width)/100,20,a)
        label(760,y+16,r.children[1].textContent)
        label(992,y+16,r.lastChild.textContent,14,b)
      }
    })
  }else{
    const values=children.map(c=>Number(c.title.split(' · ')[1].split(' ')[0]))
    const peak=values.reduce((n,v)=>Math.max(v,n),0)
    const step=1060/values.length
    label(1088,39,'峰值 '+fmt(peak)+' 条',18,b,'end')
    children.forEach((c,i)=>{
      const height=245*values[i]/(peak||1)
      rect(30+i*step,345-height,step*.84,height,values[i]===peak?b:a)
      s.lastChild.append(node('title',{},c.title))
      if(i%Math.ceil(values.length/(id==='bars'?8:24))===0) label(30+i*step,372,c.dataset.date||c.dataset.hour,13)
    })
  }
  s.setAttribute('viewBox','0 0 '+w+' '+h)
  s.setAttribute('width',w)
  s.setAttribute('height',h)
  s.prepend(node('rect',{width:w,height:h,fill:'#fffefa'}))
  return new XMLSerializer().serializeToString(s)
}
export async function renderPNG(svg){
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  await image.decode()
  const c=document.createElement('canvas')
  const scale=Math.min(2,15000/image.height,Math.sqrt(24000000/image.width/image.height))
  c.width=Math.ceil(image.width*scale)
  c.height=Math.ceil(image.height*scale)
  c.getContext('2d').drawImage(image,0,0,c.width,c.height)
  const blob=await new Promise(done=>c.toBlob(done))
  if(!blob) throw Error('PNG')
  return blob
}
let space=false
document.addEventListener('keydown',e=>{if(e.code==='Space'&&e.target===document.body){space=true;e.preventDefault()}})
document.addEventListener('keyup',e=>{if(e.code==='Space') space=false})
window.addEventListener('blur',()=>space=false)
const controls=[]
export function linkedRange(a,b){
  for(const {date} of controls) date.textContent=a+' — '+b
  if($('#year').value&&a.slice(0,4)===b.slice(0,4)&&$('#year').value!==a.slice(0,4)&&
    [...$('#year').options].some(o=>o.value===a.slice(0,4))){
    $('#year').value=a.slice(0,4)
    $('#year').onchange()
  }
}
export function setupCharts(dates,range){
  for(const id of Object.keys(titles)){
    const el=$('#'+id),target=id==='rhythmChart'?$('.graphScroll'):el
    const frame=document.createElement('div'),row=document.createElement('div')
    frame.className='panFrame'
    row.className='chartTools'
    row.dataset.tools=id
    target.before(row,frame)
    frame.append(target)
    const date=document.createElement('small')
    const controlsWrap=document.createElement('div')
    controlsWrap.className='chartToolClusters'
    const zoomGroup=document.createElement('div')
    zoomGroup.className='chartToolGroup'
    const rangeGroup=document.createElement('div')
    rangeGroup.className='chartToolGroup'
    controlsWrap.append(zoomGroup,rangeGroup)
    row.append(date,controlsWrap)
    const btn=(text,title,fn,group=rangeGroup)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=text
      b.title=title
      b.setAttribute('aria-label',titles[id]+' · '+title)
      b.onclick=fn
      group.append(b)
      return b
    }
    let z=1,drag,suppress=false
    const zoom=(v,x=frame.clientWidth/2,y=frame.clientHeight/2)=>{
      const old=z
      z=Math.min(4,Math.max(1,v))
      const left=(frame.scrollLeft+x)*z/old-x,top=(frame.scrollTop+y)*z/old-y
      target.style.zoom=z
      target.style.width='100%'
      target.style.minWidth=z===1?'':frame.clientWidth+'px'
      frame.scrollTo(left,top)
      reset.textContent=Math.round(z*100)+'%'
    }
    btn('−','缩小',()=>zoom(z/1.25),zoomGroup)
    const reset=btn('100%','重置画面',()=>{zoom(1);target.scrollTo(0,0);frame.scrollTo(0,0)},zoomGroup)
    btn('＋','放大',()=>zoom(z*1.25),zoomGroup)
    function shift(factor,move){
      const days=dates()
      if(!days.length) return
      const day=86400000,start=Date.parse(days[0][0])/day,end=Date.parse(days.at(-1)[0])/day
      const lo=Date.parse($('#from').value)/day,hi=Date.parse($('#until').value)/day
      if(!(lo<=hi)) return range(days[0][0],days.at(-1)[0])
      const n=Math.min(end-start+1,Math.max(1,Math.round((hi-lo+1)*factor)))
      const first=Math.max(start,Math.min(end-n+1,Math.round((lo+hi-n+1)/2)+move*Math.max(1,Math.floor(n/2))))
      const fmt=x=>new Date(x*day).toISOString().slice(0,10)
      range(fmt(first),fmt(first+n-1))
    }
    btn('←','上个时段',()=>shift(1,-1))
    btn('缩短','时间范围减半',()=>shift(.5,0))
    btn('延长','时间范围加倍',()=>shift(2,0))
    btn('→','下个时段',()=>shift(1,1))
    btn('全部','全部日期',()=>$('#reset').click())
    if(!['rhythmChart','cloud'].includes(id)){
      const exportGroup=document.createElement('div')
      exportGroup.className='chartToolGroup'
      controlsWrap.append(exportGroup)
      for(const ext of ['SVG','PNG']) btn(ext,'导出完整 '+ext,async()=>{
        try{
          const content=artwork(id)
          if(!content){date.textContent='暂无图表数据';return}
          download(ext==='PNG'?await renderPNG(content):new Blob([content],{type:'image/svg+xml'}),'LovePaper-'+titles[id]+'.'+ext.toLowerCase())
        }catch{date.textContent='导出失败，请尝试 SVG'}
      },exportGroup)
    }
    frame.onwheel=e=>{
      if(!e.ctrlKey) return
      e.preventDefault()
      const rect=frame.getBoundingClientRect()
      zoom(z*(e.deltaY<0?1.25:.8),e.clientX-rect.left,e.clientY-rect.top)
    }
    frame.addEventListener('pointerdown',e=>{
      suppress=false
      if(e.button!==0||(!(space||e.shiftKey)&&['calendar','bars'].includes(id))) return
      if(space||e.shiftKey)e.stopPropagation()
      drag={x:e.clientX,y:e.clientY,left:frame.scrollLeft,top:frame.scrollTop,sx:target.scrollLeft,sy:target.scrollTop}
    },true)
    frame.onpointermove=e=>{
      if(!drag||!e.buttons)return
      const x=drag.x-e.clientX,y=drag.y-e.clientY
      if(Math.abs(x)+Math.abs(y)<5&&!suppress)return
      suppress=true
      frame.setPointerCapture(e.pointerId)
      frame.scrollTo(drag.left+x,drag.top+y)
      target.scrollTo(drag.sx+(x+drag.left-frame.scrollLeft)/z,drag.sy+(y+drag.top-frame.scrollTop)/z)
    }
    frame.addEventListener('pointerup',e=>{
      if(suppress||drag&&['calendar','bars'].includes(id))e.stopPropagation()
      drag=null
    },true)
    frame.onpointercancel=()=>drag=null
    frame.addEventListener('click',e=>{if(suppress&&e.detail){e.stopPropagation();e.preventDefault()}suppress=false},true)
    controls.push({date,reset})
  }
}
export function applyColors(){
  const [a,b]=colorsForGraph()
  const root=document.documentElement
  root.dataset.custom=a==='#356a90'&&b==='#b84969'?'no':'yes'
  root.style.setProperty('--first',a)
  root.style.setProperty('--other',b)
  for(let i=1;i<=5;i++) root.style.setProperty('--shade'+i,tint(a,i/5))
  paint()
  cloud()
  document.dispatchEvent(new Event('colors-change'))
}
export function resetCharts(){
  for(const {reset} of controls)reset.click()
  applyColors()
}
