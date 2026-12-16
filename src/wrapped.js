import {colorsForGraph,share} from './graphs.js'
import {sum,hour} from './rhythm.js'
import {download} from './draft.js'
import {getVisualSnapshot,buildAwards} from './overview-view.js'
import {computeSlideTransition} from './wrapped-core.js'

export {computeSlideTransition}

const $=s=>document.querySelector(s)
const ns='http://www.w3.org/2000/svg'
const fmt=n=>Number(n||0).toLocaleString('en-US')
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const svgEl=(tag,attrs={},text='')=>{
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v))
  if(text!=='') el.textContent=text
  return el
}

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

function slideShell(idx,totalSlides,kicker,title,period,content){
  const idxStr=String(idx+1).padStart(2,'0')+' / '+String(totalSlides).padStart(2,'0')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640" font-family="Microsoft YaHei,system-ui,sans-serif">
<defs><radialGradient id="blush${idx}" cx="100%" cy="0%" r="52%"><stop offset="0%" stop-color="#ebccd4" stop-opacity="0.45"/><stop offset="100%" stop-color="#ebccd4" stop-opacity="0"/></radialGradient></defs>
<rect width="360" height="640" fill="#faf8f2" rx="14"/>
<rect width="360" height="640" fill="url(#blush${idx})" rx="14"/>
<text x="28" y="34" font-family="Georgia,serif" font-style="italic" font-weight="700" font-size="15" fill="#233c38">Love<tspan fill="#964d42">Paper</tspan></text>
<text x="332" y="34" text-anchor="end" font-size="11" letter-spacing="1.5" fill="#6b7470">${esc(idxStr)}</text>
<line x1="28" y1="48" x2="332" y2="48" stroke="#ded8cc"/>
<text x="28" y="76" font-size="10" letter-spacing="1.6" fill="#964d42">${esc(kicker)}</text>
<text x="28" y="108" font-family="Georgia,SimSun,serif" font-size="24" fill="#233c38">${esc(title)}</text>
<text x="28" y="128" font-size="11" fill="#6b7470">${esc(period)}</text>
<line x1="28" y1="142" x2="332" y2="142" stroke="#e4ded3"/>
${content}
<line x1="28" y1="594" x2="332" y2="594" stroke="#ded8cc"/>
<text x="28" y="616" font-family="Georgia,SimSun,serif" font-size="10.5" fill="#6b7470">把普通的日子，认真收藏。</text>
<text x="332" y="616" text-anchor="end" font-family="Georgia,serif" font-style="italic" font-size="10.5" fill="#964d42">Every Message Tells a Story.</text>
</svg>`
}

function buildSlides({overview,edge,wrappedData}){
  const [blue,rose]=colorsForGraph()
  const {total=0,personal=0,outgoing=0,unknown=0,activeDays=0,streak=0,peak=0,voiceCount=0,callCount=0,kinds=new Map(),from='',until=''}=overview||{}
  const {rhythmData,habitData}=edge||{}
  const period=`${from} — ${until}`
  const {words,topics,milestones}=wrappedData||{}
  const slides=[]

  // 01 Cover
  const kpiCells=[
    ['活跃天数',fmt(activeDays)+' 天'],
    ['最长连续',fmt(streak)+' 天'],
    ['单日最高',fmt(peak)+' 条'],
    ['语音与通话',fmt(voiceCount+callCount)+' 次']
  ]
  const s1=`
<text x="28" y="210" font-size="13" fill="#5c6c67">在这段时光里，我们一共留下了</text>
<text x="28" y="276" font-family="Georgia,serif" font-weight="700" font-size="56" fill="#233c38">${esc(fmt(total))}</text>
<text x="28" y="302" font-size="14" fill="#964d42">条消息记录 · 非系统消息 ${esc(fmt(personal))} 条</text>
<rect x="28" y="344" width="304" height="196" rx="12" fill="#fffdf9" stroke="#e3ddd1"/>
<line x1="180" y1="360" x2="180" y2="524" stroke="#ebe6dc"/>
<line x1="44" y1="442" x2="316" y2="442" stroke="#ebe6dc"/>
${kpiCells.map(([lbl,val],i)=>{
  const cx=i%2===0?104:256, cy=i<2?394:490
  return `<text x="${cx}" y="${cy-12}" text-anchor="middle" font-size="11.5" fill="#6b7470">${esc(lbl)}</text>
<text x="${cx}" y="${cy+18}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="22" fill="#233c38">${esc(val)}</text>`
}).join('')}
`
  slides.push({name:'01 封面概览',svg:slideShell(0,8,'CONVERSATION ARCHIVE','对话记忆概览',period,s1)})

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
<text x="28" y="176" font-size="12" fill="${blue}">我发出 · ${esc(fmt(outgoing))} 条 (${ratioOut}%)</text>
<text x="332" y="176" text-anchor="end" font-size="12" fill="${rose}">收到 · ${esc(fmt(incoming))} 条 (${ratioIn}%)</text>
<rect x="28" y="188" width="304" height="16" rx="8" fill="#efede6"/>
<rect x="28" y="188" width="${Math.max(6,wOut)}" height="16" rx="8" fill="${blue}"/>
<rect x="${28+wOut}" y="188" width="${Math.max(0,304-wOut)}" height="16" rx="8" fill="${rose}"/>
`:`<text x="28" y="186" font-size="13" fill="#5c6c67">当前文件按发送者汇总（未区分散发方向）</text>`}
<text x="28" y="252" font-family="Georgia,SimSun,serif" font-size="17" fill="#233c38">文字之外，也有许多陪伴</text>
${arcs}
<text x="180" y="366" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="24" fill="#233c38">${esc(fmt(personal))}</text>
<text x="180" y="384" text-anchor="middle" font-size="10.5" fill="#6b7470">条消息构成</text>
${compItems.map(([lbl,val,col],i)=>{
  const y=462+i*24
  return `<rect x="44" y="${y-9}" width="10" height="10" rx="3" fill="${col}"/>
<text x="62" y="${y}" font-size="12.5" fill="#2d3c39">${esc(lbl)}</text>
<text x="316" y="${y}" text-anchor="end" font-size="12.5" fill="#5c6c67">${esc(fmt(val))} · ${esc(share(val,personal))}</text>`
}).join('')}
`
  slides.push({name:'02 份额与构成',svg:slideShell(1,8,'COMPANIONSHIP','把生活递到对方面前',period,s2)})

  // 03 24h Polar Rose
  const hours=rhythmData?.hours||Array.from({length:24},()=>[0,0,0])
  const hTotals=hours.map(sum)
  const hMax=Math.max(1,...hTotals)
  const peakH=hTotals.indexOf(Math.max(...hTotals))
  const nightTot=hours.slice(23).concat(hours.slice(0,5)).reduce((a,r)=>a+sum(r),0)
  const cx3=180,cy3=305,r3in=22,r3out=106
  let roseSvg=''
  for(const f of [0.33,0.66,1]) roseSvg+=`<circle cx="${cx3}" cy="${cy3}" r="${(r3in+(r3out-r3in)*f).toFixed(1)}" fill="none" stroke="#e2ddd2" stroke-dasharray="${f<1?'3 3':''}"/>`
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
    roseSvg+=`<text x="${(cx3+(r3out+14)*Math.cos(a)).toFixed(1)}" y="${(cy3+(r3out+14)*Math.sin(a)+4).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="#5c6c67">${String(h).padStart(2,'0')}</text>`
  }
  const s3=`
${roseSvg}
<text x="${cx3}" y="${cy3+4}" text-anchor="middle" font-size="11" fill="#5c6c67">24h</text>
<rect x="28" y="454" width="304" height="114" rx="10" fill="#fffdf9" stroke="#e3ddd1"/>
<text x="46" y="486" font-size="12.5" fill="#5c6c67">最热闹的时刻</text>
<text x="314" y="486" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="17" fill="#233c38">${esc(hour(peakH))} · ${esc(fmt(hTotals[peakH]))} 条</text>
<line x1="46" y1="504" x2="314" y2="504" stroke="#ebe6dc"/>
<text x="46" y="532" font-size="12.5" fill="#5c6c67">深夜交流（23:00–04:59）</text>
<text x="314" y="532" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${rose}">${esc(fmt(nightTot))} 条 · ${esc(share(nightTot,personal||1))}</text>
<text x="46" y="556" font-size="11" fill="#7a827e">内环蓝色为「我」，外环粉色为「收到」</text>
`
  slides.push({name:'03 昼夜节律',svg:slideShell(2,8,'WEEKLY & DAILY RHYTHM','一天里的昼夜节律',period,s3)})

  // 04 Day Edge & Habits
  const miniDonut=(cx,cy,label,meV,allV)=>{
    if(!allV) return ''
    const pct=(100*meV/allV).toFixed(0)+'%'
    const a=meV/allV*Math.PI*2
    const ring=meV===0||meV===allV
      ?`<circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${meV?blue:rose}" stroke-width="11"/>`
      :`<path d="${arcPath(cx,cy,36,-Math.PI/2+0.04,-Math.PI/2+a-0.04)}" fill="none" stroke="${blue}" stroke-width="11"/>
        <path d="${arcPath(cx,cy,36,-Math.PI/2+a+0.04,-Math.PI/2+Math.PI*2-0.04)}" fill="none" stroke="${rose}" stroke-width="11"/>`
    return `<text x="${cx}" y="${cy-54}" text-anchor="middle" font-size="12" fill="#334441">${esc(label)}</text>
${ring}
<text x="${cx}" y="${cy+4}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${blue}">${esc(pct)}</text>
<text x="${cx}" y="${cy+20}" text-anchor="middle" font-size="9.5" fill="#6b7470">我先开口</text>`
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
${rhythmData?.known&&rhythmData.days?miniDonut(106,230,'每天第一条',rhythmData.first,rhythmData.days)+miniDonut(254,230,'每天最后一条',rhythmData.last,rhythmData.days):`<text x="180" y="216" text-anchor="middle" font-size="13" fill="#5c6c67">按分段间隔统计对话习惯</text>`}
<rect x="28" y="302" width="304" height="266" rx="12" fill="#fffdf9" stroke="#e3ddd1"/>
<text x="180" y="330" text-anchor="middle" font-size="11.5" fill="#6b7470">蓝色为「我」 · 粉色为「收到」</text>
${hRows.map(([k,v1,v2],i)=>{
  const y=366+i*52
  return `${i?'<line x1="46" y1="'+(y-20)+'" x2="314" y2="'+(y-20)+'" stroke="#ebe6dc"/>':''}
<text x="46" y="${y}" font-size="13" fill="#233c38">${esc(k)}</text>
<text x="210" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${blue}">${esc(v1)}</text>
<text x="314" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${rose}">${esc(v2)}</text>`
}).join('')}
`
  slides.push({name:'04 聊天小习惯',svg:slideShell(3,8,'CONVERSATION HABITS','聊天里的小习惯',period,s4)})

  // 05 Heart Word Cloud
  const cloudWords=(words?.clouds?.[0]??[]).slice(0,36)
  let cloudSvg=''
  if(cloudWords.length){
    cloudSvg+=`<path d="${heartPath(180,340,7.8)}" fill="#fdf1f3" stroke="#efd7dc"/>`
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d')
    const maxW=Math.max(1,...cloudWords.map(w=>w.counts[0]))
    const placed=[]
    for(const {word,counts} of cloudWords){
      let size=Math.round(10+20*Math.sqrt(counts[0]/maxW))
      let ok=false
      while(!ok && size>=9){
        ctx.font='600 '+size+'px "Microsoft YaHei",sans-serif'
        const tw=Math.ceil(ctx.measureText(word).width)+6, th=Math.ceil(size*1.25)+2
        for(let step=0;step<1400;step++){
          const a=step*0.38, r=2.6*Math.sqrt(step)
          const x=Math.round(180+1.18*r*Math.cos(a))
          const y=Math.round(356+r*Math.sin(a))
          if(!inHeart(x,y,tw,th,180,378,112,102)) continue
          if(placed.some(p=>2*Math.abs(p.x-x)<tw+p.w&&2*Math.abs(p.y-y)<th+p.h)) continue
          const col=(counts[1]||counts[2])?(counts[1]>=counts[2]?blue:rose):'#233c38'
          cloudSvg+=`<text x="${x}" y="${(y+size*0.34).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="600" fill="${col}">${esc(word)}</text>`
          placed.push({x,y,w:tw,h:th})
          ok=true
          break
        }
        size-=2
      }
    }
    cloudSvg+=`<text x="180" y="546" text-anchor="middle" font-size="11.5" fill="#6b7470">共收录 ${esc(fmt(cloudWords.length))} 个高频词 · 按更常说起的一方着色</text>`
  }else{
    cloudSvg=`<text x="180" y="340" text-anchor="middle" font-size="14" fill="#6b7470">当前选区暂无足够文本生成词云</text>`
  }
  slides.push({name:'05 心形词云',svg:slideShell(4,8,'WORDS WE SHARE','把生活的小词，拼成一颗心',period,cloudSvg)})

  // 06 Topics & Top Emojis
  const tList=(topics?.topics??[]).slice(0,5)
  const tMax=Math.max(1,...tList.map(t=>t.total))
  const emList=(words?.topEmojis??[]).slice(0,6)
  const s6=`
<text x="28" y="172" font-family="Georgia,SimSun,serif" font-size="15.5" fill="#233c38">常聊话题排行</text>
${tList.map((t,i)=>{
  const y=194+i*36
  const wM=t.me/tMax*180, wP=t.partner/tMax*180, wU=t.unknown/tMax*180
  return `<text x="28" y="${y+13}" font-size="12" fill="#2d3c39">${esc(t.name)}</text>
