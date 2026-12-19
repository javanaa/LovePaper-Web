import {colorsForGraph,share} from './graphs.js'
import {sum,hour} from './rhythm.js'
import {download} from './draft.js'
import {getVisualSnapshot,buildAwards,getSideLabels} from './overview-view.js'
import {computeSlideTransition,resolveWrappedTheme,longPosterWidths,normalizeSideLabels,EXPORT_FONT_STACKS,buildShareCardSVG} from './wrapped-core.js'

export {computeSlideTransition}
const WRAPPED_DISP_FONT=EXPORT_FONT_STACKS.editorial.display
const WRAPPED_BODY_FONT=EXPORT_FONT_STACKS.editorial.body

const $=s=>document.querySelector(s)
const fmt=n=>Number(n||0).toLocaleString('en-US')
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

function dur(sec){
  if(sec==null) return '—'
  const s=Math.round(sec),m=Math.floor(s/60),r=s%60
  return m?m+'分'+r+'秒':r+'秒'
}
function arcPath(cx,cy,r,a0,a1){
  const x0=cx+r*Math.cos(a0),y0=cy+r*Math.sin(a0)
  const x1=cx+r*Math.cos(a1),y1=cy+r*Math.sin(a1)
  const large=a1-a0>Math.PI?1:0
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}
function sectorPath(cx,cy,rIn,rOut,a0,a1){
  const x0=cx+rOut*Math.cos(a0),y0=cy+rOut*Math.sin(a0)
  const x1=cx+rOut*Math.cos(a1),y1=cy+rOut*Math.sin(a1)
  const x2=cx+rIn*Math.cos(a1),y2=cy+rIn*Math.sin(a1)
  const x3=cx+rIn*Math.cos(a0),y3=cy+rIn*Math.sin(a0)
  const large=a1-a0>Math.PI?1:0
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rOut.toFixed(1)} ${rOut.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} A ${rIn.toFixed(1)} ${rIn.toFixed(1)} 0 ${large} 0 ${x3.toFixed(1)} ${y3.toFixed(1)} Z`
}
function heartPath(cx,cy,s){
  const pts=[]
  for(let k=0;k<100;k++){
    const t=k/100*Math.PI*2
    const x=cx+s*16*Math.pow(Math.sin(t),3)
    const y=cy-s*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
    pts.push(x.toFixed(1)+','+y.toFixed(1))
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

function slideShell(idx,totalSlides,kicker,title,period,content,theme){
  const idxStr=String(idx+1).padStart(2,'0')+' / '+String(totalSlides).padStart(2,'0')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640" font-family="${esc(WRAPPED_BODY_FONT)}">
<defs><radialGradient id="blush${idx}" cx="100%" cy="0%" r="52%"><stop offset="0%" stop-color="${theme.wash}" stop-opacity="0.45"/><stop offset="100%" stop-color="${theme.wash}" stop-opacity="0"/></radialGradient></defs>
<rect width="360" height="640" fill="${theme.bg}" rx="14"/>
<rect width="360" height="640" fill="url(#blush${idx})" rx="14"/>
<text x="28" y="34" font-family="${esc(WRAPPED_DISP_FONT)}" font-style="italic" font-weight="700" font-size="15" fill="${theme.ink}">Love<tspan fill="${theme.accent}">Paper</tspan></text>
<text x="332" y="34" text-anchor="end" font-size="11" letter-spacing="1.5" fill="${theme.muted}">${esc(idxStr)}</text>
<line x1="28" y1="48" x2="332" y2="48" stroke="${theme.rule}"/>
<text x="28" y="76" font-size="10" letter-spacing="1.6" fill="${theme.accent}">${esc(kicker)}</text>
<text x="28" y="108" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="24" fill="${theme.ink}">${esc(title)}</text>
<text x="28" y="128" font-size="11" fill="${theme.muted}">${esc(period)}</text>
<line x1="28" y1="142" x2="332" y2="142" stroke="${theme.rule}"/>
${content}
<line x1="28" y1="594" x2="332" y2="594" stroke="${theme.rule}"/>
<text x="28" y="616" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="10.5" fill="${theme.muted}">把普通的日子，认真收藏。</text>
<text x="332" y="616" text-anchor="end" font-family="${esc(WRAPPED_DISP_FONT)}" font-style="italic" font-size="10.5" fill="${theme.accent}">Every Message Tells a Story.</text>
</svg>`
}

