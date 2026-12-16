// Ordered anonymous timeline. Zero denotes an author without a stable identity.
export function timeline(messages) {
  const ordered=messages.filter(m=>m.kind!=='system')
  if(ordered.some((m,i)=>i && m.at<ordered[i-1].at)) ordered.sort((a,b)=>a.at-b.at)
  const authors=new Map()
  const seconds=new Float64Array(ordered.length)
  const keys=new Uint32Array(ordered.length)
  const direction=new Uint8Array(ordered.length)
  const category=new Uint8Array(ordered.length)
  const groups=new Map([['text',0],['quote',0],['emoji',1],['image',2],['voice',3]])
  ordered.forEach(({at,author,outgoing},i)=>{
    category[i]=groups.get(ordered[i].kind)??4
    seconds[i]=at/1000
    if(author.startsWith('id:')) {
      if(!authors.has(author)) authors.set(author,authors.size+1)
      keys[i]=authors.get(author)
    }
    direction[i]=outgoing===true?1:outgoing===false?2:0
  })
  return {seconds,keys,direction,category}
}

function computeHabits({seconds,keys,direction},minutes=60,from=-Infinity,until=Infinity) {
  if(![30,60,120].includes(minutes)) throw Error('INVALID_GAP')
  const gap=minutes*60
  const histogram=new Uint32Array(gap)
  let sessions=0, longest=0, length=0, sentFirst=0, unknownFirst=0, switches=0
  let unidentified=false, unknownSide=false, prev=-1, totalMessages=0
  const lastSender=[0,0], icebreakers=[0,0], followUps=[0,0]
  const replySum=[0,0], replyCount=[0,0], instantReplies=[0,0]
  const nightMessages=[0,0], morningMessages=[0,0]
  const monthly=new Map()
  for(let i=0;i<seconds.length;i++) {
    if(seconds[i]<from) continue
    if(seconds[i]>=until) break
    totalMessages++
    const side=direction[i]
    if(!side) unknownSide=true
    if(!keys[i]) unidentified=true
    const localHour=new Date((seconds[i]+28800)*1000).getUTCHours()
    if(side && (localHour>=23 || localHour<=4)) nightMessages[side-1]++
    if(side && localHour>=5 && localHour<=9) morningMessages[side-1]++
    const delta=prev>=0?seconds[i]-seconds[prev]:0
    if(!length || delta>=gap) {
      if(prev>=0 && direction[prev]) lastSender[direction[prev]-1]++
      if(prev>=0 && delta>=86400 && side) icebreakers[side-1]++
      length=1
      sessions++
      if(side===1) sentFirst++
      if(!side) unknownFirst++
      const m=new Date((seconds[i]+28800)*1000).toISOString().slice(0,7)
      let row=monthly.get(m)
      if(!row){row={month:m,me:0,partner:0,total:0};monthly.set(m,row)}
      row.total++
      if(side===1) row.me++
      else if(side===2) row.partner++
    } else {
      length++
      if(keys[i] && keys[prev] && keys[i]!==keys[prev]) {
        histogram[Math.floor(delta)]++
        switches++
      }
      if(side && direction[prev]) {
        if(side!==direction[prev]) {
          replySum[side-1]+=delta
          replyCount[side-1]++
          if(delta<=60) instantReplies[side-1]++
        } else if(delta>=300 && delta<=1800) {
          followUps[side-1]++
        }
      }
    }
    longest=Math.max(longest,length)
    prev=i
  }
  function rank(k) {
    for(let i=0;i<gap;i++) if((k-=histogram[i])<0) return i
  }
  const median=!switches||unidentified?null:(rank(Math.floor((switches-1)/2))+rank(Math.floor(switches/2)))/2
  const replyAvg=unknownSide?null:[
    replyCount[0]?Math.round(replySum[0]/replyCount[0]):null,
    replyCount[1]?Math.round(replySum[1]/replyCount[1]):null
  ]
  const instantRate=unknownSide?null:[
    replyCount[0]?Number((100*instantReplies[0]/replyCount[0]).toFixed(1)):null,
    replyCount[1]?Number((100*instantReplies[1]/replyCount[1]).toFixed(1)):null
  ]
  return {
    sessions,longest,totalMessages,
    sentFirst:unknownFirst?null:sentFirst,
    switches:unidentified?null:switches,
    median,
    lastSender:unknownSide?null:lastSender,
    icebreakers:unknownSide?null:icebreakers,
    followUps:unknownSide?null:followUps,
    replyAvg,
    replyCounts:unknownSide?null:replyCount,
    instantReplies:unknownSide?null:instantReplies,
    instantRate,
    nightMessages:unknownSide?null:nightMessages,
    morningMessages:unknownSide?null:morningMessages,
    monthlyInitiators:unknownSide?[]:[...monthly.values()]
  }
}

export function habits(events,minutes=60,from=-Infinity,until=Infinity) {
  const {sessions,longest,sentFirst,switches,median}=computeHabits(events,minutes,from,until)
  return {sessions,longest,sentFirst,switches,median}
}

export function habitDetails(events,minutes=60,from=-Infinity,until=Infinity) {
  return computeHabits(events,minutes,from,until)
}
