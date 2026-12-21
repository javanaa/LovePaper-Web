const $=s=>document.querySelector(s)
let drag
export function arrange(line,refresh){
  const handle=document.createElement('span')
  handle.textContent='⠿'
  handle.className='movePart'
  handle.title='拖动调整顺序'
  handle.draggable=true
  handle.ondragstart=e=>{drag=line;e.dataTransfer.setData('text/plain',line.dataset.id)}
  handle.ondragend=()=>{drag=null}
  line.ondragover=e=>{if(drag)e.preventDefault()}
  line.ondrop=e=>{
    if(!drag||drag===line)return
    e.preventDefault()
    if(e.clientY<line.getBoundingClientRect().top+line.offsetHeight/2)line.before(drag)
    else line.after(drag)
    drag=null
    refresh()
  }
  line.prepend(handle)
  const select=document.createElement('select')
  select.setAttribute('aria-label','章节布局')
  for(const [k,v] of Object.entries({auto:'跟随正文',full:'通栏',half:'半栏',large:'宽栏 60%',small:'窄栏 40%',page:'另起一页'}))
    select.add(new Option(v,k))
  select.onchange=refresh
  line.querySelector('textarea').before(select)
}
function nextSheet(page){
  const next=page.cloneNode(false)
  const mast=page.querySelector('.mast').cloneNode(true)
  next.append(mast)
  page.after(next)
  return next
}
function pair(ratio){
  const row=document.createElement('div')
  row.className='columnPair'
  row.dataset.ratio=ratio
  row.style.gridTemplateColumns=ratio+'fr '+(100-ratio)+'fr'
  return row
}
function flow(sheet,two){
  const content=[...sheet.children].slice(1)
  const bottom=()=>sheet.clientHeight-parseFloat(getComputedStyle(sheet).paddingBottom)-4
  function fits(){
    const node=sheet.lastElementChild
    if(node.tagName==='FOOTER'&&node.previousElementSibling){
      const prev=node.previousElementSibling
      const prevBottom=prev.offsetTop+prev.offsetHeight+parseFloat(getComputedStyle(prev).marginBottom||0)
      return prevBottom+node.offsetHeight+parseFloat(getComputedStyle(node).marginBottom||0)<=bottom()
    }
    return node.offsetTop+node.offsetHeight+parseFloat(getComputedStyle(node).marginBottom)<=bottom()
  }
  const fresh=()=>{sheet=nextSheet(sheet)}
  function paragraphs(node,mode='auto'){
    const chars=Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(node.textContent),v=>v.segment)
    for(let offset=0;offset<chars.length;){
      const text=node.cloneNode(false)
      let target=sheet
      if(two&&!['full','page'].includes(mode)&&node.classList.contains('authored')&&!node.classList.contains('verbatim')){
        const last=sheet.lastElementChild
        target=last.classList.contains('columnPair')&&last.childElementCount===1&&last.dataset.cont?last:pair(Number($('#splitWidth').value))
        target.dataset.cont='1'
        if(!target.parentNode) sheet.append(target)
      }
      target.append(text)
      let lo=0,hi=Math.min(4000,chars.length-offset)
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2)
        text.textContent=chars.slice(offset,offset+mid).join('')
        if(fits()) lo=mid
        else hi=mid-1
      }
      if(!lo){
        text.remove()
        if(target!==sheet&&!target.children.length) target.remove()
        if(sheet.children.length===1){sheet.append(node);break}
        fresh()
        continue
      }
      text.textContent=chars.slice(offset,offset+lo).join('')
      offset+=lo
      if(offset<chars.length&&(target===sheet||target.children.length===2))fresh()
    }
  }
  function place(node){
    const mode=node.dataset.layout
    if(mode==='page'&&sheet.children.length>1) fresh()
    const ratio=({small:40,large:60,half:50,auto:two?Number($('#splitWidth').value):0})[mode]||0
    let parent=sheet
    if(ratio){
      const last=sheet.lastElementChild
      if(last.classList.contains('columnPair')&&!last.dataset.cont&&last.children.length===1&&
        (mode==='auto'||Number(last.dataset.ratio)+ratio===100))parent=last
      else{parent=pair(ratio);sheet.append(parent)}
    }
    parent.append(node)
    if(fits())return
    node.remove()
    if(parent!==sheet&&!parent.children.length)parent.remove()
    if(node.matches('p.authored,p.personal,p.dedication')){
      paragraphs(node)
      return
    }
    if(node.querySelector('.authored,.personal')){
      const text=node.querySelector('.authored,.personal')
      text.remove()
      const after=[...node.querySelectorAll('.caption')].filter(el=>!el.closest('.figure'))
      for(const el of after)el.remove()
      if(node.children.length)place(node)
      paragraphs(text,mode)
      for(const el of after)place(el)
      return
    }
    if(sheet.children.length>1)fresh()
    sheet.append(node)
  }
  for(const c of content)c.remove()
  for(const c of content)place(c)
}
export function paginate(book){
  book.dataset.inset=$('#inset').value
  const two=$('#columns').value==='2'
  book.dataset.columns=two?'2':'1'
  if(!book.offsetWidth)return
  const groups=[...$('#pageOrder').children].map(e=>e.dataset.group)
  for(const sheet of book.children){
    if(sheet.classList.contains('memoryPage'))sheet.dataset.group='album'
  }
  const rank=g=>{
    const idx=groups.indexOf(g)
    return idx===-1?(g==='colophon'?groups.length+1:groups.length):idx
  }
  const pages=[...book.children].sort((a,b)=>rank(a.dataset.group)-rank(b.dataset.group))
  for(const page of pages)book.append(page)
  for(const sheet of pages){
    if(sheet.matches('.natureFigurePage,.badgesPage,.colophonPage'))continue
    if(two&&sheet.dataset.group==='hours'&&!sheet.matches('.rhythmPage,.memoryPage')){
      for(const h of [...sheet.querySelectorAll(':scope>h2')]){
        const block=document.createElement('div')
        block.dataset.layout='auto'
        h.before(block)
        block.append(h)
        while(block.nextElementSibling?.tagName==='P')block.append(block.nextElementSibling)
      }
    }
    flow(sheet,two)
  }
  for(const [i,sheet] of [...book.children].entries()){
    const label=sheet.querySelector('.mast').lastElementChild
    label.textContent=label.textContent.replace(/\s*[·/]\s*\d+$/,'')+'  /  '+String(i+1).padStart(2,'0')
  }
}
