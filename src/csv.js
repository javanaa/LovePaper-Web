import {collector} from './import.js'
import {review} from './review.js'

export const header='时间,会话,发送者,类型,内容,消息ID'
const TYPE_MAP=new Map([
  ['文本','text'],['图片','image'],['语音','voice'],['视频','video'],['系统消息','system'],
  ['动画表情','emoji'],['表情','emoji'],['音视频通话','voip'],['通话记录','voip'],['位置','location'],
  ['名片','card'],['应用消息','appmsg'],['引用','quote'],
  ['1','text'],['3','image'],['34','voice'],['43','video'],['47','emoji'],
  ['49','appmsg'],['50','voip'],['10000','system'],['10002','system']
])

function* records(text) {
  let field='', fields=[], quoted=false, closed=false
  for(let i=0;i<text.length;i++) {
    const c=text[i]
    if(quoted) {
      if(c!=='"') field+=c
      else if(text[i+1]==='"') { field+='"'; i++ }
      else { quoted=false; closed=true }
    } else if(c===',' || c==='\r' || c==='\n') {
      fields.push(field)
      field=''; closed=false
      if(c!==',') {
        if(c==='\r' && text[i+1]==='\n') i++
        if(fields.length>1 || fields[0]) yield fields
        fields=[]
      }
    } else if(closed || (c==='"' && field)) throw Error('INVALID_CSV')
    else if(c==='"') quoted=true
    else field+=c
  }
  if(quoted) throw Error('INVALID_CSV')
  if(fields.length || field || closed) yield [...fields,field]
}

