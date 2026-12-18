import {colorsForGraph,share} from './graphs.js'
import {sum} from './rhythm.js'
import {download} from './draft.js'
import {renderPNG} from './charts.js'
import {normalizeSideLabels,getSideLabels,EXPORT_FONT_STACKS} from './wrapped-core.js'
export {getSideLabels}
const OVERVIEW_BODY_FONT=EXPORT_FONT_STACKS.editorial.body
const OVERVIEW_DISP_FONT=EXPORT_FONT_STACKS.editorial.display
const $=q=>document.querySelector(q)
const ns='http://www.w3.org/2000/svg'
const fmt=n=>Number(n||0).toLocaleString('en-US')
const svgEl=(tag,attrs={},text='')=>{
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v))
  if(text!=='') el.textContent=text
  return el
}
const dom=(tag,cls='',text='')=>{
  const el=document.createElement(tag)
  if(cls) el.className=cls
  if(text!=='') el.textContent=text
  return el
}
function dur(sec){
  if(sec==null) return '—'
  const s=Math.round(sec)
  const m=Math.floor(s/60), r=s%60
  return m?m+'分'+r+'秒':r+'秒'
}
function arcPath(cx,cy,r,a0,a1){
  const x0=cx+r*Math.cos(a0),y0=cy+r*Math.sin(a0)
  const x1=cx+r*Math.cos(a1),y1=cy+r*Math.sin(a1)
  const large=a1-a0>Math.PI?1:0
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}
function addExport(container,svg,filename){
  const bar=dom('div','visualActions')
  const saveSvg=dom('button','light','导出 SVG')
  saveSvg.type='button'
  saveSvg.onclick=()=>download(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),filename+'.svg')
  const savePng=dom('button','light','导出 PNG')
  savePng.type='button'
  savePng.onclick=async()=>{
    try{
      const blob=await renderPNG(new XMLSerializer().serializeToString(svg))
      download(blob,filename+'.png')
    }catch{}
  }
  bar.append(saveSvg,savePng)
  container.append(bar)
}

