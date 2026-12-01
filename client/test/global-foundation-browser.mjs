// Run: node client/test/global-foundation-browser.mjs. Installed Chrome + local fixture only.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-global-foundation-'))
const chromePath = process.env.CHROME_PATH ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5178', '--strictPort'], { cwd: client, windowsHide: true, stdio: 'ignore' })
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
let ws
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(fn, label = 'local render') {
  for (let n = 0; n < 600; n++) { try { const result = await fn(); if (result) return result } catch { /* wait for startup/render */ } await sleep(50) }
  throw new Error(`Timed out: ${label}`)
}
try {
  await until(async () => (await fetch('http://127.0.0.1:5178/test/global-foundation-preview.html')).ok, 'Vite startup')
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
 async function fill(selector,value){await click(q(selector));await send('Input.insertText',{text:value})}
 async function ready(){await until(()=>evaluate('!!document.querySelector("#dm-text")'),'chat ready')}
 async function groupRow(){return `document.querySelector('.dm-inbox li button')`}
 async function openGroup(){await until(()=>evaluate('!!document.querySelector(".dm-inbox li button")'),'saved group');await click(await groupRow());await ready()}
 async function screenshot(name){const result=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(profile,name),Buffer.from(result.data,'base64'))}
 async function reload(fixture='groupFixture'){const loaded=new Promise(resolve=>{onLoad=resolve});await send('Page.reload');await loaded;await until(()=>evaluate(`!!window.${fixture}`))}
 const count=()=>evaluate('document.querySelectorAll(".dm-message").length')
 const user=n=>`10000000-0000-0000-0000-${String(n).padStart(12,'0')}`
 const candidate=name=>`Array.from(document.querySelectorAll('.group-candidates label')).find(e=>e.textContent.includes(${JSON.stringify(name)})).querySelector('input')`


 await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 for(const width of [1280,768,375]){
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await send('Page.navigate',{url:'http://127.0.0.1:5178/test/global-foundation-preview.html'});await until(()=>evaluate('!!document.querySelector(".header-primary")'));
 assert.equal(await evaluate('getComputedStyle(document.documentElement).backgroundColor'),'rgb(248, 246, 240)');assert.equal(await evaluate('getComputedStyle(document.querySelector(".site-header")).backgroundColor'),'rgb(255, 255, 255)');
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'navigation overflow');
 assert.equal(await evaluate('document.querySelectorAll(".header-primary .navigation-icon").length'),5);
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".header-primary > button")).borderTopWidth'),'0px');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".header-primary > button[aria-current=page]")).backgroundColor'),'rgb(245, 229, 232)');
 if(width===1280){const box=await evaluate('(()=>{const a=document.querySelector(".brand").getBoundingClientRect(),b=document.querySelector(".header-primary").getBoundingClientRect();return {a:a.top+a.height/2,b:b.top+b.height/2}})()');assert.ok(Math.abs(box.a-box.b)<3,'single-row desktop navbar')}
 await screenshot(`foundation-dashboard-${width}.png`);
 for(const [menu,label] of [['Academics','Course Evaluations'],['Explore','Campus Explorer']]){
 await click(button(menu));const bounds=await evaluate(`(()=>{const r=Array.from(document.querySelectorAll('.header-menu')).find(e=>!e.hidden).getBoundingClientRect();return {left:r.left,right:r.right}})()`);assert.ok(bounds.left>=0&&bounds.right<=width,'dropdown contained');await screenshot(`foundation-${menu}-${width}.png`);
 await key('ArrowDown');await key('End');assert.equal(await evaluate('document.activeElement.textContent.trim()'),menu==='Academics'?'Course Evaluations':'Study Spaces');await key('Escape');assert.equal(await evaluate('document.activeElement.textContent.trim()'),menu);
 await click(button(menu));await click(button(label));assert.equal(await evaluate('document.querySelector("[data-menu-trigger='+ (menu==='Academics'?'academics':'explore') +']").getAttribute("data-active")'),'true');
 }
 await click(button('Notifications'));await until(()=>evaluate('!!document.querySelector(".notification-dropdown")'));await screenshot(`foundation-notifications-${width}.png`);await key('Escape');
 await click(button('Dashboard'));await click(`Array.from(document.querySelectorAll('button')).find(e=>e.textContent.includes('Edit profile'))`);await click(q('.profile input:not([type=checkbox])'));await screenshot(`foundation-profile-${width}.png`);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await click(button('Academics'));await click(button('Assignments & Exams'));await until(()=>evaluate('!!Array.from(document.querySelectorAll("button")).find(e=>e.textContent.includes("Add item"))'));await click(`Array.from(document.querySelectorAll('button')).find(e=>e.textContent.includes('Add item'))`);await until(()=>evaluate('!!document.querySelector("dialog[open]")'));await screenshot(`foundation-academic-modal-${width}.png`);await key('Escape');
 await click(button('Account'));await screenshot(`foundation-account-${width}.png`);await click(button('Sign out'));await until(()=>evaluate('document.body.textContent.includes("Signed out in local fixture")'));
 console.log(`PASS global foundation ${width}px: canvas/surfaces, navbar/icons/active, dropdown keyboard/containment, notifications, Profile, academic modal, account`);
 }
 console.log(`Screenshots: ${profile}`);await send('Browser.close')
}finally{ws?.close();chrome.kill();vite.kill()}
