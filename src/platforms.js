// Single-conversation JSON. Keep remote media references inert.
const ident=v=>typeof v==='string'&&v.trim()?v:Number.isSafeInteger(v)?String(v):undefined
function telegram(m){
  const service=m.type==='service'
  const text=Array.isArray(m.text)?m.text.map(x=>typeof x==='string'?x:x?.text).join(''):m.text
  const media=({voice_message:'voice',video_message:'video',video_file:'video',sticker:'emoji',animation:'emoji'})[m.media_type]
  const kind=service?(m.action==='phone_call'?'voip':'system'):m.photo?'image':typeof media==='string'?media:m.file?'file':'text'
  return {kind,text,sender_wxid:ident(m.from_id??m.actor_id),sender:m.from??m.actor,
    create_time:/^\d{1,10}$/.test(String(m.date_unixtime))?Number(m.date_unixtime):NaN}
}
function discord(m){
  const files=Array.isArray(m.attachments)?m.attachments:[]
  const name=files[0]?.fileName||''
  const kind=m.type==='Call'?'voip':!['Default','Reply',0,19].includes(m.type)?'system':
    m.content?'text':m.stickers?.length?'emoji':/\.(png|jpg|jpeg|webp|gif)$/i.test(name)?'image':
    /\.(mov|webm|mp4)$/i.test(name)?'video':files.length?'file':'unknown'
  return {kind,text:m.content,sender_wxid:ident(m.author?.id),sender:m.author?.name,
    create_time:/(Z|[+-]\d\d:\d\d)$/.test(m.timestamp)?Math.floor(Date.parse(m.timestamp)/1000):NaN}
}
export function platform(data,collector){
  if(data?.chats?.list) throw Error('MULTIPLE_SESSIONS')
  if(!Array.isArray(data?.messages)||data.metadata) return
  const tg=ident(data.id)&&typeof data.type==='string'&&data.messages.some(m=>m?.date_unixtime!==undefined)
  const dc=ident(data.channel?.id)&&data.messages.some(m=>m?.timestamp&&m?.author)
  if(!tg&&!dc) return
  const format=tg?'telegram-json':'discord-json'
  const batch=collector({application:'Moect',session:format+'-'+(tg?data.id:data.channel.id)},dc?data.messageCount:undefined)
  for(const m of data.messages) batch.add(m?(tg?telegram:discord)(m):null)
  return {...batch.finish(),format}
}
