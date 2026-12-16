#!/usr/bin/env node
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {inspectFile} from '../src/file.js'
import {analyze} from '../src/analyze.js'
import {distribute} from '../src/distribution.js'
import {timeline,habitDetails} from '../src/habits.js'
import {rhythm} from '../src/rhythm.js'
import {mediaIndex} from '../src/audio.js'
import {explore} from '../src/memories.js'
import {stories} from '../src/stories.js'
import {availableYears,computeAnnualStats,buildAnnualPosterSVG,POSTER_THEMES,POSTER_PALETTES} from '../src/annual-poster.js'

const VALID_GAPS=new Set([30,60,120])
const VALID_FRAMES=new Set(['hairline','double','minimal'])
const VALID_FONTS=new Set(['editorial','serif','sans'])

export function parseCliArgs(argv=[]){
  const opts={
    input:null,
    out:null,
    poster:null,
    from:null,
    until:null,
    year:null,
    gap:60,
    theme:'warm',
    palette:'sync',
    frame:'hairline',
    fontStyle:'editorial',
    glow:true,
    headline:'',
    signature:'',
    dedication:'',
    includeStories:false,
    includeWords:true,
    includeAuthors:false,
    help:false
  }
  for(let i=0;i<argv.length;i++){
    const a=argv[i]
    const next=()=>argv[++i]
    if(a==='-h'||a==='--help') opts.help=true
    else if(a==='--stories') opts.includeStories=true
    else if(a==='--no-words') opts.includeWords=false
    else if(a==='--include-authors') opts.includeAuthors=true
    else if(a==='--no-glow') opts.glow=false
    else if(a==='--out'&&argv[i+1]) opts.out=next()
    else if(a.startsWith('--out=')) opts.out=a.slice(6)
    else if(a==='--poster'&&argv[i+1]) opts.poster=next()
    else if(a.startsWith('--poster=')) opts.poster=a.slice(9)
    else if(a==='--from'&&argv[i+1]) opts.from=next()
    else if(a.startsWith('--from=')) opts.from=a.slice(7)
    else if(a==='--until'&&argv[i+1]) opts.until=next()
    else if(a.startsWith('--until=')) opts.until=a.slice(8)
    else if(a==='--year'&&argv[i+1]) opts.year=next()
    else if(a.startsWith('--year=')) opts.year=a.slice(7)
    else if(a==='--gap'&&argv[i+1]) opts.gap=Number(next())
    else if(a.startsWith('--gap=')) opts.gap=Number(a.slice(6))
    else if(a==='--theme'&&argv[i+1]) opts.theme=next()
    else if(a.startsWith('--theme=')) opts.theme=a.slice(8)
    else if(a==='--palette'&&argv[i+1]) opts.palette=next()
    else if(a.startsWith('--palette=')) opts.palette=a.slice(10)
    else if(a==='--frame'&&argv[i+1]) opts.frame=next()
    else if(a.startsWith('--frame=')) opts.frame=a.slice(8)
    else if(a==='--font'&&argv[i+1]) opts.fontStyle=next()
    else if(a.startsWith('--font=')) opts.fontStyle=a.slice(7)
    else if(a==='--headline'&&argv[i+1]) opts.headline=next()
    else if(a.startsWith('--headline=')) opts.headline=a.slice(11)
    else if(a==='--signature'&&argv[i+1]) opts.signature=next()
    else if(a.startsWith('--signature=')) opts.signature=a.slice(12)
    else if(a==='--dedication'&&argv[i+1]) opts.dedication=next()
    else if(a.startsWith('--dedication=')) opts.dedication=a.slice(13)
    else if(!a.startsWith('-') && !opts.input) opts.input=a
    else throw new Error('UNKNOWN_ARGUMENT: '+a)
  }
  if(!VALID_GAPS.has(opts.gap)) throw new Error('INVALID_GAP: expected 30, 60, or 120')
  if(!POSTER_THEMES[opts.theme]) throw new Error('INVALID_THEME: '+opts.theme)
  if(!POSTER_PALETTES[opts.palette]) throw new Error('INVALID_PALETTE: '+opts.palette)
  if(!VALID_FRAMES.has(opts.frame)) throw new Error('INVALID_FRAME: '+opts.frame)
  if(!VALID_FONTS.has(opts.fontStyle)) throw new Error('INVALID_FONT: '+opts.fontStyle)
  return opts
}

