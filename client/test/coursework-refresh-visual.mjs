// Brief local visual walkthrough only; no comprehensive regression suite.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-ui-polish-'))
const chromePath = process.env.CHROME_PATH ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5184', '--strictPort'], { cwd: client, windowsHide: true, stdio: 'ignore' })
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
let ws
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(fn, label = 'local render') {
  for (let n = 0; n < 600; n++) { try { const result = await fn(); if (result) return result } catch { /* wait for startup/render */ } await sleep(50) }
  throw new Error(`Timed out: ${label}`)
}
try {
  await until(async () => (await fetch('http://127.0.0.1:5184/test/dashboard-preview.html?welcome=1')).ok, 'Vite startup')
  const port = await until(async () => (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome startup')
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  ws = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let id = 0, onLoad
  const pending = new Map(), alerts = []
  ws.onmessage = event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Page.loadEventFired') onLoad?.()
    if (data.method === 'Page.javascriptDialogOpening') { alerts.push(data.params.type); void send('Page.handleJavaScriptDialog', { accept: false }) }
    if (data.id) { const handler = pending.get(data.id); pending.delete(data.id); if (data.error) handler.reject(new Error(data.error.message)); else handler.resolve(data.result) }
  }
  function send(method, params = {}) { return new Promise((resolve, reject) => { const next = ++id; pending.set(next, { resolve, reject }); ws.send(JSON.stringify({ id: next, method, params })) }) }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true })
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`
  const button = (name, scope = 'document') => `Array.from(${scope}.querySelectorAll('button')).find(element => element.textContent.replace('↗','').trim().replace(/^\\+\\s*/, '') === ${JSON.stringify(name)} || element.getAttribute('aria-label') === ${JSON.stringify(name)})`
  const dlg = q('dialog[open]')
  async function click(expression) {
    await evaluate(`{const element=${expression}; if(!element)throw Error('Missing click target: '+document.body.innerText); element.scrollIntoView({block:'nearest'});}`)
    // Let the initiating scroll/resize settle before opening an anchored menu.
    await sleep(60)
    const box = await evaluate(`(()=>{const r=${expression}.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', clickCount: 1 })
    await sleep(35)
  }
  async function key(key, modifiers = 0) {
    const virtualKey = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, ' ': 32 }[key]
    const params = { key, code: key === ' ' ? 'Space' : key, modifiers, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...params, text: key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params })
    await sleep(25)
  }

 await send('Page.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*']});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:5184/test/dashboard-preview.html?welcome=1&holdWelcome=1'});await until(()=>evaluate('!!document.querySelector(".dashboard-loading-message")'));await evaluate('window.dashboardFixture.releaseWelcome()');await until(()=>evaluate('!!document.querySelector(".dashboard-deadline-link") && !document.querySelector(".dashboard-loading-message")'));
 const before=await evaluate('document.querySelector(".dashboard-welcome").getBoundingClientRect().height');
 await evaluate('window.dashboardFixture.holdWelcome=true;window.focusReturns=0;window.addEventListener("focus",()=>window.focusReturns++)');
 const other=await send('Target.createTarget',{url:'about:blank',newWindow:true});await send('Target.activateTarget',{targetId:other.targetId});await sleep(150);await send('Target.activateTarget',{targetId:pages.find(p=>p.type==="page").id});await sleep(150);
 const returned=await evaluate('window.focusReturns');
 if(!returned){await evaluate('window.dispatchEvent(new Event("focus"))');console.log('Native headless window activation did not emit focus; used explicit focus event for refresh check.');}else console.log('Browser window activation emitted focus:',returned);
 await until(()=>evaluate('document.querySelector(".dashboard-coursework-summary").getAttribute("aria-busy")==="true"'));
 assert.equal(await evaluate('document.querySelector(".dashboard-deadline-link").textContent'),'Milestone 6');assert.equal(await evaluate('!!document.querySelector(".dashboard-loading-message")'),false);assert.equal(await evaluate('document.querySelector(".dashboard-welcome").getBoundingClientRect().height'),before);
 await evaluate('window.dashboardFixture.welcomeEmpty=true;window.dashboardFixture.releaseWelcome()');await until(()=>evaluate('!!document.querySelector(".dashboard-caught-up")'));
 await evaluate('window.dispatchEvent(new Event("focus"))');await until(()=>evaluate('document.querySelector(".dashboard-coursework-summary").getAttribute("aria-busy")==="true"'));assert.equal(await evaluate('!!document.querySelector(".dashboard-caught-up")'),true);assert.equal(await evaluate('!!document.querySelector(".dashboard-loading-message")'),false);
 await evaluate('window.dashboardFixture.releaseWelcome()');await sleep(50);const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(profile,'coursework-refresh.png'),Buffer.from(shot.data,'base64'));
 await send('Target.closeTarget',{targetId:other.targetId});await send('Page.reload');await until(()=>evaluate('!!document.querySelector(".dashboard-loading-message")'));assert.equal(await evaluate('!!document.querySelector(".dashboard-caught-up")'),false);
 console.log('PASS brief visual check: initial loading, retained summary and empty result during focus refresh, seamless replacement, fresh mount clears data. Screenshot: '+profile);await send('Browser.close');
}finally{ws?.close();chrome.kill();vite.kill()}