function buildSlides({overview,edge,wrappedData,themeKey='warm',headline='',labels=getSideLabels()}){
  const {theme,blue,rose}=resolveWrappedTheme(themeKey,colorsForGraph())
  const {me,other}=normalizeSideLabels(labels)
  const meOutLabel=me==='我'?'我发出':me
  const {total=0,personal=0,outgoing=0,unknown=0,activeDays=0,streak=0,peak=0,voiceCount=0,callCount=0,kinds=new Map(),from='',until=''}=overview||{}
  const {rhythmData,habitData}=edge||{}
  const period=`${from} — ${until}`
  const {words,topics,milestones}=wrappedData||{}
  const coverTitle=(headline||'').trim()||'对话记忆概览'
  const slides=[]

  // 01 Cover
  const kpiCells=[
    ['活跃天数',fmt(activeDays)+' 天'],
    ['最长连续',fmt(streak)+' 天'],
    ['单日最高',fmt(peak)+' 条'],
    ['语音与通话',fmt(voiceCount+callCount)+' 次']
  ]
  const s1=`
<text x="28" y="210" font-size="13" fill="${theme.muted}">在这段时光里，我们一共留下了</text>
<text x="28" y="276" font-family="Georgia,serif" font-weight="700" font-size="56" fill="${theme.ink}">${esc(fmt(total))}</text>
<text x="28" y="302" font-size="14" fill="${theme.accent}">条消息记录 · 非系统消息 ${esc(fmt(personal))} 条</text>
<rect x="28" y="344" width="304" height="196" rx="12" fill="${theme.surface}" stroke="${theme.rule}"/>
<line x1="180" y1="360" x2="180" y2="524" stroke="${theme.rule}"/>
<line x1="44" y1="442" x2="316" y2="442" stroke="${theme.rule}"/>
${kpiCells.map(([lbl,val],i)=>{
  const cx=i%2===0?104:256, cy=i<2?394:490
  return `<text x="${cx}" y="${cy-12}" text-anchor="middle" font-size="11.5" fill="${theme.muted}">${esc(lbl)}</text>
<text x="${cx}" y="${cy+18}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="22" fill="${theme.ink}">${esc(val)}</text>`
}).join('')}
`
  slides.push({name:'01 封面概览',svg:slideShell(0,8,'CONVERSATION ARCHIVE',coverTitle,period,s1,theme)})

  // 02 Balance & Composition
  const incoming=Math.max(0,personal-outgoing)
  const ratioOut=personal?(100*outgoing/personal).toFixed(1):'0.0'
  const ratioIn=personal?(100*incoming/personal).toFixed(1):'0.0'
  const wOut=personal?Math.round(304*(outgoing/personal)):152
  const otherCount=Math.max(0,personal-(kinds.get('text')??0)-(kinds.get('emoji')??0)-(kinds.get('image')??0)-(kinds.get('voice')??0))
  const compItems=[
    ['文字与引用',(kinds.get('text')??0),blue],
    ['动画表情',(kinds.get('emoji')??0),rose],
    ['图片',(kinds.get('image')??0),'#6a9586'],
    ['语音',(kinds.get('voice')??0),'#be8e4b'],
    ['其他',otherCount,'#a6a098']
  ].filter(([,v])=>v>0)
  let ang=-Math.PI/2, arcs=''
  if(compItems.length===1){
    arcs=`<circle cx="180" cy="364" r="66" fill="none" stroke="${compItems[0][2]}" stroke-width="22"/>`
  }else if(personal>0){
    const gap=0.03
    for(const [,val,col] of compItems){
      const span=val/personal*(Math.PI*2)
      if(span>gap) arcs+=`<path d="${arcPath(180,364,66,ang+gap/2,ang+span-gap/2)}" fill="none" stroke="${col}" stroke-width="22"/>`
      ang+=span
    }
  }
  const s2=`
${personal&&!unknown?`
<text x="28" y="176" font-size="12" fill="${blue}">${esc(meOutLabel)} · ${esc(fmt(outgoing))} 条 (${ratioOut}%)</text>
<text x="332" y="176" text-anchor="end" font-size="12" fill="${rose}">${esc(other)} · ${esc(fmt(incoming))} 条 (${ratioIn}%)</text>
<rect x="28" y="188" width="304" height="16" rx="8" fill="${theme.track}"/>
<rect x="28" y="188" width="${Math.max(6,wOut)}" height="16" rx="8" fill="${blue}"/>
<rect x="${28+wOut}" y="188" width="${Math.max(0,304-wOut)}" height="16" rx="8" fill="${rose}"/>
`:`<text x="28" y="186" font-size="13" fill="${theme.muted}">当前文件按发送者汇总（未区分收发方向）</text>`}
<text x="28" y="252" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="17" fill="${theme.ink}">文字之外，也有许多陪伴</text>
${arcs}
<text x="180" y="366" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="24" fill="${theme.ink}">${esc(fmt(personal))}</text>
<text x="180" y="384" text-anchor="middle" font-size="10.5" fill="${theme.muted}">条消息构成</text>
${compItems.map(([lbl,val,col],i)=>{
  const y=462+i*24
  return `<rect x="44" y="${y-9}" width="10" height="10" rx="3" fill="${col}"/>
<text x="62" y="${y}" font-size="12.5" fill="${theme.ink}">${esc(lbl)}</text>
<text x="316" y="${y}" text-anchor="end" font-size="12.5" fill="${theme.muted}">${esc(fmt(val))} · ${esc(share(val,personal))}</text>`
}).join('')}
`
  slides.push({name:'02 份额与构成',svg:slideShell(1,8,'COMPANIONSHIP','把生活递到对方面前',period,s2,theme)})

  // 03 24h Polar Rose
  const hours=rhythmData?.hours||Array.from({length:24},()=>[0,0,0])
  const hTotals=hours.map(sum)
  const hMax=Math.max(1,...hTotals)
  const peakH=hTotals.indexOf(Math.max(...hTotals))
  const nightTot=hours.slice(23).concat(hours.slice(0,5)).reduce((a,r)=>a+sum(r),0)
  const cx3=180,cy3=305,r3in=22,r3out=106
  let roseSvg=''
  for(const f of [0.33,0.66,1]) roseSvg+=`<circle cx="${cx3}" cy="${cy3}" r="${(r3in+(r3out-r3in)*f).toFixed(1)}" fill="none" stroke="${theme.rule}" stroke-dasharray="${f<1?'3 3':''}"/>`
  const step3=Math.PI*2/24
  hours.forEach((row,h)=>{
    const a0=-Math.PI/2+h*step3+0.025, a1=-Math.PI/2+(h+1)*step3-0.025
    const tot=sum(row)
    if(tot>0){
      const rT=r3in+(r3out-r3in)*Math.sqrt(tot/hMax)
      if(rhythmData?.known){
        const rM=r3in+(rT-r3in)*(row[1]/tot)
        if(row[1]>0) roseSvg+=`<path d="${sectorPath(cx3,cy3,r3in,rM,a0,a1)}" fill="${blue}"/>`
        if(row[2]>0) roseSvg+=`<path d="${sectorPath(cx3,cy3,row[1]?Math.min(rT,rM+0.8):r3in,rT,a0,a1)}" fill="${rose}"/>`
      }else{
        roseSvg+=`<path d="${sectorPath(cx3,cy3,r3in,rT,a0,a1)}" fill="${blue}"/>`
      }
    }
  })
  for(let h=0;h<24;h+=3){
    const a=-Math.PI/2+h*step3
    roseSvg+=`<text x="${(cx3+(r3out+14)*Math.cos(a)).toFixed(1)}" y="${(cy3+(r3out+14)*Math.sin(a)+4).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.muted}">${String(h).padStart(2,'0')}</text>`
  }
  const s3=`