<rect x="108" y="${y+2}" width="180" height="12" rx="6" fill="#efede6"/>
${wM>0?`<rect x="108" y="${y+2}" width="${wM.toFixed(1)}" height="12" rx="4" fill="${blue}"/>`:''}
${wP>0?`<rect x="${(108+wM).toFixed(1)}" y="${y+2}" width="${wP.toFixed(1)}" height="12" rx="4" fill="${rose}"/>`:''}
${wU>0?`<rect x="${(108+wM+wP).toFixed(1)}" y="${y+2}" width="${wU.toFixed(1)}" height="12" rx="4" fill="#8a9592"/>`:''}
<text x="332" y="${y+13}" text-anchor="end" font-size="11.5" fill="#5c6c67">${esc(fmt(t.total))}</text>`
}).join('')}
<line x1="28" y1="392" x2="332" y2="392" stroke="#e4ded3"/>
<text x="28" y="422" font-family="Georgia,SimSun,serif" font-size="15.5" fill="#233c38">高频使用的 Emoji</text>
${emList.length?emList.map((e,i)=>{
  const col=i%2, row=Math.floor(i/2)
  const x=28+col*156, y=444+row*48
  return `<rect x="${x}" y="${y}" width="146" height="38" rx="8" fill="#fffdf9" stroke="#e3ddd1"/>
