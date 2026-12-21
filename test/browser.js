import {assets} from '../server.js'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {startBrowser} from '../tools/browser-session.js'

const page = assets.get('/index.html').toString().replace('</body>',`<img src="/hold"><script type="module">
import {checkPage} from '/test/page-check.js'
import {parse} from '/src/import.js'
import {analyze} from '/src/analyze.js'
import {inspect,discover} from '/src/review.js'
import {json,jsonl} from '/test/synthetic.js'
import {verify} from '/test/worker-check.js'
try {
const workerResult = await verify() + ' ' + await checkPage()
const a = analyze(parse(json,'moect-json').messages)
const b = analyze(parse(jsonl,'moect-jsonl').messages)
const r = inspect(jsonl)
if (!r.needsReview && discover(r,'好').firstIndex===3 && inspect(json).checks.declared && a.total===3 && a.characters===3 && a.activeDays===2 && JSON.stringify(a)===JSON.stringify(b))
  document.body.textContent = 'PASS SYNTHETIC ' + workerResult + ' ' + JSON.stringify(a)
} catch(e) { document.body.textContent='FAIL '+e.message }
finally { await fetch('/release') }
</script></body>`)
const files = new Map(['/test/page-check.js','/test/worker-check.js','/src/client.js','/src/worker.js','/src/file.js','/src/review.js','/src/import.js','/src/analyze.js','/test/synthetic.js'].map(path =>
  [path,readFileSync(new URL('..'+path,import.meta.url))]))
for(const [path,bytes] of assets) files.set(path,bytes)
const gate = Promise.withResolvers()
const server = createServer(({url},res)=>{
  if (url==='/hold') { gate.promise.then(()=>res.end()); return }
  if (url==='/release') { gate.resolve(); res.end(); return }
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' data: blob:; style-src 'self'; worker-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'")
  res.setHeader('Content-Type',url==='/'?'text/html':url.endsWith('.css')?'text/css':'text/javascript')
  if (url!=='/' && !files.has(url)) res.statusCode=404
  res.end(url==='/'?page:files.get(url))
})
server.listen(0,'127.0.0.1',()=>{
  let child
  try {
    child=startBrowser(['--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{timeout:30000}).child
  } catch(error) {
    server.close()
    throw error
  }
  let html='',errors=''
  child.stdout.on('data',chunk=>html+=chunk)
  child.stderr.on('data',chunk=>errors+=chunk)
  child.on('close',code=>{
    gate.resolve()
    server.close()
    if (code || !html.includes('PASS SYNTHETIC Worker 1000000')) {
      console.error('Browser exit',code,errors,html)
      process.exitCode=1
    } else console.log(html)
  })
})