${roseSvg}
<text x="${cx3}" y="${cy3+4}" text-anchor="middle" font-size="11" fill="${theme.muted}">24h</text>
<rect x="28" y="454" width="304" height="114" rx="10" fill="${theme.surface}" stroke="${theme.rule}"/>
<text x="46" y="486" font-size="12.5" fill="${theme.muted}">最热闹的时刻</text>
<text x="314" y="486" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="17" fill="${theme.ink}">${esc(hour(peakH))} · ${esc(fmt(hTotals[peakH]))} 条</text>
<line x1="46" y1="504" x2="314" y2="504" stroke="${theme.rule}"/>
<text x="46" y="532" font-size="12.5" fill="${theme.muted}">深夜交流（23:00–04:59）</text>
<text x="314" y="532" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${rose}">${esc(fmt(nightTot))} 条 · ${esc(share(nightTot,personal||1))}</text>
<text x="46" y="556" font-size="11" fill="${theme.muted}">内环为「${esc(me)}」，外环为「${esc(other)}」</text>
`
  slides.push({name:'03 昼夜节律',svg:slideShell(2,8,'WEEKLY & DAILY RHYTHM','一天里的昼夜节律',period,s3,theme)})

  // 04 Day Edge & Habits
  const miniDonut=(cx,cy,label,meV,allV)=>{
    if(!allV) return ''
    const pct=(100*meV/allV).toFixed(0)+'%'
    const a=meV/allV*Math.PI*2
    const ring=meV===0||meV===allV
      ?`<circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${meV?blue:rose}" stroke-width="11"/>`
      :`<path d="${arcPath(cx,cy,36,-Math.PI/2+0.04,-Math.PI/2+a-0.04)}" fill="none" stroke="${blue}" stroke-width="11"/>
        <path d="${arcPath(cx,cy,36,-Math.PI/2+a+0.04,-Math.PI/2+Math.PI*2-0.04)}" fill="none" stroke="${rose}" stroke-width="11"/>`
    return `<text x="${cx}" y="${cy-54}" text-anchor="middle" font-size="12" fill="${theme.ink}">${esc(label)}</text>
${ring}
<text x="${cx}" y="${cy+4}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${blue}">${esc(pct)}</text>
<text x="${cx}" y="${cy+20}" text-anchor="middle" font-size="9.5" fill="${theme.muted}">${esc(me)}先开口</text>`
  }
  const hRows=habitData?.sessions && habitData.lastSender ? [
    ['平均回复速度',dur(habitData.replyAvg?.[0]),dur(habitData.replyAvg?.[1])],
    ['秒回率（≤1m）',(habitData.instantRate?.[0]??'—')+'%',(habitData.instantRate?.[1]??'—')+'%'],
    ['话题终结者',fmt(habitData.lastSender[0])+' 次',fmt(habitData.lastSender[1])+' 次'],
    ['锲而不舍',fmt(habitData.followUps[0])+' 次',fmt(habitData.followUps[1])+' 次']
  ] : [
    ['对话段数',fmt(habitData?.sessions||0)+' 段','—'],
    ['最长一段',fmt(habitData?.longest||0)+' 条','—']
  ]
  const s4=`
${rhythmData?.known&&rhythmData.days?miniDonut(106,230,'每天第一条',rhythmData.first,rhythmData.days)+miniDonut(254,230,'每天最后一条',rhythmData.last,rhythmData.days):`<text x="180" y="216" text-anchor="middle" font-size="13" fill="${theme.muted}">按分段间隔统计对话习惯</text>`}
<rect x="28" y="302" width="304" height="266" rx="12" fill="${theme.surface}" stroke="${theme.rule}"/>
<text x="180" y="330" text-anchor="middle" font-size="11.5" fill="${theme.muted}">左列为「${esc(me)}」 · 右列为「${esc(other)}」</text>
${hRows.map(([k,v1,v2],i)=>{
  const y=366+i*52
  return `${i?'<line x1="46" y1="'+(y-20)+'" x2="314" y2="'+(y-20)+'" stroke="'+theme.rule+'"/>':''}
