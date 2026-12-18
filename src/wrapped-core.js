export const DEFAULT_SIDE_LABELS={me:'我',other:'收到'}

export const EXPORT_FONT_STACKS={
  editorial:{
    display:"Georgia,'Noto Serif SC','Noto Serif CJK SC','Source Han Serif SC','Songti SC','STSong','PingFang SC','Microsoft YaHei',serif",
    body:"'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC','Source Han Sans SC',system-ui,sans-serif",
    italic:true
  },
  serif:{
    display:"Georgia,'Noto Serif SC','Noto Serif CJK SC','Source Han Serif SC','Songti SC','STSong','PingFang SC','Microsoft YaHei',serif",
    body:"'Noto Serif SC','Noto Serif CJK SC','Source Han Serif SC','Songti SC','STSong','PingFang SC','Microsoft YaHei',Georgia,serif",
    italic:false
  },
  sans:{
    display:"'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC','Source Han Sans SC',system-ui,sans-serif",
    body:"'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC','Source Han Sans SC',system-ui,sans-serif",
    italic:false
  }
}

export function normalizeSideLabels(input){
  const clean=(v,fallback)=>{
    const s=typeof v==='string'?v.trim().slice(0,16):''
    return s||fallback
  }
  return {
    me:clean(input?.me,DEFAULT_SIDE_LABELS.me),
    other:clean(input?.other,DEFAULT_SIDE_LABELS.other)
  }
}

export function getSideLabels(){
  if(typeof document==='undefined') return normalizeSideLabels()
  return normalizeSideLabels({
    me:document.querySelector('#labelMe')?.value,
    other:document.querySelector('#labelOther')?.value
  })
}

export const WRAPPED_THEMES={
  warm:{
    key:'warm',
    label:'典藏暖纸',
    bg:'#faf8f2',
    surface:'#fffdf9',
    wash:'#ebccd4',
    ink:'#233c38',
    muted:'#5b6b66',
    rule:'#dfd8cb',
    accent:'#964d42',
    track:'#efede6',
    heartFill:'#fdf1f3',
    heartStroke:'#efd7dc',
    longBg:'#ede7da'
  },
  gallery:{
    key:'gallery',
    label:'素笺画报',
    bg:'#fcfcfa',
    surface:'#ffffff',
    wash:'#e5ddd3',
    ink:'#1a1d1c',
    muted:'#5d6360',
    rule:'#e2e0da',
    accent:'#a13e33',
    track:'#f0efea',
    heartFill:'#f7f3ef',
    heartStroke:'#e4dbd1',
    longBg:'#ecebe6'
  },
  celadon:{
    key:'celadon',
    label:'月白青瓷',
    bg:'#f4f7f5',
    surface:'#fcfefd',
    wash:'#cde0db',
    ink:'#1d3834',
    muted:'#546b67',
    rule:'#d5e0dc',
    accent:'#2c6459',
    track:'#e6ece9',
    heartFill:'#eef5f3',
    heartStroke:'#cfe0db',
    longBg:'#e4ece9'
  },
  midnight:{
    key:'midnight',
    label:'夜读墨韵',
    bg:'#1b2624',
    surface:'#22302d',
    wash:'#6e4950',
    ink:'#f3ede2',
    muted:'#b8c1bc',
    rule:'#354642',
    accent:'#e09b8f',
    track:'#2d3c39',
    heartFill:'#292226',
    heartStroke:'#5c3d45',
    longBg:'#121a18'
  }
}

export function resolveWrappedTheme(key,paletteColors=['#356a90','#b84969']){
  const theme=WRAPPED_THEMES[key]||WRAPPED_THEMES.warm
  let [blue,rose]=paletteColors
  if(theme.key==='midnight'){
    if(blue==='#356a90') blue='#7aa8c7'
    else if(blue==='#2b6456') blue='#6cb09e'
    else if(blue==='#4a588a') blue='#8d9bd1'
    if(rose==='#b84969') rose='#d88598'
    else if(rose==='#b35c6b') rose='#dc929f'
    else if(rose==='#bf7442') rose='#e2a072'
  }
  return {theme,blue,rose}
}

export function longPosterWidths(preferred=1020){
  const base=Math.max(480,Math.min(1200,Math.round(Number(preferred)||1020)))
  return [...new Set([base,Math.min(base,720),Math.min(base,540)])]
}

