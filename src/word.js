import {zipSync,strToU8} from '../node_modules/fflate/esm/browser.js'

const ns='http://schemas.openxmlformats.org/'
const rel=ns+'officeDocument/2006/relationships'
const word=ns+'wordprocessingml/2006/main'
const drawing=ns+'drawingml/2006/'
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const xml=s=>strToU8(header+s)
const relationships=items=>xml('<Relationships xmlns="'+ns+'package/2006/relationships">'+
  items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>')
const escape=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">')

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
function picture(i,photo){
  const ext=photo?'cx="'+Math.round(parseFloat(photo.style.width)*36000)+'" cy="'+Math.round(parseFloat(photo.style.height)*36000)+'"':'cx="5940000" cy="1466438"'
  return `<w:p><w:r><w:drawing><wp:inline><wp:extent ${ext}/><wp:docPr id="${i}" name="Figure ${i}"/>
  <a:graphic><a:graphicData uri="${drawing}picture"><pic:pic>
  <pic:nvPicPr><pic:cNvPr id="${i}" name="Figure ${i}"/><pic:cNvPicPr/></pic:nvPicPr>
  <pic:blipFill><a:blip r:embed="img${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
  </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
}
export function makeWord(book){
  const files={},links=[['styles','styles','styles.xml']]
  const face=({hei:'微软雅黑',kai:'楷体',song:'宋体'})[book.dataset.font]||'宋体'
  const normal=2*Number(book.dataset.size||11)
  const accent=({forest:'255B47',rose:'993A54',ink:'30343A',ocean:'214D80'})[book.dataset.accent]||{nature:'285749',story:'953F51',minimal:'222222',data:'17427A'}[book.dataset.theme]
  let body='',i=0
  const margin=Math.round(Number(book.dataset.inset||18)*1440/25.4)
  const available=11906-2*margin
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
      if(!node.matches('.mast,h1,h2,p,.plot,img,canvas,footer')){
        if(!node.matches('.axis')) renderPart(node,width)
        continue
      }
      if(node.matches('canvas')){
        const name='media/rhythm'+(++i)+'.png'
        files['word/'+name]=Uint8Array.from(atob(node.toDataURL().split(',')[1]),c=>c.charCodeAt(0))
        links.push(['img'+i,'image',name])
        body+=picture(i,{style:{width:'143mm',height:'50.47mm'}})
        continue
      }
      if(node.matches('img')){
        const name='media/photo'+(++i)+'.jpg'
        files['word/'+name]=Uint8Array.from(atob(node.src.split(',')[1]),c=>c.charCodeAt(0))
        links.push(['img'+i,'image',name])
        const mm=Math.min(parseFloat(node.style.width),width*25.4/1440)
        body+=picture(i,{style:{width:mm+'mm',height:mm*node.height/node.width+'mm'}})
        continue
      }
      if(node.matches('.plot')){
        files['word/media/chart'+(++i)+'.png']=chart(node)
        links.push(['img'+i,'image','media/chart'+i+'.png'])
        const mm=Math.min(165,width*25.4/1440)
        body+=picture(i,{style:{width:mm+'mm',height:mm*395/1600+'mm'}})
        continue
      }
      const text=node.matches('.mast')?[...node.children].map(x=>x.textContent).join('     '):node.textContent
      const style=node.matches('h1')?'Title':node.matches('h2')?'Heading1':
        node.matches('.mast')?'Brand':node.matches('.caption,.axis,footer,.period')?'Caption':'Normal'
      const br=node.matches('.mast') && node.parentElement.previousElementSibling?'<w:pageBreakBefore/>':''
      const flow=node.matches('.authored,.personal,.dedication')?
        '<w:spacing w:line="'+normal*14+'" w:lineRule="exact" w:after="80"/>':''
      body+='<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+br+flow+'</w:pPr><w:r><w:t xml:space="preserve">'+escape(text)+'</w:t></w:r></w:p>'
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
    [['Normal',normal],['Brand',26],['Title',42],['Heading1',30],['Caption',18]].map(([style,size])=>
      `<w:style w:type="paragraph" w:styleId="${style}"><w:name w:val="${style==='Heading1'?'heading 1':style}"/>
      <w:pPr><w:spacing w:before="${style==='Heading1'?180:0}" w:after="170" w:line="320" w:lineRule="auto"/>
      ${style==='Heading1'?'<w:outlineLvl w:val="0"/>':''}</w:pPr>
      <w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="${face}"/>${['Brand','Title','Heading1'].includes(style)?'<w:b/>':''}
      <w:color w:val="${['Brand','Title','Heading1'].includes(style)?accent:'253733'}"/><w:sz w:val="${size}"/></w:rPr></w:style>`).join('')+'</w:styles>')
  files['word/document.xml']=xml(`<w:document xmlns:w="${word}" xmlns:r="${rel}" xmlns:wp="${drawing}wordprocessingDrawing" xmlns:a="${drawing}main" xmlns:pic="${drawing}picture">
    <w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="${margin}" w:bottom="1134" w:left="${margin}" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`)
  return new Blob([zipSync(files)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
}