let lastOverview=null, lastEdge=null
export function getVisualSnapshot(){return {overview:lastOverview,edge:lastEdge}}
export function renderOverviewVisuals(data){
  lastOverview=data
  const {total,personal,outgoing,unknown,activeDays,streak,peak,voiceCount,callCount,kinds,from,until}=data
  $('#kpiStreak').textContent=fmt(streak)
  $('#kpiVoice').textContent=fmt(voiceCount)
  $('#kpiCalls').textContent=fmt(callCount)
  const [blue,rose]=colorsForGraph()
  const splitBox=$('#splitVisual')
  splitBox.replaceChildren()
  if(personal && !unknown){
    const {me,other}=getSideLabels()
    const incoming=personal-outgoing
    const ratioOut=(100*outgoing/personal).toFixed(1)
    const ratioIn=(100*incoming/personal).toFixed(1)
    const head=dom('div','visualHeader')
    head.append(dom('h3','','把生活递到对方面前'),dom('small','',from+' — '+until))
    const legend=dom('div','splitLegend')
    const leftInfo=dom('span','sideBlue',me+'：'+fmt(outgoing)+' 条 ('+ratioOut+'%)')
    const rightInfo=dom('span','sideRose',other+'：'+fmt(incoming)+' 条 ('+ratioIn+'%)')
    legend.append(leftInfo,rightInfo)
    const track=dom('div','splitTrack')
    const barOut=dom('div','splitBarOut')
    barOut.style.width=ratioOut+'%'
    barOut.style.background=blue
    const barIn=dom('div','splitBarIn')
    barIn.style.width=ratioIn+'%'
    barIn.style.background=rose
    track.append(barOut,barIn)
    splitBox.append(head,legend,track,dom('p','note','消息份额只呈现发送行为，不用于衡量关系里的爱与付出。'))
    splitBox.hidden=false
  }else{
    splitBox.hidden=true
  }

  const compBox=$('#compositionVisual')
  compBox.replaceChildren()
  if(!personal){compBox.hidden=true;return}
  compBox.hidden=false
  const otherCount=Math.max(0,personal-(kinds.get('text')??0)-(kinds.get('emoji')??0)-(kinds.get('image')??0)-(kinds.get('voice')??0))
  const items=[
    ['文字与引用',(kinds.get('text')??0),blue],
    ['表情',(kinds.get('emoji')??0),rose],
    ['图片',(kinds.get('image')??0),'#6a9586'],
    ['语音',(kinds.get('voice')??0),'#be8e4b'],
    ['其他',otherCount,'#a6a098']
  ].filter(([,v])=>v>0 || total===0)
  const head=dom('div','visualHeader')
  head.append(dom('h3','','文字之外，也有许多陪伴'),dom('small','',from+' — '+until))
  compBox.append(head)

  const grid=dom('div','compositionGrid')
  const svg=svgEl('svg',{viewBox:'0 0 840 310',width:840,height:310,'font-family':OVERVIEW_BODY_FONT,role:'img','aria-label':'消息类型构成图'})
  svg.append(svgEl('rect',{width:840,height:310,fill:'#fffdf9',rx:12}))
  const cx=165,cy=155,r=102,strokeW=34
  let angle=-Math.PI/2
  const nonZero=items.filter(([,v])=>v>0)
  if(nonZero.length===1){
    svg.append(svgEl('circle',{cx,cy,r,fill:'none',stroke:nonZero[0][2],'stroke-width':strokeW}))
  }else{
    const gap=0.025
    for(const [,val,color] of nonZero){
      const span=val/personal*(Math.PI*2)
      if(span>gap){
        svg.append(svgEl('path',{d:arcPath(cx,cy,r,angle+gap/2,angle+span-gap/2),fill:'none',stroke:color,'stroke-width':strokeW,'stroke-linecap':'butt'}))
      }
      angle+=span
    }
  }
  svg.append(svgEl('text',{x:cx,y:cy+6,'text-anchor':'middle','font-size':36,'font-weight':700,fill:'#2c2825','font-family':'Georgia,serif'},fmt(personal)))
  svg.append(svgEl('text',{x:cx,y:cy+32,'text-anchor':'middle','font-size':14,fill:'#6c6862'},'条非系统消息'))

  const maxVal=Math.max(1,...items.map(([,v])=>v))
  items.forEach(([label,val,color],idx)=>{
    const y=54+idx*50
    svg.append(svgEl('text',{x:335,y:y+13,'font-size':15,fill:'#2d3c39','text-anchor':'start'},label))
    svg.append(svgEl('rect',{x:435,y:y,width:280,height:16,rx:8,fill:'#efede6'}))
    const w=Math.max(val?10:0,Math.round(val/maxVal*280))
    if(w) svg.append(svgEl('rect',{x:435,y:y,width:w,height:16,rx:8,fill:color}))
    svg.append(svgEl('text',{x:808,y:y+13,'font-size':14,fill:'#4e5855','text-anchor':'end'},fmt(val)+' · '+share(val,personal)))
  })
  grid.append(svg)
  compBox.append(grid)
  addExport(compBox,svg,'LovePaper-消息构成')
}

