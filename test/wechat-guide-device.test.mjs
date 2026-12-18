import vm from 'node:vm'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const js=readFileSync(new URL('../cloudbase/wechat-guide/wechat-guide.js',import.meta.url),'utf8')
const win='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/139.0.0.0 Safari/537.36'
async function run(name,ua,hints,expected,opts={}){
 let elements=new Map(['detectBox','detectTitle','detectText','cardWindows'].map(id=>[id,{textContent:'',classList:{add(){},remove(){}}}]))
 const navigator={userAgent:ua,maxTouchPoints:opts.touch||0}
 if(hints!==null)navigator.userAgentData={mobile:opts.mobile||false,getHighEntropyValues:async requested=>{
   if(opts.reject) throw Error('unavailable')
   if(hints.architecture)assert(requested.includes('bitness')&&requested.includes('wow64'))
   return hints
 }}
 vm.runInNewContext(js,{navigator,document:{getElementById:id=>elements.get(id)},console,setTimeout})
 await new Promise(resolve=>setTimeout(resolve,0))
 const title=elements.get('detectTitle').textContent
 assert(title.includes(expected),name+': '+title)
 console.log(name,title)
}
await run('Windows11 x86 family 64-bit',win,{architecture:'x86',bitness:'64',platformVersion:'19.0.0',wow64:false},'Windows 11 · x64')
await run('32-bit browser on 64-bit Windows',win.replace('Win64; x64','WOW64'),{architecture:'x86',bitness:'32',wow64:true,platformVersion:'13.0.0'},'· x64')
await run('Win32 report',win.replace('; Win64; x64',''),{architecture:'x86',bitness:'32',wow64:false,platformVersion:'13.0.0'},'浏览器报告 32 位信息')
await run('Windows ARM',win,{architecture:'arm',bitness:'64',platformVersion:'13.0.0'},'ARM')
await run('Missing hints, x64 UA',win,null,'· x64')
await run('Missing hints, ambiguous UA',win.replace('; Win64; x64',''),null,'Windows')
await run('Hint rejection',win,{architecture:'x86',bitness:'64'},'· x64',{reject:true})
await run('Android mobile','Mozilla/5.0 (Linux; Android 14; Pixel 7) Mobile Chrome/139',{},'手机或平板')
await run('iPad desktop UA','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',null,'手机或平板',{touch:5})
await run('Mac','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',null,'macOS')