<text x="${x+14}" y="${y+26}" font-size="20">${esc(e.emoji)}</text>
<text x="${x+134}" y="${y+23}" text-anchor="end" font-size="12" fill="#4d5b57">${esc(fmt(e.counts[0]))} 次</text>`
}).join(''):`<text x="28" y="460" font-size="12.5" fill="#6b7470">当前选区文本中暂无统计到 Emoji 符号</text>`}
`
  slides.push({name:'06 话题与表情',svg:slideShell(5,8,'TOPICS & EMOJIS','我们常聊什么，又用什么表情',period,s6)})

  // 07 Relationship Awards
  const awards=buildAwards({rhythmData,habitData,overview}).slice(0,4)
  const palMap={blue,rose,ink:'#2d4540'}
  const s7=awards.length?awards.map((aw,i)=>{
    const y=170+i*98, c=palMap[aw.color]
    return `<rect x="28" y="${y}" width="304" height="82" rx="10" fill="#fffdf9" stroke="#e3ddd1"/>
<circle cx="62" cy="${y+41}" r="18" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.55"/>
<circle cx="62" cy="${y+41}" r="6" fill="${c}" opacity="0.8"/>
<text x="94" y="${y+24}" font-size="10.5" fill="#6b7470">${esc(aw.kicker)}</text>
<text x="94" y="${y+46}" font-family="Georgia,SimSun,serif" font-size="16.5" fill="#233c38">${esc(aw.title)}</text>
<text x="94" y="${y+66}" font-size="11.5" fill="#5b6b66">${esc(aw.metric)}</text>`
  }).join(''):`<text x="180" y="340" text-anchor="middle" font-size="14" fill="#6b7470">需要双向收发记录以生成互动印记</text>`
  slides.push({name:'07 互动印记',svg:slideShell(6,8,'ARCHIVAL AWARDS','属于我们的互动印记',period,s7)})

  // 08 Milestones & Ending
  const msList=[
    ['选区首条对话',milestones?.firstDate||from],
    ['累计满 1,000 条',milestones?.msg1000Date||'尚未到达'],
    ['累计满 10,000 条',milestones?.msg10000Date||'尚未到达'],
    ['单日最高峰值',fmt(peak)+' 条'],
    ['选区最近对话',milestones?.lastDate||until]
  ]
  const s8=`
<rect x="28" y="170" width="304" height="258" rx="12" fill="#fffdf9" stroke="#e3ddd1"/>
${msList.map(([k,v],i)=>{
  const y=210+i*48
  return `${i?'<line x1="46" y1="'+(y-18)+'" x2="314" y2="'+(y-18)+'" stroke="#ebe6dc"/>':''}
