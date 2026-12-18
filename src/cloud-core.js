export const HEART_VIEWBOX={
  width:840,
  height:480,
  cx:420,
  cy:224,
  scale:13.6,
  inset:0.93,
  spiralCenterY:236
}

export const OVAL_VIEWBOX={
  width:840,
  height:410,
  cx:420,
  cy:205
}

export function heartOutlinePoints(cx=HEART_VIEWBOX.cx,cy=HEART_VIEWBOX.cy,scale=HEART_VIEWBOX.scale,steps=120){
  const pts=[]
  for(let k=0;k<steps;k++){
    const t=(k/steps)*Math.PI*2
    const x=cx+scale*16*Math.pow(Math.sin(t),3)
    const y=cy-scale*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))
    pts.push([x,y])
  }
  return pts
}

export function heartSvgPath(cx=HEART_VIEWBOX.cx,cy=HEART_VIEWBOX.cy,scale=HEART_VIEWBOX.scale,steps=120){
  const pts=heartOutlinePoints(cx,cy,scale,steps)
  return 'M '+pts.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')+' Z'
}

export function isPointInPolygon(x,y,polygon){
  let inside=false
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [xi,yi]=polygon[i]
    const [xj,yj]=polygon[j]
    const intersects=((yi>y)!==(yj>y))&&(x<((xj-xi)*(y-yi))/((yj-yi)||1e-9)+xi)
    if(intersects)inside=!inside
  }
  return inside
}

export function isBoxInsidePolygon(x,y,width,height,polygon){
  const hw=width/2,hh=height/2
  const samples=[
    [x,y],
    [x-hw,y-hh],
    [x+hw,y-hh],
    [x-hw,y+hh],
    [x+hw,y+hh],
    [x,y-hh],
    [x,y+hh],
    [x-hw,y],
    [x+hw,y]
  ]
  return samples.every(([px,py])=>isPointInPolygon(px,py,polygon))
}

function buildPolygonMask(polygon,width,height,cell=2){
  const cols=Math.ceil(width/cell)
  const rows=Math.ceil(height/cell)
  const mask=new Uint8Array(cols*rows)
  for(let r=0;r<rows;r++){
    const y=r*cell+cell*0.5
    const xs=[]
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const [xi,yi]=polygon[i]
      const [xj,yj]=polygon[j]
      if((yi>y)!==(yj>y)){
        xs.push(xi+((y-yi)*(xj-xi))/((yj-yi)||1e-9))
      }
    }
    if(xs.length<2)continue
    xs.sort((a,b)=>a-b)
    const rowOff=r*cols
    for(let k=0;k+1<xs.length;k+=2){
      const cStart=Math.max(0,Math.ceil((xs[k]-cell*0.5)/cell))
      const cEnd=Math.min(cols-1,Math.floor((xs[k+1]-cell*0.5)/cell))
      for(let c=cStart;c<=cEnd;c++)mask[rowOff+c]=1
    }
  }
  return {cols,rows,cell,mask}
}

function isBoxInsideMask(x,y,width,height,{cols,rows,cell,mask}){
  const hw=width/2,hh=height/2
  const samples=[
    [x,y],
    [x-hw,y-hh],
    [x+hw,y-hh],
    [x-hw,y+hh],
    [x+hw,y+hh],
    [x,y-hh],
    [x,y+hh],
    [x-hw,y],
    [x+hw,y]
  ]
  for(const [px,py] of samples){
    const c=Math.floor(px/cell)
    const r=Math.floor(py/cell)
    if(c<0||c>=cols||r<0||r>=rows||!mask[r*cols+c])return false
  }
  return true
}

export function defaultMeasureWord(word,size){
  let units=0
  for(const ch of String(word||'')){
    units+=ch.charCodeAt(0)>127?1:0.56
  }
  return units*size
}

export function heartBackdropForPalette(paletteIndex,custom=false){
  if(custom)return {fill:'#fcf2f4',stroke:'rgba(167,60,88,.18)'}
  if(paletteIndex===1)return {fill:'#eff5f7',stroke:'rgba(20,89,118,.18)'}
  if(paletteIndex===2)return {fill:'#f3f2ee',stroke:'rgba(32,48,47,.16)'}
  return {fill:'#fdf1f3',stroke:'rgba(167,60,88,.18)'}
}

export function computeWordCloudLayout(words,{
  sideIndex=0,
  heart=false,
  colors=['#a73c58','#275953'],
  measureWidth=defaultMeasureWord
}={}){
  if(!Array.isArray(words)||!words.length)return {width:840,height:heart?HEART_VIEWBOX.height:OVAL_VIEWBOX.height,items:[]}
  const W=heart?HEART_VIEWBOX.width:OVAL_VIEWBOX.width
  const H=heart?HEART_VIEWBOX.height:OVAL_VIEWBOX.height
  const cx=heart?HEART_VIEWBOX.cx:OVAL_VIEWBOX.cx
  const cy=heart?HEART_VIEWBOX.spiralCenterY:OVAL_VIEWBOX.cy
  const heartMask=heart
    ?buildPolygonMask(heartOutlinePoints(HEART_VIEWBOX.cx,HEART_VIEWBOX.cy,HEART_VIEWBOX.scale*HEART_VIEWBOX.inset,96),W,H,2)
    :null
  const max=Math.max(1,...words.map(w=>w.counts?.[sideIndex]??0))
  const placedItems=[]

  for(let idx=0;idx<words.length;idx++){
    const entry=words[idx]
    const count=entry.counts?.[sideIndex]??0
    let size=heart
      ?Math.round(12+26*Math.pow(count/max,0.72))
      :Math.round(15+43*Math.sqrt(count/max))
    let placed=false
    const basePhase=idx===0?0:idx*2.399963229728653
    while(!placed&&size>=10){
      const textWidth=Math.ceil(measureWidth(entry.word,size))
      const width=textWidth+(heart?6:10)
      const height=Math.ceil(size*(heart?1.16:1.28))+(heart?2:4)
      const steps=heart?3200:1800
      for(let step=0;step<steps;step++){
        const angle=basePhase+step*0.36
        const r=(heart?3.25:5.3)*Math.sqrt(step)
        const x=Math.round(cx+(heart?1.18:2)*r*Math.cos(angle))
        const y=Math.round(cy+r*Math.sin(angle))
        if(heart){
          if(!isBoxInsideMask(x,y,width,height,heartMask))continue
        }else{
          if(x<width/2||x+width/2>W||y<height/2||y+height/2>H)continue
        }
        if(placedItems.some(v=>2*Math.abs(v.x-x)<width+v.width&&2*Math.abs(v.y-y)<height+v.height))continue
        const c1=entry.counts?.[1]??0
        const c2=entry.counts?.[2]??0
        const color=heart&&(c1||c2)?(c1>=c2?colors[0]:colors[1]):colors[placedItems.length%colors.length]
        placedItems.push({
          word:entry.word,
          counts:entry.counts,
          count,
          x,
          y,
          width,
          height,
          size,
          color
        })
        placed=true
        break
      }
      size-=Math.max(1,Math.floor(size*0.16))
    }
  }
  return {width:W,height:H,items:placedItems}
}
