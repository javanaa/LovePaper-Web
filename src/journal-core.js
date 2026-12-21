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

export function formatTwoColumnTracks(splitWidth=50){
  const raw=Number(splitWidth)
  const left=Math.max(35,Math.min(65,Number.isFinite(raw)?Math.round(raw):50))
  const right=100-left
  return {leftPct:left,rightPct:right,leftTrack:`${left}fr`,rightTrack:`${right}fr`}
}

export function clampPageIndex(index,total){
  const count=Math.max(1,Number(total)||1)
  const n=Number.isFinite(Number(index))?Math.trunc(Number(index)):0
  return Math.max(0,Math.min(count-1,n))
}

const GROUP_SHORT_NAMES={
  main:'卷首总览',
  hours:'时间指纹',
  rhythm:'交流习惯',
  types:'话题记忆',
  badges:'印记图版',
  album:'原话照片',
  colophon:'封底致谢'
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

export function computeSwipeDirection(dx=0,dy=0,threshold=48){
  const ax=Math.abs(Number(dx)||0)
  const ay=Math.abs(Number(dy)||0)
  if(ax<threshold || ax<ay*1.45) return 0
  return dx<0?1:-1
}
