// Fingerprint the exact source without retaining another full-size file buffer.
export async function fingerprint(file) {
  const block=4*1024*1024
  const hashes=new Uint8Array(Math.ceil(file.size/block)*32)
  for(let start=0;start<file.size;start+=block) {
    const bytes=await file.slice(start,start+block).arrayBuffer()
    hashes.set(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),start/block*32)
  }
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',hashes))
  return Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')
}
import {COVER_STYLES,PHOTO_FRAME_STYLES,QUOTE_DENSITIES} from './journal-core.js'
export function validateDraft(d,key) {
  const valid=(s,n)=>typeof s==='string' && s.length<=n
  const date=s=>valid(s,10)&&/^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s
  if(d?.version!==1 || !key || d.key!==key) throw Error('草稿与本次导入的文件不匹配')
  if([d.primary,d.secondary].some(v=>v!==undefined&&!/^#[a-f0-9]{6}$/i.test(v))) throw Error('配色无效')
  if([d.meName,d.otherName].some(v=>v!==undefined&&!valid(v,20))) throw Error('称呼设置无效')
  if(d.order!==undefined&&(!Array.isArray(d.order)||
    !((d.order.length===5&&['main','hours','types','rhythm','album'].every(k=>d.order.includes(k)))||
      (d.order.length===6&&['main','hours','types','rhythm','badges','album'].every(k=>d.order.includes(k))))))throw Error('页面顺序无效')
  if(d.splitWidth!==undefined&&(!Number.isInteger(d.splitWidth)||d.splitWidth<35||d.splitWidth>65))throw Error('栏宽无效')
  if(!['1','2'].includes(d.columns??'1')||!['13','18','23'].includes(d.inset??'18')) throw Error('布局无效')
  if(!['auto','song','hei','kai'].includes(d.font??'auto')||
     !['auto','forest','rose','ink','ocean'].includes(d.accent??'auto')||
     !['10','11','12'].includes(d.size??'11')) throw Error('排版设置无效')
  if((d.coverStyle!==undefined&&!COVER_STYLES.includes(d.coverStyle))||
     (d.photoFrameStyle!==undefined&&!PHOTO_FRAME_STYLES.includes(d.photoFrameStyle))||
     (d.quoteDensity!==undefined&&!QUOTE_DENSITIES.includes(d.quoteDensity))) throw Error('装帧样式无效')
  if((d.withTypes!==undefined && typeof d.withTypes!=='boolean') || (d.withRhythm!==undefined && typeof d.withRhythm!=='boolean') || (d.withBadges!==undefined && typeof d.withBadges!=='boolean') || (d.withColophon!==undefined && typeof d.withColophon!=='boolean') || (d.acknowledgement!==undefined && !valid(d.acknowledgement,2000)) || !['nature','story','minimal','data'].includes(d.theme) ||
      !valid(d.headline,20)||!valid(d.dedication,80)||!valid(d.reflection,12000)||
      !date(d.from)||!date(d.until)||d.from>d.until||
      !['30','60','120'].includes(d.gap)||typeof d.expanded!=='boolean'||
      !Array.isArray(d.parts)||d.parts.length>43||
      !d.parts.every(p=>p&&Number.isSafeInteger(p.id)&&p.id>=0&&(p.id<3||valid(p.title,50))&&
        ['auto','full','page','half','large','small'].includes(p.layout??'auto')&&typeof p.visible==='boolean'&&valid(p.note,12000))||
      ![0,1,2].every(id=>d.parts.some(p=>p.id===id))||
      new Set(d.parts.map(p=>p.id)).size!==d.parts.length)
    throw Error('草稿内容不完整或超出编辑限制')
  return d
}
export function download(blob,name) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
