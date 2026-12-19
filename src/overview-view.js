import {colorsForGraph,share} from './graphs.js'
import {sum} from './rhythm.js'
import {download} from './draft.js'
import {renderPNG} from './charts.js'
import {normalizeSideLabels,getSideLabels,EXPORT_FONT_STACKS} from './wrapped-core.js'
import {summarizeParticipants,evaluateBadges,BADGE_CATEGORIES,renderBadgeGlyphSVG,getGlyphSpecs} from './badges-core.js'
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

let lastOverview=null, lastEdge=null, badgeCategory='all', badgeShowAll=false
function resolveLabels(authorCount){
  const raw=getSideLabels()
  const customOther=Boolean($('#labelOther')?.value?.trim())
  const other=(authorCount>=3&&!customOther)?`其他 ${authorCount-1} 人`:raw.other
  return {me:raw.me,other}
}
export function getVisualSnapshot(){return {overview:lastOverview,edge:lastEdge}}
export function getBadgeState(){
  if(!lastOverview && !lastEdge) return {allBadges:[],unlocked:[],authorCount:0,isGroup:false,from:'',until:'',labels:getSideLabels()}
  const authorCount=summarizeParticipants(lastEdge?.authors??lastOverview?.authors).authorCount||2
  const isGroup=authorCount>=3
  const labels=resolveLabels(authorCount)
  const allBadges=evaluateBadges({
    rhythmData:lastEdge?.rhythmData,
    habitData:lastEdge?.habitData,
    overview:lastOverview,
    labels,
    authorCount
  })
  return {
    allBadges,
    unlocked:allBadges.filter(b=>b.unlocked),
    authorCount,
    isGroup,
    from:lastEdge?.from||lastOverview?.from||'',
    until:lastEdge?.until||lastOverview?.until||'',
    labels
  }
}
export function renderOverviewVisuals(data){
  lastOverview=data
  const {total,personal,outgoing,unknown,activeDays,streak,peak,voiceCount,callCount,kinds,from,until,authors}=data
  const groupInfo=summarizeParticipants(authors)
  if(typeof document!=='undefined'){
    document.documentElement.dataset.isGroup=groupInfo.isGroup?'yes':'no'
    document.documentElement.dataset.groupCount=String(groupInfo.authorCount||0)
  }
  $('#kpiStreak').textContent=fmt(streak)
  $('#kpiVoice').textContent=fmt(voiceCount)
  $('#kpiCalls').textContent=fmt(callCount)
  const [blue,rose]=colorsForGraph()
  const splitBox=$('#splitVisual')
  splitBox.replaceChildren()
  if(personal && (!unknown || groupInfo.isGroup)){
    const {me,other}=resolveLabels(groupInfo.authorCount)
    const head=dom('div','visualHeader')
    head.append(dom('h3','',groupInfo.isGroup?'群聊参与构成与份额':'把生活递到对方面前'),dom('small','',from+' — '+until))
    splitBox.append(head)
    if(groupInfo.isGroup){
      const banner=dom('div','groupModeBanner')
      banner.append(
        dom('strong','',`检测到 ${groupInfo.authorCount} 位参与者 · 已切换群聊统计模式`),
        dom('span','',unknown
          ?'当前导出缺少明确收发方向，下方按匿名成员编号展示各自消息占比。'
          :`上方条形按「${me} vs ${other}」汇总，下方按匿名成员编号展示发言份额（不暴露原始账号）。`)
      )
      splitBox.append(banner)
    }
    if(!unknown){
      const incoming=personal-outgoing
      const ratioOut=(100*outgoing/personal).toFixed(1)
      const ratioIn=(100*incoming/personal).toFixed(1)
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
      splitBox.append(legend,track)
    }
    if(groupInfo.isGroup && groupInfo.members.length){
      const list=dom('div','memberShareList')
      const palette=[blue,rose,'#6a9586','#be8e4b','#6b5b8c','#5a7672']
      const maxShare=Math.max(1,...groupInfo.members.map(m=>m.share))
      groupInfo.members.forEach((m,idx)=>{
        const row=dom('div','memberShareRow')
        row.append(dom('span','memberLabel',m.label))
        const barWrap=dom('div','memberShareTrack')
        const fill=dom('div','memberShareFill')
        fill.style.width=Math.max(2,(m.share/maxShare*100)).toFixed(1)+'%'
        fill.style.background=palette[idx%palette.length]
        barWrap.append(fill)
        row.append(barWrap,dom('span','memberMeta',`${fmt(m.count)} 条 · ${m.share.toFixed(1)}%`))
        list.append(row)
      })
      if(groupInfo.extraCount>0){
        const row=dom('div','memberShareRow')
        row.append(dom('span','memberLabel',`其余 ${groupInfo.extraCount} 人`))
        const barWrap=dom('div','memberShareTrack')
        const fill=dom('div','memberShareFill')
        fill.style.width=Math.max(2,(groupInfo.extraShare/maxShare*100)).toFixed(1)+'%'
        fill.style.background='#9ba09c'
        barWrap.append(fill)
        row.append(barWrap,dom('span','memberMeta',`${fmt(groupInfo.extraMessages)} 条 · ${groupInfo.extraShare.toFixed(1)}%`))
        list.append(row)
      }
      splitBox.append(list)
    }
    splitBox.append(dom('p','note',groupInfo.isGroup?'群聊占比仅展示匿名成员的活跃分布，保护隐私且不作为关系亲疏评价。':'消息份额只呈现发送行为，不用于衡量关系里的爱与付出。'))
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
  const authorCount=summarizeParticipants(overview?.authors).authorCount||2
  const all=evaluateBadges({rhythmData,habitData,overview,labels:normalizeSideLabels(labels),authorCount})
  return all.filter(b=>b.unlocked).map(b=>({
    kicker:b.kicker,
    title:b.displayTitle,
    metric:b.metric,
    color:b.color,
    glyph:b.glyph
  }))
}

function appendGlyphToSvg(parent,glyph,x,y,color,scale=1){
  const g=svgEl('g',{transform:`translate(${x},${y})${scale!==1?` scale(${scale})`:''}`})
  g.append(svgEl('circle',{cx:18,cy:18,r:16,fill:'none',stroke:color,'stroke-width':1.35,opacity:0.5}))
  g.append(svgEl('circle',{cx:18,cy:18,r:12.4,fill:'none',stroke:color,'stroke-width':0.85,opacity:0.25}))
  for(const [tag,attrs] of getGlyphSpecs(glyph)){
    g.append(svgEl(tag,{fill:'none',stroke:color,'stroke-width':1.45,'stroke-linecap':'round','stroke-linejoin':'round',...attrs}))
  }
  parent.append(g)
}

function buildBadgeShareCardSVG(aw,{color,from,until,panelTitle}){
  const W=640,H=420
  const svg=svgEl('svg',{xmlns:ns,viewBox:`0 0 ${W} ${H}`,width:W,height:H,'font-family':OVERVIEW_BODY_FONT})
  svg.append(svgEl('rect',{width:W,height:H,fill:'#faf8f2',rx:14}))
  svg.append(svgEl('rect',{x:18,y:18,width:W-36,height:H-36,fill:'none',stroke:'#ddd5c6','stroke-width':1.2,rx:10}))
  svg.append(svgEl('rect',{x:26,y:26,width:W-52,height:H-52,fill:'none',stroke:'#e6dfd1','stroke-width':0.8,rx:6}))
  svg.append(svgEl('text',{x:48,y:60,'font-size':11.5,'letter-spacing':1.6,fill:'#964d42'},`${panelTitle} · ${aw.kicker}`))
  svg.append(svgEl('text',{x:W-48,y:60,'text-anchor':'end','font-size':11.5,fill:'#6c7571'},aw.unlocked?'已点亮印记':'待解锁图鉴'))
  svg.append(svgEl('line',{x1:48,y1:76,x2:W-48,y2:76,stroke:'#e4ded4'}))
  // Large centered emblem
  appendGlyphToSvg(svg,aw.glyph,W/2-48,100,color,96/36)
  svg.append(svgEl('text',{x:W/2,y:236,'text-anchor':'middle','font-size':28,'font-weight':700,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},aw.displayTitle))
  svg.append(svgEl('text',{x:W/2,y:272,'text-anchor':'middle','font-size':15,fill:'#4e5e59'},aw.metric))
  if(aw.unlocked && aw.rule){
    svg.append(svgEl('text',{x:W/2,y:304,'text-anchor':'middle','font-size':12,fill:'#7b827d'},'解锁条件：'+aw.rule))
  }
  svg.append(svgEl('line',{x1:48,y1:340,x2:W-48,y2:340,stroke:'#e4ded4'}))
  svg.append(svgEl('text',{x:48,y:372,'font-size':12,fill:'#6c7571'},`${from} — ${until}`))
  svg.append(svgEl('text',{x:W-48,y:372,'text-anchor':'end','font-size':13,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},'LovePaper · Every Message Tells a Story.'))
  return svg
}

let badgeModalState=null
function ensureBadgeModal(){
  let dlg=$('#badgeDetailDialog')
  if(dlg) return dlg
  dlg=document.createElement('dialog')
  dlg.id='badgeDetailDialog'
  dlg.className='badgeDetailDialog'
  dlg.setAttribute('aria-labelledby','badgeModalTitle')
  dlg.addEventListener('click',e=>{
    if(e.target===dlg) dlg.close()
  })
  dlg.addEventListener('keydown',e=>{
    if(!badgeModalState) return
    if(e.key==='ArrowLeft'){e.preventDefault();stepBadgeModal(-1)}
    else if(e.key==='ArrowRight'){e.preventDefault();stepBadgeModal(1)}
  })
  document.body.append(dlg)
  return dlg
}
function stepBadgeModal(delta){
  if(!badgeModalState) return
  const {list}=badgeModalState
  const next=(badgeModalState.index+delta+list.length)%list.length
  badgeModalState.index=next
  renderBadgeModalContent()
}
function renderBadgeModalContent(){
  const dlg=ensureBadgeModal()
  if(!badgeModalState) return
  const {list,index,meta}=badgeModalState
  const aw=list[index]
  if(!aw) return
  const color=aw.unlocked?meta.paletteMap[aw.color]:'#8d928e'
  const catLabel=BADGE_CATEGORIES.find(c=>c.key===aw.category)?.label||'互动印记'
  dlg.replaceChildren()

  const shell=dom('div','badgeModalShell')
  const head=dom('div','badgeModalHead')
  head.append(dom('span','badgeModalCounter',`${catLabel} · ${index+1} / ${list.length}`))
  const closeBtn=dom('button','badgeModalClose light','×')
  closeBtn.type='button'
  closeBtn.setAttribute('aria-label','关闭印记详情')
  closeBtn.onclick=()=>dlg.close()
  head.append(closeBtn)

  const hero=dom('div',aw.unlocked?'badgeModalHero':'badgeModalHero is-locked')
  hero.append(renderBadgeGlyphSVG(aw.glyph,color,84))
  const statusLine=dom('span',aw.unlocked?'badgeModalStatus':'badgeModalStatus is-locked',aw.unlocked?'已点亮':'待解锁')
  const title=dom('h3','',aw.displayTitle)
  title.id='badgeModalTitle'
  const kicker=dom('span','awardKicker',aw.kicker)
  const metric=dom('p','badgeModalMetric',aw.metric)
  hero.append(kicker,title,statusLine,metric)
  if(aw.unlocked && aw.rule){
    hero.append(dom('p','note badgeModalRule','解锁条件：'+aw.rule))
  }
  if(meta.from && meta.until){
    hero.append(dom('p','note badgeModalPeriod',`统计区间：${meta.from} — ${meta.until}`))
  }

  const actions=dom('div','badgeModalActions')
  const navGroup=dom('div','badgeModalNav')
  const prevBtn=dom('button','light','‹ 上一枚')
  prevBtn.type='button'
  prevBtn.disabled=list.length<=1
  prevBtn.onclick=()=>stepBadgeModal(-1)
  const nextBtn=dom('button','light','下一枚 ›')
  nextBtn.type='button'
  nextBtn.disabled=list.length<=1
  nextBtn.onclick=()=>stepBadgeModal(1)
  navGroup.append(prevBtn,nextBtn)

  const exportGroup=dom('div','badgeModalExport')
  const safeName=aw.title.replace(/[^\p{L}\p{N}_-]+/gu,'')
  const buildSvg=()=>new XMLSerializer().serializeToString(buildBadgeShareCardSVG(aw,{color,from:meta.from,until:meta.until,panelTitle:meta.panelTitle}))
  const svgBtn=dom('button','light','导出 SVG')
  svgBtn.type='button'
  svgBtn.onclick=()=>download(new Blob([buildSvg()],{type:'image/svg+xml'}),`LovePaper-印记-${safeName}.svg`)
  const pngBtn=dom('button','','导出分享卡 PNG')
  pngBtn.type='button'
  pngBtn.onclick=async()=>{
    try{
      const blob=await renderPNG(buildSvg())
      download(blob,`LovePaper-印记-${safeName}.png`)
    }catch{}
  }
  exportGroup.append(svgBtn,pngBtn)
  actions.append(navGroup,exportGroup)

  shell.append(head,hero,actions)
  dlg.append(shell)
}
function openBadgeModal(list,index,meta){
  badgeModalState={list,index,meta}
  renderBadgeModalContent()
  const dlg=ensureBadgeModal()
  if(typeof dlg.showModal==='function'){
    if(!dlg.open) dlg.showModal()
  }else{
    dlg.setAttribute('open','')
  }
}

export function renderDayEdgeAndHabits(data){
  lastEdge=data
  const authorCount=summarizeParticipants(data.authors??lastOverview?.authors).authorCount||2
  const isGroup=authorCount>=3
  const {me,other}=resolveLabels(authorCount)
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
    const paintAwards=()=>{
      awardsBox.replaceChildren()
      const allBadges=evaluateBadges({rhythmData,habitData,overview:lastOverview,labels:{me,other},authorCount})
      if(!allBadges.length){awardsBox.hidden=true;return}
      const unlocked=allBadges.filter(b=>b.unlocked)
      const panelTitle=isGroup?'群聊互动印记':'双人互动印记'
      awardsBox.hidden=false
      const head=dom('div','visualHeader')
      head.append(dom('h3','',panelTitle),dom('small','',from+' — '+until+' · 已解锁 '+unlocked.length+' / '+allBadges.length+' 枚印记'))
      awardsBox.append(head)

      const toolbar=dom('div','awardsToolbar')
      const cats=dom('div','awardsCats')
      for(const cat of BADGE_CATEGORIES){
        const btn=dom('button','awardsCatBtn',cat.label)
        btn.type='button'
        btn.setAttribute('aria-pressed',String(badgeCategory===cat.key))
        btn.onclick=()=>{badgeCategory=cat.key;paintAwards()}
        cats.append(btn)
      }
      const toggleBtn=dom('button','awardsToggleBtn light',badgeShowAll?'只看已解锁 ('+unlocked.length+')':'查看全部 '+allBadges.length+' 枚图鉴')
      toggleBtn.type='button'
      toggleBtn.setAttribute('aria-pressed',String(badgeShowAll))
      toggleBtn.onclick=()=>{badgeShowAll=!badgeShowAll;paintAwards()}
      toolbar.append(cats,toggleBtn)
      awardsBox.append(toolbar)

      const visible=allBadges.filter(b=>(badgeCategory==='all'||b.category===badgeCategory)&&(badgeShowAll||b.unlocked))
      const paletteMap={blue,rose,ink:'#2d4540'}
      if(!visible.length){
        const emptyMsg=badgeShowAll
          ?'该分类下暂无印记。'
          :(unlocked.length?'该分类下暂未解锁印记，切换「查看全部 '+allBadges.length+' 枚图鉴」可查看解锁条件。':'当前选区尚未点亮印记，切换「查看全部 '+allBadges.length+' 枚图鉴」可查看全部条件。')
        awardsBox.append(dom('p','note',emptyMsg))
      }else{
        const list=dom('div','awardsGrid')
        visible.forEach((aw,idx)=>{
          const c=aw.unlocked?paletteMap[aw.color]:'#8d928e'
          const item=dom('button',aw.unlocked?'awardItem':'awardItem is-locked')
          item.type='button'
          item.setAttribute('aria-label',`${aw.displayTitle}，${aw.unlocked?'已点亮':'待解锁'}，点击查看详情`)
          item.onclick=()=>openBadgeModal(visible,idx,{paletteMap,from,until,panelTitle})
          const emblem=dom('div','awardEmblem')
          emblem.append(renderBadgeGlyphSVG(aw.glyph,c,38))
          const body=dom('div','awardBody')
          const kickerRow=dom('div','awardKickerRow')
          kickerRow.append(dom('span','awardKicker',aw.kicker),dom('span','awardStatus',aw.unlocked?'已点亮':'待解锁'))
          body.append(kickerRow,dom('h4','',aw.displayTitle),dom('p','note',aw.metric))
          item.append(emblem,body)
          list.append(item)
        })
        awardsBox.append(list)
      }

      const expList=unlocked.length?unlocked:allBadges.slice(0,6)
      const rows=Math.ceil(expList.length/2)
      const svgH=84+rows*76+18
      const svg=svgEl('svg',{viewBox:`0 0 840 ${svgH}`,width:840,height:svgH,'font-family':OVERVIEW_BODY_FONT,role:'img','aria-label':panelTitle})
      svg.append(svgEl('rect',{width:840,height:svgH,fill:'#fffdf9',rx:12}))
      svg.append(svgEl('text',{x:34,y:42,'font-size':22,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},panelTitle))
      svg.append(svgEl('text',{x:806,y:42,'text-anchor':'end','font-size':12,fill:'#6c7571'},from+' — '+until+' · 已解锁 '+unlocked.length+'/'+allBadges.length))
      svg.append(svgEl('line',{x1:34,y1:58,x2:806,y2:58,stroke:'#e4ded4'}))
      expList.forEach((aw,idx)=>{
        const col=idx%2,row=Math.floor(idx/2)
        const x=34+col*396,y=74+row*76
        const c=paletteMap[aw.color]
        appendGlyphToSvg(svg,aw.glyph,x+2,y+10,c)
        svg.append(svgEl('text',{x:x+48,y:y+15,'font-size':10.5,fill:'#6c7571'},aw.kicker))
        svg.append(svgEl('text',{x:x+48,y:y+34,'font-size':15.5,'font-family':OVERVIEW_DISP_FONT,fill:'#233c38'},aw.displayTitle))
        svg.append(svgEl('text',{x:x+48,y:y+52,'font-size':11.5,fill:'#5b6b66'},aw.metric))
      })
      addExport(awardsBox,svg,'LovePaper-互动印记')
    }
    paintAwards()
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
