import {colorsForGraph,share} from './graphs.js'
import {rhythm,sum,hour} from './rhythm.js'
import {habitDetails} from './habits.js'
import {combine} from './distribution.js'
import {download} from './draft.js'
import {normalizeSideLabels,getSideLabels,EXPORT_FONT_STACKS as FONT_STACKS,buildShareCardSVG} from './wrapped-core.js'
import {evaluateBadges,getGlyphSpecs,summarizeParticipants} from './badges-core.js'

const $=s=>document.querySelector(s)
const fmt=n=>Number(n||0).toLocaleString('en-US')
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')

export const POSTER_THEMES={
  warm:{
    label:'典藏暖纸',
    bg:'#faf8f2',
    surface:'#fffdf9',
    wash:'#ebccd4',
    ink:'#233c38',
    muted:'#5b6b66',
    rule:'#dfd8cb',
    accent:'#964d42',
    track:'#efede6'
  },
  gallery:{
    label:'素笺画报',
    bg:'#fcfcfa',
    surface:'#ffffff',
    wash:'#e5ddd3',
    ink:'#1a1d1c',
    muted:'#5d6360',
    rule:'#e2e0da',
    accent:'#a13e33',
    track:'#f0efea'
  },
  celadon:{
    label:'月白青瓷',
    bg:'#f4f7f5',
    surface:'#fcfefd',
    wash:'#cde0db',
    ink:'#1d3834',
    muted:'#546b67',
    rule:'#d5e0dc',
    accent:'#2c6459',
    track:'#e6ece9'
  },
  midnight:{
    label:'夜读墨韵',
    bg:'#1b2624',
    surface:'#22302d',
    wash:'#6e4950',
    ink:'#f3ede2',
    muted:'#b8c1bc',
    rule:'#354642',
    accent:'#e09b8f',
    track:'#2d3c39'
  }
}

export const POSTER_PALETTES={
  sync:{label:'跟随全页',colors:null},
  retro:{label:'复古红蓝',colors:['#356a90','#b84969']},
  forest:{label:'松烟玫瑰',colors:['#2b6456','#b35c6b']},
  twilight:{label:'暮山琥珀',colors:['#4a588a','#bf7442']}
}


function textUnits(s){
  let u=0
  for(const ch of String(s??'')){
    const cp=ch.codePointAt(0)
    if(ch===' ') u+=0.3
    else if(cp>0x2e80) u+=1.0
    else u+=0.58
  }
  return u
}

function fitFontSize(s,basePx,maxW,minPx=10){
  const u=textUnits(s)
  if(!u) return basePx
  const needed=maxW/u
  return Number(Math.max(minPx,Math.min(basePx,needed)).toFixed(1))
}

function clipByUnits(s,maxUnits){
  const str=String(s??'')
  if(textUnits(str)<=maxUnits) return str
  let out='',u=0
  for(const ch of str){
    const cu=ch===' '?0.3:(ch.codePointAt(0)>0x2e80?1.0:0.58)
    if(u+cu>maxUnits-1) return out+'…'
    out+=ch;u+=cu
  }
  return out
}

function resolvePair(paletteKey,themeKey,customColors){
  const preset=POSTER_PALETTES[paletteKey]?.colors
  const base=preset||customColors||colorsForGraph()
  let [blue,rose]=base
  if(themeKey==='midnight'){
    if(blue==='#356a90') blue='#7aa8c7'
    else if(blue==='#2b6456') blue='#6cb09e'
    else if(blue==='#4a588a') blue='#8d9bd1'
    if(rose==='#b84969') rose='#d88598'
    else if(rose==='#b35c6b') rose='#dc929f'
    else if(rose==='#bf7442') rose='#e2a072'
  }
  return [blue,rose]
}

function durShort(sec){
  if(sec==null) return '—'
  const s=Math.round(sec),m=Math.floor(s/60),r=s%60
  return m?m+'分'+r+'秒':r+'秒'
}

function calcStreak(yearDays){
  let cur=0,best=0,prev=null
  for(const [d] of yearDays){
    const t=Date.parse(d)
    cur=prev!==null&&t-prev===86400000?cur+1:1
    if(cur>best) best=cur
    prev=t
  }
  return best
}

export function availableYears(days){
  const map=new Map()
  for(const [d,n] of days){
    const y=d.slice(0,4)
    map.set(y,(map.get(y)??0)+n)
  }
  return [...map.entries()].map(([year,total])=>({year,total})).sort((a,b)=>b.year.localeCompare(a.year))
}

