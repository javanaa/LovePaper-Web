import {arrange,paginate} from './layout.js'
import {applyColors} from './charts.js'
import {rhythmPage} from './rhythm-view.js'
import {pack,unpackProject,hydrate,validateProject} from './project.js'
import {audioState,validateAudio,restoreAudio} from './media-view.js'
import {appendAlbum,clearAlbum,albumState,replaceAlbum} from './album.js'
import {fingerprint,validateDraft,download} from './draft.js'
import {makeWord} from './word.js'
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
function orderPages(keys=Object.keys(pageNames)){
  const box=$('#pageOrder')
  box.replaceChildren()
  let moving
  for(const key of keys){
    const row=add(box,'div','⠿　'+pageNames[key])
    row.dataset.group=key
    row.draggable=true
    row.ondragstart=e=>{moving=row;e.dataTransfer.setData('text/plain',key)}
    row.ondragover=e=>{if(moving)e.preventDefault()}
    row.ondragend=()=>moving=null
    row.ondrop=e=>{
      if(!moving||moving===row)return
      e.preventDefault()
      if(e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2)row.before(moving)
      else row.after(moving)
      moving=null
      refresh()
    }
    for(const up of [true,false]){
      const b=add(row,'button',up?'↑':'↓','light')
      b.setAttribute('aria-label',pageNames[key]+(up?'上移':'下移'))
      b.onclick=()=>{
        if(up)row.previousElementSibling?.before(row)
        else row.nextElementSibling?.after(row)
        refresh()
      }
    }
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
  fit()
}
document.addEventListener('album-change',refresh)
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
    box.textContent=state.from+' 至 '+state.until+' · '+count('story')+' 个故事、'+count('row')+' 条摘录、'+count('image')+' 张照片。替换前请保存未导出的编辑。'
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