export function buildAwards({rhythmData,habitData,overview,labels=getSideLabels()}){
  if(!habitData?.sessions || !habitData.lastSender) return []
  const {me,other}=normalizeSideLabels(labels)
  const awards=[]
  const rate0=habitData.instantRate?.[0]??0, rate1=habitData.instantRate?.[1]??0
  if((habitData.replyCounts?.[0]??0)>=2 || (habitData.replyCounts?.[1]??0)>=2){
    const meTop=rate0>=rate1
    awards.push({
      kicker:'秒回响应',
      title:'秒回响应 · '+(meTop?me:other),
      metric:'1 分钟内回复 '+(meTop?rate0:rate1)+'% · '+fmt(meTop?habitData.instantReplies[0]:habitData.instantReplies[1])+' 次',
      color:meTop?'blue':'rose',
      glyph:'bolt'
    })
  }
  const iceTot=(habitData.icebreakers?.[0]??0)+(habitData.icebreakers?.[1]??0)
  if(iceTot>0){
    const meIce=habitData.icebreakers[0]>=habitData.icebreakers[1]
    awards.push({
      kicker:'打破沉默',
      title:'破冰先锋 · '+(meIce?me:other),
      metric:'沉默 24 小时后先开口 '+fmt(meIce?habitData.icebreakers[0]:habitData.icebreakers[1])+' 次',
      color:meIce?'blue':'rose',
      glyph:'spark'
    })
  }else if(habitData.sentFirst!==null){
    const partnerFirst=habitData.sessions-habitData.sentFirst
    const meFirst=habitData.sentFirst>=partnerFirst
    awards.push({
      kicker:'主动开场',
      title:'对话开场官 · '+(meFirst?me:other),
      metric:'共主动发起 '+fmt(meFirst?habitData.sentFirst:partnerFirst)+' 段对话',
      color:meFirst?'blue':'rose',
      glyph:'spark'
    })
  }
  const night0=habitData.nightMessages?.[0]??0, night1=habitData.nightMessages?.[1]??0
  if(night0+night1>0){
    awards.push({
      kicker:'深夜陪伴',
      title:'深夜同路人',
      metric:'23:00–04:59 共交流 '+fmt(night0+night1)+' 条 · '+me+' '+fmt(night0)+' / '+other+' '+fmt(night1),
      color:'ink',
      glyph:'moon'
    })
  }
  const morn0=habitData.morningMessages?.[0]??0, morn1=habitData.morningMessages?.[1]??0
  if(morn0+morn1>0){
    const meMorn=morn0>=morn1
    awards.push({
      kicker:'晨间问候',
      title:'早安打卡官 · '+(meMorn?me:other),
      metric:'05:00–09:59 共发出 '+fmt(morn0+morn1)+' 条晨间消息',
      color:meMorn?'blue':'rose',
      glyph:'sun'
    })
  }
  const followTot=(habitData.followUps?.[0]??0)+(habitData.followUps?.[1]??0)
  if(followTot>0){
    const meFol=habitData.followUps[0]>=habitData.followUps[1]
    awards.push({
      kicker:'温柔追问',
      title:'锲而不舍搭档',
      metric:'未收到回复时补发 '+fmt(followTot)+' 次 · '+(meFol?me:other)+' 居多',
      color:meFol?'blue':'rose',
      glyph:'wave'
    })
  }
  const streak=overview?.streak??0
  awards.push({
    kicker:'长期记录',
    title:streak>=30?'长情连续打卡':'日常绵长对话',
    metric:'最长连续 '+fmt(streak)+' 天 · 单段最高 '+fmt(habitData.longest)+' 条',
    color:'ink',
    glyph:'ring'
  })
  return awards.slice(0,6)
}