export function computeAnnualStats({year,days,distribution,events,gap=60,media=null,measured=null}){
  const y=String(year)
  const prefix=y+'-'
  const yearDays=days.filter(([d])=>d.startsWith(prefix)).sort(([a],[b])=>a.localeCompare(b))
  const total=yearDays.reduce((a,[,n])=>a+n,0)
  const activeDays=yearDays.length
  const yNum=Number(y)
  const daysInYear=((yNum%4===0&&yNum%100!==0)||yNum%400===0)?366:365
  const streak=calcStreak(yearDays)
  let peakDay='',peakCount=0
  for(const [d,n] of yearDays) if(n>peakCount){peakCount=n;peakDay=d}

  const months=Array.from({length:12},(_,i)=>({month:i+1,total:0,me:0,partner:0,unknown:0,days:0}))
  for(const [d,n] of yearDays){
    const mIdx=Number(d.slice(5,7))-1
    const bucket=months[mIdx]
    if(!bucket) continue
    bucket.days++
    bucket.total+=n
    const dayInfo=distribution?.get?.(d)
    if(dayInfo){
      const sys=dayInfo.kinds.get('system')??0
      const pCount=Math.max(0,n-sys)
      if(dayInfo.unknown>0){
        bucket.unknown+=pCount
      }else{
        const me=Math.min(pCount,dayInfo.outgoing)
        bucket.me+=me
        bucket.partner+=Math.max(0,pCount-me)
      }
    }else{
      bucket.unknown+=n
    }
  }
  let peakMonth=1,peakMonthTotal=0
  for(const m of months) if(m.total>peakMonthTotal){peakMonthTotal=m.total;peakMonth=m.month}

  const combined=distribution?combine(distribution,yearDays.map(([d])=>d)):{authors:new Map(),kinds:new Map(),hours:Array(24).fill(0),outgoing:0,unknown:0}
  const system=combined.kinds.get('system')??0
  const personal=Math.max(0,total-system)
  const unknown=combined.unknown>0 || !personal
  const outgoing=unknown?0:combined.outgoing
  const incoming=unknown?0:Math.max(0,personal-outgoing)

  const startSec=Date.parse(y+'-01-01T00:00:00+08:00')/1000
  const endSec=Date.parse((yNum+1)+'-01-01T00:00:00+08:00')/1000
  const rhythmData=events?rhythm(events,startSec,endSec):null
  const habitData=events?habitDetails(events,gap,startSec,endSec):null

  const hours=(rhythmData?.total?rhythmData.hours.map(sum):combined.hours)
  const peakHourVal=Math.max(0,...hours)
  const peakHour=peakHourVal?hours.indexOf(peakHourVal):0
  const nightTotal=hours[23]+hours[0]+hours[1]+hours[2]+hours[3]+hours[4]

  const startMs=startSec*1000,endMs=endSec*1000
  const inside=at=>at>=startMs&&at<endMs
  const voiceCount=media?media.voiceDates.filter(inside).length:(combined.kinds.get('voice')??0)
  const callCount=media?media.calls.filter(inside).length:(combined.kinds.get('voip')??0)
  const voiceItems=measured?.filter(v=>inside(v.at))??[]
  const voiceSeconds=voiceItems.reduce((a,v)=>a+v.duration,0)

  return {
    year:y,
    firstDay:yearDays[0]?.[0]??(y+'-01-01'),
    lastDay:yearDays.at(-1)?.[0]??(y+'-12-31'),
    total,personal,system,outgoing,incoming,unknown,
    activeDays,daysInYear,streak,peakDay,peakCount,
    months,peakMonth,peakMonthTotal,
    kinds:combined.kinds,
    hours,peakHour,peakHourVal,nightTotal,
    rhythmData,habitData,
    authors:combined.authors,
    voiceCount,callCount,voiceSeconds,voiceMeasuredCount:voiceItems.length
  }
}