export function computeSlideTransition(fromIdx,toIdx,total){
  if(!total || total<=0) return {index:0,direction:'open',progress:0}
  const index=Math.max(0,Math.min(total-1,Number(toIdx)||0))
  const direction=fromIdx===null||fromIdx===undefined||fromIdx===index?'open':(index>fromIdx?'next':'prev')
  const progress=(index+1)/total
  return {index,direction,progress}
}

const shareEsc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const shareFmt=n=>Number(n||0).toLocaleString('en-US')

function shareUnits(s){
  let u=0
  for(const ch of String(s??'')){
    const cp=ch.codePointAt(0)
    if(ch===' ') u+=0.3
    else if(cp>0x2e80) u+=1.0
    else u+=0.58
  }
  return u
}

function shareFit(s,basePx,maxW,minPx=9.5){
  const u=shareUnits(s)
  if(!u) return basePx
  return Number(Math.max(minPx,Math.min(basePx,maxW/u)).toFixed(1))
}

function shareClip(s,maxUnits){
  const str=String(s??'')
  if(shareUnits(str)<=maxUnits) return str
  let out='',u=0
  for(const ch of str){
    const cu=ch===' '?0.3:(ch.codePointAt(0)>0x2e80?1.0:0.58)
    if(u+cu>maxUnits-1) return out+'…'
    out+=ch;u+=cu
  }
  return out
}