function awardEmblemSvg(glyph,color){
  const svg=svgEl('svg',{viewBox:'0 0 36 36',width:34,height:34,'aria-hidden':'true'})
  svg.append(svgEl('circle',{cx:18,cy:18,r:16,fill:'none',stroke:color,'stroke-width':1.4,opacity:0.45}))
  svg.append(svgEl('circle',{cx:18,cy:18,r:12.5,fill:'none',stroke:color,'stroke-width':0.9,opacity:0.25}))
  if(glyph==='bolt'){
    svg.append(svgEl('polyline',{points:'20,9 13,19 18,19 16,27 23,17 18,17 20,9',fill:'none',stroke:color,'stroke-width':1.6,'stroke-linejoin':'round','stroke-linecap':'round'}))
  }else if(glyph==='moon'){
    svg.append(svgEl('path',{d:'M21 11.5 A7 7 0 1 0 24.5 22.5 A5.5 5.5 0 1 1 21 11.5 Z',fill:'none',stroke:color,'stroke-width':1.5,'stroke-linejoin':'round'}))
  }else if(glyph==='sun'){
    svg.append(svgEl('circle',{cx:18,cy:18,r:4.2,fill:'none',stroke:color,'stroke-width':1.5}))
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      svg.append(svgEl('line',{x1:(18+6.6*Math.cos(a)).toFixed(1),y1:(18+6.6*Math.sin(a)).toFixed(1),x2:(18+9*Math.cos(a)).toFixed(1),y2:(18+9*Math.sin(a)).toFixed(1),stroke:color,'stroke-width':1.3,'stroke-linecap':'round'}))
    }
  }else if(glyph==='spark'){
    svg.append(svgEl('path',{d:'M18 9 L20 16 L27 18 L20 20 L18 27 L16 20 L9 18 L16 16 Z',fill:'none',stroke:color,'stroke-width':1.4,'stroke-linejoin':'round'}))
  }else if(glyph==='wave'){
    svg.append(svgEl('path',{d:'M10 18 Q14 13 18 18 T26 18',fill:'none',stroke:color,'stroke-width':1.6,'stroke-linecap':'round'}))
    svg.append(svgEl('path',{d:'M12 22 Q15 19 18 22 T24 22',fill:'none',stroke:color,'stroke-width':1.2,'stroke-linecap':'round',opacity:0.65}))
  }else{
    svg.append(svgEl('circle',{cx:15.5,cy:18,r:5.2,fill:'none',stroke:color,'stroke-width':1.4}))
    svg.append(svgEl('circle',{cx:20.5,cy:18,r:5.2,fill:'none',stroke:color,'stroke-width':1.4}))
  }
  return svg
}