export function buildAnnualPosterSVG(stats,opts={}){
  const themeKey=POSTER_THEMES[opts.theme]?opts.theme:'warm'
  const theme=POSTER_THEMES[themeKey]
  const [blue,rose]=resolvePair(opts.palette||'sync',themeKey,opts.colors)
  const fontCfg=FONT_STACKS[opts.fontStyle]||FONT_STACKS.editorial
  const dispFont=esc(fontCfg.display)
  const bodyFont=esc(fontCfg.body)
  const frameMode=['hairline','double','minimal'].includes(opts.frame)?opts.frame:'hairline'
  const showGlow=opts.glow!==false
  const sections={
    split:opts.sections?.split!==false,
    rhythm:opts.sections?.rhythm!==false,
    lexicon:opts.sections?.lexicon!==false,
    badges:opts.sections?.badges===true
  }

  const titleLine=(opts.headline||'').trim()||'这一年，我们把日常写成了长信'
  const signature=(opts.signature||'').trim()
  const dedication=(opts.dedication||'').trim()||'把普通的日子，认真收藏。'
  const wrapped=opts.wrapped||null
  const labels=normalizeSideLabels(opts.labels)
  const meOutLabel=labels.me==='我'?'我发出':labels.me
  const meShortLabel=labels.me
  const otherShortLabel=labels.other==='收到'?'收':labels.other

  const {
    year,firstDay,lastDay,total,personal,outgoing,incoming,unknown,
    activeDays,daysInYear,streak,peakDay,peakCount,
    months,peakMonth,peakMonthTotal,kinds,hours,peakHour,nightTotal,
    rhythmData,habitData,voiceCount,callCount,voiceSeconds,voiceMeasuredCount
  }=stats

  const coverage=daysInYear?(100*activeDays/daysInYear).toFixed(1):'0.0'
  const ratioOut=personal?(100*outgoing/personal).toFixed(1):'0.0'
  const ratioIn=personal?(100*incoming/personal).toFixed(1):'0.0'

  // 12-Month stacked bars
  const mX0=48,mW=624,mYtop=290,mYbase=408,mH=mYbase-mYtop
  const mMax=Math.max(1,...months.map(m=>m.total))
  const mSlot=mW/12,barW=26
  let monthSvg=''
  months.forEach((m,i)=>{
    const cx=mX0+mSlot*(i+0.5), x=cx-barW/2
    const isPeak=m.month===peakMonth && m.total>0
    if(m.total>0){
      const hTot=Math.max(4,m.total/mMax*mH)
      if(!unknown && m.me+m.partner>0){
        const knownTot=m.me+m.partner
        const hMe=hTot*(m.me/knownTot)
        const hPt=Math.max(0,hTot-hMe)
        if(hMe>0) monthSvg+=`<rect x="${x.toFixed(1)}" y="${(mYbase-hMe).toFixed(1)}" width="${barW}" height="${hMe.toFixed(1)}" rx="3.5" fill="${blue}"/>`
        if(hPt>0){
          const gap=hMe>0&&hPt>3?1.5:0
          monthSvg+=`<rect x="${x.toFixed(1)}" y="${(mYbase-hTot).toFixed(1)}" width="${barW}" height="${Math.max(1,hPt-gap).toFixed(1)}" rx="3.5" fill="${rose}"/>`
        }
      }else{
        monthSvg+=`<rect x="${x.toFixed(1)}" y="${(mYbase-hTot).toFixed(1)}" width="${barW}" height="${hTot.toFixed(1)}" rx="3.5" fill="${blue}"/>`
      }
      if(isPeak){
        monthSvg+=`<text x="${cx.toFixed(1)}" y="${(mYbase-hTot-7).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${theme.accent}">${esc(fmt(m.total))}</text>`
      }
    }else{
      monthSvg+=`<rect x="${x.toFixed(1)}" y="${mYbase-2}" width="${barW}" height="2" rx="1" fill="${theme.rule}"/>`
    }
    monthSvg+=`<text x="${cx.toFixed(1)}" y="427" text-anchor="middle" font-size="11.5" font-weight="${isPeak?700:400}" fill="${isPeak?theme.accent:theme.muted}">${m.month}月</text>`
  })

  // Dynamic vertical cursor starting after monthly chart (y=446)
  let y=446
  let bodySvg=''

  if(sections.split){
    const otherCount=Math.max(0,personal-(kinds.get('text')??0)-(kinds.get('emoji')??0)-(kinds.get('image')??0)-(kinds.get('voice')??0))
    const compRows=[
      ['文字与引用',(kinds.get('text')??0),blue],
      ['表情',(kinds.get('emoji')??0),rose],
      ['图片',(kinds.get('image')??0),'#6a9586'],
      ['语音',(kinds.get('voice')??0),'#be8e4b'],
      ['其他',otherCount,'#a6a098']
    ].filter(([,v])=>v>0)

    if(personal && !unknown){
      const wOut=outgoing===0?0:incoming===0?624:Math.max(8,Math.min(614,Math.round(624*outgoing/personal)))
      bodySvg+=`
<text x="48" y="${y+22}" font-size="12.5" font-weight="600" fill="${blue}">${esc(meOutLabel)} · ${esc(fmt(outgoing))} 条 (${ratioOut}%)</text>
<text x="672" y="${y+22}" text-anchor="end" font-size="12.5" font-weight="600" fill="${rose}">${esc(labels.other)} · ${esc(fmt(incoming))} 条 (${ratioIn}%)</text>
<rect x="48" y="${y+32}" width="624" height="14" rx="7" fill="${theme.track}"/>
${wOut>0?`<rect x="48" y="${y+32}" width="${wOut}" height="14" rx="7" fill="${blue}"/>`:''}
${incoming>0?`<rect x="${wOut?48+wOut+2:48}" y="${y+32}" width="${Math.max(6,wOut?624-wOut-2:624)}" height="14" rx="7" fill="${rose}"/>`:''}`
    }else{
      bodySvg+=`<text x="48" y="${y+36}" font-size="13" fill="${theme.muted}">当前导入按发送者汇总（未区分收发方向）· 共 ${esc(fmt(personal))} 条非系统记录</text>`
    }

    const compGap=compRows.length?Math.min(128,Math.floor(624/compRows.length)):124
    compRows.forEach(([lbl,val,col],i)=>{
      const lx=48+i*compGap
      bodySvg+=`<rect x="${lx}" y="${y+63}" width="9" height="9" rx="2.5" fill="${col}"/>
<text x="${lx+14}" y="${y+72}" font-size="11.5" fill="${theme.muted}">${esc(lbl)} ${esc(share(val,personal))}</text>`
    })
    y+=94
    bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`
  }else{
    bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`
  }

  // 4-Column Specimen Metrics (always shown)
  const specTop=y+24
  const peakDayLabel=peakDay?`${Number(peakDay.slice(5,7))}月${Number(peakDay.slice(8,10))}日`:'—'
  const nightPct=share(nightTotal,total||1)

  let replyVal='—'
  if(habitData?.replyAvg){
    const rMe=durShort(habitData.replyAvg[0]), rPt=durShort(habitData.replyAvg[1])
    const combined=rMe+' / '+rPt
    replyVal=(textUnits(combined)*20>126)?[`${meShortLabel} ${rMe}`,`${otherShortLabel} ${rPt}`]:combined
  }else if(habitData?.median!=null){
    replyVal=durShort(habitData.median)
  }

  const instantStr=habitData?.instantRate?`${habitData.instantRate[0]??'—'}% / ${habitData.instantRate[1]??'—'}%`:`共 ${fmt(habitData?.sessions||0)} 段对话`
  const voiceMain=voiceMeasuredCount?`${(voiceSeconds/3600).toFixed(1)} 小时`:`${fmt(voiceCount)} 条`
  const specCols=[
    ['单日最高纪录',peakDayLabel,`共 ${fmt(peakCount)} 条`],
    ['最活跃时段',hour(peakHour),`深夜(23–04) ${nightPct}`],
    ['回复节奏',replyVal,habitData?.instantRate?`秒回 ${instantStr}`:instantStr],
    ['声音与通话',voiceMain,`通话记录 ${fmt(callCount)} 次`]
  ]
  specCols.forEach(([k,v,sub],i)=>{
    const x=48+i*156
    if(i) bodySvg+=`<line x1="${x}" y1="${specTop}" x2="${x}" y2="${specTop+84}" stroke="${theme.rule}"/>`
    const px=i?x+14:x
    const colW=i?130:142
    bodySvg+=`<text x="${px}" y="${specTop+12}" font-size="11.5" fill="${theme.muted}">${esc(k)}</text>`
    if(Array.isArray(v)){
      const fSize=Math.min(fitFontSize(v[0],15.5,colW,11.5),fitFontSize(v[1],15.5,colW,11.5))
      bodySvg+=`<text x="${px}" y="${specTop+37}" font-family="${dispFont}" font-weight="700" font-size="${fSize}" fill="${theme.ink}">${esc(v[0])}</text>
<text x="${px}" y="${specTop+57}" font-family="${dispFont}" font-weight="700" font-size="${fSize}" fill="${theme.ink}">${esc(v[1])}</text>`
    }else{
      const fSize=fitFontSize(v,22,colW,13.5)
      bodySvg+=`<text x="${px}" y="${specTop+48}" font-family="${dispFont}" font-weight="700" font-size="${fSize}" fill="${theme.ink}">${esc(v)}</text>`
    }
    const subSize=fitFontSize(sub,11.5,colW,9.5)
    bodySvg+=`<text x="${px}" y="${specTop+76}" font-size="${subSize}" fill="${theme.muted}">${esc(sub)}</text>`
  })
  y=specTop+106
  bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`

  if(sections.rhythm){
    const rTop=y+28
    const hMax=Math.max(1,...hours)
    const ranked=[...hours].sort((a,b)=>b-a)
    const topThreshold=ranked[2]||1
    let hBars=''
    hours.forEach((n,h)=>{
      const x=48+h*13.2
      const bh=n?Math.max(4,Math.round(n/hMax*62)):2
      const fill=n===0?theme.rule:(n>=topThreshold&&n>0?theme.accent:blue)
      hBars+=`<rect x="${x.toFixed(1)}" y="${rTop+78-bh}" width="9" height="${bh}" rx="3" fill="${fill}" opacity="${n?0.92:0.5}"/>`
      if(h===0||h===6||h===12||h===18||h===23){
        hBars+=`<text x="${(x+4.5).toFixed(1)}" y="${rTop+96}" text-anchor="middle" font-size="10" fill="${theme.muted}">${String(h).padStart(2,'0')}</text>`
      }
    })

    const sessionsStr=habitData?.sessions?`${fmt(habitData.sessions)} 段 · 最长 ${fmt(habitData.longest)} 条`:'暂无非系统记录'
    let iceOrFirst='仅单向或未知发送者'
    if(habitData?.icebreakers){
      const iceTot=habitData.icebreakers[0]+habitData.icebreakers[1]
      if(iceTot>0) iceOrFirst=`${meShortLabel} ${fmt(habitData.icebreakers[0])} 次 · ${labels.other} ${fmt(habitData.icebreakers[1])} 次`
      else if(habitData.sentFirst!=null) iceOrFirst=`${meShortLabel}开场 ${fmt(habitData.sentFirst)} 段 · ${labels.other} ${fmt(habitData.sessions-habitData.sentFirst)} 段`
    }
    const firstDayStr=rhythmData?.known&&rhythmData.days?`${meShortLabel} ${fmt(rhythmData.first)} 天 · ${labels.other} ${fmt(rhythmData.last)} 天(末条)`:'按 UTC+8 统计每日首末'
    const habitsRows=[
      ['年度对话段落',sessionsStr],
      ['沉默破冰 / 开场',iceOrFirst],
      ['每日首末记录',firstDayStr]
    ]
    const habitRightSvg=habitsRows.map(([k,v],i)=>{
      const ry=rTop+26+i*28
      const vs=fitFontSize(v,12.5,182,10)
      return `<text x="396" y="${ry}" font-size="12" fill="${theme.muted}">${esc(k)}</text>
<text x="672" y="${ry}" text-anchor="end" font-size="${vs}" font-weight="600" fill="${theme.ink}">${esc(v)}</text>`
    }).join('')

    bodySvg+=`
<text x="48" y="${rTop}" font-family="${dispFont}" font-size="15.5" fill="${theme.ink}">24 小时作息指纹</text>
<line x1="48" y1="${rTop+78}" x2="362" y2="${rTop+78}" stroke="${theme.rule}"/>
${hBars}
<text x="396" y="${rTop}" font-family="${dispFont}" font-size="15.5" fill="${theme.ink}">相处小习惯</text>
${habitRightSvg}`
    y=rTop+118
    bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`
  }

  if(sections.lexicon){
    const lTop=y+32
    const topWords=(wrapped?.words?.clouds?.[0]??[]).slice(0,6)
    const topEmojis=(wrapped?.words?.topEmojis??[]).slice(0,5)
    const allTopics=[...(wrapped?.topics?.topics??[])].sort((a,b)=>b.total-a.total)
    const activeTopics=allTopics.filter(t=>t.total>0)
    const topTopics=(activeTopics.length?activeTopics:allTopics).slice(0,3)

    let lexiconSvg=''
    if(topWords.length){
      const line1=clipByUnits(topWords.slice(0,3).map(w=>`${w.word} (${fmt(w.counts[0])})`).join(' · '),28)
      const line2=clipByUnits(topWords.slice(3,6).map(w=>`${w.word} (${fmt(w.counts[0])})`).join(' · '),30)
      lexiconSvg=`<text x="48" y="${lTop+38}" font-family="${dispFont}" font-size="${fitFontSize(line1,15.5,320,12)}" font-weight="600" fill="${theme.ink}">${esc(line1)}</text>`
      if(line2) lexiconSvg+=`<text x="48" y="${lTop+66}" font-family="${dispFont}" font-size="${fitFontSize(line2,13.5,320,11)}" fill="${theme.muted}">${esc(line2)}</text>`
      if(topTopics.length){
        const topicText=clipByUnits('常聊话题：'+topTopics.map(t=>t.name).join(' · '),30)
        lexiconSvg+=`<text x="48" y="${lTop+92}" font-size="${fitFontSize(topicText,11.5,320,10)}" fill="${theme.muted}">${esc(topicText)}</text>`
      }
    }else if(wrapped===null){
      lexiconSvg=`<text x="48" y="${lTop+44}" font-size="13" fill="${theme.muted}">正在统计该年份的高频用词与话题…</text>`
    }else{
      lexiconSvg=`<text x="48" y="${lTop+44}" font-size="13" fill="${theme.muted}">该年份纯文本记录不足，暂无高频词统计</text>`
    }

    let emojiSvg=''
    if(topEmojis.length){
      emojiSvg=topEmojis.map((e,i)=>{
        const row=Math.floor(i/3), col=i%3
        const ex=396+col*94, ey=lTop+40+row*34
        return `<text x="${ex}" y="${ey}" font-size="17">${esc(e.emoji)} <tspan font-size="12" fill="${theme.muted}">×${esc(fmt(e.counts[0]))}</tspan></text>`
      }).join('')
    }else if(wrapped===null){
      emojiSvg=`<text x="396" y="${lTop+44}" font-size="13" fill="${theme.muted}">正在统计年度表情…</text>`
    }else{
      emojiSvg=`<text x="396" y="${lTop+44}" font-size="12.5" fill="${theme.muted}">该年份文本中暂无 Emoji 记录</text>`
    }

    bodySvg+=`
<text x="48" y="${lTop}" font-family="${dispFont}" font-size="15.5" fill="${theme.ink}">年度高频记忆词</text>
${lexiconSvg}
<text x="396" y="${lTop}" font-family="${dispFont}" font-size="15.5" fill="${theme.ink}">年度常用 Emoji</text>
${emojiSvg}`
    y=lTop+116
    bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`
  }

  if(sections.badges){
    const bTop=y+32
    const authorCount=summarizeParticipants(stats.authors).authorCount||2
    const allBadges=evaluateBadges({
      rhythmData,
      habitData,
      overview:{
        total,personal,outgoing,unknown:unknown?1:0,
        activeDays,streak,peak:peakCount,
        voiceCount,callCount,kinds,
        from:firstDay,until:lastDay,authors:stats.authors
      },
      labels,
      authorCount
    })
    const unlocked=allBadges.filter(b=>b.unlocked)
    const curated=unlocked.slice(0,6)
    const secTitle=authorCount>=3?'精选群聊互动印记':'精选互动印记'
    const countCaption=allBadges.length?`已点亮 ${unlocked.length} / ${allBadges.length} 枚${unlocked.length>6?' · 精选 6 枚':''}`:'暂无印记'
    bodySvg+=`
<text x="48" y="${bTop}" font-family="${dispFont}" font-size="15.5" fill="${theme.ink}">${esc(secTitle)}</text>
<text x="672" y="${bTop}" text-anchor="end" font-size="11.5" fill="${theme.muted}">${esc(countCaption)}</text>`
    if(curated.length){
      const colorMap={blue,rose,ink:theme.ink}
      const cols=3,gap=14,cardW=Math.floor((624-gap*(cols-1))/cols),cardH=66
      curated.forEach((aw,idx)=>{
        const col=idx%cols,row=Math.floor(idx/cols)
        const cx=48+col*(cardW+gap),cy=bTop+18+row*(cardH+12)
        const c=colorMap[aw.color]||theme.accent
        const glyphParts=getGlyphSpecs(aw.glyph).map(([tag,attrs])=>{
          const attrStr=Object.entries(attrs).map(([k,v])=>`${k}="${esc(v)}"`).join(' ')
          return `<${tag} ${attrStr} fill="none" stroke="${c}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>`
        }).join('')
        const titleTxt=clipByUnits(aw.displayTitle,10.2)
        const metricTxt=clipByUnits(aw.metric,13.5)
        bodySvg+=`
<rect x="${cx}" y="${cy}" width="${cardW}" height="${cardH}" rx="8" fill="${theme.surface}" stroke="${theme.rule}"/>
<g transform="translate(${cx+9},${cy+17}) scale(0.86)">
<circle cx="18" cy="18" r="15.5" fill="none" stroke="${c}" stroke-width="1.35" opacity="0.48"/>
<circle cx="18" cy="18" r="12" fill="none" stroke="${c}" stroke-width="0.85" opacity="0.24"/>
${glyphParts}
</g>
<text x="${cx+46}" y="${cy+23}" font-size="9.5" fill="${theme.accent}">${esc(clipByUnits(aw.kicker,7))}</text>
<text x="${cx+46}" y="${cy+40}" font-family="${dispFont}" font-size="${fitFontSize(titleTxt,12,cardW-54,9.8)}" font-weight="600" fill="${theme.ink}">${esc(titleTxt)}</text>
<text x="${cx+46}" y="${cy+55}" font-size="${fitFontSize(metricTxt,9.2,cardW-54,8.2)}" fill="${theme.muted}">${esc(metricTxt)}</text>`
      })
      const rows=Math.ceil(curated.length/cols)
      y=bTop+18+rows*cardH+(rows-1)*12+22
    }else{
      bodySvg+=`<text x="48" y="${bTop+36}" font-size="12.5" fill="${theme.muted}">该年份记录较短，暂未点亮互动印记。</text>`
      y=bTop+60
    }
    bodySvg+=`<line x1="48" y1="${y}" x2="672" y2="${y}" stroke="${theme.rule}"/>`
  }

  const footerTextY=y+32
  const totalH=y+76

  let frameSvg=''
  if(frameMode==='hairline'){
    frameSvg=`<rect x="20" y="20" width="680" height="${totalH-40}" fill="none" stroke="${theme.rule}" rx="10"/>`
  }else if(frameMode==='double'){
    frameSvg=`<rect x="16" y="16" width="688" height="${totalH-32}" fill="none" stroke="${theme.rule}" stroke-width="1.2" rx="10"/>
<rect x="24" y="24" width="672" height="${totalH-48}" fill="none" stroke="${theme.rule}" stroke-opacity="0.7" rx="6"/>`
  }

  const washOverlay=showGlow?`<rect width="720" height="${totalH}" fill="url(#posterWash)" rx="14"/>`:''
  const sigClipped=signature?clipByUnits(signature,26):''
  const signatureSvg=sigClipped
    ?`<text x="672" y="74" text-anchor="end" font-family="${dispFont}" font-size="${fitFontSize(sigClipped,12,260,10)}" fill="${theme.ink}">${esc(sigClipped)}</text>`
    :''
  const titleSize=fitFontSize(titleLine,16,620,12.5)
  const dedSize=fitFontSize('“'+dedication+'”',14.5,375,11)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 ${totalH}" width="720" height="${totalH}" font-family="${bodyFont}">