function parseDateBound(dateStr,endOfDay=false){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error('INVALID_DATE: '+dateStr)
  const ms=Date.parse(dateStr+'T00:00:00+08:00')
  if(!Number.isFinite(ms)) throw new Error('INVALID_DATE: '+dateStr)
  return endOfDay?ms+86400000:ms
}

const isoUtc8=ms=>ms==null?null:new Date(ms+28800000).toISOString().slice(0,10)

export async function analyzeArchiveBytes(bytes,options={}){
  const opts={...parseCliArgs([]),...options}
  const blob=new Blob([bytes])
  const parsed=await inspectFile(blob)
  const messages=parsed.batch.messages.slice().sort((a,b)=>a.at-b.at||a.index-b.index)

  const fromMs=opts.from?parseDateBound(opts.from,false):-Infinity
  const untilMs=opts.until?parseDateBound(opts.until,true):Infinity
  if(!(fromMs<untilMs)) throw new Error('INVALID_DATE_RANGE')

  const scoped=messages.filter(m=>m.at>=fromMs && m.at<untilMs)
  const overview=analyze(scoped,{offsetMinutes:480})
  const dailyEntries=Object.entries(overview.daily).sort(([a],[b])=>a.localeCompare(b))
  const distribution=distribute(scoped)
  const events=timeline(scoped)
  const media=mediaIndex(scoped)

  const startSec=scoped.length?Math.floor(scoped[0].at/1000):0
  const endSec=scoped.length?Math.floor(scoped.at(-1).at/1000)+1:1
  const rhythmSummary=scoped.length?rhythm(events,startSec,endSec):null
  const habits=scoped.length?habitDetails(events,opts.gap,startSec,endSec):null

  const personal=scoped.filter(m=>m.kind!=='system')
  const outgoingCount=personal.filter(m=>m.outgoing===true).length
  const incomingCount=personal.filter(m=>m.outgoing===false).length
  const unknownDirectionCount=personal.filter(m=>typeof m.outgoing!=='boolean').length

  const years=availableYears(dailyEntries)
  let targetYear=opts.year?String(opts.year):''
  if(!targetYear && years.length){
    targetYear=[...years].sort((a,b)=>b.total-a.total||b.year.localeCompare(a.year))[0].year
  }

  let annualStats=null
  let annualWrapped=null
  let posterSVG=null

  if(targetYear && years.some(y=>y.year===targetYear)){
    const yFrom=Date.parse(targetYear+'-01-01T00:00:00+08:00')
    const yUntil=Date.parse((Number(targetYear)+1)+'-01-01T00:00:00+08:00')
    annualStats=computeAnnualStats({
      year:targetYear,
      days:dailyEntries,
      distribution,
      events,
      gap:opts.gap,
      media
    })
    annualWrapped=opts.includeWords
      ? explore(scoped,{mode:'wrapped',from:yFrom,until:yUntil,options:{filter:true}})
      : {words:{groups:[],clouds:[[],[],[],[]],shared:[],contrast:[],topEmojis:[]},topics:[],milestones:null}

    if(opts.poster || opts.includePosterSVG){
      posterSVG=buildAnnualPosterSVG(annualStats,{
        theme:opts.theme,
        palette:opts.palette,
        frame:opts.frame,
        fontStyle:opts.fontStyle,
        glow:opts.glow,
        headline:opts.headline,
        signature:opts.signature,
        dedication:opts.dedication,
        wrapped:annualWrapped
      })
    }
  }

  const peakDayEntry=dailyEntries.reduce((best,cur)=>!best||cur[1]>best[1]?cur:best,null)
  const report={
    format:parsed.format,
    needsReview:parsed.needsReview,
    issues:[...new Set(parsed.batch.issues.map(i=>i.code))],
    checks:parsed.checks,
    range:{
      from:opts.from||isoUtc8(overview.first),
      until:opts.until||isoUtc8(overview.last)
    },
    overview:{
      total:overview.total,
      personal:personal.length,
      system:overview.kinds.system??0,
      outgoing:outgoingCount,
      incoming:incomingCount,
      unknownDirection:unknownDirectionCount,
      characters:overview.characters,
      activeDays:overview.activeDays,
      peakDay:peakDayEntry?{date:peakDayEntry[0],count:peakDayEntry[1]}:null,
      kinds:overview.kinds,
      hours:overview.hours,
      voiceCount:media.voiceDates.length,
      callCount:media.calls.length,
      participantCount:Object.keys(overview.authors).length
    },
    habits:habits?{
      gapMinutes:opts.gap,
      sessions:habits.sessions,
      longestSession:habits.longest,
      switches:habits.switches,
      medianSwitchSeconds:habits.median,
      sentFirst:habits.sentFirst
    }:null,
    rhythm:rhythmSummary?{
      peakHour:rhythmSummary.hours.reduce((best,col,h)=>col.reduce((a,b)=>a+b,0)>best.count?{hour:h,count:col.reduce((a,b)=>a+b,0)}:best,{hour:0,count:-1}),
      weekdays:rhythmSummary.weekdays
    }:null,
    years,
    annual:annualStats?{
      year:annualStats.year,
      total:annualStats.total,
      personal:annualStats.personal,
      outgoing:annualStats.outgoing,
      incoming:annualStats.incoming,
      activeDays:annualStats.activeDays,
      streak:annualStats.streak,
      peakDay:annualStats.peakDay,
      peakCount:annualStats.peakCount,
      peakMonth:annualStats.peakMonth,
      peakHour:annualStats.peakHour,
      nightTotal:annualStats.nightTotal,
      topWords:opts.includeWords?(annualWrapped?.words?.clouds?.[0]?.slice(0,15).map(w=>({word:w.word,count:w.counts[0]}))??[]):[],
      topEmojis:opts.includeWords?(annualWrapped?.words?.topEmojis?.slice(0,8).map(e=>({emoji:e.emoji,count:e.counts[0]}))??[]):[]
    }:null
  }

  if(opts.includeAuthors){
    report.overview.authors=overview.authors
  }
  if(opts.includeStories && scoped.length){
    report.stories=stories(scoped,{gap:opts.gap}).slice(0,25).map(s=>({
      when:s.when,
      group:s.group,
      title:s.title,
      body:s.body,
      rule:s.rule
    }))
  }

  return {report,posterSVG}
}