export function parseTimestamp(raw){
  const s=String(raw??'').trim()
  if(!s) return null
  if(/^\d{10}$/.test(s)) return Number(s)
  if(/^\d{13}$/.test(s)) return Math.floor(Number(s)/1000)
  const norm=s.replace(/\//g,'-').replace(' ','T')
  if(/^\d{4}-\d{1,2}-\d{1,2}(T\d{1,2}:\d{2}(:\d{2})?)?$/.test(norm)){
    const [dPart,tPart='00:00:00']=norm.split('T')
    const [y,m,d]=dPart.split('-').map(p=>p.padStart(2,'0'))
    const tSegs=tPart.split(':')
    const hh=(tSegs[0]||'00').padStart(2,'0')
    const mm=(tSegs[1]||'00').padStart(2,'0')
    const ss=(tSegs[2]||'00').padStart(2,'0')
    const isoLocal=`${y}-${m}-${d}T${hh}:${mm}:${ss}`
    const ms=Date.parse(isoLocal+'+08:00')
    if(Number.isFinite(ms) && new Date(ms+28800000).toISOString().slice(0,19)===isoLocal) return Math.floor(ms/1000)
    return null
  }
  if(/(Z|[+-]\d\d:?\d\d)$/i.test(norm)){
    const ms=Date.parse(norm)
    return Number.isFinite(ms)?Math.floor(ms/1000):null
  }
  return null
}

function parseDirection(raw){
  const v=String(raw??'').trim().toLowerCase()
  if(['1','true','yes','我','发出','发送','self','me','send','sent','outgoing'].includes(v)) return true
  if(['0','false','no','对方','收到','接收','other','partner','recv','received','incoming'].includes(v)) return false
  return null
}

export function looksLikeCsvHeader(text){
  const clean=String(text??'').replace(/^\uFEFF/,'').trimStart()
  if(!clean || clean.startsWith('{') || clean.startsWith('[')) return false
  const line=clean.split(/\r?\n/,1)[0].trim()
  if(line.startsWith('时间,')) return true
  const cols=line.split(',').map(c=>c.replace(/^"|"$/g,'').trim().toLowerCase())
  if(cols.length<3) return false
  const hasTime=cols.some(c=>['createtime','strtime','time','datetime','timestamp','date','时间','日期','发送时间'].includes(c))
  const hasBody=cols.some(c=>['strcontent','content','message','text','body','内容','消息内容','文本'].includes(c))
  return hasTime && hasBody
}

export function csv(text) {
  const clean=String(text??'').replace(/^\uFEFF/,'')
  const rows=records(clean)
  const head=rows.next().value
  if(!head) throw Error('INVALID_CSV')

  // 1. Exact Moect CSV format (strictly preserved)
  if(head.join(',')===header){
    let session,batch
    for(const fields of rows) {
      if(fields.length!==6) throw Error('INVALID_CSV')
      const [stamp,title,sender,type,body]=fields
      if(!batch) {
        session=title
        batch=collector({application:'Moect',session})
      }
      if(title!==session) throw Error('MULTIPLE_SESSIONS')
      const local=stamp.replace(' ','T')
      const ms=Date.parse(local+'+08:00')
      const valid=Number.isFinite(ms) && new Date(ms+28800000).toISOString().slice(0,19)===local
      batch.add({create_time:valid?ms/1000:null,sender,kind:TYPE_MAP.get(type)??type,text:body})
    }
    if(!batch) throw Error('EMPTY_CSV')
    return review(batch.finish(),'moect-csv')
  }

  // 2. MemoTrace (留痕) & generic chat CSV exports
  const cols=head.map(c=>c.trim().toLowerCase())
  const findCol=(...names)=>cols.findIndex(c=>names.includes(c))
  const idxCreate=findCol('createtime','create_time')
  const idxStrTime=findCol('strtime','str_time','时间','发送时间','日期','time','datetime','timestamp','date')
  const idxBody=findCol('strcontent','str_content','content','消息内容','内容','text','message','body','文本')
  if((idxCreate===-1 && idxStrTime===-1) || idxBody===-1 || cols.length<3) throw Error('INVALID_CSV')

  const idxIsSender=findCol('issender','is_sender','isself','is_self','outgoing','方向','收发')
  const idxType=findCol('type','kind','localtype','类型','消息类型')
  const idxSender=findCol('sender','nickname','remark','发送者','发送人','昵称','from','author')
  const idxTalker=findCol('talkerid','talker','会话','session')
  const isMemo=cols.includes('issender') && cols.includes('strcontent')
  const format=isMemo?'memotrace-csv':'chat-csv'

  let session='',batch=null
  for(const fields of rows){
    if(fields.length!==cols.length) throw Error('INVALID_CSV')
    const rawSess=idxTalker!==-1?fields[idxTalker].trim():''
    if(!batch){
      session=rawSess||format
      batch=collector({application:'Moect',session})
    }else if(idxTalker!==-1 && cols[idxTalker].match(/会话|session|talker/) && rawSess && rawSess!==session){
      throw Error('MULTIPLE_SESSIONS')
    }
    const sec=(idxCreate!==-1?parseTimestamp(fields[idxCreate]):null) ?? (idxStrTime!==-1?parseTimestamp(fields[idxStrTime]):null)
    const dir=idxIsSender!==-1?parseDirection(fields[idxIsSender]):null
    const senderRaw=idxSender!==-1?fields[idxSender].trim():''
    const rawType=idxType!==-1?fields[idxType].trim():''
    const kind=rawType?(TYPE_MAP.get(rawType)??rawType.toLowerCase()):'text'
    const body=fields[idxBody]??''
    const row={
      create_time:sec,
      kind:kind==='unknown'?'text':kind,
      text:body,
      sender:senderRaw||(dir===true?'我':dir===false?'对方':'')
    }
    if(dir!==null){
      row.is_sender=dir
      row.sender_wxid=dir?'self':(senderRaw||'partner')
    }
    batch.add(row)
  }
  if(!batch) throw Error('EMPTY_CSV')
  return review(batch.finish(),format)
}

function classifyPlaceholder(text){
  const t=text.trim()
  if(/^\[(图片|image)\]$/i.test(t)) return {kind:'image',text:''}
  if(/^\[(语音|audio|voice)\]$/i.test(t)) return {kind:'voice',text:''}
  if(/^\[(动画表情|表情|sticker|emoji)\]$/i.test(t)) return {kind:'emoji',text:''}
  if(/^\[(视频|video)\]$/i.test(t)) return {kind:'video',text:''}
  if(/^\[(语音通话|视频通话|通话|call)\]$/i.test(t)) return {kind:'voip',text:''}
  return {kind:'text',text}
}

export function parseQuickChatText(rawText,{meName='我',otherName='对方',baseDate='2025-05-20'}={}){
  const lines=String(rawText??'').replace(/\r\n?/g,'\n').split('\n')
  const entries=[]
  const headerRe=/^([^\n:：]{1,24}?)\s+(?:(\d{4}[-/]\d{1,2}[-/]\d{1,2})\s+)?(\d{1,2}:\d{2}(?::\d{2})?)\s*[:：]?$/
  const blockSpeakerRe=/^([^\n:：]{1,20})[:：]\s*$/
  const inlineRe=/^(?:\[?(\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}(?::\d{2})?)\]?\s+)?([^\s:：][^:：]{0,20})[:：]\s*(.+)$/
  let cur=null
  const flush=()=>{if(cur){if(cur.body.length) entries.push({speaker:cur.speaker,date:cur.date,time:cur.time,text:cur.body.join('\n').trim()});cur=null}}
  for(const rawLine of lines){
    const trimmed=rawLine.trim()
    if(!trimmed){flush();continue}
    const hm=trimmed.match(headerRe)
    if(hm){
      flush()
      cur={speaker:hm[1].trim(),date:hm[2]||'',time:hm[3]||'',body:[]}
      continue
    }
    const bm=trimmed.match(blockSpeakerRe)
    if(bm && !/^https?$/i.test(bm[1].trim())){
      flush()
      cur={speaker:bm[1].trim(),date:'',time:'',body:[]}
      continue
    }
    const im=trimmed.match(inlineRe)
    if(im && !/^https?$/i.test(im[2].trim()) && !im[3].startsWith('//') && (!cur || Boolean(im[1]))){
      flush()
      const dt=im[1]?.trim()||''
      const [dPart,tPart]=dt.includes(' ')?dt.split(/\s+/):['',dt]
      entries.push({speaker:im[2].trim(),date:dPart||'',time:tPart||'',text:im[3].trim()})
      continue
    }
    if(cur){
      if(classifyPlaceholder(trimmed).kind!=='text'){
        if(cur.body.length){
          entries.push({speaker:cur.speaker,date:cur.date,time:cur.time,text:cur.body.join('\n').trim()})
          cur.body=[]
        }
        entries.push({speaker:cur.speaker,date:cur.date,time:cur.time,text:trimmed})
      }else{
        cur.body.push(trimmed)
      }
    }else{
      entries.push({speaker:'',date:'',time:'',text:trimmed})
    }
  }
  flush()
  const nonEmpty=entries.filter(e=>e.text)
  if(!nonEmpty.length) throw Error('EMPTY_QUICK_TEXT')

  const meClean=String(meName||'').trim().toLowerCase()
  const otherClean=String(otherName||'').trim().toLowerCase()
  const speakers=[]
  const resolveSide=(speaker,idx)=>{
    if(!speaker) return idx%2===0
    const low=speaker.toLowerCase()
    if(meClean && low===meClean) return true
    if(otherClean && low===otherClean) return false
    if(low==='我'||low==='me'||low==='self') return true
    if(low==='对方'||low==='ta'||low==='other') return false
    if(!speakers.includes(low)) speakers.push(low)
    return speakers.indexOf(low)===0
  }

  let fallbackSec=parseTimestamp(baseDate+' 09:00:00')??1747702800
  let curDate=baseDate
  const rows=[]
  for(const [idx,item] of nonEmpty.entries()){
    if(item.date) curDate=item.date.replace(/\//g,'-')
    let ts=null
    if(item.date && item.time) ts=parseTimestamp(`${curDate} ${item.time}`)
    else if(item.time) ts=parseTimestamp(`${curDate} ${item.time}`)
    if(ts===null || ts<=fallbackSec && idx>0 && !item.date && !item.time){
      ts=fallbackSec+120
    }
    fallbackSec=ts
    const isSender=resolveSide(item.speaker,idx)
    const {kind,text}=classifyPlaceholder(item.text)
    rows.push({
      create_time:ts,
      is_sender:isSender,
      sender_wxid:isSender?'quick_me':'quick_other',
      sender:item.speaker||(isSender?(meName||'我'):(otherName||'对方')),
      kind,
      text
    })
  }
  return rows
}