<text x="46" y="${y}" font-size="13" fill="#5c6c67">${esc(k)}</text>
<text x="314" y="${y}" text-anchor="end" font-family="Georgia,serif" font-weight="700" font-size="15" fill="#233c38">${esc(v)}</text>`
}).join('')}
<text x="180" y="486" text-anchor="middle" font-family="Georgia,SimSun,serif" font-size="19" fill="#233c38">愿往后相伴的日子，</text>
<text x="180" y="518" text-anchor="middle" font-family="Georgia,SimSun,serif" font-size="19" fill="#964d42">每一句都有回响。</text>
<text x="180" y="556" text-anchor="middle" font-size="11" fill="#6b7470">全本地生成 · 数据从未离开当前设备</text>
`
  slides.push({name:'08 纪念里程碑',svg:slideShell(7,8,'MILESTONES','重要时刻与尾声',period,s8)})

  return slides
}

let slides=[], currentIdx=0, requestFn=null, autoplayTimer=null, leaveTimer=null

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

export function closeWrapped(){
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
  $('#wrappedSlideSVG').onclick=()=>{
    if(!slides[currentIdx]) return
    download(new Blob([slides[currentIdx].svg],{type:'image/svg+xml'}),'LovePaper-故事页-'+String(currentIdx+1).padStart(2,'0')+'.svg')
  }
  $('#wrappedSlidePNG').onclick=async()=>{
    if(!slides[currentIdx]) return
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
  }
  $('#wrappedLongPNG').onclick=async()=>{
    if(!slides.length) return
    stopAutoplay()
    const btn=$('#wrappedLongPNG')
    btn.disabled=true
    try{
      const cardW=1020,cardH=Math.round(1020*640/360),pad=30,gap=24
      const W=cardW+pad*2
      const H=pad*2+slides.length*cardH+(slides.length-1)*gap
      const c=document.createElement('canvas')
      c.width=W;c.height=H
      const ctx=c.getContext('2d')
      ctx.fillStyle='#ede7da'
      ctx.fillRect(0,0,W,H)
      for(let i=0;i<slides.length;i++){
        $('#wrappedStatus').textContent=`正在拼接长图海报 ${i+1} / ${slides.length}…`
        const img=await svgToImage(slides[i].svg)
        ctx.drawImage(img,pad,pad+i*(cardH+gap),cardW,cardH)
      }
      const blob=await new Promise(done=>c.toBlob(done,'image/png'))
      if(!blob) throw Error('PNG')
      download(blob,'LovePaper-故事长图海报.png')
      $('#wrappedStatus').textContent='长图海报已生成并请求下载（'+W+'×'+H+' px）。'
    }catch{
      $('#wrappedStatus').textContent='长图拼接失败（像素可能超出浏览器限制），可逐页导出 1080×1920 图片。'
    }finally{
      btn.disabled=false
    }
  }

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

  document.addEventListener('keydown',e=>{
    const studio=$('#wrappedStudio')
    if(!studio || studio.hidden) return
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
  window.scrollTo(0,0)
  $('#wrappedStatus').textContent='正在汇总选区故事卡片…'
  getZoomLayer()?.replaceChildren()
  requestFn?.(wrappedData=>{
    slides=buildSlides({overview:snap.overview,edge:snap.edge,wrappedData})
    currentIdx=0
    const tabs=$('#wrappedTabs')
    tabs.replaceChildren()
    slides.forEach((s,i)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=s.name
      b.onclick=()=>{stopAutoplay();goTo(i)}
      tabs.append(b)
    })
    $('#wrappedStatus').textContent='共 8 张 9:16 竖屏故事卡，支持左右键 / 滑动翻页、缩放视图、自动放映与全屏演示。'
    renderStage('open')
  })
}
