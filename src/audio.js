// Read only RIFF chunk headers and the PCM format descriptor. Skip sample data.
export async function seconds(file) {
  async function read(start,size) {
    if(start+size>file.size) throw Error('SHORT_WAV')
    return new DataView(await file.slice(start,start+size).arrayBuffer())
  }
  const root=await read(0,12)
  const end=root.getUint32(4,true)+8
  if(root.getUint32(0)!==0x52494646 || root.getUint32(8)!==0x57415645 || end>file.size)
    throw Error('INVALID_WAV')
  let rate,align,pos=12
  for(let i=0;i<64 && pos+8<=end;i++) {
    const header=await read(pos,8)
    const key=header.getUint32(0), size=header.getUint32(4,true)
    pos+=8
    if(pos+size>end) throw Error('INVALID_CHUNK')
    if(key===0x666d7420) {
      if(size<16) throw Error('INVALID_FMT')
      const fmt=await read(pos,16)
      rate=fmt.getUint32(4,true)
      align=fmt.getUint16(12,true)
      if(fmt.getUint16(0,true)!==1 || !align || !rate ||
        fmt.getUint16(2,true)*fmt.getUint16(14,true)!==align*8 ||
        fmt.getUint32(8,true)!==rate*align) throw Error('UNSUPPORTED_FMT')
    }
    if(key===0x64617461 && align && size && size%align===0) return size/align/rate
    pos+=size+(size%2)
  }
  throw Error('NO_DATA')
}

export function mediaIndex(messages) {
  const calls=[], voices=[], voiceDates=[], voiceItems=[], callItems=[]
  for(const m of messages) {
    if(m.kind==='voip'){calls.push(m.at);callItems.push({at:m.at,outgoing:m.outgoing})}
    if(m.kind==='voice'){voiceDates.push(m.at);voiceItems.push({at:m.at,outgoing:m.outgoing})}
    if(m.kind==='voice' && m.wav) voices.push({at:m.at,name:m.wav,outgoing:m.outgoing})
  }
  return {calls,voices,voiceDates,voiceItems,callItems}
}

export async function measure(voices,files,progress,signal) {
  const lookup=new Map()
  for(const file of files) lookup.set(file.name,lookup.has(file.name)?null:file)
  const results=[]
  let next=0,done=0,lastAt=0
  async function task(){
    while(next<voices.length && !signal.aborted) {
      const position=next++,voice=voices[position]
      const file=lookup.get(voice.name)
      if(file) {
        try { results.push({position,at:voice.at,outgoing:voice.outgoing,duration:await seconds(file)}) }
        catch { /* Unreadable files are excluded from the displayed coverage. */ }
      }
      done++
      const now=typeof performance!=='undefined'?performance.now():Date.now()
      if((done===voices.length || done%25===0 || now-lastAt>=80) && !signal.aborted){
        lastAt=now
        progress(done)
      }
    }
  }
  await Promise.all(Array.from({length:12},task))
  return results
}