<text x="46" y="${y}" font-size="13" fill="${theme.ink}">${esc(k)}</text>
<text x="210" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${blue}">${esc(v1)}</text>
<text x="314" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${rose}">${esc(v2)}</text>`
}).join('')}
`
  slides.push({name:'04 聊天小习惯',svg:slideShell(3,8,'CONVERSATION HABITS','聊天里的小习惯',period,s4,theme)})

  // 05 Heart Word Cloud
  const cloudWords=(words?.clouds?.[0]??[]).slice(0,36)
  let cloudSvg=''
  if(cloudWords.length){
    cloudSvg+=`<path d="${heartPath(180,340,7.8)}" fill="${theme.heartFill}" stroke="${theme.heartStroke}"/>`
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    const maxW=Math.max(1,...cloudWords.map(w=>w.counts[0]))
    const placed=[]
    for(const {word,counts} of cloudWords){
      let size=Math.round(10+20*Math.sqrt(counts[0]/maxW))
      let ok=false
      while(!ok && size>=9){
        ctx.font=`600 ${size}px ${WRAPPED_BODY_FONT}`
        const tw=Math.ceil(ctx.measureText(word).width)+6, th=Math.ceil(size*1.25)+2
        for(let step=0;step<1400;step++){
          const a=step*0.38, r=2.6*Math.sqrt(step)
          const x=Math.round(180+1.18*r*Math.cos(a))
          const y=Math.round(356+r*Math.sin(a))
          if(!inHeart(x,y,tw,th,180,378,112,102)) continue
          if(placed.some(p=>2*Math.abs(p.x-x)<tw+p.w&&2*Math.abs(p.y-y)<th+p.h)) continue
          const col=(counts[1]||counts[2])?(counts[1]>=counts[2]?blue:rose):theme.ink
          cloudSvg+=`<text x="${x}" y="${(y+size*0.34).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="600" fill="${col}">${esc(word)}</text>`
          placed.push({x,y,w:tw,h:th})
          ok=true
          break
        }
        size-=2
      }
    }
    cloudSvg+=`<text x="180" y="546" text-anchor="middle" font-size="11.5" fill="${theme.muted}">共收录 ${esc(fmt(cloudWords.length))} 个高频词 · 按更常说起的一方着色</text>`
  }else{
    cloudSvg=`<text x="180" y="340" text-anchor="middle" font-size="14" fill="${theme.muted}">当前选区暂无足够文本生成词云</text>`
  }
  slides.push({name:'05 心形词云',svg:slideShell(4,8,'WORDS WE SHARE','把生活的小词，拼成一颗心',period,cloudSvg,theme)})

  // 06 Topics & Top Emojis
  const allTopics=[...(topics?.topics??[])].sort((a,b)=>b.total-a.total)
  const activeTopics=allTopics.filter(t=>t.total>0)
  const tList=(activeTopics.length?activeTopics:allTopics).slice(0,5)
  const tMax=Math.max(1,...tList.map(t=>t.total))
  const emList=(words?.topEmojis??[]).slice(0,6)
  const s6=`
<text x="28" y="172" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="15.5" fill="${theme.ink}">常聊话题排行</text>
${tList.map((t,i)=>{
  const y=194+i*36
  const wM=t.me/tMax*180, wP=t.partner/tMax*180, wU=t.unknown/tMax*180
  return `<text x="28" y="${y+13}" font-size="12" fill="${theme.ink}">${esc(t.name)}</text>
<rect x="108" y="${y+2}" width="180" height="12" rx="6" fill="${theme.track}"/>
${wM>0?`<rect x="108" y="${y+2}" width="${wM.toFixed(1)}" height="12" rx="4" fill="${blue}"/>`:''}
${wP>0?`<rect x="${(108+wM).toFixed(1)}" y="${y+2}" width="${wP.toFixed(1)}" height="12" rx="4" fill="${rose}"/>`:''}
${wU>0?`<rect x="${(108+wM+wP).toFixed(1)}" y="${y+2}" width="${wU.toFixed(1)}" height="12" rx="4" fill="#8a9592"/>`:''}
<text x="332" y="${y+13}" text-anchor="end" font-size="11.5" fill="${theme.muted}">${esc(fmt(t.total))}</text>`
}).join('')}
<line x1="28" y1="392" x2="332" y2="392" stroke="${theme.rule}"/>
<text x="28" y="422" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="15.5" fill="${theme.ink}">高频使用的 Emoji</text>
${emList.length?emList.map((e,i)=>{
  const col=i%2, row=Math.floor(i/2)
  const x=28+col*156, y=444+row*48
  return `<rect x="${x}" y="${y}" width="146" height="38" rx="8" fill="${theme.surface}" stroke="${theme.rule}"/>
