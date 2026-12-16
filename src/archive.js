import {inflateSync} from '../node_modules/fflate/esm/browser.js'

const limit=64*1024*1024
const table=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++) v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function crc(bytes) {
  let v=-1
  for(const b of bytes) v=(v>>>8)^table[(v^b)&255]
  return (~v)>>>0
}

// Classic single-disk ZIP. Read one candidate in memory, never extract paths.
export async function unpack(file) {
  if(file.size>limit) throw Error('ZIP_LIMIT')
  const bytes=new Uint8Array(await file.arrayBuffer())
  const view=new DataView(bytes.buffer)
  const u16=p=>view.getUint16(p,true), u32=p=>view.getUint32(p,true)
  const check=ok=>{if(!ok) throw Error('INVALID_ZIP')}
  let end=bytes.length-22
  while(end>=Math.max(0,bytes.length-65557) && u32(end)!==0x06054b50) end--
  check(end>=Math.max(0,bytes.length-65557) && end+22+u16(end+20)===bytes.length)
  check(!u32(end+4) && u16(end+8)===u16(end+10))
  if(u16(end+10)>512) throw Error('ZIP_LIMIT')
  let p=u32(end+16), candidate
  check(p+u32(end+12)===end)
  for(let i=0;i<u16(end+10);i++) {
    check(p+46<=end && u32(p)===0x02014b50)
    const next=p+46+u16(p+28)+u16(p+30)+u16(p+32)
    check(next<=end)
    const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+u16(p+28)))
    if(/\.(jsonl?|csv)$/i.test(name) && !/(^|\/)__MACOSX\//.test(name)) {
      if(candidate!==undefined) throw Error('MULTIPLE_FILES')
      candidate=p
    }
    p=next
  }
  check(p===end)
  if(candidate===undefined) throw Error('NO_CHAT_FILE')
  p=candidate
  const raw=u32(p+24), packed=u32(p+20), offset=u32(p+42), method=u16(p+10)
  if(raw>limit || raw>packed*250) throw Error('ZIP_LIMIT')
  check(!(u16(p+8)&1) && [0,8].includes(method))
  check(offset+30<=u32(end+16) && u32(offset)===0x04034b50 && u16(offset+8)===method)
  const start=offset+30+u16(offset+26)+u16(offset+28)
  check(start+packed<=u32(end+16))
  const data=bytes.subarray(start,start+packed)
  const output=method===0?data:inflateSync(data,{out:new Uint8Array(raw+1)})
  check(output.length===raw && crc(output)===u32(p+16))
  return new Blob([output])
}
