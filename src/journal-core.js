export const COVER_STYLES=['classic','framed','editorial']
export const PHOTO_FRAME_STYLES=['clean','mat','polaroid','archival']
export const QUOTE_DENSITIES=['editorial','compact']

export function normalizeStudioStyle(input={}){
  return {
    coverStyle:COVER_STYLES.includes(input.coverStyle)?input.coverStyle:'classic',
    photoFrameStyle:PHOTO_FRAME_STYLES.includes(input.photoFrameStyle)?input.photoFrameStyle:'clean',
    quoteDensity:QUOTE_DENSITIES.includes(input.quoteDensity)?input.quoteDensity:'editorial'
  }
}

export function clampPageIndex(index,total){
  const count=Math.max(1,Number(total)||1)
  const n=Number.isFinite(Number(index))?Math.trunc(Number(index)):0
  return Math.max(0,Math.min(count-1,n))
}

const GROUP_SHORT_NAMES={
  main:'封面正文',
  hours:'交流节奏',
  rhythm:'星期小时',
  types:'消息形式',
  badges:'互动印记',
  album:'纪念页'
}

export function describeSheetLabel({group='',isStory=false,isMemory=false,title=''}={},index=0){
  const num=String(Math.max(1,index+1)).padStart(2,'0')
  if(isStory) return `${num} · 小发现`
  if(isMemory){
    const clean=String(title||'').trim()
    return clean?`${num} · ${clean.slice(0,6)}`:`${num} · 记忆页`
  }
  return `${num} · ${GROUP_SHORT_NAMES[group]||'页面'}`
}

export function resolveChatBubbleSide(row={}){
  if(row.kind==='system'||row.label==='系统') return 'system'
  if(row.outgoing===true||row.label==='我') return 'me'
  if(row.outgoing===false||row.label==='收到') return 'other'
  return 'unknown'
}

export function formatChatSenderName(row={},labels={}){
  const side=resolveChatBubbleSide(row)
  if(side==='me') return String(labels.me||'').trim()||'我'
  if(side==='other') return String(labels.other||'').trim()||'收到'
  if(side==='system') return '系统记录'
  return String(row.label||'').trim()||'方向未知'
}