<text x="${x+14}" y="${y+26}" font-size="20">${esc(e.emoji)}</text>
<text x="${x+134}" y="${y+23}" text-anchor="end" font-size="12" fill="${theme.muted}">${esc(fmt(e.counts[0]))} 次</text>`
}).join(''):`<text x="28" y="460" font-size="12.5" fill="${theme.muted}">当前选区文本中暂无统计到 Emoji 符号</text>`}
`
  slides.push({name:'06 话题与表情',svg:slideShell(5,8,'TOPICS & EMOJIS','我们常聊什么，又用什么表情',period,s6,theme)})

  // 07 Relationship Awards
  const awards=buildAwards({rhythmData,habitData,overview,labels:{me,other}}).slice(0,4)
  const palMap={blue,rose,ink:theme.accent}
  const s7=awards.length?awards.map((aw,i)=>{
    const y=170+i*98, c=palMap[aw.color]
    return `<rect x="28" y="${y}" width="304" height="82" rx="10" fill="${theme.surface}" stroke="${theme.rule}"/>
<circle cx="62" cy="${y+41}" r="18" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.55"/>
<circle cx="62" cy="${y+41}" r="6" fill="${c}" opacity="0.8"/>
<text x="94" y="${y+24}" font-size="10.5" fill="${theme.muted}">${esc(aw.kicker)}</text>
<text x="94" y="${y+46}" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="16.5" fill="${theme.ink}">${esc(aw.title)}</text>
<text x="94" y="${y+66}" font-size="11.5" fill="${theme.muted}">${esc(aw.metric)}</text>`
  }).join(''):`<text x="180" y="340" text-anchor="middle" font-size="14" fill="${theme.muted}">需要双向收发记录以生成互动印记</text>`
  slides.push({name:'07 互动印记',svg:slideShell(6,8,'ARCHIVAL AWARDS','属于我们的互动印记',period,s7,theme)})

  // 08 Milestones & Ending
  const msList=[
    ['选区首条对话',milestones?.firstDate||from],
    ['累计满 1,000 条',milestones?.msg1000Date||'尚未到达'],
    ['累计满 10,000 条',milestones?.msg10000Date||'尚未到达'],
    ['单日最高峰值',fmt(peak)+' 条'],
    ['选区最近对话',milestones?.lastDate||until]
  ]
  const s8=`
<rect x="28" y="170" width="304" height="258" rx="12" fill="${theme.surface}" stroke="${theme.rule}"/>
${msList.map(([k,v],i)=>{
  const y=210+i*48
  return `${i?'<line x1="46" y1="'+(y-18)+'" x2="314" y2="'+(y-18)+'" stroke="'+theme.rule+'"/>':''}
<text x="46" y="${y}" font-size="13" fill="${theme.muted}">${esc(k)}</text>
<text x="314" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="15" fill="${theme.ink}">${esc(v)}</text>`
}).join('')}
<text x="180" y="486" text-anchor="middle" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="19" fill="${theme.ink}">愿往后相伴的日子，</text>
<text x="180" y="518" text-anchor="middle" font-family="${esc(WRAPPED_DISP_FONT)}" font-size="19" fill="${theme.accent}">每一句都有回响。</text>
<text x="180" y="556" text-anchor="middle" font-size="11" fill="${theme.muted}">全本地生成 · 数据从未离开当前设备</text>
`
  slides.push({name:'08 纪念里程碑',svg:slideShell(7,8,'MILESTONES','重要时刻与尾声',period,s8,theme)})

  return slides
}

let slides=[], currentIdx=0, currentTheme='warm', cachedWrappedData=null, requestFn=null, autoplayTimer=null, leaveTimer=null

function getZoomLayer(){
  const stage=$('#wrappedStage')
  if(!stage) return null
  let layer=stage.querySelector('.wrappedZoomLayer')
  if(!layer){
    layer=document.createElement('div')
    layer.className='wrappedZoomLayer'
    stage.append(layer)
  }
  return layer
}

function stopAutoplay(){
  if(autoplayTimer){clearInterval(autoplayTimer);autoplayTimer=null}
  const btn=$('#wrappedAutoplay')
  if(btn){btn.setAttribute('aria-pressed','false');btn.textContent='自动放映'}
}

function startAutoplay(){
  if(!slides.length) return
  stopAutoplay()
  if(currentIdx>=slides.length-1) goTo(0,'prev')
  const btn=$('#wrappedAutoplay')
  if(btn){btn.setAttribute('aria-pressed','true');btn.textContent='暂停放映'}
  autoplayTimer=setInterval(()=>{
    if(currentIdx<slides.length-1) goTo(currentIdx+1)
    else {
      stopAutoplay()
      if($('#wrappedStatus')) $('#wrappedStatus').textContent='已放映至最后一页。'
    }
  },4200)
}

