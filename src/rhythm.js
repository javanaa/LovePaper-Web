// Input is timeline(): stable chronological order, system records already removed.
export function rhythm({seconds,direction,category},from,until){
  const types=Array.from({length:5},()=>[0,0,0])
  const cells=Array.from({length:168},()=>[0,0,0])
  let first=0,last=0,days=0,day,previous=0,total=0,known=true
  for(let i=0;i<seconds.length;i++){
    const t=seconds[i]
    if(t<from) continue
    if(t>=until) break
    const local=t+28800, d=Math.floor(local/86400)
    const slot=((d+3)%7)*24+Math.floor(local%86400/3600)
    const side=direction[i]
    types[category[i]][side]++
    cells[slot][side]++
    if(!side) known=false
    if(day!==d){
      if(previous===1) last++
      if(side===1) first++
      days++
      day=d
    }
    previous=side
    total++
  }
  if(previous===1) last++
  const fold=(size,at)=>Array.from({length:size},(_,k)=>
    cells.reduce((acc,row,i)=>{
      if(at(i)===k) for(let j=0;j<3;j++) acc[j]+=row[j]
      return acc
    },[0,0,0]))
  const hours=fold(24,i=>i%24),week=fold(7,i=>Math.floor(i/24))
  return {types,cells,hours,week,total,days,known:known&&total>0,first:known?first:null,last:known?last:null}
}
export const sum=row=>row[0]+row[1]+row[2]
export const weekday=i=>'周'+'一二三四五六日'[i]
export const hour=i=>String(i).padStart(2,'0')+' 时'
export function summary(data){
  const values=data.cells.map(sum)
  const peak=Math.max(...values),i=values.indexOf(peak)
  if(!peak) return '所选日期没有非系统消息。'
  const top=weekday(Math.floor(i/24))+' '+hour(i%24)
  const lead='非系统消息共 '+data.total.toLocaleString('en-US')+' 条。'+top+'的累计记录最多，共 '+peak+' 条。'
  return lead+(data.known?'在有消息的 '+data.days+' 天里，我发出当天首条消息的有 '+data.first+' 天，末条有 '+data.last+' 天。':'缺少收发方向，仅显示合计。')
}
