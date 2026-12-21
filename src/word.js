import {zipSync,strToU8} from '../node_modules/fflate/esm/browser.js'

const ns='http://schemas.openxmlformats.org/'
const rel=ns+'officeDocument/2006/relationships'
const word=ns+'wordprocessingml/2006/main'
const drawing=ns+'drawingml/2006/'
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const xml=s=>strToU8(header+s)
const relationships=items=>xml('<Relationships xmlns="'+ns+'package/2006/relationships">'+
  items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>')
const escape=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">')

const THEME_HEX={
  nature:{paper:'FFFFFF',ink:'172120',accent:'9B2C2C',shade:'F5F7F6',rule:'C9CECC',dark:'172120'},
  story:{paper:'FFF5EF',ink:'5C2D31',accent:'8A3444',shade:'F9EBE5',rule:'D4B7B3',dark:'7D4248'},
  minimal:{paper:'FFFFFF',ink:'1E1E1E',accent:'222222',shade:'F6F6F5',rule:'CCCCCC',dark:'222222'},
  data:{paper:'F7FAFF',ink:'142D52',accent:'17427A',shade:'EAF1FB',rule:'BAC8DC',dark:'173862'}
}

function chart(plot){
  const canvas=document.createElement('canvas')
  canvas.width=1600
  canvas.height=395
  const ctx=canvas.getContext('2d')
  const width=1600/plot.children.length
  Array.from(plot.children).forEach((bar,i)=>{
    const height=parseFloat(bar.style.height)*3.15
    ctx.fillStyle=getComputedStyle(bar).backgroundColor
    ctx.fillRect(i*width+2,315-height,width-4,height)
  })
  const labels=[...plot.nextElementSibling.children]
  ctx.font='34px "Microsoft YaHei", sans-serif'
  ctx.fillStyle='#354744'
  labels.forEach((label,i)=>{
    ctx.textAlign=i===0?'left':i===labels.length-1?'right':'center'
    const x=labels.length===5 && i>0 && i<4?(Number(label.textContent)+0.5)*width:i*1600/(labels.length-1)
    ctx.fillText(label.textContent,x,371)
  })
  return Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0))
}

function picture(i,widthMm,heightMm){
  const cx=Math.max(1,Math.round(widthMm*36000))
  const cy=Math.max(1,Math.round(heightMm*36000))
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="60"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${i}" name="Figure ${i}"/>
  <a:graphic><a:graphicData uri="${drawing}picture"><pic:pic>
  <pic:nvPicPr><pic:cNvPr id="${i}" name="Figure ${i}"/><pic:cNvPicPr/></pic:nvPicPr>
  <pic:blipFill><a:blip r:embed="img${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
  </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}

function svgDimensions(svgEl){
  const vb=svgEl.getAttribute('viewBox')
  if(vb){
    const parts=vb.trim().split(/[\s,]+/).map(Number)
    if(parts.length===4 && parts[2]>0 && parts[3]>0) return {w:parts[2],h:parts[3]}
  }
  const w=parseFloat(svgEl.getAttribute('width'))||svgEl.getBoundingClientRect?.().width||680
  const h=parseFloat(svgEl.getAttribute('height'))||svgEl.getBoundingClientRect?.().height||300
  return {w:Math.max(1,w),h:Math.max(1,h)}
}