function setZoom(next){
  const studio=$('#wrappedStudio')
  if(!studio) return
  const active=typeof next==='boolean'?next:!studio.classList.contains('wrappedZoomed')
  studio.classList.toggle('wrappedZoomed',active)
  const btn=$('#wrappedZoom')
  if(btn){btn.setAttribute('aria-pressed',String(active));btn.textContent=active?'还原比例':'放大视图'}
}

async function setPresenting(next){
  const studio=$('#wrappedStudio')
  if(!studio) return
  const active=typeof next==='boolean'?next:!studio.classList.contains('wrappedPresenting')
  studio.classList.toggle('wrappedPresenting',active)
  const btn=$('#wrappedFullscreen')
  if(btn){btn.setAttribute('aria-pressed',String(active));btn.textContent=active?'退出全屏':'全屏演示'}
  try{
    if(active && !document.fullscreenElement && studio.requestFullscreen) await studio.requestFullscreen()
    else if(!active && document.fullscreenElement===studio && document.exitFullscreen) await document.exitFullscreen()
  }catch{}
}

function renderStage(direction='open'){
  const layer=getZoomLayer()
  const tabs=$('#wrappedTabs')
  if(!layer || !tabs || !slides.length) return

  if(leaveTimer){clearTimeout(leaveTimer);leaveTimer=null}
  for(const stale of layer.querySelectorAll('.wrappedCardFrame.is-leaving')) stale.remove()

  const prevCard=layer.querySelector('.wrappedCardFrame')
  if(prevCard && direction!=='open'){
    prevCard.classList.remove('is-entering')
    prevCard.classList.add('is-leaving')
    prevCard.dataset.dir=direction
    prevCard.addEventListener('animationend',()=>prevCard.remove(),{once:true})
    leaveTimer=setTimeout(()=>prevCard.remove(),380)
  }else if(prevCard){
    prevCard.remove()
  }

  const nextCard=document.createElement('div')
  nextCard.className='wrappedCardFrame is-entering'
  nextCard.dataset.dir=direction
  nextCard.innerHTML=slides[currentIdx].svg
  nextCard.addEventListener('animationend',()=>nextCard.classList.remove('is-entering'),{once:true})
  layer.append(nextCard)

  const prog=$('#wrappedProgress span')
  if(prog) prog.style.transform=`scaleX(${((currentIdx+1)/slides.length).toFixed(4)})`

  ;[...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===currentIdx)))
  $('#wrappedPrev').disabled=currentIdx===0
  $('#wrappedNext').disabled=currentIdx===slides.length-1
  $('#wrappedCounter').textContent=(currentIdx+1)+' / '+slides.length+' · '+slides[currentIdx].name
}

function rebuildSlides(direction='open'){
  const snap=getVisualSnapshot()
  if(!snap.overview?.total || !cachedWrappedData) return
  const headline=$('#wrappedHeadline')?.value||''
  slides=buildSlides({
    overview:snap.overview,
    edge:snap.edge,
    wrappedData:cachedWrappedData,
    themeKey:currentTheme,
    headline,
    labels:getSideLabels()
  })
  const tabs=$('#wrappedTabs')
  if(tabs && tabs.childElementCount!==slides.length){
    tabs.replaceChildren()
    slides.forEach((s,i)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=s.name
      b.onclick=()=>{stopAutoplay();goTo(i)}
      tabs.append(b)
    })
  }
  renderStage(direction)
}

function goTo(targetIdx,forceDir){
  if(!slides.length) return
  const t=computeSlideTransition(currentIdx,targetIdx,slides.length)
  if(t.index===currentIdx && forceDir!=='open') return
  currentIdx=t.index
  renderStage(forceDir||t.direction)
}

async function svgToImage(svgText){
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgText)
  await img.decode()
  return img
}

let storySession=0
let preparing=false
let pendingExport=null

function exportWhenReady(button,run){
  button.onclick=()=>{
    if(preparing){
      pendingExport=run
      $('#wrappedStatus').textContent='正在生成故事卡，完成后将自动导出「'+button.textContent+'」。'
      return
    }
    if(slides.length) run()
    else $('#wrappedStatus').textContent='故事卡暂不可用，请返回分析后重新打开。'
  }
}

export function closeWrapped(){
  storySession++
  preparing=false
  pendingExport=null
  stopAutoplay()
  setZoom(false)
  setPresenting(false)
  if($('#wrappedStudio')) $('#wrappedStudio').hidden=true
  if($('main')) $('main').hidden=false
}