export function buildShareCardSVG(data={},opts={}){
  const mode=opts.mode==='desktop'?'desktop':'mobile'
  const {theme,blue,rose}=resolveWrappedTheme(opts.theme,opts.colors||['#356a90','#b84969'])
  const fontCfg=EXPORT_FONT_STACKS[opts.fontStyle]||EXPORT_FONT_STACKS.editorial
  const dispFont=shareEsc(fontCfg.display)
  const bodyFont=shareEsc(fontCfg.body)
  const labels=normalizeSideLabels(opts.labels)
  const showGlow=opts.glow!==false

  const total=Number(data.total||0)
  const personal=Number(data.personal??total)
  const outgoing=Number(data.outgoing||0)
  const incoming=Number(data.incoming??Math.max(0,personal-outgoing))
  const unknown=Boolean(data.unknown || !personal)
  const activeDays=Number(data.activeDays||0)
  const streak=Number(data.streak||0)
  const peak=Number(data.peak||0)
  const voiceCalls=Number(data.voiceCount||0)+Number(data.callCount||0)
  const period=shareClip(data.period||'',34)
  const headline=shareClip((opts.headline||data.headline||'').trim()||'这一段认真留下的对话记录',26)
  const dedication=shareClip((opts.dedication||data.dedication||'').trim()||'把普通的日子，认真收藏。',28)
  const badge=shareClip(data.badge||(mode==='desktop'?'DESKTOP ARCHIVE · 16:9':'MOBILE ARCHIVE · 9:16'),32)
  const meOutLabel=labels.me==='我'?'我发出':labels.me
  const ratioOut=personal?(100*outgoing/personal).toFixed(1):'0.0'
  const ratioIn=personal?(100*incoming/personal).toFixed(1):'0.0'

  const hoursRaw=Array.isArray(data.hours)&&data.hours.length===24?data.hours:Array(24).fill(0)
  const hMax=Math.max(1,...hoursRaw)
  const peakHourVal=Math.max(0,...hoursRaw)
  const peakHour=peakHourVal?hoursRaw.indexOf(peakHourVal):0
  const peakHourStr=`${String(peakHour).padStart(2,'0')}:00`

  const topWords=(data.topWords||[]).slice(0,5)
  const topEmojis=(data.topEmojis||[]).slice(0,4)

  if(mode==='desktop'){
    const W=640,H=360
    const wash=showGlow?`<rect width="${W}" height="${H}" fill="url(#shareWashD)" rx="14"/>`:''
    const barW=272
    const wOut=unknown?0:(outgoing===0?0:incoming===0?barW:Math.max(6,Math.min(barW-8,Math.round(barW*outgoing/personal))))
    const hBars=hoursRaw.map((n,h)=>{
      const bx=368+h*10
      const bh=n?Math.max(3,Math.round(n/hMax*54)):2
      const fill=n===0?theme.rule:(h===peakHour&&n>0?theme.accent:blue)
      return `<rect x="${bx}" y="${150-bh}" width="6.8" height="${bh}" rx="2" fill="${fill}" opacity="${n?0.9:0.55}"/>`
    }).join('')
    const wordsText=topWords.length
      ?shareClip(topWords.map(w=>typeof w==='string'?w:w.word).join(' · '),22)
      :'全本地离线统计 · 高频记忆词随选区即时生成'
    const emojiLine=topEmojis.length
      ?topEmojis.map(e=>`${e.emoji}×${shareFmt(e.counts?.[0]??e.count??0)}`).join('   ')
      :'暂无 Emoji 统计'

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${bodyFont}">
<defs><radialGradient id="shareWashD" cx="100%" cy="0%" r="58%"><stop offset="0%" stop-color="${theme.wash}" stop-opacity="0.45"/><stop offset="100%" stop-color="${theme.wash}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="${theme.bg}" rx="14"/>
${wash}
<rect x="14" y="14" width="612" height="332" fill="none" stroke="${theme.rule}" rx="9"/>
<text x="32" y="42" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-weight="700" font-size="18" fill="${theme.ink}">Love<tspan fill="${theme.accent}">Paper</tspan></text>
<text x="152" y="41" font-size="10.5" fill="${theme.muted}">${shareEsc(period)}</text>
<text x="608" y="41" text-anchor="end" font-size="10" letter-spacing="1.4" fill="${theme.accent}">${shareEsc(badge)}</text>
<line x1="32" y1="54" x2="608" y2="54" stroke="${theme.rule}"/>

<text x="32" y="80" font-family="${dispFont}" font-size="${shareFit(headline,14.5,296,11)}" fill="${theme.accent}">${shareEsc(headline)}</text>
<text x="32" y="132" font-family="${dispFont}" font-weight="700" font-size="44" fill="${theme.ink}">${shareEsc(shareFmt(total))}<tspan font-family="${bodyFont}" font-weight="400" font-size="13" fill="${theme.muted}"> 条消息</tspan></text>
<text x="32" y="153" font-size="11.5" fill="${theme.muted}">非系统消息 ${shareEsc(shareFmt(personal))} 条 · 日均 ${activeDays?shareEsc((total/activeDays).toFixed(1)):'0'} 条</text>

${!unknown?`
<text x="32" y="182" font-size="11" font-weight="600" fill="${blue}">${shareEsc(meOutLabel)} ${ratioOut}%</text>
<text x="304" y="182" text-anchor="end" font-size="11" font-weight="600" fill="${rose}">${shareEsc(labels.other)} ${ratioIn}%</text>
<rect x="32" y="189" width="${barW}" height="10" rx="5" fill="${theme.track}"/>
${wOut>0?`<rect x="32" y="189" width="${wOut}" height="10" rx="5" fill="${blue}"/>`:''}
${incoming>0?`<rect x="${wOut?32+wOut+2:32}" y="189" width="${Math.max(4,wOut?barW-wOut-2:barW)}" height="10" rx="5" fill="${rose}"/>`:''}
`:`<text x="32" y="196" font-size="11.5" fill="${theme.muted}">按发送者汇总（未区分收发方向）</text>`}

<rect x="32" y="216" width="272" height="92" rx="8" fill="${theme.surface}" stroke="${theme.rule}"/>
<line x1="168" y1="226" x2="168" y2="298" stroke="${theme.rule}"/>
<line x1="44" y1="262" x2="292" y2="262" stroke="${theme.rule}"/>
<text x="100" y="236" text-anchor="middle" font-size="10" fill="${theme.muted}">活跃陪伴</text>
<text x="100" y="253" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="14" fill="${theme.ink}">${shareEsc(shareFmt(activeDays))} 天</text>
<text x="236" y="236" text-anchor="middle" font-size="10" fill="${theme.muted}">最长连续</text>
<text x="236" y="253" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="14" fill="${theme.ink}">${shareEsc(shareFmt(streak))} 天</text>
<text x="100" y="280" text-anchor="middle" font-size="10" fill="${theme.muted}">单日最高</text>
<text x="100" y="297" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="14" fill="${theme.ink}">${shareEsc(shareFmt(peak))} 条</text>
<text x="236" y="280" text-anchor="middle" font-size="10" fill="${theme.muted}">语音与通话</text>
<text x="236" y="297" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="14" fill="${theme.ink}">${shareEsc(shareFmt(voiceCalls))} 次</text>

<line x1="336" y1="68" x2="336" y2="308" stroke="${theme.rule}"/>
<text x="368" y="80" font-family="${dispFont}" font-size="13.5" fill="${theme.ink}">24 小时作息指纹</text>
<text x="608" y="80" text-anchor="end" font-size="11" fill="${theme.muted}">峰值 ${shareEsc(peakHourStr)}</text>
<line x1="368" y1="150" x2="606" y2="150" stroke="${theme.rule}"/>
${hBars}
<text x="368" y="164" font-size="9.5" fill="${theme.muted}">00h</text>
<text x="488" y="164" text-anchor="middle" font-size="9.5" fill="${theme.muted}">12h</text>
<text x="606" y="164" text-anchor="end" font-size="9.5" fill="${theme.muted}">23h</text>

<line x1="368" y1="180" x2="608" y2="180" stroke="${theme.rule}"/>
<text x="368" y="202" font-family="${dispFont}" font-size="13.5" fill="${theme.ink}">高频词与表情印记</text>
<text x="368" y="226" font-size="${shareFit(wordsText,12.5,240,10)}" font-weight="600" fill="${theme.ink}">${shareEsc(wordsText)}</text>
<text x="368" y="254" font-size="12" fill="${theme.muted}">${shareEsc(emojiLine)}</text>
<rect x="368" y="270" width="240" height="38" rx="7" fill="${theme.surface}" stroke="${theme.rule}"/>
<text x="380" y="294" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-size="${shareFit('“'+dedication+'”',12,216,9.5)}" fill="${theme.ink}">“${shareEsc(dedication)}”</text>

<line x1="32" y1="322" x2="608" y2="322" stroke="${theme.rule}"/>
<text x="32" y="338" font-size="10" fill="${theme.muted}">LovePaper · 本地离线生成 · 桌面宽屏分享图</text>
<text x="608" y="338" text-anchor="end" font-family="${dispFont}" font-style="italic" font-size="10" fill="${theme.accent}">Every Message Tells a Story.</text>
</svg>`
  }

  // Mobile 9:16 (360 x 640)
  const W=360,H=640
  const wash=showGlow?`<rect width="${W}" height="${H}" fill="url(#shareWashM)" rx="14"/>`:''
  const barW=304
  const wOut=unknown?0:(outgoing===0?0:incoming===0?barW:Math.max(6,Math.min(barW-8,Math.round(barW*outgoing/personal))))
  const hBars=hoursRaw.map((n,h)=>{
    const bx=28+h*12.7
    const bh=n?Math.max(3,Math.round(n/hMax*46)):2
    const fill=n===0?theme.rule:(h===peakHour&&n>0?theme.accent:blue)
    return `<rect x="${bx.toFixed(1)}" y="${448-bh}" width="8.5" height="${bh}" rx="2.5" fill="${fill}" opacity="${n?0.9:0.55}"/>`
  }).join('')
  const wordsText=topWords.length
    ?shareClip(topWords.map(w=>typeof w==='string'?w:w.word).join(' · '),22)
    :'高频记忆词随当前选区即时汇总'
  const emojiLine=topEmojis.length
    ?topEmojis.map(e=>`${e.emoji}×${shareFmt(e.counts?.[0]??e.count??0)}`).join('  ')
    :'当前选区暂无 Emoji 记录'

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${bodyFont}">
<defs><radialGradient id="shareWashM" cx="100%" cy="0%" r="54%"><stop offset="0%" stop-color="${theme.wash}" stop-opacity="0.45"/><stop offset="100%" stop-color="${theme.wash}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="${theme.bg}" rx="14"/>
${wash}
<rect x="12" y="12" width="336" height="616" fill="none" stroke="${theme.rule}" rx="10"/>
<text x="28" y="40" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-weight="700" font-size="16" fill="${theme.ink}">Love<tspan fill="${theme.accent}">Paper</tspan></text>
<text x="332" y="39" text-anchor="end" font-size="10" letter-spacing="1.2" fill="${theme.accent}">${shareEsc(badge)}</text>
<text x="28" y="59" font-size="11" fill="${theme.muted}">${shareEsc(period)}</text>
<line x1="28" y1="70" x2="332" y2="70" stroke="${theme.rule}"/>

<text x="28" y="98" font-family="${dispFont}" font-size="${shareFit(headline,15.5,304,11.5)}" fill="${theme.accent}">${shareEsc(headline)}</text>
<text x="28" y="152" font-family="${dispFont}" font-weight="700" font-size="46" fill="${theme.ink}">${shareEsc(shareFmt(total))}</text>
<text x="28" y="176" font-size="12.5" fill="${theme.muted}">条消息记录 · 非系统对话 ${shareEsc(shareFmt(personal))} 条</text>

${!unknown?`
<text x="28" y="206" font-size="11.5" font-weight="600" fill="${blue}">${shareEsc(meOutLabel)} ${ratioOut}%</text>
<text x="332" y="206" text-anchor="end" font-size="11.5" font-weight="600" fill="${rose}">${shareEsc(labels.other)} ${ratioIn}%</text>
<rect x="28" y="214" width="${barW}" height="12" rx="6" fill="${theme.track}"/>
${wOut>0?`<rect x="28" y="214" width="${wOut}" height="12" rx="6" fill="${blue}"/>`:''}
${incoming>0?`<rect x="${wOut?28+wOut+2:28}" y="214" width="${Math.max(4,wOut?barW-wOut-2:barW)}" height="12" rx="6" fill="${rose}"/>`:''}
`:`<text x="28" y="216" font-size="12" fill="${theme.muted}">按发送者汇总（未区分收发方向）</text>`}

<rect x="28" y="242" width="304" height="126" rx="10" fill="${theme.surface}" stroke="${theme.rule}"/>
<line x1="180" y1="256" x2="180" y2="354" stroke="${theme.rule}"/>
<line x1="44" y1="305" x2="316" y2="305" stroke="${theme.rule}"/>
<text x="104" y="268" text-anchor="middle" font-size="11" fill="${theme.muted}">活跃天数</text>
<text x="104" y="291" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="19" fill="${theme.ink}">${shareEsc(shareFmt(activeDays))} 天</text>
<text x="256" y="268" text-anchor="middle" font-size="11" fill="${theme.muted}">最长连续</text>
<text x="256" y="291" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="19" fill="${theme.ink}">${shareEsc(shareFmt(streak))} 天</text>
<text x="104" y="328" text-anchor="middle" font-size="11" fill="${theme.muted}">单日最高</text>
<text x="104" y="351" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="19" fill="${theme.ink}">${shareEsc(shareFmt(peak))} 条</text>
<text x="256" y="328" text-anchor="middle" font-size="11" fill="${theme.muted}">语音与通话</text>
<text x="256" y="351" text-anchor="middle" font-family="${dispFont}" font-weight="700" font-size="19" fill="${theme.ink}">${shareEsc(shareFmt(voiceCalls))} 次</text>

<text x="28" y="392" font-family="${dispFont}" font-size="14" fill="${theme.ink}">24 小时作息指纹</text>
<text x="332" y="392" text-anchor="end" font-size="11" fill="${theme.muted}">最活跃 ${shareEsc(peakHourStr)}</text>
<line x1="28" y1="448" x2="332" y2="448" stroke="${theme.rule}"/>
${hBars}
<text x="28" y="463" font-size="9.5" fill="${theme.muted}">00h</text>
<text x="180" y="463" text-anchor="middle" font-size="9.5" fill="${theme.muted}">12h</text>
<text x="332" y="463" text-anchor="end" font-size="9.5" fill="${theme.muted}">23h</text>

<line x1="28" y1="478" x2="332" y2="478" stroke="${theme.rule}"/>
<text x="28" y="502" font-family="${dispFont}" font-size="14" fill="${theme.ink}">高频记忆词与常用表情</text>
<text x="28" y="528" font-size="${shareFit(wordsText,13,304,10.5)}" font-weight="600" fill="${theme.ink}">${shareEsc(wordsText)}</text>
<text x="28" y="553" font-size="12.5" fill="${theme.muted}">${shareEsc(emojiLine)}</text>

<line x1="28" y1="572" x2="332" y2="572" stroke="${theme.rule}"/>
<text x="28" y="594" font-family="${dispFont}" ${fontCfg.italic?'font-style="italic" ':''}font-size="${shareFit('“'+dedication+'”',12,304,9.5)}" fill="${theme.ink}">“${shareEsc(dedication)}”</text>
<text x="28" y="614" font-size="10" fill="${theme.muted}">LovePaper · 手机竖屏分享图 · 全本地生成</text>
</svg>`
}
