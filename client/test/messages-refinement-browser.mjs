// Run: node client/test/messages-refinement-browser.mjs. Installed Chrome + local fixture only.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-group-messaging-'))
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
  await until(async () => (await fetch('http://127.0.0.1:5178/test/group-messaging-preview.html')).ok, 'Vite startup')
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
 await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Page.navigate',{url:'http://127.0.0.1:5178/test/group-messaging-preview.html'});await send('Page.bringToFront');await until(()=>evaluate('!!window.groupFixture'))

 for(const width of [1280,768,375]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await evaluate('localStorage.clear()');await reload()
  await click(button('New group'));await until(()=>evaluate('!!document.querySelector("dialog[open] .group-candidates input")'))
  const avatarColor=await evaluate('getComputedStyle(document.querySelector(".group-candidates .student-initials")).backgroundColor');assert.notEqual(avatarColor,'rgb(255, 255, 255)');assert.notEqual(avatarColor,'rgba(0, 0, 0, 0)');await click(`document.querySelector('#messaging-group-permission')`);await key('End');await key('Enter');assert.equal(await evaluate('document.querySelector("#messaging-group-permission").textContent.includes("Creator Only")'),true);await click(`document.querySelector('#messaging-group-permission')`);await screenshot(`group-permissions-${width}.png`);await key('Escape');assert.equal(await evaluate('!!document.querySelector("dialog[open]")'),true);await click(`document.querySelector('#messaging-group-permission')`);await key('Home');await key('Enter');
  await click(candidate('Friend Ada'));await click(candidate('Friend Grace'));assert.equal(await evaluate('getComputedStyle(document.querySelector(".group-candidates .student-initials")).backgroundColor'),avatarColor,'avatar color stays after selection');
  await fill('#messaging-group-search','No matches here');await until(()=>evaluate('document.querySelector(".group-search-results").textContent.includes("No students match")'));const pickerHeight=await evaluate('document.querySelector("dialog[open]").getBoundingClientRect().height');await fill('#messaging-group-search','x');assert.equal(await evaluate('document.querySelector(".group-search-results").textContent.includes("No students match")'),true);assert.equal(await evaluate('document.querySelector("dialog[open]").getBoundingClientRect().height'),pickerHeight);await evaluate('{const input=document.querySelector("#messaging-group-search");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"");input.dispatchEvent(new Event("input",{bubbles:true}))}');await until(()=>evaluate('!!document.querySelector(".group-candidates input:checked:not(:disabled)")'));assert.equal(await evaluate('document.querySelectorAll(".group-candidates input:checked").length'),2,'selection persists across search');
  assert.equal(await evaluate('(()=>{const modal=document.querySelector("dialog[open]"),heading=modal.querySelector("h2").getBoundingClientRect(),body=modal.querySelector(".study-create-body").getBoundingClientRect(),footer=modal.querySelector("footer").getBoundingClientRect(),bounds=modal.getBoundingClientRect(),row=modal.querySelector(".group-candidates label").getBoundingClientRect(),box=modal.querySelector(".group-candidates input").getBoundingClientRect();return modal.scrollHeight<=modal.clientHeight+1&&heading.bottom<=body.top&&Math.abs(footer.bottom-bounds.bottom)<2&&row.right-box.right<20&&getComputedStyle(modal.querySelector(".group-candidates")).maxHeight==="none"})()'),true,'single scroll area, unclipped heading, right checkbox and footer');await screenshot(`group-create-selected-${width}.png`);
  await fill('.group-picker input[placeholder="Name your group"]','Campus study group');await click(button('Create group'));await ready()
  await fill('#dm-text','Hello');await key('Enter');await until(async()=>await count()===1)
  await evaluate('window.groupFixture.incoming("A reply from Ada")');await until(async()=>await count()===2)
  await evaluate('window.groupFixture.incoming("https://example.com/"+"long".repeat(150))');await until(async()=>await count()===3)
  await evaluate('window.groupFixture.seed()');await until(async()=>await count()===70)
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'no page overflow')
  assert.equal(await evaluate('document.querySelector(".dm-history").scrollHeight>document.querySelector(".dm-history").clientHeight'),true,'independent history scroll')
  const boxes=await evaluate(`(()=>{const c=document.querySelector('.dm-chat').getBoundingClientRect(),f=document.querySelector('.dm-composer').getBoundingClientRect();return {bottom:f.bottom,chat:c.bottom}})()`)
  assert.ok(Math.abs(boxes.bottom-boxes.chat)<2,'composer anchored')
  await screenshot(`refined-chat-${width}.png`)
  await click(button('Group Settings'));await until(()=>evaluate('!document.querySelector(".group-settings-panel").hidden'))
  assert.equal(await evaluate('document.querySelectorAll(".group-settings-members li").length'),3)
  await click(button('Add members'));await until(()=>evaluate('!!document.querySelector("dialog[open] .group-candidates input")'));await click(candidate('Later Friend Dana'));assert.equal(await evaluate('(()=>{const modal=document.querySelector("dialog[open]");return modal.scrollHeight<=modal.clientHeight+1&&modal.scrollWidth<=modal.clientWidth&&Math.abs(modal.querySelector("footer").getBoundingClientRect().bottom-modal.getBoundingClientRect().bottom)<2&&getComputedStyle(modal.querySelector(".student-initials")).backgroundColor!=="rgb(255, 255, 255)"})()'),true,'Add members fits with pastel avatars');await screenshot(`group-add-members-${width}.png`);await click(button('Add selected members'));await until(()=>evaluate('!document.querySelector("dialog[open]")'))
  await until(()=>evaluate('document.querySelectorAll(".group-settings-members li").length===4'))
  await screenshot(`refined-settings-${width}.png`)
  await click(button('Close group settings'))
  if(width===375){await click(button('Back to conversations'));assert.equal(await evaluate('getComputedStyle(document.querySelector(".dm-inbox")).display!=="none"'),true);await openGroup()}
  await click(button('Group Settings'));await click(button('Leave Group'));await until(()=>evaluate('!document.querySelector("#dm-text")'))
  console.log(`PASS refined messaging ${width}px: send, incoming grouping, long text, scroll, composer, member addition, settings, leave, responsive overflow`)
 }

 await send('Page.navigate',{url:'http://127.0.0.1:5178/test/messaging-preview.html'});await until(()=>evaluate('!!window.messagingFixture'))
 for(const width of [1280,375]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await evaluate('localStorage.clear()');await reload('messagingFixture')
  await click(button('Inbox'));await until(()=>evaluate('!!document.querySelector(".dm-empty-content")'));await screenshot(`refined-empty-${width}.png`)
  await click(button('Profiles'));await click(button('View classmate profile'));await until(()=>evaluate('!!document.querySelector("dialog[open]")'));await click(button('Message', 'document.querySelector("dialog[open]")'));await ready()
  await fill('#dm-text','Hello from a direct chat');await key('Enter');await until(async()=>await count()===1)
  await evaluate('window.messagingFixture.incoming()');await until(async()=>await count()===2)
  await fill('#dm-text','A multiline draft\nwith a second line\nand a third line')
  assert.ok(await evaluate('document.querySelector("#dm-text").getBoundingClientRect().height')>44,'composer expands')
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true)
  await screenshot(`refined-direct-${width}.png`)
  console.log(`PASS direct messaging and empty states ${width}px: profile entry, send, receive, initials, multiline input, overflow`)
 }
 assert.deepEqual(alerts,[]);console.log(`Screenshots: ${profile}`);await send('Browser.close')
}finally{ws?.close();chrome.kill();vite.kill()}