export function renderDayEdgeAndHabits(data){
  lastEdge=data
  const {me,other}=getSideLabels()
  const {rhythmData,habitData,from,until}=data
  const [blue,rose]=colorsForGraph()
  const cardsBox=$('#habitCards')
  cardsBox.replaceChildren()
  if(habitData?.sessions && habitData.lastSender){
    const grid=dom('div','habitGrid')
    const r0=habitData.instantRate?.[0], r1=habitData.instantRate?.[1]
    const cols=[
      ['话题终结者',fmt(habitData.lastSender[0]),fmt(habitData.lastSender[1]),'一段会话结束前，最后发言的人。'],
      ['破冰达人',fmt(habitData.icebreakers[0]),fmt(habitData.icebreakers[1]),'沉默超过 24 小时后，先开口的人。'],
      ['平均回复速度',dur(habitData.replyAvg?.[0]),dur(habitData.replyAvg?.[1]),'同段内发送者切换时的平均间隔。'],
      ['秒回率（≤1分钟）',r0==null?'—':r0+'%',r1==null?'—':r1+'%','同段切换时 60 秒内接话的比例。'],
      ['锲而不舍',fmt(habitData.followUps[0]),fmt(habitData.followUps[1]),'对方未回复时，隔 5 至 30 分钟再发一条。'],
      ['深夜话语（23–04点）',fmt(habitData.nightMessages?.[0]??0),fmt(habitData.nightMessages?.[1]??0),'UTC+8 夜间十一点至凌晨四点消息数。']
    ]
    for(const [title,v1,v2,desc] of cols){
      const card=dom('div','habitCard')
      card.append(dom('h3','',title))
      const pair=dom('div','habitPair')
      const a=dom('div','')
      a.append(dom('small','',me),dom('strong','',v1))
      a.querySelector('strong').style.color=blue
      const b=dom('div','')
      b.append(dom('small','',other),dom('strong','',v2))
      b.querySelector('strong').style.color=rose
      pair.append(a,b)
      card.append(pair,dom('p','note',desc))
      grid.append(card)
    }
    cardsBox.append(grid)
    cardsBox.hidden=false
  }else{
    cardsBox.hidden=true
  }

  const awardsBox=$('#awardsVisual')
  if(awardsBox){
    awardsBox.replaceChildren()
    const awards=buildAwards({rhythmData,habitData,overview:lastOverview})
    if(awards.length){
      awardsBox.hidden=false
      const head=dom('div','visualHeader')
      head.append(dom('h3','','双人互动印记'),dom('small','',from+' — '+until+' · 依当前选区真实数据生成'))
      awardsBox.append(head)
      const list=dom('div','awardsGrid')
      const paletteMap={blue,rose,ink:'#2d4540'}
      for(const aw of awards){
        const c=paletteMap[aw.color]
        const item=dom('div','awardItem')
        const emblem=dom('div','awardEmblem')
        emblem.append(awardEmblemSvg(aw.glyph,c))
        const body=dom('div','awardBody')
        body.append(dom('span','awardKicker',aw.kicker),dom('h4','',aw.title),dom('p','note',aw.metric))
        item.append(emblem,body)
        list.append(item)
      }
      awardsBox.append(list)

      const svg=svgEl('svg',{viewBox:'0 0 840 340',width:840,height:340,'font-family':OVERVIEW_BODY_FONT,role:'img','aria-label':'双人互动印记'})
      svg.append(svgEl('rect',{width:840,height:340,fill:'#fffdf9',rx:12}))
      svg.append(svgEl('text',{x:34,y:42,'font-size':22,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},'双人互动印记'))
      svg.append(svgEl('text',{x:806,y:42,'text-anchor':'end','font-size':12,fill:'#6c7571'},from+' — '+until))
      svg.append(svgEl('line',{x1:34,y1:58,x2:806,y2:58,stroke:'#e4ded4'}))
      awards.forEach((aw,idx)=>{
        const col=idx%2,row=Math.floor(idx/2)
        const x=34+col*396,y=78+row*82
        const c=paletteMap[aw.color]
        svg.append(svgEl('circle',{cx:x+20,cy:y+28,r:16,fill:'none',stroke:c,'stroke-width':1.5,opacity:0.5}))
        svg.append(svgEl('circle',{cx:x+20,cy:y+28,r:5,fill:c,opacity:0.8}))
        svg.append(svgEl('text',{x:x+48,y:y+15,'font-size':11,fill:'#6c7571'},aw.kicker))
        svg.append(svgEl('text',{x:x+48,y:y+35,'font-size':17,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},aw.title))
        svg.append(svgEl('text',{x:x+48,y:y+55,'font-size':12,fill:'#5b6b66'},aw.metric))
      })
      addExport(awardsBox,svg,'LovePaper-互动印记')
    }else{
      awardsBox.hidden=true
    }
  }

  const edgeBox=$('#dayEdgeVisual')
  edgeBox.replaceChildren()
  if(rhythmData?.known && rhythmData.days>0){
    edgeBox.hidden=false
    const head=dom('div','visualHeader')
    head.append(dom('h3','','一天的首末，聊天的开头'),dom('small','',from+' — '+until+' · '+fmt(rhythmData.days)+' 个有记录日 · '+fmt(habitData?.sessions||0)+' 段对话'))
    edgeBox.append(head)
    const svg=svgEl('svg',{viewBox:'0 0 880 280',width:880,height:280,'font-family':OVERVIEW_BODY_FONT,role:'img','aria-label':'一天首末与每月开头比例'})
    svg.append(svgEl('rect',{width:880,height:280,fill:'#fffdf9',rx:12}))

    const drawDonut=(cx,cy,title,meVal,allVal)=>{
      svg.append(svgEl('text',{x:cx,y:34,'text-anchor':'middle','font-size':14,fill:'#334441'},title))
      const otherVal=allVal-meVal
      const meDominant=meVal>=otherVal
      const mainPct=(100*(meDominant?meVal:otherVal)/allVal).toFixed(1)+'%'
      const mainWho=meDominant?me:other
      const mainColor=meDominant?blue:rose
      const r=54,sw=17
      const aMe=meVal/allVal*(Math.PI*2)
      if(meVal===0 || meVal===allVal){
        svg.append(svgEl('circle',{cx,cy,r,fill:'none',stroke:meVal?blue:rose,'stroke-width':sw}))
      }else{
        const g=0.04
        svg.append(svgEl('path',{d:arcPath(cx,cy,r,-Math.PI/2+g/2,-Math.PI/2+aMe-g/2),fill:'none',stroke:blue,'stroke-width':sw}))
        svg.append(svgEl('path',{d:arcPath(cx,cy,r,-Math.PI/2+aMe+g/2,-Math.PI/2+Math.PI*2-g/2),fill:'none',stroke:rose,'stroke-width':sw}))
      }
      svg.append(svgEl('text',{x:cx,y:cy+4,'text-anchor':'middle','font-size':24,'font-weight':700,fill:mainColor,'font-family':'Georgia,serif'},mainPct))
      svg.append(svgEl('text',{x:cx,y:cy+22,'text-anchor':'middle','font-size':12,fill:'#646f6c'},mainWho))
      svg.append(svgEl('circle',{cx:cx-48,cy:226,r:4,fill:blue}))
      svg.append(svgEl('text',{x:cx-38,y:230,'font-size':12,fill:'#4e5855'},me+' '+fmt(meVal)+' 天'))
      svg.append(svgEl('circle',{cx:cx-48,cy:248,r:4,fill:rose}))
      svg.append(svgEl('text',{x:cx-38,y:252,'font-size':12,fill:'#4e5855'},other+' '+fmt(otherVal)+' 天'))
    }
    drawDonut(112,126,'每天的第一条消息',rhythmData.first,rhythmData.days)
    drawDonut(312,126,'每天的最后一条消息',rhythmData.last,rhythmData.days)

    const series=habitData?.monthlyInitiators||[]
    svg.append(svgEl('text',{x:462,y:34,'font-size':14,fill:'#334441'},'每月聊天段，由谁开头'))
    svg.append(svgEl('line',{x1:462,y1:58,x2:482,y2:58,stroke:blue,'stroke-width':2.5}))
    svg.append(svgEl('text',{x:488,y:62,'font-size':12,fill:'#4e5855'},me))
    svg.append(svgEl('line',{x1:535,y1:58,x2:555,y2:58,stroke:rose,'stroke-width':2.5,'stroke-dasharray':'4 3'}))
    svg.append(svgEl('text',{x:561,y:62,'font-size':12,fill:'#4e5855'},other))
    const x0=470,x1=848,y0=206,y1=82
    for(const pct of [0,25,50,75,100]){
      const y=y0-(y0-y1)*(pct/100)
      svg.append(svgEl('line',{x1:x0,y1:y,x2:x1,y2:y,stroke:pct===50?'#c8c4ba':'#e9e6de','stroke-dasharray':'3 3'}))
      svg.append(svgEl('text',{x:x0-6,y:y+4,'text-anchor':'end','font-size':11,fill:'#7b807d'},pct+'%'))
    }
    if(series.length){
      const ptsMe=[],ptsOther=[]
      series.forEach((m,idx)=>{
        const x=series.length===1?(x0+x1)/2:x0+(x1-x0)*idx/(series.length-1)
        const pMe=m.total?m.me/m.total*100:0, pOther=m.total?m.partner/m.total*100:0
        ptsMe.push([x,y0-(y0-y1)*(pMe/100)])
        ptsOther.push([x,y0-(y0-y1)*(pOther/100)])
      })
      if(ptsMe.length>1){
        svg.append(svgEl('polyline',{points:ptsMe.map(p=>p.join(',')).join(' '),fill:'none',stroke:blue,'stroke-width':2.2}))
        svg.append(svgEl('polyline',{points:ptsOther.map(p=>p.join(',')).join(' '),fill:'none',stroke:rose,'stroke-width':2.2,'stroke-dasharray':'5 4'}))
      }
      ptsMe.forEach(([x,y])=>svg.append(svgEl('circle',{cx:x,cy:y,r:3,fill:blue})))
      ptsOther.forEach(([x,y])=>svg.append(svgEl('circle',{cx:x,cy:y,r:3,fill:rose})))
      const step=Math.max(1,Math.ceil(series.length/6))
      series.forEach((m,idx)=>{
        if(idx%step===0 || idx===series.length-1){
          const x=series.length===1?(x0+x1)/2:x0+(x1-x0)*idx/(series.length-1)
          svg.append(svgEl('text',{x,y:226,'text-anchor':'middle','font-size':11,fill:'#6c6f6d'},m.month.slice(2).replace('-','.')))
          svg.append(svgEl('text',{x,y:244,'text-anchor':'middle','font-size':10,fill:'#8a8d8a'},m.total+'段'))
        }
      })
    }
    edgeBox.append(svg)
    addExport(edgeBox,svg,'LovePaper-首末与开头')
  }else{
    edgeBox.hidden=true
  }

  const sideBox=$('#sideCompositionVisual')
  sideBox.replaceChildren()
  if(rhythmData?.known && rhythmData.total>0){
    sideBox.hidden=false
    const head=dom('div','visualHeader')
    head.append(dom('h3','','各自的表达方式'),dom('small','',from+' — '+until))
    const colors=[blue,rose,'#6a9586','#be8e4b','#a6a098']
    const names=['文字与引用','表情','图片','语音','其他']
    const svg=svgEl('svg',{viewBox:'0 0 840 190',width:840,height:190,'font-family':OVERVIEW_BODY_FONT,role:'img','aria-label':'各自的消息类型占比'})
    svg.append(svgEl('rect',{width:840,height:190,fill:'#fffdf9',rx:12}))
    for(const [rowIdx,sideIdx,title] of [[0,1,me],[1,2,other]]){
      const vals=rhythmData.types.map(t=>t[sideIdx])
      const total=vals.reduce((a,b)=>a+b,0)
      const y=38+rowIdx*64
      svg.append(svgEl('text',{x:28,y:y-10,'font-size':15,fill:'#263834'},title))
      svg.append(svgEl('text',{x:812,y:y-10,'text-anchor':'end','font-size':14,fill:'#5a625f'},fmt(total)+' 条'))
      let x=28
      vals.forEach((v,i)=>{
        const w=total?v/total*784:0
        if(w>0) svg.append(svgEl('rect',{x,y,width:w,height:24,fill:colors[i],rx:3}))
        x+=w
      })
    }
    names.forEach((n,i)=>{
      const lx=28+i*155
      svg.append(svgEl('rect',{x:lx,y:160,width:12,height:12,rx:3,fill:colors[i]}))
      svg.append(svgEl('text',{x:lx+18,y:171,'font-size':12,fill:'#56605d'},n))
    })
    sideBox.append(head,svg,dom('p','note','每行表示各自的 100%；依次为文字与引用、表情、图片、语音、其他。'))
    addExport(sideBox,svg,'LovePaper-各自表达方式')
  }else{
    sideBox.hidden=true
  }
}
if(typeof document!=='undefined'){
  for(const ev of ['colors-change','labels-change']){
    document.addEventListener(ev,()=>{
      if($('article')?.hidden) return
      if(lastOverview) renderOverviewVisuals(lastOverview)
      if(lastEdge) renderDayEdgeAndHabits(lastEdge)
    })
  }
}
