import {yearData} from './insights.js'
const $=s=>document.querySelector(s)
const day=86400000
let calendarAbort
export function calendar(days,range) {
  calendarAbort?.abort()
  calendarAbort=new AbortController()
  const {signal}=calendarAbort
  annual(days,range)
  const grid=$('#calendar')
  grid.replaceChildren()
  if(!days.length) return
  const values=new Map(days)
  const start=Date.parse(days[0][0]), end=Date.parse(days.at(-1)[0])
  if(end-start>day*36600) {grid.textContent='日期跨度超过百年，请核对时间戳';return}
  const peak=days.reduce((n,[,v])=>Math.max(n,v),1)
  let anchor
  document.addEventListener('pointerup',e=>{if(!grid.contains(e.target)) anchor=null},{signal})
  document.addEventListener('pointercancel',()=>{anchor=null},{signal})
  for(let ms=start;ms<=end;ms+=day) {
    const date=new Date(ms).toISOString().slice(0,10)
    const n=values.get(date)??0
    const tile=document.createElement('button')
    tile.dataset.day=date
    if(ms===start) tile.style.gridRow=String((new Date(ms).getUTCDay()+6)%7+1)
    tile.className='level'+Math.ceil(5*Math.sqrt(n/peak))
    tile.title=date+' · '+n+' 条'
    tile.setAttribute('aria-label',tile.title)
    tile.onfocus=tile.onmouseenter=()=>$('#hover').textContent=tile.title
    tile.onclick=()=>range(date,date)
    tile.onpointerdown=()=>{anchor=date}
    tile.onpointercancel=()=>{anchor=null}
    tile.onpointerup=e=>{
      const other=document.elementFromPoint(e.clientX,e.clientY)?.dataset.day
      if(anchor && other && other!==anchor) {
        const click=tile.onclick
        tile.onclick=null
        range(...[anchor,other].sort())
        setTimeout(()=>{tile.onclick=click},350)
      }
      anchor=null
    }
    grid.append(tile)
  }
}
export function highlight(from,until) {
  highlightYear(from,until)
  for(const tile of $('#calendar').children)
    tile.classList.toggle('dim',tile.dataset.day<from||tile.dataset.day>until)
  const hoverMsg=from+' — '+until
  $('#hover').textContent=hoverMsg
  $('#hover').dataset.defaultText=hoverMsg
}
$('#zoom').oninput=e=>$('#calendar').style.setProperty('--size',e.target.value+'px')

function highlightYear(a,b){
  for(const cell of $('#months').querySelectorAll('[data-annual]'))
    cell.classList.toggle('inRange',cell.dataset.annual>=a && cell.dataset.annual<=b)
}
function annual(days,range){
  const year=$('#year'),box=$('#months')
  year.replaceChildren()
  box.replaceChildren()
  $('#annual').hidden=!days.length
  $('#dateProbe').textContent=$('#yearSummary').textContent=''
  year.onchange=$('#wholeYear').onclick=null
  if(!days.length) return
  for(const y of [...new Set(days.map(([d])=>d.slice(0,4)))].sort().reverse())
    year.add(new Option(y+' 年',y))
  $('#wholeYear').onclick=()=>range(year.value+'-01-01',year.value+'-12-31')
  year.onchange=()=>{
    box.replaceChildren()
    const {months,total,active,best,peak,peakDay}=yearData(days,year.value)
    $('#yearSummary').textContent=total.toLocaleString('en-US')+' 条　·　活跃 '+active+' 天　·　最长连续 '+best+' 天　·　'+peakDay+' 最多，共 '+peak+' 条'
    const probeMsg='按周一至周日排列，指向日期查看条数。'
    $('#dateProbe').textContent=probeMsg
    $('#dateProbe').dataset.defaultText=probeMsg
    months.forEach(({dates,offset},i)=>{
      const month=document.createElement('div')
      const title=document.createElement('button')
      title.textContent=(i+1)+' 月　'+dates.reduce((n,[,v])=>n+v,0)+' 条'
      title.onclick=()=>range(dates[0][0],dates.at(-1)[0])
      month.append(title)
      for(const name of '一二三四五六日'){
        const span=document.createElement('span')
        span.textContent=name
        month.append(span)
      }
      dates.forEach(([d,n],j)=>{
        const cell=document.createElement('button')
        if(!j) cell.style.gridColumnStart=offset+1
        cell.className='shade'+Math.ceil(5*Math.sqrt(n/peak))
        cell.textContent=j+1
        cell.title=d+' · '+n+' 条'
        cell.setAttribute('aria-label',cell.title)
        cell.dataset.annual=d
        cell.onclick=()=>range(d,d)
        cell.onpointerenter=cell.onfocus=()=>$('#dateProbe').textContent=cell.title
        month.append(cell)
      })
      box.append(month)
    })
    highlightYear($('#from').value,$('#until').value)
  }
  year.onchange()
}
