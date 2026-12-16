export function computeSlideTransition(fromIdx,toIdx,total){
  if(!total || total<=0) return {index:0,direction:'open',progress:0}
  const index=Math.max(0,Math.min(total-1,Number(toIdx)||0))
  const direction=fromIdx===null||fromIdx===undefined||fromIdx===index?'open':(index>fromIdx?'next':'prev')
  const progress=(index+1)/total
  return {index,direction,progress}
}
