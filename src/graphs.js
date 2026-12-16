import {sum,hour,weekday} from './rhythm.js'
const ink='#354d50'
export function colorsForGraph(){
  const blue=globalThis.document?.getElementById('primary')?.value||'#356a90'
  const rose=globalThis.document?.getElementById('secondary')?.value||'#b84969'
  return [blue,rose]
}
export function tint(hex,t){
  return '#'+hex.slice(1).match(/../g).map(x=>Math.round(250+(parseInt(x,16)-250)*t).toString(16).padStart(2,'0')).join('')
}
export const names=['一天里的两条线','一周的节奏','星期与小时','消息类型占比','昼夜玫瑰图']
export const categories=['文字与引用','动画表情','图片','语音','其他']
export const share=(value,total)=>total?(value*100/total).toFixed(1)+'%':'—'
function sectorPath(cx,cy,rIn,rOut,a0,a1){
  const x0=cx+rOut*Math.cos(a0),y0=cy+rOut*Math.sin(a0)
  const x1=cx+rOut*Math.cos(a1),y1=cy+rOut*Math.sin(a1)
  const x2=cx+rIn*Math.cos(a1),y2=cy+rIn*Math.sin(a1)
  const x3=cx+rIn*Math.cos(a0),y3=cy+rIn*Math.sin(a0)
  const large=a1-a0>Math.PI?1:0
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rOut.toFixed(1)} ${rOut.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} A ${rIn.toFixed(1)} ${rIn.toFixed(1)} 0 ${large} 0 ${x3.toFixed(1)} ${y3.toFixed(1)} Z`
}
export function graph(data,which,side=0){
  const [blue,rose]=colorsForGraph(),green=blue
  const marks=[],targets=[]
  const rect=(x,y,w,h,color,r=0)=>marks.push({x,y,w,h,color,r})
  const label=(x,y,text,align='center',color=ink)=>marks.push({x,y,text:String(text),align,color})
  const path=(points,color)=>marks.push({points,color})
  const ring=(cx,cy,r,color,dash=false)=>marks.push({cx,cy,r,color,ring:true,dash})
  const sector=(cx,cy,rIn,rOut,a0,a1,color)=>marks.push({cx,cy,rIn,rOut,a0,a1,color,sector:true})
  if(which===4){
    const cx=275,cy=154,r0=24,rMax=112
    const rows=data.hours
    const totals=rows.map(sum)
    const max=Math.max(1,...totals)
    for(const f of [0.25,0.5,0.75,1]) ring(cx,cy,r0+(rMax-r0)*f,'#e2e6e3',f<1)
    ring(cx,cy,r0,'#d4dbd7',false)
    for(let h=0;h<24;h+=3){
      const a=-Math.PI/2+h*(Math.PI*2/24)
      const lx=cx+(rMax+16)*Math.cos(a), ly=cy+(rMax+16)*Math.sin(a)+5
      label(lx,ly,String(h).padStart(2,'0'),'center','#556965')
    }
    const step=Math.PI*2/24
    rows.forEach((row,h)=>{
      const a0=-Math.PI/2+h*step+0.025, a1=-Math.PI/2+(h+1)*step-0.025
      const tot=sum(row)
      if(tot>0){
        const rTot=r0+(rMax-r0)*Math.sqrt(tot/max)
        if(data.known){
          const rMid=r0+(rTot-r0)*(row[1]/tot)
          if(row[1]>0) sector(cx,cy,r0,rMid,a0,a1,blue)
          if(row[2]>0) sector(cx,cy,row[1]?Math.min(rTot,rMid+1):r0,rTot,a0,a1,rose)
        }else{
          sector(cx,cy,r0,rTot,a0,a1,green)
        }
      }
      const am=(a0+a1)/2, rHit=tot?r0+(rMax-r0)*Math.sqrt(tot/max)*0.65:r0+16
      targets.push({
        x:cx+rHit*Math.cos(am)-14,y:cy+rHit*Math.sin(am)-14,w:28,h:28,
        title:hour(h)+'　共 '+tot+' 条'+(data.known?' · 发出 '+row[1]+' · 收到 '+row[2]:'')
      })
    })
    label(cx,cy+5,'24h','center','#556965')
    if(data.known){
      rect(460,54,18,12,blue,3);label(486,66,'我（内环）','left')
      rect(600,54,18,12,rose,3);label(626,66,'收到（外环）','left')
    }else{
      rect(460,54,18,12,green,3);label(486,66,'合计消息量','left')
    }
    const peakH=totals.indexOf(Math.max(...totals))
    const nightTot=rows.slice(23).concat(rows.slice(0,5)).reduce((a,r)=>a+sum(r),0)
    const dayTot=totals.reduce((a,b)=>a+b,0)
    label(460,110,'最活跃时段：'+hour(peakH)+'（'+totals[peakH]+' 条）','left')
    label(460,144,'深夜对话（23–04 时）：'+nightTot.toLocaleString('en-US')+' 条 · '+share(nightTot,dayTot),'left')
    label(460,178,'日间对话（08–18 时）：'+rows.slice(8,19).reduce((a,r)=>a+sum(r),0).toLocaleString('en-US')+' 条','left')
    label(460,214,'顺时针 00 至 23 时，面积按平方根缩放','left','#6a7a76')
    return {marks,targets}
  }
  if(which===3){
    const colors=[blue,rose,'#4d8c77','#c18b38','#888595']
    categories.forEach((name,i)=>{
      rect(35+i*161,19,18,16,colors[i])
      label(60+i*161,34,name,'left')
    })
    const groups=data.known?[1,2]:[0]
    groups.forEach((s,r)=>{
      const vals=data.types.map(row=>s?row[s]:sum(row))
      const total=vals.reduce((a,b)=>a+b,0), y=groups.length===1?150:92+r*119
      const title=['合计','发出','收到'][s]
      label(35,y-13,title+'   '+total.toLocaleString('en-US')+' 条','left')
      let x=35
      vals.forEach((value,i)=>{
        const w=total?value/total*780:0
        rect(x,y,w,33,colors[i])
        const detail=title+' · '+categories[i]+' '+value+' 条 · '+share(value,total)
        if(w) targets.push({x,y,w,h:33,title:detail})
        x+=w
        label(35+i*161,y+62,value.toLocaleString('en-US')+' · '+share(value,total),'left',ink)
        targets.push({x:35+i*161,y:y+39,w:150,h:34,title:detail})
      })
    })
    return {marks,targets}
  }
  const rows=[data.hours,data.week,data.cells][which]
  const sides=data.known && which!==2?[1,2]:[which===2&&data.known?side:0]
  const colors=[green,blue,rose]
  const get=(r,s)=>s?r[s]:sum(r)
  const max=Math.max(1,...rows.flatMap(r=>sides.map(s=>get(r,s))))
  const explain=(row,i)=>{
    const key=which===0?hour(i):which===1?weekday(i):weekday(Math.floor(i/24))+' '+hour(i%24)
    return key+'　共 '+sum(row)+' 条'+(data.known?' · 发出 '+row[1]+' · 收到 '+row[2]:'')
  }
  if(which===2){
    const s=sides[0]
    const ramp=Array.from({length:7},(_,i)=>tint(s===1?blue:rose,i/6))
    for(let d=0;d<7;d++) label(46,52+d*32,weekday(d),'right')
    for(let h=0;h<24;h+=3) label(75+h*32,21,String(h).padStart(2,'0'))
    rows.forEach((row,i)=>{
      const x=60+i%24*32,y=32+Math.floor(i/24)*32
      const value=get(row,s)
      rect(x,y,28,28,ramp[Math.ceil(6*Math.sqrt(value/max))],5)
      targets.push({x,y,w:32,h:32,title:explain(row,i)})
    })
    label(60,283,['合计','发出','收到'][s]+' · 累计条数','left')
    label(565,283,'0','right')
    ramp.forEach((c,i)=>rect(580+29*i,268,26,16,c,4))
    label(830,283,Math.max(...rows.map(r=>get(r,s))),'right')
  }else{
    const top=Math.ceil(max/4)*4
    const slot=760/rows.length
    const x=i=>66+slot*(i+.5), y=v=>250-190*v/top
    sides.forEach((s,i)=>{
      rect(66+i*125,15,20,12,colors[s],4)
      label(94+i*125,28,['合计','发出','收到'][s],'left')
    })
    label(826,28,'单位 · 条','right')
    for(let j=0;j<=4;j++){
      const v=top*j/4
      rect(66,y(v),760,1,'#e2e6e3')
      label(57,y(v)+6,v,'right')
    }
    rows.forEach((row,i)=>{
      if(which===1 || i%3===0 || i===23) label(x(i),279,which===1?weekday(i):String(i).padStart(2,'0'))
      targets.push({x:66+slot*i,y:40,w:slot,h:220,title:explain(row,i)})
    })
    for(const s of sides){
      const points=rows.map((row,i)=>[x(i),y(get(row,s))])
      if(which===0) path(points,colors[s])
      for(const [cx,cy] of points){
        if(which===0) rect(cx-3.5,cy-3.5,7,7,colors[s],3.5)
        else rect(cx+(s===1?-30:s===2?2:-14),cy,28,250-cy,colors[s],5)
      }
    }
  }
  return {marks,targets}
}
export function draw(canvas,{marks}){
  canvas.width=1700
  canvas.height=600
  const c=canvas.getContext('2d')
  c.scale(2,2)
  c.font='17px "Microsoft YaHei",sans-serif'
  for(const m of marks){
    c.fillStyle=m.color
    if(m.points){
      c.beginPath()
      m.points.forEach(([x,y],idx)=>idx?c.lineTo(x,y):c.moveTo(x,y))
      c.lineWidth=3
      c.lineJoin='round'
      c.lineCap='round'
      c.strokeStyle=m.color
      c.stroke()
    }else if(m.ring){
      c.save()
      c.beginPath()
      c.arc(m.cx,m.cy,m.r,0,Math.PI*2)
      c.strokeStyle=m.color
      c.lineWidth=1
      if(m.dash) c.setLineDash([3,3])
      c.stroke()
      c.restore()
    }else if(m.sector){
      c.beginPath()
      c.arc(m.cx,m.cy,m.rOut,m.a0,m.a1)
      c.arc(m.cx,m.cy,m.rIn,m.a1,m.a0,true)
      c.closePath()
      c.fill()
    }else if(m.text!==undefined){
      c.textAlign=m.align
      c.fillText(m.text,m.x,m.y)
    }else if(m.r){
      c.beginPath()
      c.roundRect(m.x,m.y,m.w,m.h,m.r)
      c.fill()
    }else c.fillRect(m.x,m.y,m.w,m.h)
  }
}
export function svg({marks}){
  // Marks contain only internal labels and numeric counts.
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 850 300" width="850" height="300" font-family="Microsoft YaHei,sans-serif" font-size="17">'+marks.map(m=>{
    if(m.points) return `<polyline points="${m.points.join(' ')}" fill="none" stroke="${m.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`
    if(m.ring) return `<circle cx="${m.cx}" cy="${m.cy}" r="${m.r.toFixed(1)}" fill="none" stroke="${m.color}"${m.dash?' stroke-dasharray="3 3"':''}/>`
    if(m.sector) return `<path d="${sectorPath(m.cx,m.cy,m.rIn,m.rOut,m.a0,m.a1)}" fill="${m.color}"/>`
    if(m.text!==undefined) return `<text x="${m.x}" y="${m.y}" text-anchor="${({left:'start',right:'end',center:'middle'})[m.align]}" fill="${m.color}">${m.text}</text>`
    return `<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"${m.r?` rx="${m.r}"`:''} fill="${m.color}"/>`
  }).join('')+'</svg>'
}
