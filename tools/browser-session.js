import {spawn} from 'node:child_process'
import {mkdirSync,mkdtempSync,realpathSync,lstatSync,rmSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)))

export function startBrowser(args,options={}) {
  const runtime=join(root,'runtime')
  mkdirSync(runtime,{recursive:true})
  if(lstatSync(runtime).isSymbolicLink() || realpathSync(runtime)!==runtime)
    throw Error('Browser runtime must be a local project directory')
  const dir=mkdtempSync(join(runtime,'browser-'))
  function cleanup(){
    if(dirname(dir)!==runtime || realpathSync(runtime)!==runtime ||
        lstatSync(dir).isSymbolicLink() || realpathSync(dir)!==dir)
      throw Error('Unexpected browser session path')
    rmSync(dir,{recursive:true,maxRetries:10,retryDelay:120})
  }
  const browser=process.env.BROWSER_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  let child
  try {
    child=spawn(browser,['--headless','--no-first-run','--disable-background-networking',
      '--user-data-dir='+dir,'--disk-cache-dir='+join(dir,'cache'),...args],
      {...options,windowsHide:true,env:{...process.env,TEMP:dir,TMP:dir,TMPDIR:dir}})
  } catch(error) {
    cleanup()
    throw error
  }
  child.once('error',error=>{console.error('Browser error',error.code);process.exitCode=1})
  child.once('close',()=>{
    try { cleanup() }
    catch(error) { console.error('Browser cleanup failed',dir,error.message);process.exitCode=1 }
  })
  return {child,dir}
}
