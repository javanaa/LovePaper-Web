import {parseTimestamp} from './csv.js'

// Single-conversation JSON. Keep remote media references inert.
const ident=v=>typeof v==='string'&&v.trim()?v:Number.isSafeInteger(v)?String(v):undefined
const KIND_MAP=new Map([
  [1,'text'],[3,'image'],[34,'voice'],[43,'video'],[47,'emoji'],
  [49,'appmsg'],[50,'voip'],[10000,'system'],[10002,'system'],
  ['1','text'],['3','image'],['34','voice'],['43','video'],['47','emoji'],
  ['49','appmsg'],['50','voip'],['10000','system'],['10002','system'],
  ['text','text'],['image','image'],['voice','voice'],['video','video'],
  ['emoji','emoji'],['voip','voip'],['system','system'],['appmsg','appmsg'],
  ['文本','text'],['图片','image'],['语音','voice'],['视频','video'],
  ['动画表情','emoji'],['音视频通话','voip'],['系统消息','system']
])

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
function wechatExport(m){
  const rawSender=m.IsSender??m.isSender??m.isSelf??m.is_self??m.is_sender
  const hasDir=rawSender===0||rawSender===1||typeof rawSender==='boolean'
  const dir=hasDir?Boolean(rawSender===1||rawSender===true):undefined
  const rawType=m.Type??m.localType??m.type??m.kind
  const kind=KIND_MAP.get(rawType)??(typeof rawType==='string'&&rawType.trim()?rawType.toLowerCase():'text')
  const text=typeof m.StrContent==='string'?m.StrContent:typeof m.content==='string'?m.content:typeof m.text==='string'?m.text:''
  const sender=ident(m.Remark)||ident(m.NickName)||ident(m.Sender)||ident(m.sender)||ident(m.senderName)||ident(m.TalkerId)
  const senderWxid=ident(m.Sender)||ident(m.sender_wxid)||ident(m.senderId)||(dir!==undefined?(dir?'self':(ident(m.TalkerId)||'partner')):undefined)
  const sec=parseTimestamp(m.CreateTime??m.createTime??m.create_time??m.timestamp??m.time)??parseTimestamp(m.StrTime)
  return {kind,text,sender,sender_wxid:senderWxid,is_sender:dir,create_time:sec??NaN}
}
export function platform(data,collector){
  if(data?.chats?.list) throw Error('MULTIPLE_SESSIONS')
  if(Array.isArray(data)){
    const isMemoArr=data.length>0 && data.some(m=>m&&typeof m==='object'&&((m.CreateTime!==undefined||m.StrTime!==undefined)&&(m.StrContent!==undefined||m.Type!==undefined)||(m.createTime!==undefined&&m.content!==undefined)))
    if(!isMemoArr) return
    const format=data.some(m=>m?.StrContent!==undefined||m?.CreateTime!==undefined)?'memotrace-json':'weflow-json'
    const batch=collector({application:'Moect',session:format})
    for(const m of data) batch.add(m?wechatExport(m):null)
    return {...batch.finish(),format}
  }
  if(!Array.isArray(data?.messages)||data.metadata) return
  const tg=ident(data.id)&&typeof data.type==='string'&&data.messages.some(m=>m?.date_unixtime!==undefined)
  const dc=ident(data.channel?.id)&&data.messages.some(m=>m?.timestamp&&m?.author)
  if(tg||dc){
    const format=tg?'telegram-json':'discord-json'
    const batch=collector({application:'Moect',session:format+'-'+(tg?data.id:data.channel.id)},dc?data.messageCount:undefined)
    for(const m of data.messages) batch.add(m?(tg?telegram:discord)(m):null)
    return {...batch.finish(),format}
  }
  const wx=data.messages.some(m=>m&&typeof m==='object'&&((m.CreateTime!==undefined||m.StrTime!==undefined)&&(m.StrContent!==undefined||m.Type!==undefined)||(m.createTime!==undefined&&(m.content!==undefined||m.localType!==undefined))))
  if(!wx) return
  const format=data.messages.some(m=>m?.StrContent!==undefined||m?.CreateTime!==undefined)?'memotrace-json':'weflow-json'
  const sess=ident(data.session)||ident(data.talker)||ident(data.name)||format
  const batch=collector({application:'Moect',session:sess},data.count??data.total)
  for(const m of data.messages) batch.add(m?wechatExport(m):null)
  return {...batch.finish(),format}
}