export async function runCli(argv=process.argv.slice(2)){
  const opts=parseCliArgs(argv)
  if(opts.help || !opts.input){
    console.log([
      'LovePaper Offline Chat Archive Analyzer (local, zero network)',
      '',
      'Usage:',
      '  node scripts/analyze-archive.js <file.json|jsonl|csv|zip> [options]',
      '',
      'Options:',
      '  --from <YYYY-MM-DD>      Filter start date (UTC+8)',
      '  --until <YYYY-MM-DD>     Filter end date (UTC+8)',
      '  --gap <30|60|120>        Session split gap minutes (default: 60)',
      '  --year <YYYY>            Annual summary & poster target year',
      '  --poster <out.svg>       Write Annual Memory Poster SVG to file',
      '  --out <report.json>      Write sanitized JSON summary to file',
      '  --theme <warm|gallery|celadon|midnight>',
      '  --palette <sync|retro|forest|twilight>',
      '  --frame <hairline|double|minimal>',
      '  --font <editorial|serif|sans>',
      '  --headline <text>        Optional poster headline',
      '  --signature <text>       Optional poster signature',
      '  --dedication <text>      Optional poster dedication',
      '  --stories                Include offline milestone story cards (no raw text)',
      '  --no-words               Skip top words and emojis extraction',
      '  --include-authors        Include raw author identifiers in JSON report'
    ].join('\n'))
    return null
  }

  const inputPath=resolve(opts.input)
  let bytes
  try{
    bytes=readFileSync(inputPath)
  }catch(err){
    throw new Error(`找不到或无法读取文件：${inputPath}（${err?.code||'READ_ERROR'}）`)
  }
  const {report,posterSVG}=await analyzeArchiveBytes(bytes,opts)

  if(opts.poster){
    if(!posterSVG){
      const avail=report.years.map(y=>y.year).join(', ')||'无'
      throw new Error(`未找到年份 ${opts.year||''} 的聊天记录（文件中可选年份：${avail}）`)
    }
    const outPoster=resolve(opts.poster)
    mkdirSync(dirname(outPoster),{recursive:true})
    writeFileSync(outPoster,posterSVG,'utf8')
  }
  if(opts.out){
    const outReport=resolve(opts.out)
    mkdirSync(dirname(outReport),{recursive:true})
    writeFileSync(outReport,JSON.stringify(report,null,2),'utf8')
  }else{
    console.log(JSON.stringify(report,null,2))
  }
  return {report,posterSVG}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  runCli().catch(err=>{
    console.error('[lovepaper]',err?.message||err)
    process.exitCode=1
  })
}
