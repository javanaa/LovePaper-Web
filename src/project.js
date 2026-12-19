import {validateDraft} from './draft.js'
const max=64*1024*1024
const encoder=new TextEncoder()
const decoder=new TextDecoder('utf-8',{fatal:true})
function requireValid(condition){
  if(!condition) throw Error('工程内容无效或损坏')
}
function size(n){
  if(n>max) throw Error('工程超过 64 MiB，请减少照片')
}
async function derive(password,salt){
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function pack(data,password=''){
  const bytes=encoder.encode(JSON.stringify(data))
  size(bytes.length+48)
  if(!password) return new Blob(['LP01',await crypto.subtle.digest('SHA-256',bytes),bytes])
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
  const key=await derive(password,salt)
  return new Blob(['LPE1',salt,iv,await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)])
}
export async function unpackProject(file,password=''){
  size(file.size)
  const bytes=new Uint8Array(await file.arrayBuffer())
  requireValid(bytes.length>36)
  const tag=String.fromCharCode(...bytes.subarray(0,4))
  let plain
  if(tag==='LPE1'){
    if(!password) throw Error('请填写保存工程时设置的密码')
    const key=await derive(password,bytes.subarray(4,20))
    try{
      plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(20,32)},key,bytes.subarray(32))
    }catch{throw Error('密码错误或工程已损坏')}
  }else{
    requireValid(tag==='LP01')
    plain=bytes.subarray(36)
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',plain))
    requireValid(digest.every((b,i)=>b===bytes[i+4]))
  }
  try{return JSON.parse(decoder.decode(plain))}catch{throw Error('无法读取工程内容')}
}
const text=(s,n)=>typeof s==='string'&&s.length<=n
const id=n=>Number.isSafeInteger(n)&&n>0
const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export function validateProject(data,key){
  requireValid(data?.format===1&&Array.isArray(data.cards)&&data.cards.length<=250)
  const state=validateDraft(data.state,key)
  const refs=new Set(),seen=new Set()
  const cards=data.cards.map(c=>{
    requireValid(c&&text(c.title,c.story?50:24)&&text(c.caption,220))
    const card={title:c.title,caption:c.caption}
    const checkImgObj=im=>{
      requireValid(im&&text(im.src,16*1024*1024)&&im.src.startsWith('data:image/jpeg;base64,/9j/')&&
        [im.width,im.height].every(v=>id(v)&&v<=1800))
      return {src:im.src,width:im.width,height:im.height}
    }
    if(c.image!==undefined) card.image=checkImgObj(c.image)
    if(c.image2!==undefined){
      requireValid(card.image && !c.story)
      card.image2=checkImgObj(c.image2)
    }
    if(c.collage!==undefined){
      requireValid(card.image2 && ['side','stack'].includes(c.collage))
      card.collage=c.collage
    }
    if(c.quote!==undefined){
      requireValid(!c.story&&id(c.quote)&&!seen.has(c.quote))
      seen.add(c.quote)
      refs.add(c.quote)
      card.quote=c.quote
    }else if(c.story){
      const {when,ids,scope,rule}=c.story
      requireValid(day(when)&&text(scope,25)&&text(rule,180)&&Array.isArray(ids)&&ids.length>=1&&ids.length<=2&&ids.every(id))
      const [a,b,gap,...extra]=scope.split('/')
      requireValid(day(a)&&day(b)&&a<=when&&when<=b&&['30','60','120'].includes(gap)&&!extra.length)
      card.key=scope+'#'+ids.join('-')
      requireValid(!seen.has(card.key))
      seen.add(card.key)
      card.story={when,ids,scope,rule}
      for(const index of ids) refs.add(index)
    }else requireValid(card.image)
    return card
  })
  return {state,cards,refs:[...refs],audio:data.audio}
}
async function checkImage({src,width,height}){
  const raw=atob(src.slice(23))
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
  // Inspect the JPEG frame before allocating decoded pixels.
  const view=new DataView(bytes.buffer)
  let p=2
  while(p+9<bytes.length){
    requireValid(bytes[p]===255)
    const marker=bytes[p+1],n=view.getUint16(p+2)
    requireValid(n>=2)
    if(marker===192||marker===194){
      requireValid(view.getUint16(p+5)===height&&view.getUint16(p+7)===width)
      const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
      const valid=bitmap.width===width&&bitmap.height===height
      bitmap.close()
      requireValid(valid)
      return
    }
    p+=n+2
  }
  requireValid(false)
}
async function lookup(file,refs,{timeoutMs=30000,signal}={}){
  if(!refs.length) return new Map()
  if(signal?.aborted) throw Error('已取消工程校验')
  const worker=new Worker(new URL('./lookup.js',import.meta.url),{type:'module'})
  const reqId=1
  let timer,onAbort
  try{
    return await new Promise((resolve,reject)=>{
      let done=false
      const finish=(fn,val)=>{if(done) return;done=true;fn(val)}
      const fail=msg=>finish(reject,Error(msg||'无法从聊天文件核对来源'))
      timer=setTimeout(()=>fail('核对聊天来源超时，请重试'),timeoutMs)
      onAbort=()=>fail('已取消工程校验')
      signal?.addEventListener('abort',onAbort,{once:true})
      worker.onerror=()=>fail()
      worker.onmessage=({data})=>{
        if(!data || data.id!==reqId) return
        if(data.failed || !Array.isArray(data.result) || data.result.length!==refs.length) return fail()
        finish(resolve,new Map(data.result.map(m=>[m.index,m])))
      }
      try{
        worker.postMessage({id:reqId,file,query:{from:-Infinity,until:Infinity,mode:'project',index:refs}})
      }catch{ fail() }
    })
  }finally{
    if(timer) clearTimeout(timer)
    if(onAbort) signal?.removeEventListener('abort',onAbort)
    worker.onmessage=null
    worker.onerror=null
    worker.terminate()
  }
}
export async function hydrate(project,file){
  const rows=await lookup(file,project.refs)
  for(const c of project.cards){
    if(c.quote){
      const row=rows.get(c.quote)
      requireValid(row?.kind==='text'&&row.body.trim())
      c.row=row
      delete c.quote
    }
    if(c.story){
      const [from,until]=c.story.scope.split('/')
      for(const [i,index] of c.story.ids.entries()){
        const row=rows.get(index)
        requireValid(row&&row.kind!=='system')
        const d=new Date(row.at+28800000).toISOString().slice(0,10)
        requireValid(d>=from&&d<=until&&(i||d===c.story.when))
      }
    }
    if(c.image) await checkImage(c.image)
    if(c.image2) await checkImage(c.image2)
  }
  return project
}