export function setupWrapped(requestWrapped){
  requestFn=requestWrapped
  $('#wrappedBack').onclick=()=>{closeWrapped();$('#openWrapped')?.focus()}
  $('#wrappedPrev').onclick=()=>{stopAutoplay();goTo(currentIdx-1)}
  $('#wrappedNext').onclick=()=>{stopAutoplay();goTo(currentIdx+1)}
  if($('#wrappedZoom')) $('#wrappedZoom').onclick=()=>setZoom()
  if($('#wrappedAutoplay')) $('#wrappedAutoplay').onclick=()=>{if(autoplayTimer) stopAutoplay();else startAutoplay()}
  if($('#wrappedFullscreen')) $('#wrappedFullscreen').onclick=()=>setPresenting()
  for(const btn of document.querySelectorAll('[data-wrapped-theme]')){
    btn.addEventListener('click',()=>{
      currentTheme=btn.dataset.wrappedTheme
      for(const b of document.querySelectorAll('[data-wrapped-theme]')){
        b.setAttribute('aria-pressed',String(b===btn))
      }
      $('#wrappedStudio')?.setAttribute('data-wrapped-theme',currentTheme)
      rebuildSlides('open')
    })
  }
  $('#wrappedHeadline')?.addEventListener('input',()=>rebuildSlides('open'))
  exportWhenReady($('#wrappedSlideSVG'),()=>{
    download(new Blob([slides[currentIdx].svg],{type:'image/svg+xml'}),'LovePaper-故事页-'+String(currentIdx+1).padStart(2,'0')+'.svg')
  })
  exportWhenReady($('#wrappedSlidePNG'),async()=>{
    stopAutoplay()
    $('#wrappedStatus').textContent='正在渲染 1080×1920 高清图…'
    try{
      const img=await svgToImage(slides[currentIdx].svg)
      const c=document.createElement('canvas')
      c.width=1080;c.height=1920
      c.getContext('2d').drawImage(img,0,0,1080,1920)
      const blob=await new Promise(done=>c.toBlob(done,'image/png'))
      if(blob) download(blob,'LovePaper-故事页-'+String(currentIdx+1).padStart(2,'0')+'.png')
      $('#wrappedStatus').textContent=''
    }catch{$('#wrappedStatus').textContent='导出 PNG 失败，请尝试 SVG'}
  })
  exportWhenReady($('#wrappedLongPNG'),async()=>{
    stopAutoplay()
    const btn=$('#wrappedLongPNG')
    btn.disabled=true
    try{
      const {theme}=resolveWrappedTheme(currentTheme,colorsForGraph())
      const imgs=[]
      for(let i=0;i<slides.length;i++){
        $('#wrappedStatus').textContent=`正在准备故事页 ${i+1} / ${slides.length}…`
        imgs.push(await svgToImage(slides[i].svg))
      }
      let exported=null
      for(const cardW of longPosterWidths(1020)){
        const cardH=Math.round(cardW*640/360)
        const pad=Math.round(cardW*30/1020), gap=Math.round(cardW*24/1020)
        const W=cardW+pad*2
        const H=pad*2+imgs.length*cardH+(imgs.length-1)*gap
        try{
          const c=document.createElement('canvas')
          c.width=W;c.height=H
          const ctx=c.getContext('2d')
          if(!ctx) continue
          ctx.fillStyle=theme.longBg
          ctx.fillRect(0,0,W,H)
          for(let i=0;i<imgs.length;i++){
            ctx.drawImage(imgs[i],pad,pad+i*(cardH+gap),cardW,cardH)
          }
          const blob=await new Promise(done=>c.toBlob(done,'image/png'))
          if(blob){exported={blob,W,H,cardW};break}
        }catch{}
      }
      if(!exported) throw Error('PNG')
      download(exported.blob,'LovePaper-故事长图海报.png')
      const note=exported.cardW<1020?'（已自动适配清晰度以确保兼容）':''
      $('#wrappedStatus').textContent=`长图海报已生成并请求下载（${exported.W}×${exported.H} px）${note}。`
    }catch{
      $('#wrappedStatus').textContent='长图拼接失败（像素可能超出浏览器限制），可逐页导出 1080×1920 图片。'
    }finally{
      btn.disabled=false
    }
  })
  exportWhenReady($('#wrappedDualShare'),async()=>{
    const snap=getVisualSnapshot()
    if(!snap.overview?.total) return
    stopAutoplay()
    const btn=$('#wrappedDualShare')
    btn.disabled=true
    try{
      const ov=snap.overview
      const hours=(snap.edge?.rhythmData?.hours||[]).map(sum)
      const shareData={
        total:ov.total,
        personal:ov.personal,
        outgoing:ov.outgoing,
        incoming:Math.max(0,(ov.personal||0)-(ov.outgoing||0)),
        unknown:ov.unknown,
        activeDays:ov.activeDays,
        streak:ov.streak,
        peak:ov.peak,
        voiceCount:ov.voiceCount,
        callCount:ov.callCount,
        hours:hours.length===24?hours:Array(24).fill(0),
        period:`${ov.from||''} — ${ov.until||''}`,
        headline:($('#wrappedHeadline')?.value||'').trim()||'这一段认真留下的对话记录',
        dedication:'把普通的日子，认真收藏。',
        topWords:(cachedWrappedData?.words?.clouds?.[0]??[]).slice(0,5),
        topEmojis:(cachedWrappedData?.words?.topEmojis??[]).slice(0,4)
      }
      const colors=colorsForGraph()
      const labels=getSideLabels()
      const renderCard=async(mode,outW,outH,name)=>{
        const svg=buildShareCardSVG({...shareData,badge:`STORY SHARE · ${mode==='mobile'?'9:16':'16:9'}`},{
          mode,theme:currentTheme,colors,labels,fontStyle:'editorial',glow:true
        })
        const img=await svgToImage(svg)
        const c=document.createElement('canvas')
        c.width=outW;c.height=outH
        c.getContext('2d').drawImage(img,0,0,outW,outH)
        const blob=await new Promise(done=>c.toBlob(done,'image/png'))
        if(!blob) throw Error('PNG')
        download(blob,name)
      }
      $('#wrappedStatus').textContent='正在生成桌面端 1920×1080 与手机端 1080×1920 双端分享图…'
      await renderCard('mobile',1080,1920,'LovePaper-故事手机分享图-1080x1920.png')
      await new Promise(r=>setTimeout(r,140))
      await renderCard('desktop',1920,1080,'LovePaper-故事桌面分享图-1920x1080.png')
      $('#wrappedStatus').textContent='已生成并导出双端适配分享图：手机端 1080×1920 与桌面端 1920×1080 PNG。'
    }catch{
      $('#wrappedStatus').textContent='双端分享图生成失败，请稍后重试。'
    }finally{
      btn.disabled=false
    }
  })

  let dragStart=null
  const stage=$('#wrappedStage')
  if(stage){
    stage.addEventListener('pointerdown',e=>{dragStart={x:e.clientX,y:e.clientY}})
    stage.addEventListener('pointercancel',()=>{dragStart=null})
    stage.addEventListener('pointerup',e=>{
      if(!dragStart) return
      const dx=e.clientX-dragStart.x, dy=e.clientY-dragStart.y
      dragStart=null
      if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.2){
        stopAutoplay()
        goTo(currentIdx+(dx<0?1:-1))
      }
    })
    stage.addEventListener('dblclick',()=>setZoom())
  }

  document.addEventListener('fullscreenchange',()=>{
    const studio=$('#wrappedStudio')
    if(!studio || studio.hidden) return
    const fsActive=document.fullscreenElement===studio
    if(!fsActive && studio.classList.contains('wrappedPresenting')){
      studio.classList.remove('wrappedPresenting')
      const btn=$('#wrappedFullscreen')
      if(btn){btn.setAttribute('aria-pressed','false');btn.textContent='全屏演示'}
    }
  })

  for(const ev of ['colors-change','labels-change']){
    document.addEventListener(ev,()=>{
      const studio=$('#wrappedStudio')
      if(studio && !studio.hidden && cachedWrappedData) rebuildSlides('open')
    })
  }

  document.addEventListener('keydown',e=>{
    const studio=$('#wrappedStudio')
    if(!studio || studio.hidden) return
    if(e.target && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) return
    if(e.key==='ArrowLeft'){stopAutoplay();goTo(currentIdx-1)}
    else if(e.key==='ArrowRight'){stopAutoplay();goTo(currentIdx+1)}
    else if(e.key==='Home'){stopAutoplay();goTo(0)}
    else if(e.key==='End'){stopAutoplay();goTo(slides.length-1)}
    else if((e.key==='z'||e.key==='Z') && !e.metaKey && !e.ctrlKey){setZoom()}
    else if((e.key==='f'||e.key==='F') && !e.metaKey && !e.ctrlKey){setPresenting()}
    else if((e.key==='p'||e.key==='P') && !e.metaKey && !e.ctrlKey){if(autoplayTimer) stopAutoplay();else startAutoplay()}
    else if(e.key==='Escape'){
      if(studio.classList.contains('wrappedPresenting')) setPresenting(false)
      else closeWrapped()
    }
  })
}

