import {createServer} from 'node:http'
import {existsSync,readFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {sanitizeDecisionItems,buildDecisionRequest,parseDecisionAnswers} from './src/decisions-core.js'

export const assets=new Map([
  ...['index.html','style.css','treehole.html','treehole.css','node_modules/fflate/esm/browser.js',
    ...['page','client','worker','file','review','import','analyze','csv','archive','distribution','habits','explorer','request-lanes','calendar','lookup','memories','audio','media-view','overview-view','annual-poster','wrapped-core','wrapped','decisions-core','decision-view','badges-core','journal-core','journal-figures','journal','spring','treehole','draft','word','album','rhythm','graphs','rhythm-view','insights','discover','cloud-core','stories','story-view','project','phrases','phrase-view','platforms','layout','charts'].map(n=>'src/'+n+'.js')
  ].map(path=>['/'+path,readFileSync(new URL('./'+path,import.meta.url))]),
  ...(existsSync(new URL('./public/assets/aistudio/WYF_original_vector_4x_a62ea42e.png',import.meta.url))
    ? [['/assets/aistudio/WYF_original_vector_4x_a62ea42e.png',readFileSync(new URL('./public/assets/aistudio/WYF_original_vector_4x_a62ea42e.png',import.meta.url))]]
    : [])
])

export function parseEnvText(text){
  const out={}
  for(const rawLine of String(text??'').split(/\r?\n/)){
    const line=rawLine.trim()
    if(!line || line.startsWith('#')) continue
    const clean=line.startsWith('export ')?line.slice(7).trim():line
    const eq=clean.indexOf('=')
    if(eq<=0) continue
    const key=clean.slice(0,eq).trim()
    if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue
    let val=clean.slice(eq+1).trim()
    if((val.startsWith('"')&&val.endsWith('"'))||(val.startsWith("'")&&val.endsWith("'"))){
      const q=val[0]
      val=val.slice(1,-1)
      if(q==='"') val=val.replace(/\\n/g,'\n').replace(/\\r/g,'\r')
    }else{
      const hash=val.indexOf(' #')
      if(hash!==-1) val=val.slice(0,hash).trim()
    }
    out[key]=val
  }
  return out
}

export function loadLocalEnv(dir=fileURLToPath(new URL('.',import.meta.url))){
  const envPath=join(dir,'.env')
  if(!existsSync(envPath)) return {}
  const parsed=parseEnvText(readFileSync(envPath,'utf8'))
  for(const [k,v] of Object.entries(parsed)){
    if(process.env[k]===undefined) process.env[k]=v
  }
  return parsed
}

export function parseServerArgs(argv=[]){
  const out={open:false,local:false,port:null,host:null}
  for(let i=0;i<argv.length;i++){
    const a=argv[i]
    if(a==='--open') out.open=true
    else if(a==='--local') out.local=true
    else if(a.startsWith('--port=')){
      const n=Number(a.slice(7))
      if(Number.isInteger(n)&&n>=0&&n<=65535) out.port=n
    }else if(a==='--port' && argv[i+1]){
      const n=Number(argv[++i])
      if(Number.isInteger(n)&&n>=0&&n<=65535) out.port=n
    }else if(a.startsWith('--host=')){
      out.host=a.slice(7).trim()||null
    }else if(a==='--host' && argv[i+1]){
      out.host=argv[++i].trim()||null
    }
  }
  return out
}

export function getCapabilitiesPayload(){
  return {
    ok:true,
    backend:true,
    aiDecisions:Boolean(process.env.GEMINI_API_KEY?.trim())
  }
}

function openBrowser(url){
  try{
    const platform=process.platform
    const cmd=platform==='win32'?'cmd':platform==='darwin'?'open':'xdg-open'
    const args=platform==='win32'?['/c','start','',url]:[url]
    const child=spawn(cmd,args,{detached:true,stdio:'ignore'})
    child.unref()
  }catch{
    // Ignore headless environments without a desktop browser opener
  }
}

async function getDecisionsClient(){
  const apiKey=process.env.GEMINI_API_KEY?.trim()
  if(!apiKey) return null
  const {GoogleGenAI}=await import('@google/genai')
  return new GoogleGenAI({
    apiKey,
    apiVersion:'v1beta',
    httpOptions:{
      headers:{
        'User-Agent':'aistudio-build'
      }
    }
  })
}

async function readJsonBody(req,limit=512*1024){
  const chunks=[]
  let bytes=0
  for await(const chunk of req){
    bytes+=chunk.length
    if(bytes>limit){const err=Error('BODY_TOO_LARGE');err.status=413;throw err}
    chunks.push(chunk)
  }
  try{
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }catch{
    const err=Error('INVALID_JSON')
    err.status=400
    throw err
  }
}

function sendJson(res,status,payload,headOnly=false){
  res.writeHead(status,{
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store'
  })
  res.end(headOnly?undefined:JSON.stringify(payload))
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const pkgDir=fileURLToPath(new URL('.',import.meta.url))
  loadLocalEnv(pkgDir)
  if(process.cwd()!==pkgDir) loadLocalEnv(process.cwd())
  const args=parseServerArgs(process.argv.slice(2))
  const port=args.port??(Number(process.env.PORT)||3000)
  const host=args.host??process.env.HOST??((args.local||args.open)?'127.0.0.1':'0.0.0.0')
  const server=createServer(async(req,res)=>{
    const pathname=(req.url||'/').split('?')[0]
    if((req.method==='GET'||req.method==='HEAD') && pathname==='/api/capabilities'){
      return sendJson(res,200,getCapabilitiesPayload(),req.method==='HEAD')
    }
    if(req.method==='POST' && pathname==='/api/decisions'){
      try{
        const body=await readJsonBody(req)
        const mode=['excerpts','stories','custom'].includes(body?.mode)?body.mode:'custom'
        let items
        try{
          items=sanitizeDecisionItems(body?.items)
        }catch(err){
          return sendJson(res,400,{error:'请提供 1 至 20 条有效的非空文本片段。',code:err.message})
        }
        const ai=await getDecisionsClient()
        if(!ai){
          return sendJson(res,503,{error:'服务端未配置 GEMINI_API_KEY，请在环境中配置密钥后再使用智能判定。',code:'MISSING_API_KEY'})
        }
        const payload=buildDecisionRequest(items,mode)
        const result=await ai.decisions.create(payload)
        const results=parseDecisionAnswers(items,result)
        if(!results){
          return sendJson(res,400,{
            error:'模型未返回判定结果，可能触发了内容安全策略或输入受限。',
            code:'DECISION_BLOCKED',
            feedback:result?.prompt_feedback??null
          })
        }
        return sendJson(res,200,{model:'gemini-decision-1',results,usage:result?.usage??null})
      }catch(err){
        const status=Number(err?.status)||Number(err?.statusCode)||500
        const raw=err?.message||''
        let message='调用判定服务失败，请稍后重试。'
        if(raw.includes('API_KEY_INVALID')||raw.includes('PERMISSION_DENIED')){
          message='GEMINI_API_KEY 无效或权限不足，请在 Settings > Secrets 中检查或选择有效的密钥。'
        }else if(raw.includes('RESOURCE_EXHAUSTED')){
          message='当前 API 配额已用尽或超出速率限制，请稍后重试或更换计费密钥。'
        }else if(raw.includes('BODY_TOO_LARGE')){
          message='提交的文本内容过大，请减少条数后重试。'
        }else if(raw.includes('INVALID_JSON')){
          message='请求数据格式有误。'
        }else if(raw && !raw.startsWith('{') && !raw.includes('\nBody:')){
          message=raw
        }
        return sendJson(res,status>=400&&status<600?status:500,{error:message,code:err?.code||'DECISION_ERROR'})
      }
    }
    const path=pathname==='/'?'/index.html':pathname
    if((req.method!=='GET' && req.method!=='HEAD') || !assets.has(path)){
      res.writeHead(404).end()
      return
    }
    const csp=path==='/treehole.html'
      ?"default-src 'none'; img-src 'self' data: blob:; script-src 'self'; style-src 'self'; connect-src 'self' https://wyfnew1-d4gbbnjm857cdc658.api.tcloudbasegateway.com; frame-src https://wyfnew1-d4gbbnjm857cdc658-1380331906.tcloudbaseapp.com; form-action 'self'"
      :"default-src 'none'; img-src 'self' data: blob:; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; form-action 'none'"
    res.setHeader('Content-Security-Policy',csp)
    res.setHeader('Cache-Control','no-store')
    const mime=path.endsWith('.js')?'text/javascript; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.png')?'image/png':path.endsWith('.jpg')?'image/jpeg':'text/html; charset=utf-8'
    res.setHeader('Content-Type',mime)
    res.end(req.method==='HEAD'?undefined:assets.get(path))
  })
  const allowPortFallback=(args.local||args.open)&&args.port===null&&!process.env.PORT
  let currentPort=port
  let retries=0
  server.on('error',err=>{
    if(err?.code==='EADDRINUSE'&&allowPortFallback&&retries<10){
      retries++
      currentPort++
      server.listen(currentPort,host)
      return
    }
    console.error(`[LovePaper] 启动失败 (${err?.code||'ERROR'}): ${err?.message||err}`)
    process.exitCode=1
  })
  server.listen(currentPort,host,()=>{
    const actualPort=server.address()?.port??currentPort
    const displayHost=host==='0.0.0.0'?'127.0.0.1':host
    const url=`http://${displayHost}:${actualPort}/`
    console.log(`LovePaper ${url}`)
    if(args.open) openBrowser(url)
  })
}
