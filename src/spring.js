export const SPRING_PRESETS={
  reorder:{stiffness:380,damping:26,mass:1,restValue:0.08,restVelocity:0.6},
  release:{stiffness:520,damping:22,mass:1,restValue:0.0008,restVelocity:0.008}
}

export function stepSpring(value,velocity,target,dtSeconds,{
  stiffness=380,
  damping=26,
  mass=1,
  restValue=0.08,
  restVelocity=0.6
}={}){
  const totalDt=Math.max(0,Math.min(Number(dtSeconds)||0,0.064))
  if(totalDt===0) return {value,velocity,settled:false}
  const steps=Math.max(1,Math.ceil(totalDt/0.008))
  const h=totalDt/steps
  const invMass=1/Math.max(0.1,mass)
  let x=value,v=velocity
  for(let i=0;i<steps;i++){
    const force=-stiffness*(x-target)-damping*v
    v+=force*invMass*h
    x+=v*h
  }
  const settled=Math.abs(x-target)<restValue&&Math.abs(v)<restVelocity
  return settled?{value:target,velocity:0,settled:true}:{value:x,velocity:v,settled:false}
}

export function moveGroupOrder(keys,key,action){
  if(!Array.isArray(keys))return []
  const list=keys.slice()
  const index=list.indexOf(key)
  if(index===-1)return list
  let target=index
  if(action==='top')target=0
  else if(action==='up')target=Math.max(0,index-1)
  else if(action==='down')target=Math.min(list.length-1,index+1)
  else if(typeof action==='number'&&Number.isFinite(action)){
    target=Math.max(0,Math.min(list.length-1,Math.trunc(action)))
  }
  if(target===index)return list
  list.splice(index,1)
  list.splice(target,0,key)
  return list
}
