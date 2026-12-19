import {CATEGORY_LABELS} from './decisions-core.js'

const $=s=>document.querySelector(s)

let cachedCaps=null
let aiEnabled=false

export function isAiEnabled(){return aiEnabled}

export async function probeCapabilities(){
  if(cachedCaps) return cachedCaps
  if(typeof document!=='undefined' && document.querySelector('meta[name="lovepaper-mode"]')?.content==='static'){
    cachedCaps={backend:false,aiDecisions:false}
    aiEnabled=false
    return cachedCaps
  }
  try{
    const res=await fetch('./api/capabilities',{cache:'no-store'})
    const ct=res.headers.get('content-type')||''
    if(!res.ok || !ct.includes('application/json')){
      aiEnabled=false
      return {backend:false,aiDecisions:false}
    }
    const data=await res.json().catch(()=>null)
    cachedCaps={
      backend:Boolean(data?.backend),
      aiDecisions:Boolean(data?.backend && data?.aiDecisions)
    }
    aiEnabled=cachedCaps.aiDecisions
    return cachedCaps
  }catch{
    aiEnabled=false
    return {backend:false,aiDecisions:false}
  }
}

export function applyAiCapabilityUI(caps){
  const enabled=Boolean(caps?.aiDecisions)
  aiEnabled=enabled
  const studio=$('#decisionStudio')
  if(studio) studio.hidden=!enabled
  const storyScore=$('#storyScore')
  if(storyScore) storyScore.hidden=!enabled
  const scoreBtn=$('#scoreExcerpts')
  if(scoreBtn && !enabled) scoreBtn.hidden=true
  const order=$('#storyOrder')
  if(order && order.options?.[3]){
    order.options[3].hidden=!enabled
    order.options[3].disabled=!enabled
    if(!enabled && order.selectedIndex===3) order.selectedIndex=0
  }
}

export async function evaluateDecisions(items,mode='custom'){
  const res=await fetch('./api/decisions',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({mode,items})
  })
  const data=await res.json().catch(()=>({}))
  if(!res.ok) throw Error(data.error||'判定服务请求失败（HTTP '+res.status+'）')
  return data.results||[]
}

export function formatScoreMeta(dec){
  if(!dec) return ''
  const pct=dec.keepProbability!==null?Math.round(dec.keepProbability*100)+'%':'—'
  const score=dec.score!==null?dec.score.toFixed(2)+' / '+dec.maxScore:'—'
  const parts=[
    dec.categoryLabel||CATEGORY_LABELS.other,
    '纪念分 '+score,
    '收录推荐 '+pct
  ]
  if(dec.needsContextReview) parts.push('语境敏感 · 建议看前后文')
  return parts.join(' · ')
}

const SAMPLE_LINES=[
  '2025.12.20：今天是我们在一起一周年，谢谢你一直那么耐心陪着我 ❤️',
  '才没有想你呢，哼，只不过刚好路过买了你最爱的奶茶 🥺',
  '刚下班好累啊，好想现在就吃到热腾腾的火锅 🍲',
  '好的收到，快递放楼下丰巢了，取件码 8421',
  '凌晨两点还在改论文，还好有你在语音里陪着我，一下子就不慌了 🌙'
]

