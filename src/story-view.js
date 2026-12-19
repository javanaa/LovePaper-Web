import {storyButton,insertStories} from './album.js'
import {evaluateDecisions,formatScoreMeta} from './decision-view.js'
const $=s=>document.querySelector(s)
let all=[],limit,openEvidence,scores=new Map(),runGen=0
function add(parent,tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
export function clearStories(full=false){
  runGen++
  all=[]
  scores.clear()
  $('#storyResults').hidden=true
  $('#storyCards').replaceChildren()
  $('#storyGroup').replaceChildren()
  $('#storyStatus').dataset.busy=''
  $('#storyStatus').textContent=''
  if(full){
    $('#storyTerms').value=''
    $('#mineTopics').checked=false
    $('#storyOrder').selectedIndex=0
  }
}
export function cancelPending(){
  if(!all.length && $('#storyStatus').dataset.busy==='yes'){
    runGen++
    $('#storyStatus').dataset.busy=''
    $('#storyStatus').textContent=''
  }
}
function storyKeyId(item){return item.when+'|'+item.ids.join(',')}
function currentFiltered(){
  const group=$('#storyGroup').value
  const filtered=all.filter(s=>!group||s.group===group)
  const order=$('#storyOrder').selectedIndex
  if(order===1||order===2) filtered.sort((a,b)=>(order===1?1:-1)*a.when.localeCompare(b.when))
  else if(order===3) filtered.sort((a,b)=>(scores.get(storyKeyId(b))?.score??-1)-(scores.get(storyKeyId(a))?.score??-1))
  return filtered
}
function render(){
  const box=$('#storyCards')
  const filtered=currentFiltered()
  box.replaceChildren()
  filtered.slice(0,limit).forEach((item,idx)=>{
    const card=add(box,'div','')
    const dec=scores.get(storyKeyId(item))
    const kicker=add(card,'small',item.when.replaceAll('-','.')+' / '+String(idx+1).padStart(2,'0')+' · '+item.group+(dec?' · '+dec.categoryLabel:''))
    kicker.className='storyDate'
    add(card,'h3',item.title)
    add(card,'p',item.body)
    add(card,'p',item.question).className='prompt'
    add(card,'p',item.rule+' 来源 #'+item.ids.join('、#')).className='note'
    if(dec){
      const badge=add(card,'div',formatScoreMeta(dec))
      badge.className='decisionNote'
    }
    const buttons=add(card,'div','')
    add(buttons,'button','查看来源记录').onclick=()=>openEvidence(item)
    buttons.append(storyButton(item))
  })
  $('#moreStories').hidden=filtered.length<=limit
  $('#storyStatus').textContent=all.length?'找到 '+all.length+' 个小发现 · 当前显示 '+Math.min(filtered.length,limit)+' / '+filtered.length+' · 分段间隔 '+$('#gap').value+' 分钟':'没有符合条件的发现，试试扩大日期范围或指定一个词。'
}
export function setupStories({run,evidence,cancel}){
  openEvidence=evidence
  $('#storyRun').onclick=()=>{
    clearStories()
    const gen=++runGen
    $('#storyStatus').dataset.busy='yes'
    $('#storyStatus').textContent='正在本机核对记录…'
    run({terms:$('#storyTerms').value,topics:$('#mineTopics').checked,gap:Number($('#gap').value)},data=>{
      if(gen!==runGen) return
      $('#storyStatus').dataset.busy=''
      all=data
      $('#storyCompose').hidden=!highlights().length
      limit=6
      $('#storyResults').hidden=!data.length
      const group=$('#storyGroup')
      group.add(new Option('全部发现',''))
      for(const name of new Set(data.map(s=>s.group))) group.add(new Option(name,name))
      render()
    },()=>{
      if(gen!==runGen) return
      $('#storyStatus').dataset.busy=''
      $('#storyStatus').textContent='小发现检索失败，请重新点击或重新导入文件。'
    })
  }
  const highlights=()=>{
    const items=all.filter(s=>['日历','对话'].includes(s.group))
    const selected=[]
    for(const item of items) if(!selected.some(s=>s.when===item.when)) selected.push(item)
    return selected.concat(items.filter(s=>!selected.includes(s))).slice(0,3).sort((a,b)=>a.when.localeCompare(b.when))
  }
  $('#storyCompose').onclick=()=>{
    insertStories(highlights())
    $('#print').click()
  }
  $('#storyScore')?.addEventListener('click',async()=>{
    const visible=currentFiltered().slice(0,Math.min(12,limit))
    if(!visible.length) return
    const btn=$('#storyScore')
    btn.disabled=true
    $('#storyStatus').textContent=`正在对 ${visible.length} 条发现进行纪念价值评分与分类…`
    try{
      const payload=visible.map((it,idx)=>({
        id:String(idx),
        meta:`${it.when} · ${it.group}`,
        text:`${it.title}：${it.body}`
      }))
      const results=await evaluateDecisions(payload,'stories')
      visible.forEach((it,idx)=>{if(results[idx]) scores.set(storyKeyId(it),results[idx])})
      render()
      $('#storyStatus').textContent=`已完成 ${visible.length} 条小发现的智能分类与评分，可在排序菜单中选择「按纪念评分从高到低」。`
    }catch(err){
      $('#storyStatus').textContent=err.message||'智能评分失败'
    }finally{
      btn.disabled=false
    }
  })
  $('#storyEdit').onclick=()=>$('#print').click()
  $('#forgetStories').onclick=()=>{cancel();clearStories(true)}
  $('#storyTerms').oninput=$('#mineTopics').onchange=()=>{cancel();clearStories()}
  $('#storyGroup').onchange=$('#storyOrder').onchange=()=>{limit=6;render()}
  $('#moreStories').onclick=()=>{limit+=6;render()}
}