async function rasterizeSvg(svgEl,bgHex='#FFFFFF',targetWidth=1600){
  const {w,h}=svgDimensions(svgEl)
  const scale=Math.max(1,Math.min(3,targetWidth/w))
  const pxW=Math.max(120,Math.round(w*scale))
  const pxH=Math.max(40,Math.round(h*scale))
  const clone=svgEl.cloneNode(true)
  clone.setAttribute('xmlns','http://www.w3.org/2000/svg')
  clone.setAttribute('width',String(pxW))
  clone.setAttribute('height',String(pxH))
  if(!clone.getAttribute('viewBox')) clone.setAttribute('viewBox',`0 0 ${w} ${h}`)
  const serialized=new XMLSerializer().serializeToString(clone)
  const blob=new Blob([serialized],{type:'image/svg+xml;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  try{
    const img=await new Promise((resolve,reject)=>{
      const el=new Image()
      el.onload=()=>resolve(el)
      el.onerror=()=>reject(new Error('svg-load-failed'))
      el.src=url
    })
    const canvas=document.createElement('canvas')
    canvas.width=pxW
    canvas.height=pxH
    const ctx=canvas.getContext('2d')
    ctx.fillStyle=bgHex
    ctx.fillRect(0,0,pxW,pxH)
    ctx.drawImage(img,0,0,pxW,pxH)
    const dataUrl=canvas.toDataURL('image/png')
    const bytes=Uint8Array.from(atob(dataUrl.split(',')[1]),c=>c.charCodeAt(0))
    return {bytes,ratio:h/w,w,h}
  }catch{
    return null
  }finally{
    URL.revokeObjectURL(url)
  }
}

export async function makeWordAsync(book){
  const themeKey=book.dataset.theme||'nature'
  const tHex=THEME_HEX[themeKey]||THEME_HEX.nature
  const svgAssets=new Map()
  const svgs=[...book.querySelectorAll('.natureFigSvg svg, .backCoverCrest svg')]
  const bg='#'+tHex.paper
  await Promise.all(svgs.map(async svg=>{
    const isCrest=Boolean(svg.closest('.backCoverCrest'))
    const asset=await rasterizeSvg(svg,bg,isCrest?640:1600)
    if(asset) svgAssets.set(svg,asset)
  }))
  return makeWord(book,svgAssets)
}

function paraXml(text,style='Normal',extraPpr='',runProps=''){
  const rpr=runProps?`<w:rPr>${runProps}</w:rPr>`:''
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${extraPpr}</w:pPr><w:r>${rpr}<w:t xml:space="preserve">${escape(text)}</w:t></w:r></w:p>`
}

function parseRatioPair(book){
  const rawLeft=book.style?.getPropertyValue?.('--nature-col-left')||'50fr'
  const num=parseFloat(rawLeft)
  if(!Number.isFinite(num)||num<35||num>65) return 50
  return Math.round(num)
}

export function makeWord(book,svgAssets=new Map()){
  const files={},links=[['styles','styles','styles.xml']]
  const face=({hei:'微软雅黑',kai:'楷体',song:'宋体'})[book.dataset.font]||'宋体'
  const normal=2*Number(book.dataset.size||11)
  const themeKey=book.dataset.theme||'nature'
  const tHex=THEME_HEX[themeKey]||THEME_HEX.nature
  const accent=({forest:'255B47',rose:'993A54',ink:'30343A',ocean:'214D80'})[book.dataset.accent]||tHex.accent
  let body='',i=0
  const margin=Math.round(Number(book.dataset.inset||18)*1440/25.4)
  const available=11906-2*margin
  const isTwoCol=book.dataset.columns!=='1'
  const colRatio=parseRatioPair(book)

  function renderSvgNode(svgEl,width,maxMm=165){
    const asset=svgAssets instanceof Map?svgAssets.get(svgEl):null
    if(!asset?.bytes) return false
    const name='media/fig'+(++i)+'.png'
    files['word/'+name]=asset.bytes
    links.push(['img'+i,'image',name])
    const maxW=Math.min(maxMm,width*25.4/1440)
    const widthMm=svgEl.closest('.backCoverCrest')?Math.min(44,maxW):maxW
    const heightMm=Math.max(4,widthMm*asset.ratio)
    body+=picture(i,widthMm,heightMm)
    return true
  }

  function renderBookTable(wrap,width){
    const cap=wrap.querySelector('.natureTableCap')
    if(cap) body+=paraXml(cap.textContent,'Caption','<w:spacing w:before="120" w:after="50"/>',`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="16"/>`)
    const table=wrap.querySelector('table')
    if(!table) return
    const headCells=[...table.querySelectorAll('thead th')]
    const bodyRows=[...table.querySelectorAll('tbody tr')]
    const colCount=Math.max(headCells.length,bodyRows[0]?.children.length||0,1)
    const weights=colCount===3?[0.31,0.28,0.41]:Array(colCount).fill(1/colCount)
    const colWidths=weights.map((w,idx)=>idx===colCount-1
      ?width-weights.slice(0,-1).reduce((s,v)=>s+Math.round(width*v),0)
      :Math.round(width*w))
    body+=`<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="${width}"/><w:tblLayout w:type="fixed"/>`+
      `<w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="${tHex.dark}"/>`+
      `<w:bottom w:val="single" w:sz="8" w:space="0" w:color="${tHex.dark}"/>`+
      `<w:insideH w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`+
      `<w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>`+
      `<w:tblGrid>${colWidths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    if(headCells.length){
      body+='<w:tr>'
      headCells.forEach((th,ci)=>{
        body+=`<w:tc><w:tcPr><w:tcW w:w="${colWidths[ci]}" w:type="dxa"/><w:tcBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${tHex.dark}"/></w:tcBorders></w:tcPr>`+
          paraXml(th.textContent,'Caption','<w:spacing w:before="0" w:after="0"/>',`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="15"/>`)+
          '</w:tc>'
      })
      body+='</w:tr>'
    }
    for(const tr of bodyRows){
      body+='<w:tr>'
      ;[...tr.children].forEach((td,ci)=>{
        const color=ci===2?'596662':tHex.ink
        const bold=ci===0?'<w:b/>':''
        body+=`<w:tc><w:tcPr><w:tcW w:w="${colWidths[ci]||colWidths[0]}" w:type="dxa"/></w:tcPr>`+
          paraXml(td.textContent,'Normal','<w:spacing w:before="0" w:after="0" w:line="220" w:lineRule="auto"/>',`${bold}<w:color w:val="${color}"/><w:sz w:val="${ci===2?14:15}"/>`)+
          '</w:tc>'
      })
      body+='</w:tr>'
    }
    body+='</w:tbl>'
  }

  function renderKpiStrip(strip,width){
    const cells=[...strip.querySelectorAll('.natureKpiCell')]
    if(!cells.length) return
    const colW=Math.floor(width/cells.length)
    const widths=cells.map((_,idx)=>idx===cells.length-1?width-colW*(cells.length-1):colW)
    body+=`<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="${width}"/><w:tblLayout w:type="fixed"/>`+
      `<w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="${tHex.dark}"/>`+
      `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="${tHex.dark}"/>`+
      `<w:insideV w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/></w:tblBorders>`+
      `<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>`+
      `<w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr>`
    cells.forEach((cell,ci)=>{
      const lbl=cell.querySelector('.natureKpiLabel')?.textContent||''
      const val=cell.querySelector('.natureKpiVal')?.textContent||''
      body+=`<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/></w:tcPr>`+
        paraXml(lbl,'Caption','<w:spacing w:before="0" w:after="20"/>','<w:color w:val="5B6764"/><w:sz w:val="13"/>')+
        paraXml(val,'Normal','<w:spacing w:before="0" w:after="0"/>',`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="22"/>`)+
        '</w:tc>'
    })
    body+='</w:tr></w:tbl>'
  }

  function renderBadgeGrid(grid,width){
    const cards=[...grid.querySelectorAll('.journalBadgeCard')]
    if(!cards.length) return
    const cols=4
    const colW=Math.floor(width/cols)
    const widths=Array.from({length:cols},(_,idx)=>idx===cols-1?width-colW*(cols-1):colW)
    body+=`<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="${width}"/><w:tblLayout w:type="fixed"/>`+
      `<w:tblBorders><w:top w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:bottom w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:left w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:right w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:insideH w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/>`+
      `<w:insideV w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/></w:tblBorders>`+
      `<w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>`+
      `<w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    for(let r=0;r<cards.length;r+=cols){
      body+='<w:tr>'
      for(let c=0;c<cols;c++){
        const card=cards[r+c]
        body+=`<w:tc><w:tcPr><w:tcW w:w="${widths[c]}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${tHex.shade}"/></w:tcPr>`
        if(card){
          const kicker=card.querySelector('.journalBadgeKicker')?.textContent||''
          const title=card.querySelector('h3')?.textContent||''
          const metric=card.querySelector('.caption')?.textContent||''
          body+=paraXml(kicker,'Caption','<w:spacing w:before="0" w:after="16"/>',`<w:b/><w:color w:val="${accent}"/><w:sz w:val="12"/>`)
          body+=paraXml(title,'Normal','<w:spacing w:before="0" w:after="16"/>',`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="16"/>`)
          body+=paraXml(metric,'Caption','<w:spacing w:before="0" w:after="0"/>','<w:color w:val="55635F"/><w:sz w:val="13"/>')
        }else{
          body+='<w:p/>'
        }
        body+='</w:tc>'
      }
      body+='</w:tr>'
    }
    body+='</w:tbl>'
  }

  function renderCalloutBox(box){
    const labelEl=box.querySelector('.natureAbstractLabel, strong')
    const paras=[...box.querySelectorAll('p')]
    const boxPpr=`<w:shd w:val="clear" w:color="auto" w:fill="${tHex.shade}"/><w:pBdr><w:left w:val="single" w:sz="16" w:space="8" w:color="${accent}"/></w:pBdr><w:ind w:left="140" w:right="120"/>`
    if(labelEl){
      body+=paraXml(labelEl.textContent,'Caption',boxPpr+'<w:spacing w:before="100" w:after="36"/>',`<w:b/><w:color w:val="${accent}"/><w:sz w:val="15"/>`)
    }
    const h2El=box.querySelector('h2')
    if(h2El){
      body+=paraXml(h2El.textContent,'Heading1',boxPpr+'<w:spacing w:before="100" w:after="40"/>',`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="18"/>`)
    }
    paras.forEach((p,idx)=>{
      const after=idx===paras.length-1?'100':'40'
      body+=paraXml(p.textContent,'Normal',boxPpr+`<w:spacing w:before="0" w:after="${after}" w:line="250" w:lineRule="auto"/>`,`<w:color w:val="${tHex.ink}"/><w:sz w:val="16"/>`)
    })
  }

  function renderPart(page,width=available){
    for(const node of page.children){
      if(node.matches('.columnPair')){
        const first=Math.round(width*Number(node.dataset.ratio)/100)
        body+='<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="'+width+'"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="'+first+'"/><w:gridCol w:w="'+(width-first)+'"/></w:tblGrid><w:tr>'
        for(const [k,w] of [first,width-first].entries()){
          body+='<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/></w:tcPr>'
          if(node.children[k]) renderPart({children:[node.children[k]]},w-180)
          else body+='<w:p/>'
          body+='</w:tc>'
        }
        body+='</w:tr></w:tbl>'
        continue
      }
      if(node.matches('.collagePair[data-collage="side"]')){
        const half=Math.round((width-180)/2)
        body+='<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="'+width+'"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="'+half+'"/><w:gridCol w:w="'+half+'"/></w:tblGrid><w:tr>'
        for(let k=0;k<2;k++){
          body+='<w:tc><w:tcPr><w:tcW w:w="'+half+'" w:type="dxa"/></w:tcPr>'
          if(node.children[k]) renderPart({children:[node.children[k]]},half-180)
          else body+='<w:p/>'
          body+='</w:tc>'
        }
        body+='</w:tr></w:tbl>'
        continue
      }
      if(node.matches('.natureTwoCol')){
        if(isTwoCol && node.children.length>=2){
          const leftW=Math.round(width*colRatio/100)
          const rightW=width-leftW
          body+=`<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="${width}"/><w:tblLayout w:type="fixed"/>`+
            `<w:tblBorders><w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/>`+
            `<w:insideV w:val="single" w:sz="2" w:space="0" w:color="${tHex.rule}"/></w:tblBorders>`+
            `<w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>`+
            `<w:tblGrid><w:gridCol w:w="${leftW}"/><w:gridCol w:w="${rightW}"/></w:tblGrid><w:tr>`
          for(const [k,w] of [[0,leftW],[1,rightW]]){
            body+=`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>`
            if(node.children[k]) renderPart(node.children[k],w-200)
            else body+='<w:p/>'
            body+='</w:tc>'
          }
          body+='</w:tr></w:tbl>'
        }else{
          for(const col of node.children) renderPart(col,width)
        }
        continue
      }
      if(node.matches('.natureAbstractBox,.natureCitationBox,.natureReflection')){
        renderCalloutBox(node)
        continue
      }
      if(node.matches('.natureKpiStrip')){
        renderKpiStrip(node,width)
        continue
      }
      if(node.matches('.natureTableWrap')){
        renderBookTable(node,width)
        continue
      }
      if(node.matches('.journalBadgeGrid')){
        renderBadgeGrid(node,width)
        continue
      }
      if(node.matches('.natureMetaBar')){
        const text=[...node.children].map(x=>x.textContent).filter(Boolean).join('   |   ')
        body+=paraXml(text,'Caption','<w:spacing w:before="40" w:after="90"/><w:pBdr><w:bottom w:val="single" w:sz="2" w:space="4" w:color="'+tHex.rule+'"/></w:pBdr>','<w:color w:val="5B6764"/><w:sz w:val="14"/>')
        continue
      }
      if(node.matches('.natureFigSvg,.backCoverCrest')){
        const svg=node.querySelector('svg')
        if(svg) renderSvgNode(svg,width,svg.closest('.backCoverCrest')?44:168)
        continue
      }
      if(node.tagName?.toLowerCase()==='svg'){
        renderSvgNode(node,width,165)
        continue
      }
      if(!node.matches('.mast,h1,h2,h3,p,.plot,img,canvas,footer')){
        if(!node.matches('.axis')) renderPart(node,width)
        continue
      }
      if(node.matches('canvas')){
        const name='media/rhythm'+(++i)+'.png'
        files['word/'+name]=Uint8Array.from(atob(node.toDataURL().split(',')[1]),c=>c.charCodeAt(0))
        links.push(['img'+i,'image',name])
        body+=picture(i,143,50.47)
        continue
      }
      if(node.matches('img')){
        const name='media/photo'+(++i)+'.jpg'
        files['word/'+name]=Uint8Array.from(atob(node.src.split(',')[1]),c=>c.charCodeAt(0))
        links.push(['img'+i,'image',name])
        const mm=Math.min(parseFloat(node.style.width),width*25.4/1440)
        body+=picture(i,mm,mm*node.height/node.width)
        continue
      }
      if(node.matches('.plot')){
        files['word/media/chart'+(++i)+'.png']=chart(node)
        links.push(['img'+i,'image','media/chart'+i+'.png'])
        const mm=Math.min(165,width*25.4/1440)
        body+=picture(i,mm,mm*395/1600)
        continue
      }
      const text=node.matches('.mast')?[...node.children].map(x=>x.textContent).join('     '):node.textContent
      const style=node.matches('h1')?'Title':node.matches('h2,h3')?'Heading1':
        node.matches('.mast')?'Brand':node.matches('.caption,.axis,footer,.period,.natureFigLegend,.natureAffil,.natureKeywordsRow,.natureBadgeIndex,.natureSmallNote')?'Caption':'Normal'
      const br=node.matches('.mast') && node.parentElement.previousElementSibling?'<w:pageBreakBefore/>':''
      const center=node.matches('.backCoverCenter,.backCoverTitle,.backCoverLead,.backCoverQuote')?'<w:jc w:val="center"/>':''
      const flow=node.matches('.authored,.personal,.dedication')?
        '<w:spacing w:line="'+normal*14+'" w:lineRule="exact" w:after="80"/>':
        node.matches('.natureFigLegend')?'<w:spacing w:before="30" w:after="90" w:line="220" w:lineRule="auto"/>':
        node.matches('.natureCol p')?'<w:spacing w:before="0" w:after="65" w:line="230" w:lineRule="auto"/>':''
      const rpr=node.matches('.natureCol p')?`<w:color w:val="${tHex.ink}"/><w:sz w:val="16"/>`:
        node.matches('.natureCol h2')?`<w:b/><w:color w:val="${tHex.ink}"/><w:sz w:val="18"/>`:
        node.matches('.natureSecTag')?`<w:b/><w:color w:val="${accent}"/><w:sz w:val="14"/>`:
        node.matches('.natureFigLegend')?`<w:color w:val="3D4A47"/><w:sz w:val="15"/>`:''
      body+=paraXml(text,style,br+center+flow,rpr)
    }
  }
  for(const page of book.children)renderPart(page)
  files['[Content_Types].xml']=xml(`<Types xmlns="${ns}package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`)
  files['_rels/.rels']=relationships([['main','officeDocument','word/document.xml']])
  files['word/_rels/document.xml.rels']=relationships(links)
  files['word/styles.xml']=xml(`<w:styles xmlns:w="${word}">`+
    [['Normal',normal],['Brand',24],['Title',38],['Heading1',22],['Caption',16]].map(([style,size])=>
      `<w:style w:type="paragraph" w:styleId="${style}"><w:name w:val="${style==='Heading1'?'heading 1':style}"/>
      <w:pPr><w:spacing w:before="${style==='Heading1'?110:0}" w:after="${style==='Caption'?90:110}" w:line="280" w:lineRule="auto"/>
      ${style==='Heading1'?'<w:outlineLvl w:val="0"/>':''}</w:pPr>
      <w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="${face}"/>${['Brand','Title','Heading1'].includes(style)?'<w:b/>':''}
      <w:color w:val="${['Brand','Title','Heading1'].includes(style)?accent:tHex.ink}"/><w:sz w:val="${size}"/></w:rPr></w:style>`).join('')+'</w:styles>')
  files['word/document.xml']=xml(`<w:document xmlns:w="${word}" xmlns:r="${rel}" xmlns:wp="${drawing}wordprocessingDrawing" xmlns:a="${drawing}main" xmlns:pic="${drawing}picture">
    <w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="${margin}" w:bottom="1000" w:left="${margin}" w:header="450" w:footer="450" w:gutter="0"/></w:sectPr></w:body></w:document>`)
  return new Blob([zipSync(files)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
}