export function setupDecisionStudio({getExcerptItems}){
  const input=$('#decisionInput')
  const runBtn=$('#runDecisionBtn')
  const sampleBtn=$('#decisionLoadSample')
  const fromExcerptsBtn=$('#decisionLoadExcerpts')
  const clearBtn=$('#decisionClearBtn')
  const statusEl=$('#decisionStatus')
  const filtersEl=$('#decisionFilters')
  const listEl=$('#decisionResults')
  probeCapabilities().then(applyAiCapabilityUI)
  if(!input || !runBtn) return

  let scoredRows=[], activeFilter='all'

  function renderResults(){
    if(!listEl || !filtersEl) return
    filtersEl.replaceChildren()
    listEl.replaceChildren()
    if(!scoredRows.length) return

    const cats=[...new Set(scoredRows.map(r=>r.decision.category))]
    const makeTab=(key,label)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=label
      b.setAttribute('aria-pressed',String(activeFilter===key))
      b.onclick=()=>{activeFilter=key;renderResults()}
      filtersEl.append(b)
    }
    makeTab('all','全部 ('+scoredRows.length+')')
    for(const c of cats){
      const cnt=scoredRows.filter(r=>r.decision.category===c).length
      makeTab(c,(CATEGORY_LABELS[c]||c)+' ('+cnt+')')
    }

    const visible=scoredRows
      .filter(r=>activeFilter==='all'||r.decision.category===activeFilter)
      .slice()
      .sort((a,b)=>(b.decision.score??-1)-(a.decision.score??-1))

    visible.forEach((row,rank)=>{
      const d=row.decision
      const card=document.createElement('div')
      card.className='decisionRow'

      const head=document.createElement('div')
      head.className='decisionRowHead'
      const rankEl=document.createElement('span')
      rankEl.className='decisionRank'
      rankEl.textContent='#'+String(rank+1).padStart(2,'0')+' · '+d.categoryLabel
      const metaEl=document.createElement('span')
      metaEl.className='decisionMetrics'
      const keepPct=d.keepProbability!==null?Math.round(d.keepProbability*100)+'%':'—'
      const scoreNum=d.score!==null?d.score.toFixed(2)+' / '+d.maxScore:'—'
      metaEl.textContent='纪念分 '+scoreNum+' · 收录推荐 '+keepPct+(d.needsContextReview?' · 建议结合语境':'')
      head.append(rankEl,metaEl)

      const quote=document.createElement('p')
      quote.className='decisionQuote'
      quote.textContent=row.text

      const meter=document.createElement('div')
      meter.className='decisionMeter'
      const fill=document.createElement('span')
      fill.style.width=((d.normalizedScore??0)*100).toFixed(1)+'%'
      fill.className=d.recommendKeep?'keep':'muted'
      meter.append(fill)

      const sub=document.createElement('p')
      sub.className='note'
      const parts=[]
      if(d.topLevelLabel) parts.push('等级判断：'+d.topLevelLabel)
      if(d.scoreConfidence!==null) parts.push('置信度 '+Math.round(d.scoreConfidence*100)+'%')
      if(row.meta) parts.push(row.meta)
      sub.textContent=parts.join(' · ')

      card.append(head,quote,meter,sub)
      listEl.append(card)
    })
  }

  sampleBtn?.addEventListener('click',()=>{
    input.value=SAMPLE_LINES.join('\n')
    statusEl.textContent='已载入 5 条示例日常对话，点击「智能分类与评分」即可体验。'
  })

  fromExcerptsBtn?.addEventListener('click',()=>{
    const items=getExcerptItems?.()||[]
    if(!items.length){
      statusEl.textContent='请先在上方「检索并显示原文片段」后再导入当前片段。'
      return
    }
    input.value=items.map(it=>(it.meta?it.meta+'：':'')+it.text).join('\n')
    statusEl.textContent=`已导入当前显示的 ${items.length} 条检索原文，点击「智能分类与评分」开始判定。`
  })

  clearBtn?.addEventListener('click',()=>{
    input.value=''
    scoredRows=[]
    activeFilter='all'
    filtersEl.replaceChildren()
    listEl.replaceChildren()
    statusEl.textContent=''
  })

  runBtn.addEventListener('click',async()=>{
    const lines=input.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,20)
    if(!lines.length){
      statusEl.textContent='请先输入或导入至少 1 条文本片段（每行一条，最多 20 条）。'
      return
    }
    runBtn.disabled=true
    statusEl.textContent=`正在调用判定模型对 ${lines.length} 条片段进行分类、收录判定与打分…`
    try{
      const payload=lines.map((text,i)=>({id:String(i),text}))
      const results=await evaluateDecisions(payload,'custom')
      scoredRows=payload.map((it,i)=>({text:it.text,meta:it.meta,decision:results[i]}))
      activeFilter='all'
      const keepCnt=scoredRows.filter(r=>r.decision.recommendKeep).length
      statusEl.textContent=`已完成 ${scoredRows.length} 条校准判定：推荐收录 ${keepCnt} 条，已按纪念价值分由高到低排序。`
      renderResults()
    }catch(err){
      statusEl.textContent=err.message||'判定请求失败'
    }finally{
      runBtn.disabled=false
    }
  })

  return {
    reset:()=>{
      input.value=''
      scoredRows=[]
      activeFilter='all'
      filtersEl?.replaceChildren()
      listEl?.replaceChildren()
      if(statusEl) statusEl.textContent=''
    }
  }
}