export function openWrapped(){
  const snap=getVisualSnapshot()
  if(!snap.overview?.total) return
  stopAutoplay()
  setZoom(false)
  setPresenting(false)
  $('main').hidden=true
  $('#wrappedStudio').hidden=false
  $('#wrappedStudio').setAttribute('data-wrapped-theme',currentTheme)
  window.scrollTo(0,0)
  $('#wrappedStatus').textContent='正在汇总选区故事卡片…'
  getZoomLayer()?.replaceChildren()
  const session=++storySession
  preparing=true
  pendingExport=null
  slides=[]
  cachedWrappedData=null
  $('#wrappedTabs').replaceChildren()
  $('#wrappedCounter').textContent=''
  const fail=()=>{
    if(session!==storySession) return
    preparing=false
    pendingExport=null
    $('#wrappedStatus').textContent='故事卡生成失败，请返回分析后重新打开。'
  }
  try{
    requestFn(wrappedData=>{
      if(session!==storySession) return
      try{
        cachedWrappedData=wrappedData
        currentIdx=0
        rebuildSlides('open')
        if(!slides.length) return fail()
      }catch{
        fail()
        return
      }
      preparing=false
      $('#wrappedStatus').textContent='共 '+slides.length+' 张故事卡，可切换主题、修改标题或导出。'
      const run=pendingExport
      pendingExport=null
      run?.()
    },fail)
  }catch{
    fail()
  }
}
