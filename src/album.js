// Optional project files embed selected photos and source references only.
const $=q=>document.querySelector(q)
const cards=[]
let generation=0,pending=0
export function albumState(){
  if(pending) throw Error('请等待照片处理完成')
  if(cards.length>250) throw Error('工程最多支持 250 项纪念内容')
  let bytes=0
  return cards.map(({title,caption,row,story,image})=>{
    bytes+=image?.src.length||0
    if(bytes>64*1024*1024) throw Error('工程超过 64 MiB，请减少照片')
    return {title,caption,image,quote:row?.index,story:story&&{
      when:story.when,scope:story.scope,ids:story.ids,rule:story.rule
    }}
  })
}
export function replaceAlbum(items){
  clearAlbum()
  cards.push(...items)
  list()
}
const date=at=>new Date(at+28800000).toISOString().slice(0,19).replace('T',' ')
const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text})
const scope=()=>[$('#from').value,$('#until').value,$('#gap').value].join('/')
const label=card=>card.story?'故事 · '+card.story.when:card.row?'摘录 #'+card.row.index:'照片页'
const storyKey=story=>scope()+'#'+story.ids.join('-')
export function insertStories(items){
  for(const story of items){
    const key=storyKey(story)
    if(!cards.some(c=>c.key===key))
      cards.push({story:{...story,scope:scope()},key,title:story.title,caption:story.body})
  }
  redraw()
}
export function storyButton(story){
  const key=storyKey(story)
  const b=button('加入纪念刊',()=>insertStories([story]))
  b.dataset.storyKey=key
  syncStory(b)
  return b
}
function syncStory(b){
  b.disabled=cards.some(c=>c.key===b.dataset.storyKey)
  b.textContent=b.disabled?'已加入纪念刊':'加入纪念刊'
}
function active(card){
  if(card.story) return card.story.scope===scope()
  if(!card.row) return true
  const day=date(card.row.at).slice(0,10)
  return day>=$('#from').value && day<=$('#until').value
}
function redraw(){
  list()
  document.dispatchEvent(new Event('album-change'))
}
export function clearAlbum(){
  generation++
  pending=0
  cards.length=0
  $('#albumStatus').textContent=''
  $('#picked').textContent=''
  $('#albumCards').replaceChildren()
}
export function quoteButton(row){
  const button=node('button','加入纪念刊 · 含原文')
  button.className='light'
  function sync(){
    button.textContent=cards.some(c=>c.row?.index===row.index)?'从纪念刊移除':'加入纪念刊 · 含原文'
  }
  sync()
  button.onclick=()=>{
    const idx=cards.findIndex(c=>c.row?.index===row.index)
    if(idx<0) cards.push({row,caption:'',title:'留下这句话'})
    else cards.splice(idx,1)
    sync()
    redraw()
  }
  button.dataset.quote=String(row.index)
  return button
}
export async function photo(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>20*1024*1024)
    throw Error('请选择 20 MiB 以内的 JPEG、PNG 或 WebP 图片')
  const bitmap=await createImageBitmap(file)
  try {
    const ratio=Math.min(1,1800/Math.max(bitmap.width,bitmap.height))
    const canvas=node('canvas')
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio))
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    return {src:canvas.toDataURL('image/jpeg',0.9),width:canvas.width,height:canvas.height}
  } finally { bitmap.close() }
}
function button(label,action){
  const b=node('button',label)
  b.className='light'
  b.onclick=action
  return b
}
async function load(file,card){
  if(!file) return
  const token=generation
  pending++
  $('#albumStatus').textContent='正在本机处理图片…'
  try {
    const image=await photo(file)
    if(token!==generation || (card && !cards.includes(card))) return
    if(card) card.image=image
    else cards.push({image,title:'相册里的一天',caption:''})
    $('#albumStatus').textContent='图片已加入。请在导出前确认预览。'
    redraw()
  } catch {
    if(token===generation) $('#albumStatus').textContent='无法读取，请使用 20 MiB 以内的 JPEG、PNG 或 WebP。'
  } finally {if(token===generation) pending--}
}
function list(){
  $('#albumCards').replaceChildren()
  cards.forEach((card,i)=>{
    const panel=node('div')
    panel.className='albumCard'
    const title=node('input')
    title.value=card.title
    title.maxLength=card.story?50:24
    title.setAttribute('aria-label','纪念页标题')
    const caption=node('textarea')
    caption.value=card.caption
    caption.maxLength=220
    caption.placeholder='写下这页的说明'
    caption.setAttribute('aria-label','纪念页说明')
    for(const field of [title,caption]){
      field.autocomplete='off'
      field.oninput=()=>{
        card.title=title.value
        card.caption=caption.value
        document.dispatchEvent(new Event('album-change'))
      }
    }
    const file=node('input')
    file.type='file'
    file.hidden=true
    file.accept='image/jpeg,image/png,image/webp'
    file.onchange=()=>load(file.files[0],card)
    panel.append(node('small',label(card)),title,caption,file)
    panel.append(button(card.image?'换照片':'配照片',()=>file.click()))
    if(card.image && (card.row||card.story)) panel.append(button('移除照片',()=>{delete card.image;redraw()}))
    for(const delta of [-1,1]){
      if(cards[i+delta]) panel.append(button(delta<0?'上移':'下移',()=>{
        cards.splice(i,1)
        cards.splice(i+delta,0,card)
        redraw()
      }))
    }
    panel.append(button(card.story?'移除此发现':'删除此页',()=>{cards.splice(i,1);redraw()}))
    $('#albumCards').append(panel)
  })
  for(const b of document.querySelectorAll('[data-story-key]')) syncStory(b)
  for(const b of document.querySelectorAll('[data-quote]'))
    b.textContent=cards.some(c=>c.row?.index===Number(b.dataset.quote))?'从纪念刊移除':'加入纪念刊 · 含原文'
}
export function appendAlbum(book,top){
  const included=cards.filter(active)
  const quotes=included.filter(c=>c.row).length
  const stories=included.filter(c=>c.story).length
  const photos=included.filter(c=>c.image).length
  $('#picked').textContent=cards.length?'当前选区含 '+quotes+' 条原文、'+photos+' 张照片、'+stories+' 个故事。条件不符暂不导出的条目为 '+(cards.length-included.length)+'。':''
  let collection,packed=0
  for(const [i,card] of cards.entries()){
    const panel=$('#albumCards').children[i]
    panel.querySelector('small').textContent=label(card)+(active(card)?'':' · 条件不符')
    if(!active(card)) continue
    const page=node('div')
    page.className='sheet memoryPage'
    const mast=top.cloneNode(true)
    mast.lastChild.textContent=mast.lastChild.textContent.replace(/\s*\/\s*01$/,'')+'  /  '+String(book.children.length+1).padStart(2,'0')
    if(card.story&&!card.image){
      if(!collection||packed===3){
        collection=page
        packed=0
        collection.classList.add('storyPage')
        const [from,until]=card.story.scope.split('/')
        const intro=node('p',from+' 至 '+until+' · UTC+8 · 排除系统记录 · 并列取最早')
        intro.className='period'
        collection.append(mast,node('h1','藏在聊天里的小事'),intro,node('footer','LovePaper     /     Every Message Tells a Story.'))
        book.append(collection)
      }
      const section=node('div')
      const heading=node('h2',String(++packed).padStart(2,'0')+'　'+(card.title.trim()||'小发现'))
      const body=node('p',card.caption.trim())
      body.className='personal'
      const info=node('p',card.story.rule+' 来源 #'+card.story.ids.join('、#'))
      info.className='caption'
      section.append(heading,body,info)
      collection.lastChild.before(section)
      continue
    }
    collection=null
    page.append(mast,node('h1',card.title.trim()||'纪念页'))
    if(card.story){
      const {scope,ids}=card.story
      const [from,until]=scope.split('/')
      const info=node('p',from+' 至 '+until+' · 排除系统记录 · 来源 #'+ids.join('、#'))
      info.className='caption'
      page.append(info)
    }
    if(card.image){
      const img=node('img')
      img.src=card.image.src
      img.width=card.image.width
      img.height=card.image.height
      const scale=Math.min(162/card.image.width,(card.row?88:130)/card.image.height)
      img.style.width=(scale*img.width)+'mm'
      img.style.height=(scale*img.height)+'mm'
      img.alt='用户选择的纪念照片'
      page.append(img)
    }
    if(card.row){
      const m=card.row
      const text=node('p',m.body)
      text.className='authored verbatim'
      const source=node('p',date(m.at)+' · '+m.label+' · 源记录 #'+m.index)
      source.className='caption'
      page.append(text,source)
    }
    if(card.caption.trim()){
      const note=node('p',card.caption.trim())
      note.className='personal'
      page.append(note)
    }
    if(card.story){
      const method=node('p',card.story.rule+' 并列取最早。')
      method.className='caption'
      page.append(method)
    }
    page.append(node('footer','LovePaper     /     Every Message Tells a Story.'))
    book.append(page)
  }
  return {quotes,photos,stories}
}
$('#newPhoto').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  load(file)
}
$('#addPhoto').onclick=()=>$('#newPhoto').click()
$('#removeAlbum').onclick=()=>{clearAlbum();redraw()}
