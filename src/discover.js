import {download} from './draft.js'
import {share,colorsForGraph} from './graphs.js'
import {renderPNG} from './charts.js'
const $=s=>document.querySelector(s)
const labels=['全部','发出','收到','方向未知']
const palettes=[
  ['#a73c58','#275953','#886139','#385d7c','#854772'],
  ['#145976','#37755c','#355298','#725480','#17696c'],
  ['#20302f','#4b5755','#656565']
]
let result,actions,limit,layout=[]
function node(tag,parent,text){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
export function resetDiscovery(clear=false){
  result=null
  layout=[]
  $('#findings').hidden=true
  for(const id of ['cloud','topics','wordProbe','language','contrast','emojiPanel','side','insightStatus']) if($('#'+id)) $('#'+id).replaceChildren()
  if(clear){
    $('#keep').value=$('#omit').value=''
    $('#filter').checked=true
    $('#palette').selectedIndex=0
    if($('#cloudShape')) $('#cloudShape').selectedIndex=0
  }
}
function language(){
  const table=node('table',$('#language'),'')
  const groups=result.groups.map((s,i)=>({...s,i})).filter(s=>s.count)
  const head=node('tr',table,'')
  node('th',head,'纯文本')
  for(const {i} of groups){
    node('th',head,labels[i])
    $('#side').add(new Option(labels[i],String(i)))
  }
  for(const [title,key] of [['消息数','count'],['平均字数','chars'],['含问号','questions'],['含叹号','bangs'],['含笑声','laughs'],['含图形符号','emoji']]){
    const tr=node('tr',table,'')
    node('th',tr,title)
    for(const s of groups){
      const n=s[key]
      node('td',tr,key==='count'?n.toLocaleString('en-US'):key==='chars'?(n/s.count).toFixed(1):n+' · '+share(n,s.count))
    }
  }
}
function compareWords(){
  const box=$('#contrast')
  if(!result.contrast.length) return
  node('h3',box,'哪些词各自说得更多')
  const note=node('p',box,'各取最多 5 个使用比例相差最大的词，两组合计至少命中 3 条。上条为发出，下条为收到。条形按本图最大比例缩放，点击词语检索。')
  note.className='note'
  const rate=(v,i)=>v.counts[i]/result.groups[i].count
  const max=Math.max(...result.contrast.flatMap(v=>[rate(v,1),rate(v,2)]))
  for(const v of result.contrast){
    const row=node('div',box,'')
    const button=node('button',row,v.word)
    button.className='light'
    button.onclick=()=>actions.search(v.word)
    for(const i of [1,2]){
      const bar=node('div',row,'')
      node('span',bar,'').style.width=rate(v,i)/max*100+'%'
      node('small',row,labels[i]+' '+v.counts[i]+' 条 · '+(rate(v,i)*100).toFixed(2)+'%')
    }
  }
}
function topEmojisView(){
  const box=$('#emojiPanel')
  if(!box) return
  box.replaceChildren()
  const list=result?.topEmojis??[]
  if(!list.length){box.hidden=true;return}
  box.hidden=false
  const [blue,rose]=colorsForGraph()
  const head=document.createElement('div')
  head.className='visualHeader'
  const h=document.createElement('h3')
  h.textContent='最常使用的 Emoji 排行'
  const sub=document.createElement('small')
  sub.textContent='文本消息中高频出现的图形符号 · 点击检索'
  head.append(h,sub)
  box.append(head)

  const grid=document.createElement('div')
  grid.className='emojiGrid'
  const max=Math.max(1,...list.map(e=>e.counts[0]))
  for(const item of list.slice(0,10)){
    const btn=document.createElement('button')
    btn.type='button'
    btn.className='emojiRowBtn'
    btn.onclick=()=>actions.search(item.emoji)
    const glyph=document.createElement('span')
    glyph.className='emojiGlyph'
    glyph.textContent=item.emoji
    const track=document.createElement('div')
    track.className='emojiTrack'
    const wMe=(item.counts[1]/max*100).toFixed(1)+'%'
    const wPt=(item.counts[2]/max*100).toFixed(1)+'%'
    const wUnk=(item.counts[3]/max*100).toFixed(1)+'%'
    for(const [w,c] of [[wMe,blue],[wPt,rose],[wUnk,'#8a9592']]){
      if(parseFloat(w)>0){
        const seg=document.createElement('span')
        seg.style.width=w;seg.style.background=c
        track.append(seg)
      }
    }
    const stat=document.createElement('small')
    stat.textContent=item.counts[0]+' 次'+(item.counts[1]||item.counts[2]?' · 我 '+item.counts[1]+' / 收到 '+item.counts[2]:'')
    btn.append(glyph,track,stat)
    grid.append(btn)
  }
  box.append(grid)

  const topItems=list.slice(0,10)
  const hSvg=64+topItems.length*32
  const svg=svgNode('svg',{viewBox:`0 0 840 ${hSvg}`,width:840,height:hSvg,'font-family':'Microsoft YaHei,system-ui,sans-serif',role:'img','aria-label':'最常使用的 Emoji 排行'})
  svg.append(svgNode('rect',{width:840,height:hSvg,fill:'#fffdf9',rx:12}))
  const t1=svgNode('text',{x:34,y:34,'font-size':16,fill:'#233c38'});t1.textContent='最常使用的 Emoji（我 vs 收到）'
  svg.append(t1)
  topItems.forEach((item,idx)=>{
    const y=56+idx*32
    const g=svgNode('text',{x:38,y:y+16,'font-size':20});g.textContent=item.emoji
    svg.append(g,svgNode('rect',{x:86,y:y+3,width:530,height:14,rx:7,fill:'#efede6'}))
    let x=86
    for(const [val,c] of [[item.counts[1],blue],[item.counts[2],rose],[item.counts[3],'#8a9592']]){
      const w=val/max*530
      if(w>0){svg.append(svgNode('rect',{x,y:y+3,width:w,height:14,rx:4,fill:c}));x+=w}
    }
    const lbl=svgNode('text',{x:806,y:y+15,'text-anchor':'end','font-size':12,fill:'#4e5855'})
    lbl.textContent=item.counts[0]+' 次'+(item.counts[1]||item.counts[2]?'（我 '+item.counts[1]+' / 收到 '+item.counts[2]+'）':'')
    svg.append(lbl)
  })
  const actions=document.createElement('div')
  actions.className='visualActions'
  const sBtn=document.createElement('button')
  sBtn.type='button';sBtn.className='light';sBtn.textContent='导出 SVG'
  sBtn.onclick=()=>download(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),'LovePaper-Emoji排行.svg')
  const pBtn=document.createElement('button')
  pBtn.type='button';pBtn.className='light';pBtn.textContent='导出 PNG'
  pBtn.onclick=async()=>{try{download(await renderPNG(new XMLSerializer().serializeToString(svg)),'LovePaper-Emoji排行.png')}catch{}}
  actions.append(sBtn,pBtn)
  box.append(actions)
}
function topics(){
  const box=$('#topics')
  box.replaceChildren()
  if(!result.shared.length) box.textContent='暂无可核对的同日双人提及。可以扩大日期范围或填写称呼。'
  for(const v of result.shared.slice(0,limit)){
    const row=node('div',box,'')
    const label=node('button',row,v.word+' · '+v.days+' 天')
    label.onclick=()=>actions.search(v.word)
    for(const [prefix,pair] of [['首次',v.first],['最近',v.last]]){
      if(prefix==='最近'&&v.days===1) continue
      const b=node('button',row,prefix+' '+pair.date+' · 看原文')
      b.className='light'
      b.onclick=()=>actions.evidence(v.word,pair)
    }
  }
  $('#moreTopics').hidden=result.shared.length<=limit
}
function svgNode(tag,attrs){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
  return el
}
function heartPath(cx,cy,s){
  const pts=[]
  for(let k=0;k<120;k++){
    const t=k/120*Math.PI*2
    const x=cx+s*16*Math.pow(Math.sin(t),3)
    const y=cy-s*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
    pts.push([x.toFixed(1),y.toFixed(1)].join(','))
  }
  return 'M '+pts.join(' L ')+' Z'
}
function inHeart(x,y,w,h,cx,cy,sx,sy){
  const corners=[[x,y],[x-w/2,y-h/2],[x+w/2,y-h/2],[x-w/2,y+h/2],[x+w/2,y+h/2]]
  return corners.every(([px,py])=>{
    const u=(px-cx)/sx, v=-(py-cy)/sy
    const a=u*u+v*v-1
    return a*a*a-u*u*v*v*v<=-0.04
  })
}
const family='"Microsoft YaHei",sans-serif'
let lastShape='oval'
export function cloud(){
  if(!result) return
  const i=Number($('#side').value)
  const heart=$('#cloudShape')?.value==='heart'
  lastShape=heart?'heart':'oval'
  const colors=[...(palettes[$('#palette').selectedIndex]??palettes[0])]
  if(document.documentElement.dataset.custom==='yes'||heart){
    colors[0]=$('#primary')?.value||colors[0]
    colors[1]=$('#secondary')?.value||colors[1]
  }
  const words=result.clouds[i]
  const box=$('#cloud')
  box.replaceChildren()
  $('#cloudPNG').disabled=$('#cloudSVG').disabled=!words.length
  $('#wordProbe').textContent=words.length?'指向词语查看命中数，点击检索。':'没有符合条件的词语。'
  layout=[]
  if(!words.length) return
  const W=840,H=heart?460:410
  const svg=svgNode('svg',{viewBox:`0 0 ${W} ${H}`,width:W,height:H,'font-family':family,'font-weight':600})
  box.append(svg)
  svg.append(svgNode('rect',{width:W,height:H,fill:'#fffcf6',rx:12}))
  if(heart) svg.append(svgNode('path',{d:heartPath(420,218,12.2),fill:'#fdf2f4'}))
  const ctx=document.createElement('canvas').getContext('2d')
  const max=Math.max(...words.map(w=>w.counts[i]))
  for(const {word,counts} of words){
    const count=counts[i]
    let size=Math.round((heart?13:15)+(heart?34:43)*Math.sqrt(count/max))
    let placed=false
    while(!placed && size>=12){
      ctx.font='600 '+size+'px '+family
      const width=Math.ceil(ctx.measureText(word).width)+10,height=Math.ceil(size*1.28)+4
      const steps=heart?2200:1700
      for(let step=0;step<steps;step++){
        const angle=step*.37,r=(heart?4.1:5.4)*Math.sqrt(step)
        const x=Math.round(420+(heart?1.22:2)*r*Math.cos(angle))
        const y=Math.round((heart?246:205)+r*Math.sin(angle))
        if(heart?!inHeart(x,y,width,height,420,278,170,162):(x<width/2||x+width/2>W||y<height/2||y+height/2>H)) continue
        if(layout.some(v=>2*Math.abs(v.x-x)<width+v.width&&2*Math.abs(v.y-y)<height+v.height)) continue
        const color=heart&&(counts[1]||counts[2])?(counts[1]>=counts[2]?colors[0]:colors[1]):colors[layout.length%colors.length]
        const info=word+' · '+labels[i]+' '+count+' 条'+(counts[1]||counts[2]?'（我 '+counts[1]+' / 收到 '+counts[2]+'）':'')
        const t=svgNode('text',{x,y:y+size*.34,'text-anchor':'middle','font-size':size,fill:color,tabindex:0,role:'button','aria-label':info})
        t.textContent=word
        t.onfocus=t.onpointerenter=()=>$('#wordProbe').textContent=info
        t.onclick=()=>actions.search(word)
        t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();actions.search(word)}}
        svg.append(t)
        layout.push({x,y,width,height,word,size,color})
        placed=true
        break
      }
      size-=Math.max(1,Math.floor(size*.18))
    }
  }
}
export let linkedDiscovery
export function setupDiscovery(handlers){
  actions=handlers
  for(const id of ['keep','omit','filter']) $('#'+id).oninput=()=>actions.cancel()
  $('#discover').onclick=()=>{
    const options={keep:$('#keep').value,omit:$('#omit').value,filter:$('#filter').checked}
    actions.analyze(options,showDiscovery)
    $('#insightStatus').textContent='正在本地分词并比对日期…'
  }
  linkedDiscovery=(data,side)=>{
    showDiscovery(data)
    if([...$('#side').options].some(o=>o.value===side)){ $('#side').value=side;cloud() }
  }
  function showDiscovery(data){
      result=data
      const count=result.groups[0].count
      $('#insightStatus').textContent=count?'已分析 '+count.toLocaleString('en-US')+' 条纯文本 · '+$('#from').value+' 至 '+$('#until').value:'选区内没有非空纯文本。'
      if(!count) return
      $('#findings').hidden=false
      limit=5
      language()
      compareWords()
      topEmojisView()
      cloud()
      topics()
  }
  $('#moreTopics').onclick=()=>{limit+=5;topics()}
  $('#side').onchange=$('#palette').onchange=cloud
  if($('#cloudShape')) $('#cloudShape').onchange=cloud
  document.addEventListener('colors-change',()=>{if(result && !$('#findings').hidden) topEmojisView()})
  $('#cloudSVG').onclick=()=>{
    const copy=$('#cloud svg').cloneNode(true)
    for(const el of copy.querySelectorAll('text')){
      el.removeAttribute('tabindex')
      el.removeAttribute('role')
    }
    download(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}),'LovePaper-词云.svg')
  }
  $('#cloudPNG').onclick=()=>{
    const H=lastShape==='heart'?460:410
    const canvas=document.createElement('canvas')
    canvas.width=1680
    canvas.height=H*2
    const ctx=canvas.getContext('2d')
    ctx.scale(2,2)
    ctx.fillStyle='#fffcf6'
    ctx.fillRect(0,0,840,H)
    if(lastShape==='heart'){
      ctx.fillStyle='#fdf2f4'
      ctx.beginPath()
      for(let k=0;k<120;k++){
        const t=k/120*Math.PI*2
        const x=420+12.2*16*Math.pow(Math.sin(t),3)
        const y=218-12.2*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
        if(k) ctx.lineTo(x,y); else ctx.moveTo(x,y)
      }
      ctx.closePath()
      ctx.fill()
    }
    ctx.textAlign='center'
    for(const {word,size,color,x,y} of layout){
      ctx.font='600 '+size+'px '+family
      ctx.fillStyle=color
      ctx.fillText(word,x,y+size*.34)
    }
    canvas.toBlob(blob=>{if(blob) download(blob,'LovePaper-词云.png')})
  }
}
