import {createHash} from 'node:crypto'
import {copyFileSync,existsSync,mkdirSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const DEFAULT_ROOT=resolve(fileURLToPath(new URL('..',import.meta.url)))

export function buildStatic({rootDir=DEFAULT_ROOT,outDir=join(rootDir,'dist')}={}){
  const target=resolve(outDir)
  if(target===resolve(rootDir)) throw new Error('OUT_DIR_CANNOT_EQUAL_ROOT')
  rmSync(target,{recursive:true,force:true})
  // Keep module imports, dynamic imports and workers in the same release directory.
  const srcDir=join(rootDir,'src')
  const jsFiles=readdirSync(srcDir).filter(f=>f.endsWith('.js')).sort()
  const hash=createHash('sha256')
  const inputs=['index.html','treehole.html','style.css','treehole.css',...jsFiles.map(f=>'src/'+f)]
  for(const name of inputs){
    hash.update(name).update('\0').update(readFileSync(join(rootDir,name))).update('\0')
  }
  const version=hash.digest('hex').slice(0,16)
  const modules='src-'+version
  mkdirSync(join(target,modules),{recursive:true})
  function versionAssets(markup){
    return markup
      .replace(/src="\.?\/src\/(page|treehole)\.js"/g, 'src="./'+modules+'/$1.js"')
      .replace(/href="\.?\/(style|treehole)\.css"/g, 'href="./$1.css?v='+version+'"')
  }
  mkdirSync(join(target,'node_modules','fflate','esm'),{recursive:true})

  let html=readFileSync(join(rootDir,'index.html'),'utf8')
  html=html
    .replace(/<link rel="stylesheet" href="\.?\/style\.css">/,'<meta name="lovepaper-mode" content="static"><link rel="stylesheet" href="./style.css">')

  // Navigation entries injected at build so both repos stay in sync.
  const treeholeEntry='<a class="headerLink" href="./treehole.html" style="text-decoration:none">树洞</a>'
  const wechatGuideUrl='https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com/wechat-guide/'
  const wechatGuideEntry=`<a class="headerLink" href="${wechatGuideUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">微信导出</a>`
  const navigation=/<nav class="topNav"[^>]*>[\s\S]*?<\/nav>/
  html=html.replace(navigation,nav=>{
    let extra=''
    if(!nav.includes('href="./treehole.html"')) extra+=treeholeEntry
    if(!nav.includes('wechat-guide/')) extra+=wechatGuideEntry
    return nav.replace('</nav>',extra+'</nav>')
  })
  // Point the WeChat export guide buttons to the domestic CloudBase guide page.
  html=html.replace(
    '<a class="guideBtn" href="https://github.com/mofan6/Moect/releases" target="_blank" rel="noopener noreferrer">前往 Moect Releases 下载页 ↗</a>',
    `<a class="guideBtn" href="${wechatGuideUrl}" target="_blank" rel="noopener noreferrer">微信导出指南：国内下载与安装排障 ↗</a>`
  )
  html=html.replace(
    '<a class="guideLink" href="https://github.com/mofan6/Moect/releases" target="_blank" rel="noopener noreferrer">Moect ↗</a>',
    `<a class="guideLink" href="${wechatGuideUrl}" target="_blank" rel="noopener noreferrer">Moect 国内下载与指南 ↗</a>`
  )
  writeFileSync(join(target,'index.html'),versionAssets(html),'utf8')
  copyFileSync(join(rootDir,'style.css'),join(target,'style.css'))
  const treehole=readFileSync(join(rootDir,'treehole.html'),'utf8')
  writeFileSync(join(target,'treehole.html'),versionAssets(treehole))
  copyFileSync(join(rootDir,'treehole.css'),join(target,'treehole.css'))

  // Older cached HTML and open tabs still request modules at the original paths.
  mkdirSync(join(target,'src'),{recursive:true})
  for(const f of jsFiles){
    copyFileSync(join(srcDir,f),join(target,'src',f))
    copyFileSync(join(srcDir,f),join(target,modules,f))
  }

  const fflateSrc=join(rootDir,'node_modules','fflate','esm','browser.js')
  if(!existsSync(fflateSrc)) throw new Error('MISSING_FFLATE_BROWSER_MODULE')
  copyFileSync(fflateSrc,join(target,'node_modules','fflate','esm','browser.js'))

  const cardRel=join('assets','aistudio','WYF_original_vector_4x_a62ea42e.png')
  const cardSrc=join(rootDir,'public',cardRel)
  if(existsSync(cardSrc)){
    mkdirSync(join(target,'assets','aistudio'),{recursive:true})
    copyFileSync(cardSrc,join(target,cardRel))
  }

  // Prevent GitHub Pages Jekyll from ignoring dist/node_modules/
  writeFileSync(join(target,'.nojekyll'),'')

  let totalBytes=0
  const files=[]
  const walk=dir=>{
    for(const entry of readdirSync(dir)){
      const full=join(dir,entry)
      const st=statSync(full)
      if(st.isDirectory()) walk(full)
      else{
        totalBytes+=st.size
        files.push(full.slice(target.length+1).replaceAll('\\','/'))
      }
    }
  }
  walk(target)
  return {outDir:target,files:files.sort(),totalBytes}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const outArg=process.argv.find(a=>a.startsWith('--out='))?.slice(6)
  const result=buildStatic(outArg?{outDir:resolve(outArg)}:{})
  console.log(`Built static bundle: ${result.files.length} files (${(result.totalBytes/1024).toFixed(1)} KiB) -> ${result.outDir}`)
}
