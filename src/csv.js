import {collector} from './import.js'
import {review} from './review.js'

export const header='时间,会话,发送者,类型,内容,消息ID'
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

export function csv(text) {
  const rows=records(text)
  if(rows.next().value?.join(',')!==header) throw Error('INVALID_CSV')
  let session,batch
  const kinds=new Map([['文本','text'],['图片','image'],['语音','voice'],['视频','video'],['系统消息','system'],['动画表情','emoji'],['音视频通话','voip'],['位置','location'],['名片','card'],['应用消息','appmsg']])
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
    batch.add({create_time:valid?ms/1000:null,sender,kind:kinds.get(type)??type,text:body})
  }
  if(!batch) throw Error('EMPTY_CSV')
  return review(batch.finish(),'moect-csv')
}
