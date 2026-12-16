function add(map,key,n=1) {
  map.set(key,(map.get(key)??0)+n)
}
export function distribute(messages) {
  const days=new Map()
  for(const {author,at,kind,outgoing} of messages) {
    const time=new Date(at+28800000)
    const date=time.toISOString().slice(0,10)
    if(!days.has(date)) days.set(date,{authors:new Map(),kinds:new Map(),hours:Array(24).fill(0),outgoing:0,unknown:0})
    const day=days.get(date)
    day.hours[time.getUTCHours()]++
    if(kind!=='system') {
      add(day.authors,author)
      if(outgoing===true) day.outgoing++
      if(typeof outgoing!=='boolean') day.unknown++
    }
    add(day.kinds,kind)
  }
  return days
}
export function combine(days,dates) {
  const authors=new Map(), kinds=new Map(), hours=Array(24).fill(0)
  let outgoing=0,unknown=0
  for(const date of dates) {
    const day=days.get(date)
    outgoing+=day.outgoing
    unknown+=day.unknown
    for(const [k,v] of day.authors) add(authors,k,v)
    for(const [k,v] of day.kinds) add(kinds,k,v)
    day.hours.forEach((v,i)=>hours[i]+=v)
  }
  return {authors,kinds,hours,outgoing,unknown}
}
