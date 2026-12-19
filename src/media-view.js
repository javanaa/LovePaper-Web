import {measure} from './audio.js'
import {colorsForGraph} from './graphs.js'
import {download} from './draft.js'
import {renderPNG} from './charts.js'
const $=q=>document.querySelector(q)
const ns='http://www.w3.org/2000/svg'
const fmt=n=>Number(n||0).toLocaleString('en-US')
const svgEl=(tag,attrs={},text='')=>{
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v))
  if(text!=='') el.textContent=text
  return el
}
let media,controller,measured
export function getMediaSnapshot(){return {media,measured}}
export function setMedia(index) {
  controller?.abort()
  media=index
  measured=null
  $('#wav').value=''
  $('#loadAudio').hidden=!media?.voices.length
  $('#loadAudio').disabled=false
  $('#audioState').textContent=''
  $('#voiceTime').textContent=''
  $('#calls').textContent=''
  $('#callHours').replaceChildren()
  $('#callDetail').textContent=''
  if($('#mediaMonthlyVisual')){$('#mediaMonthlyVisual').replaceChildren();$('#mediaMonthlyVisual').hidden=true}
}
function duration(value) {
  const hundredths=Math.round(value*100)
  return Math.floor(hundredths/360000)+' 时 '+Math.floor(hundredths/6000)%60+' 分 '+(hundredths%6000/100).toFixed(2)+' 秒'
}
function buildMonthlyChart({title,unitLabel,summaryLines,buckets,blue,rose,isFloat,filename}){
  const wrap=document.createElement('div')
  wrap.className='mediaMonthlyBlock'
  const head=document.createElement('div')
  head.className='visualHeader'
  const h=document.createElement('h3')
  h.textContent=title
  const sub=document.createElement('small')
  sub.textContent=$('#from').value+' — '+$('#until').value
  head.append(h,sub)
  wrap.append(head)
  for(const line of summaryLines){
    const p=document.createElement('p')
    p.className='note'
    p.textContent=line
    wrap.append(p)
  }

  const svg=svgEl('svg',{viewBox:'0 0 840 270',width:840,height:270,'font-family':'Microsoft YaHei,system-ui,sans-serif',role:'img','aria-label':title})
  svg.append(svgEl('rect',{width:840,height:270,fill:'#fffdf9',rx:10}))
  const maxVal=Math.max(isFloat?0.1:1,...buckets.map(b=>b.me+b.partner+b.unknown))
  const top=isFloat?(Math.ceil(maxVal*2)/2||0.5):(Math.ceil(maxVal/4)*4||4)
  const x0=58,x1=812,y0=226,y1=42
  svg.append(svgEl('text',{x:x0,y:24,'font-size':12,fill:'#6c7571'},unitLabel))
  for(let j=0;j<=4;j++){
    const v=top*j/4
    const y=y0-(y0-y1)*(j/4)
    svg.append(svgEl('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:'#e5e2d9','stroke-dasharray':'3 3'}))
    svg.append(svgEl('text',{x:x0-8,y:y+4,'text-anchor':'end','font-size':11,fill:'#7b807d'},isFloat?Number(v.toFixed(2)):Math.round(v)))
  }
  const slot=(x1-x0)/buckets.length
  const bw=Math.max(8,Math.min(26,slot*0.58))
  const step=Math.max(1,Math.ceil(buckets.length/7))
  buckets.forEach((b,idx)=>{
    const cx=x0+slot*(idx+0.5)
    const x=cx-bw/2
    const tot=b.me+b.partner+b.unknown
    if(tot>0){
      const hMe=b.me/top*(y0-y1)
      const hPartner=b.partner/top*(y0-y1)
      const hUnk=b.unknown/top*(y0-y1)
      let yCur=y0
      if(hMe>0){
        yCur-=hMe
        svg.append(svgEl('rect',{x,y:yCur,width:bw,height:hMe,rx:4,fill:blue}))
      }
      if(hPartner>0){
        const gap=hMe>0&&hPartner>2?1.5:0
        yCur-=hPartner
        svg.append(svgEl('rect',{x,y:yCur,width:bw,height:Math.max(1,hPartner-gap),rx:4,fill:rose}))
      }
      if(hUnk>0){
        yCur-=hUnk
        svg.append(svgEl('rect',{x,y:yCur,width:bw,height:hUnk,rx:4,fill:'#8a9592'}))
      }
    }
    if(idx%step===0 || idx===buckets.length-1){
      svg.append(svgEl('text',{x:cx,y:248,'text-anchor':'middle','font-size':11,fill:'#7b807d'},b.month.slice(2).replace('-','.')))
    }
  })
  wrap.append(svg)
  const actions=document.createElement('div')
  actions.className='visualActions'
  const sBtn=document.createElement('button')
  sBtn.type='button';sBtn.className='light';sBtn.textContent='导出 SVG'
  sBtn.onclick=()=>download(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),filename+'.svg')
  const pBtn=document.createElement('button')
  pBtn.type='button';pBtn.className='light';pBtn.textContent='导出 PNG'
  pBtn.onclick=async()=>{try{download(await renderPNG(new XMLSerializer().serializeToString(svg)),filename+'.png')}catch{}}
  actions.append(sBtn,pBtn)
  wrap.append(actions)
  return wrap
}
function bucketByMonth(items,valFn){
  const map=new Map()
  for(const item of items){
    const m=new Date(item.at+28800000).toISOString().slice(0,7)
    let b=map.get(m)
    if(!b){b={month:m,me:0,partner:0,unknown:0,meCount:0,partnerCount:0,unknownCount:0};map.set(m,b)}
    const v=valFn(item)
    if(item.outgoing===true){b.me+=v;b.meCount++}
    else if(item.outgoing===false){b.partner+=v;b.partnerCount++}
    else{b.unknown+=v;b.unknownCount++}
  }
  return [...map.values()].sort((a,b)=>a.month.localeCompare(b.month))
}
export function renderMediaCharts(){
  const box=$('#mediaMonthlyVisual')
  if(!box || !media) return
  box.replaceChildren()
  const start=Date.parse($('#from').value+'T00:00:00+08:00')
  const end=Date.parse($('#until').value+'T00:00:00+08:00')+86400000
  if(!(end>start)){box.hidden=true;return}
  const inside=at=>at>=start && at<end
  const [blue,rose]=colorsForGraph()

  const voiceMeasured=measured?.filter(v=>inside(v.at))??[]
  const voiceItems=(media.voiceItems??media.voiceDates.map(at=>({at,outgoing:null}))).filter(v=>inside(v.at))
  const callItems=(media.callItems??media.calls.map(at=>({at,outgoing:null}))).filter(v=>inside(v.at))

  if(voiceMeasured.length){
    const buckets=bucketByMonth(voiceMeasured,v=>v.duration/3600)
    const meSum=voiceMeasured.filter(v=>v.outgoing===true).reduce((a,b)=>a+b.duration,0)
    const ptSum=voiceMeasured.filter(v=>v.outgoing===false).reduce((a,b)=>a+b.duration,0)
    const meN=voiceMeasured.filter(v=>v.outgoing===true).length
    const ptN=voiceMeasured.filter(v=>v.outgoing===false).length
    const totH=((meSum+ptSum+voiceMeasured.filter(v=>typeof v.outgoing!=='boolean').reduce((a,b)=>a+b.duration,0))/3600).toFixed(2)
    const lines=[
      `${fmt(voiceMeasured.length)} 条已测语音 · 合计 ${totH} 小时`,
      ...(meN||ptN?[`蓝 · 我：${fmt(meN)} 条 / ${(meSum/3600).toFixed(2)} 小时`, `粉 · 收到：${fmt(ptN)} 条 / ${(ptSum/3600).toFixed(2)} 小时`]:[])
    ]
    box.append(buildMonthlyChart({title:'留在聊天框里的声音',unitLabel:'小时',summaryLines:lines,buckets,blue,rose,isFloat:true,filename:'LovePaper-月度语音时长'}))
  }else if(voiceItems.length){
    const buckets=bucketByMonth(voiceItems,()=>1)
    const meN=voiceItems.filter(v=>v.outgoing===true).length
    const ptN=voiceItems.filter(v=>v.outgoing===false).length
    const lines=[
      `${fmt(voiceItems.length)} 条语音消息（选择 audio 文件夹后可按月统计时长）`,
      ...(meN||ptN?[`蓝 · 我：${fmt(meN)} 条`, `粉 · 收到：${fmt(ptN)} 条`]:[])
    ]
    box.append(buildMonthlyChart({title:'留在聊天框里的声音',unitLabel:'条',summaryLines:lines,buckets,blue,rose,isFloat:false,filename:'LovePaper-月度语音条数'}))
  }

  if(callItems.length){
    const buckets=bucketByMonth(callItems,()=>1)
    const meN=callItems.filter(v=>v.outgoing===true).length
    const ptN=callItems.filter(v=>v.outgoing===false).length
    const lines=[
      `${fmt(callItems.length)} 条音视频通话记录`,
      ...(meN||ptN?[`蓝 · 我发起：${fmt(meN)} 条`, `粉 · 对方发起：${fmt(ptN)} 条`]:[])
    ]
    box.append(buildMonthlyChart({title:'每月通话记录分布',unitLabel:'次',summaryLines:lines,buckets,blue,rose,isFloat:false,filename:'LovePaper-月度通话记录'}))
  }

  box.hidden=!box.children.length
}
export function showMedia() {
  if(!media) return
  const start=Date.parse($('#from').value+'T00:00:00+08:00')
  const end=Date.parse($('#until').value+'T00:00:00+08:00')+86400000
  const inside=at=>at>=start && at<end
  const calls=media.calls.filter(inside)
  const days=new Map(), hours=Array(24).fill(0)
  for(const at of calls) {
    const time=new Date(at+28800000)
    const day=time.toISOString().slice(0,10)
    days.set(day,(days.get(day)??0)+1)
    hours[time.getUTCHours()]++
  }
  const peak=[...days].sort(([a,x],[b,y])=>y-x||a.localeCompare(b))[0]
  $('#calls').textContent=calls.length+' 条通话记录 · '+days.size+' 个有记录的日期'+
    (peak?' · 最高 '+peak[0]+'（'+peak[1]+' 条）':'')
  const max=Math.max(...hours)
  $('#callHours').replaceChildren()
  const callMsg=max?'记录最多的小时段为 '+hours.indexOf(max)+' 时，共 '+max+' 条':''
  $('#callDetail').textContent=callMsg
  $('#callDetail').dataset.defaultText=callMsg
  hours.forEach((n,h)=>{
    const b=document.createElement('button')
    b.style.height=(max?Math.max(4,n/max*100):4)+'%'
    b.title=h+' 时 · '+n+' 条'
    b.setAttribute('aria-label',b.title)
    b.dataset.hour=String(h)
    b.onclick=b.onfocus=b.onmouseenter=()=>$('#callDetail').textContent=b.title
    $('#callHours').append(b)
  })
  const total=media.voiceDates.filter(inside).length
  const available=media.voices.filter(v=>inside(v.at)).length
  const selected=measured?.filter(v=>inside(v.at))??[]
  const sum=items=>duration(items.reduce((acc,v)=>acc+v.duration,0))
  $('#voiceTime').textContent='语音消息 '+total+' 条 · 可匹配 WAV '+available+' 条'+
    (measured?' · 已测 '+selected.length+' 条，未测 '+(total-selected.length)+' 条':'')+
    (selected.length?' · 已测合计 '+sum(selected):'')+
    (selected.length && selected.every(v=>typeof v.outgoing==='boolean')?
      '（我发出 '+sum(selected.filter(v=>v.outgoing))+'，收到 '+sum(selected.filter(v=>!v.outgoing))+'）':'')
  renderMediaCharts()
}
$('#loadAudio').onclick=()=>$('#wav').click()
$('#wav').onchange=async e=>{
  const files=Array.from(e.target.files).filter(f=>/\.wav$/i.test(f.name))
  e.target.value=''
  if(!files.length) { $('#audioState').textContent='未找到 WAV，请选择对应的 audio 文件夹。';return }
  const current=controller=new AbortController()
  $('#loadAudio').disabled=true
  const progress=n=>$('#audioState').textContent='正在核对文件头 '+n+' / '+media.voices.length
  progress(0)
  try{
    const result=await measure(media.voices,files,progress,current.signal)
    if(current.signal.aborted) return
    measured=result
    $('#audioState').textContent='全文件已核对 '+result.length+' 条。仅统计同名唯一、文件头有效的 PCM WAV。'
    showMedia()
    document.dispatchEvent(new Event('audio-ready'))
  }catch{
    if(!current.signal.aborted) $('#audioState').textContent='音频文件头读取失败，请重新选择对应的 audio 文件夹。'
  }finally{
    if(controller===current) $('#loadAudio').disabled=false
  }
}
if(typeof document!=='undefined'){
  document.addEventListener('colors-change',()=>{
    if(!$('article')?.hidden && media) renderMediaCharts()
  })
}

export function audioState(){
  if($('#loadAudio').disabled) throw Error('请等待语音核算完成')
  return measured?.map(v=>[v.position,v.duration])??null
}
export function validateAudio(values){
  if(values===null) return null
  const seen=new Set()
  const fail=()=>{throw Error('工程中的语音时长无效')}
  if(!Array.isArray(values)||values.length>media.voices.length) fail()
  return values.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2) fail()
    const [position,duration]=pair
    if(!Number.isInteger(position)||position<0||!media.voices[position]||seen.has(position)||
      !Number.isFinite(duration)||duration<=0||duration>4294967295) fail()
    seen.add(position)
    const {at,outgoing}=media.voices[position]
    return {position,at,outgoing,duration}
  })
}
export function restoreAudio(values){
  controller?.abort()
  $('#loadAudio').disabled=false
  measured=values
  $('#audioState').textContent=values?'工程已恢复 '+values.length+' 条语音的时长，未重新读取音频。':''
}