<defs>
<radialGradient id="posterWash" cx="100%" cy="0%" r="55%">
<stop offset="0%" stop-color="${theme.wash}" stop-opacity="0.45"/>
<stop offset="100%" stop-color="${theme.wash}" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="720" height="${totalH}" fill="${theme.bg}" rx="14"/>
${washOverlay}
${frameSvg}

<text x="48" y="54" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-weight="700" font-size="22" fill="${theme.ink}">Love<tspan fill="${theme.accent}">Paper</tspan></text>
<text x="672" y="52" text-anchor="end" font-size="11.5" letter-spacing="1.8" fill="${theme.accent}">ANNUAL CONVERSATION POSTER · ${esc(year)}</text>
<text x="48" y="74" font-size="11.5" fill="${theme.muted}">${esc(firstDay.replaceAll('-','.'))} — ${esc(lastDay.replaceAll('-','.'))} · UTC+8</text>
${signatureSvg}
<line x1="48" y1="88" x2="672" y2="88" stroke="${theme.rule}"/>

<text x="48" y="122" font-family="${dispFont}" font-size="${titleSize}" fill="${theme.accent}">${esc(titleLine)}</text>
<text x="48" y="186" font-family="${dispFont}" font-weight="700" font-size="54" fill="${theme.ink}">${esc(fmt(total))} <tspan font-family="${bodyFont}" font-weight="400" font-size="15" fill="${theme.muted}">条年度消息</tspan></text>
<text x="48" y="218" font-size="13" fill="${theme.muted}">非系统对话 ${esc(fmt(personal))} 条 · 活跃陪伴 ${esc(fmt(activeDays))} / ${esc(daysInYear)} 天 (${esc(coverage)}%) · 最长连续 ${esc(fmt(streak))} 天</text>
<line x1="48" y1="238" x2="672" y2="238" stroke="${theme.rule}"/>

