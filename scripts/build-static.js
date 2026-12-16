import {copyFileSync,existsSync,mkdirSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const DEFAULT_ROOT=resolve(fileURLToPath(new URL('..',import.meta.url)))

export function buildStatic({rootDir=DEFAULT_ROOT,outDir=join(rootDir,'dist')}={}){
  const target=resolve(outDir)
  if(target===resolve(rootDir)) throw new Error('OUT_DIR_CANNOT_EQUAL_ROOT')
  rmSync(target,{recursive:true,force:true})
  mkdirSync(join(target,'src'),{recursive:true})
  mkdirSync(join(target,'node_modules','fflate','esm'),{recursive:true})

  let html=readFileSync(join(rootDir,'index.html'),'utf8')
  html=html
    .replace(/<link rel="stylesheet" href="\.?\/style\.css">/,'<meta name="lovepaper-mode" content="static"><link rel="stylesheet" href="./style.css?v=creator-logo-size-1">')
    .replace('src="/src/page.js"','src="./src/page.js"')
  writeFileSync(join(target,'index.html'),html,'utf8')
  copyFileSync(join(rootDir,'style.css'),join(target,'style.css'))

  const srcDir=join(rootDir,'src')
  const jsFiles=readdirSync(srcDir).filter(f=>f.endsWith('.js')).sort()
  for(const f of jsFiles){
    copyFileSync(join(srcDir,f),join(target,'src',f))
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
