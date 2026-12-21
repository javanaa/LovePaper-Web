import {graph,draw,svg,names,categories,share} from './graphs.js'
import {summary,sum} from './rhythm.js'
import {download} from './draft.js'
import {getSideLabels} from './overview-view.js'
const $=q=>document.querySelector(q)
let current,selected=0,model
export function showRhythm(data){
  current=data
  $('#rhythmSummary').textContent=data?summary(data):''
  $('#rhythmPanel').hidden=!data?.total
  $('#rhythmSide').value='0'
  $('#probe').textContent=''
  $('#hits').replaceChildren()
  const canvas=$('#rhythmChart')
  canvas.width=0
  model=null
  if(data?.total) paint()
}
export function rhythmSVG(){return model?svg(model):''}
export function getRhythmSnapshot(){return current}
export function paint(){
  if(!current?.total) return
  $('#rhythmSide').hidden=selected!==2 || !current.known
  model=graph(current,selected,Number($('#rhythmSide').value))
  draw($('#rhythmChart'),model)
  $('#rhythmChart').setAttribute('aria-label',names[selected])
  $('#probe').textContent='指向或点击图中位置，查看对应条数。'
  $('#hits').replaceChildren()
  for(const {x,y,w,h,title} of model.targets){
    const button=document.createElement('button')
    button.setAttribute('aria-label',title)
    button.style.left=x/8.5+'%'
    button.style.top=y/3+'%'
    button.style.width=w/8.5+'%'
    button.style.height=h/3+'%'
    button.onclick=button.onfocus=button.onpointerenter=()=>$('#probe').textContent=title
    $('#hits').append(button)
  }
  for(const b of document.querySelectorAll('[data-graph]'))
    b.setAttribute('aria-pressed',Number(b.dataset.graph)===selected)
}
for(const b of document.querySelectorAll('[data-graph]'))
  b.onclick=()=>{selected=Number(b.dataset.graph);paint()}
$('#rhythmSide').onchange=paint
$('#graphZoom').oninput=e=>$('.rhythmGraph').style.width=e.target.value+'%'
$('#saveSVG').onclick=()=>{if(!model) return;download(new Blob([svg(model)],{type:'image/svg+xml'}),'LovePaper-'+names[selected]+'.svg')}
$('#savePNG').onclick=()=>{
  if(!model) return
  const name='LovePaper-'+names[selected]+'.png'
  $('#rhythmChart').toBlob(blob=>{if(blob)download(blob,name)})
}
export function rhythmPage(book,top){
  if(!current?.total) return
  if($('#withRhythm').checked) appendix(book,top,false)
  if($('#withTypes').checked) appendix(book,top,true)
}
function appendix(book,top,types){
  const page=document.createElement('div')
  page.className='sheet rhythmPage'
  page.dataset.group=types?'types':'rhythm'
  const mast=top.cloneNode(true)
  mast.lastChild.textContent=mast.lastChild.textContent.replace(/\s*\/\s*01$/,'')+'  /  '+String(book.children.length+1).padStart(2,'0')
  page.append(mast)
  const add=(tag,text,cls)=>{
    const item=document.createElement(tag)
    if(cls) item.className=cls
    item.textContent=text
    page.append(item)
    return item
  }
  if(types){
    add('h1','消息的不同形式')
    const totals=current.types.map(sum)
    const topType=totals.indexOf(Math.max(...totals))
    add('p','选区内最常见的是'+categories[topType]+'，共 '+totals[topType].toLocaleString('en-US')+' 条，占非系统消息的 '+share(totals[topType],current.total)+'。')
    add('h2',current.known?'各自的消息构成':'消息构成')
    draw(add('canvas',''),graph(current,3))
    add('p','每条横带代表该组的全部消息。下方数字按图例顺序列出条数与组内占比。','caption')
    add('h2','把所有消息放在一起')
    for(const [i,n] of totals.entries()){
      const row=add('p',categories[i]+'　　'+n.toLocaleString('en-US')+' 条　 ·　'+share(n,current.total))
      row.className='typeLine'
    }
    if(current.known){
      const {me}=getSideLabels()
      add('h2','每天的开头与结尾')
      add('p','在有非系统消息的 '+current.days+' 天中，'+me+'发出当天第一条的有 '+current.first+' 天（'+share(current.first,current.days)+'），发出最后一条的有 '+current.last+' 天（'+share(current.last,current.days)+'）。')
    }
    add('footer','按 UTC+8 自然日统计。文字含引用回复，其他含通话记录、视频、文件等。无法细分的应用消息计入其他。')
    book.append(page)
    return
  }
  add('h1','一周里的每个小时')
  add('p',summary(current))
  for(let i=0;i<3;i++){
    add('h2',i===0&&!current.known?'每日小时分布':names[i])
    draw(add('canvas',''),graph(current,i))
  }
  add('footer','选区累计 · UTC+8 · 排除系统记录。首末条按自然日计算，同秒按导出顺序，峰值并列取周内最早。')
  book.append(page)
}