<text x="48" y="268" font-family="${dispFont}" font-size="17" fill="${theme.ink}">${esc(year)} 年的月度起伏</text>
<text x="672" y="268" text-anchor="end" font-size="12" fill="${theme.muted}">${peakMonthTotal?`峰值月份 · ${peakMonth}月 (${esc(fmt(peakMonthTotal))} 条)`:'按自然月统计'}</text>
<line x1="48" y1="349" x2="672" y2="349" stroke="${theme.rule}" stroke-dasharray="3 3"/>
<line x1="48" y1="408" x2="672" y2="408" stroke="${theme.rule}"/>
${monthSvg}

${bodySvg}

<text x="48" y="${footerTextY}" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-size="${dedSize}" fill="${theme.ink}">“${esc(dedication)}”</text>
<text x="672" y="${footerTextY}" text-anchor="end" font-size="11.5" fill="${theme.muted}">LovePaper · 本地生成 · 数据未离开设备</text>
</svg>`
}

function parseDimensions(svgText){
  const wm=svgText.match(/\bwidth="(\d+)"/)
  const hm=svgText.match(/\bheight="(\d+)"/)
  return {w:wm?Number(wm[1]):720,h:hm?Number(hm[1]):1040}
}

async function loadSvgImage(src){
  const img=new Image()
  img.src=src
  if(img.decode){
    await img.decode()
    return img
  }
  await new Promise((res,rej)=>{img.onload=res;img.onerror=rej})
  return img
}

async function exportPosterPNG(svgText,filename,scale=2){
  const {w,h}=parseDimensions(svgText)
  const outW=Math.round(w*scale),outH=Math.round(h*scale)
  let img
  try{
    img=await loadSvgImage('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgText))
  }catch{
    const url=URL.createObjectURL(new Blob([svgText],{type:'image/svg+xml;charset=utf-8'}))
    try{
      img=await loadSvgImage(url)
    }finally{
      URL.revokeObjectURL(url)
    }
  }
  const c=document.createElement('canvas')
  c.width=outW;c.height=outH
  const ctx=c.getContext('2d')
  ctx.drawImage(img,0,0,outW,outH)
  const blob=await new Promise(done=>c.toBlob(done,'image/png'))
  if(!blob) throw Error('PNG')
  download(blob,filename)
  return {outW,outH}
}

export function createAnnualPosterController({getContext,requestAnnual}){
  const cache=new Map()
  let currentYear='', currentTheme='warm', currentSVG=''

  function readOptions(wrapped){
    const scaleVal=Number($('#posterScale')?.value||2)
    return {
      theme:currentTheme,
      palette:$('#posterPalette')?.value||'sync',
      frame:$('#posterFrame')?.value||'hairline',
      fontStyle:$('#posterFont')?.value||'editorial',
      glow:$('#posterGlow')?$('#posterGlow').value==='1':true,
      colors:colorsForGraph(),
      headline:$('#posterHeadline')?.value,
      signature:$('#posterSignature')?.value,
      dedication:$('#posterDedication')?.value,
      scale:scaleVal===3?3:2,
      sections:{
        split:$('#posterSecSplit')?$('#posterSecSplit').checked:true,
        rhythm:$('#posterSecRhythm')?$('#posterSecRhythm').checked:true,
        lexicon:$('#posterSecLexicon')?$('#posterSecLexicon').checked:true,
        badges:$('#posterSecBadges')?$('#posterSecBadges').checked:true
      },
      labels:getSideLabels(),
      wrapped
    }
  }

  function updateSpecCaption(svgText,scale){
    const el=$('#posterSpecMeta')
    if(!el || !svgText) return
    const {w,h}=parseDimensions(svgText)
    el.textContent=`${currentYear} 年刊版样 · ${w} × ${h} 基准 · 导出 ${w*scale} × ${h*scale} px`
  }

  let generation=0,statsCache=null,renderTimer=null

  function getStats(ctx,year){
    if(statsCache && statsCache.year===year && statsCache.days===ctx.days && statsCache.distribution===ctx.distribution &&
       statsCache.events===ctx.events && statsCache.gap===ctx.gap && statsCache.media===ctx.media && statsCache.measured===ctx.measured){
      return statsCache.stats
    }
    const stats=computeAnnualStats({
      year,
      days:ctx.days,
      distribution:ctx.distribution,
      events:ctx.events,
      gap:ctx.gap,
      media:ctx.media,
      measured:ctx.measured
    })
    statsCache={year,days:ctx.days,distribution:ctx.distribution,events:ctx.events,gap:ctx.gap,media:ctx.media,measured:ctx.measured,stats}
    return stats
  }

  function clear(){
    generation++
    clearTimeout(renderTimer);renderTimer=null
    statsCache=null
    cache.clear()
    currentYear='';currentSVG=''
    const box=$('#annualPosterPanel')
    if(box){
      box.hidden=true
      $('#annualPosterPreview')?.replaceChildren()
      if($('#annualPosterStatus')) $('#annualPosterStatus').textContent=''
      if($('#posterSpecMeta')) $('#posterSpecMeta').textContent=''
    }
  }

  function renderPoster(){
    const ctx=getContext()
    if(!ctx?.days?.length || !currentYear) return
    const stats=getStats(ctx,currentYear)
    const wrapped=cache.get(currentYear)??null
    const opts=readOptions(wrapped)
    currentSVG=buildAnnualPosterSVG(stats,opts)
    const preview=$('#annualPosterPreview')
    if(preview){
      preview.innerHTML=currentSVG
      const svgEl=preview.querySelector('svg')
      if(svgEl){
        svgEl.setAttribute('role','img')
        svgEl.setAttribute('aria-label',`${currentYear} 年度聊天回忆海报`)
      }
    }
    updateSpecCaption(currentSVG,opts.scale)
  }

  function scheduleRenderPoster(){
    clearTimeout(renderTimer)
    renderTimer=setTimeout(()=>{renderTimer=null;renderPoster()},100)
  }

  function selectYear(year){
    currentYear=year
    if($('#posterYearSelect')) $('#posterYearSelect').value=year
    renderPoster()
    if(!cache.has(year) && requestAnnual){
      const gen=generation
      if($('#annualPosterStatus')) $('#annualPosterStatus').textContent=`正在整理 ${year} 年的高频词与常用表情…`
      requestAnnual(year,data=>{
        if(gen!==generation) return
        cache.set(year,data||{})
        if(currentYear===year){
          renderPoster()
          if($('#annualPosterStatus')) $('#annualPosterStatus').textContent=`${year} 年度回忆海报已就绪，可随时微调版式或一键导出。`
        }
      },()=>{
        if(gen!==generation || currentYear!==year) return
        if($('#annualPosterStatus')) $('#annualPosterStatus').textContent=`${year} 年高频词统计暂未完成，当前展示基础年度数据，可切换年份重试。`
      })
    }else if($('#annualPosterStatus')){
      $('#annualPosterStatus').textContent=`${year} 年度回忆海报已就绪，可随时微调版式或一键导出。`
    }
  }

  function open(){
    const ctx=getContext()
    if(!ctx?.days?.length) return
    const years=availableYears(ctx.days)
    if(!years.length) return
    const box=$('#annualPosterPanel')
    box.hidden=false

    const sel=$('#posterYearSelect')
    if(sel){
      sel.replaceChildren()
      for(const {year,total} of years){
        const opt=document.createElement('option')
        opt.value=year
        opt.textContent=`${year} 年（${fmt(total)} 条）`
        sel.append(opt)
      }
    }

    const uiYear=$('#year')?.value
    const best=[...years].sort((a,b)=>b.total-a.total)[0].year
    const pick=years.some(y=>y.year===uiYear)?uiYear:best
    selectYear(pick)
    box.scrollIntoView({behavior:'smooth',block:'nearest'})
  }

  function resetVisualPrefs(){
    currentTheme='warm'
    for(const b of document.querySelectorAll('[data-poster-theme]')){
      b.setAttribute('aria-pressed',String(b.dataset.posterTheme==='warm'))
    }
    if($('#posterFrame')) $('#posterFrame').value='hairline'
    if($('#posterFont')) $('#posterFont').value='editorial'
    if($('#posterPalette')) $('#posterPalette').value='sync'
    if($('#posterGlow')) $('#posterGlow').value='1'
    if($('#posterScale')) $('#posterScale').value='2'
    if($('#posterHeadline')) $('#posterHeadline').value=''
    if($('#posterSignature')) $('#posterSignature').value=''
    if($('#posterDedication')) $('#posterDedication').value=''
    for(const id of ['posterSecSplit','posterSecRhythm','posterSecLexicon','posterSecBadges']){
      if($('#'+id)) $('#'+id).checked=true
    }
    $('.posterPreviewWrap')?.classList.remove('zoomed')
    if($('#posterZoomToggle')){
      $('#posterZoomToggle').setAttribute('aria-pressed','false')
      $('#posterZoomToggle').textContent='放大细看'
    }
    renderPoster()
    if($('#annualPosterStatus')) $('#annualPosterStatus').textContent='已还原默认海报版式与视觉选项。'
  }

  function setup(){
    $('#annualPosterBtn')?.addEventListener('click',()=>{
      const box=$('#annualPosterPanel')
      if(box && !box.hidden){box.scrollIntoView({behavior:'smooth',block:'nearest'});return}
      open()
    })
    $('#posterClose')?.addEventListener('click',()=>{
      if($('#annualPosterPanel')) $('#annualPosterPanel').hidden=true
    })
    $('#posterYearSelect')?.addEventListener('change',e=>selectYear(e.target.value))
    for(const id of ['posterHeadline','posterSignature','posterDedication']){
      $('#'+id)?.addEventListener('input',scheduleRenderPoster)
      $('#'+id)?.addEventListener('change',renderPoster)
    }
    for(const id of ['posterFrame','posterFont','posterPalette','posterGlow','posterScale','posterSecSplit','posterSecRhythm','posterSecLexicon','posterSecBadges']){
      $('#'+id)?.addEventListener('change',renderPoster)
    }
    for(const btn of document.querySelectorAll('[data-poster-theme]')){
      btn.addEventListener('click',()=>{
        currentTheme=btn.dataset.posterTheme
        for(const b of document.querySelectorAll('[data-poster-theme]')){
          b.setAttribute('aria-pressed',String(b===btn))
        }
        renderPoster()
      })
    }
    $('#posterResetStyle')?.addEventListener('click',resetVisualPrefs)
    $('#posterZoomToggle')?.addEventListener('click',e=>{
      const wrap=$('.posterPreviewWrap')
      if(!wrap) return
      const next=!wrap.classList.contains('zoomed')
      wrap.classList.toggle('zoomed',next)
      e.currentTarget.setAttribute('aria-pressed',String(next))
      e.currentTarget.textContent=next?'适应画框':'放大细看'
    })
    $('#posterExportSVG')?.addEventListener('click',()=>{
      if(!currentSVG) return
      download(new Blob([currentSVG],{type:'image/svg+xml'}),`LovePaper-${currentYear}年度回忆海报.svg`)
    })
    $('#posterExportPNG')?.addEventListener('click',async()=>{
      if(!currentSVG) return
      const statusEl=$('#annualPosterStatus')
      const scale=Number($('#posterScale')?.value||2)===3?3:2
      const {w,h}=parseDimensions(currentSVG)
      if(statusEl) statusEl.textContent=`正在渲染 ${w*scale}×${h*scale} 高清海报 PNG…`
      try{
        await exportPosterPNG(currentSVG,`LovePaper-${currentYear}年度回忆海报.png`,scale)
        if(statusEl) statusEl.textContent=`${currentYear} 年度回忆海报已导出 ${w*scale}×${h*scale} PNG。`
      }catch{
        if(statusEl) statusEl.textContent='导出 PNG 失败，请尝试导出 SVG。'
      }
    })
    $('#posterExportDual')?.addEventListener('click',async()=>{
      const ctx=getContext()
      if(!ctx?.days?.length || !currentYear) return
      const statusEl=$('#annualPosterStatus')
      const btn=$('#posterExportDual')
      btn.disabled=true
      try{
        const stats=computeAnnualStats({
          year:currentYear,
          days:ctx.days,
          distribution:ctx.distribution,
          events:ctx.events,
          gap:ctx.gap,
          media:ctx.media,
          measured:ctx.measured
        })
        const wrapped=cache.get(currentYear)??null
        const opts=readOptions(wrapped)
        const colors=resolvePair(opts.palette||'sync',POSTER_THEMES[opts.theme]?opts.theme:'warm',opts.colors)
        const shareData={
          total:stats.total,
          personal:stats.personal,
          outgoing:stats.outgoing,
          incoming:stats.incoming,
          unknown:stats.unknown,
          activeDays:stats.activeDays,
          streak:stats.streak,
          peak:stats.peakCount,
          voiceCount:stats.voiceCount,
          callCount:stats.callCount,
          hours:stats.hours,
          period:`${stats.firstDay.replaceAll('-','.')} — ${stats.lastDay.replaceAll('-','.')}`,
          headline:(opts.headline||'').trim()||`${stats.year} 年，把日常写成了长信`,
          dedication:(opts.dedication||'').trim()||'把普通的日子，认真收藏。',
          topWords:(wrapped?.words?.clouds?.[0]??[]).slice(0,5),
          topEmojis:(wrapped?.words?.topEmojis??[]).slice(0,4)
        }
        if(statusEl) statusEl.textContent='正在渲染桌面端 1920×1080 与手机端 1080×1920 双端分享图…'
        const mobileSvg=buildShareCardSVG({...shareData,badge:`ANNUAL SHARE · ${stats.year}`},{...opts,colors,mode:'mobile'})
        await exportPosterPNG(mobileSvg,`LovePaper-${currentYear}手机分享图-1080x1920.png`,3)
        await new Promise(r=>setTimeout(r,140))
        const desktopSvg=buildShareCardSVG({...shareData,badge:`ANNUAL SHARE · ${stats.year}`},{...opts,colors,mode:'desktop'})
        await exportPosterPNG(desktopSvg,`LovePaper-${currentYear}桌面分享图-1920x1080.png`,3)
        if(statusEl) statusEl.textContent=`已导出双端适配分享图：${currentYear} 手机端 1080×1920 与桌面端 1920×1080 PNG。`
      }catch{
        if(statusEl) statusEl.textContent='双端分享图导出失败，请稍后重试。'
      }finally{
        btn.disabled=false
      }
    })
    if(typeof document!=='undefined'){
      for(const ev of ['colors-change','labels-change']){
        document.addEventListener(ev,()=>{
          const box=$('#annualPosterPanel')
          if(box && !box.hidden) renderPoster()
        })
      }
    }
  }

  return {setup,open,clear,refresh:()=>{if(!$('#annualPosterPanel')?.hidden) renderPoster()}}
}
