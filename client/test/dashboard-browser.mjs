// Run: node client/test/dashboard-browser.mjs. Installed Chrome + local fixture only.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-dashboard-'))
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
  await until(async () => (await fetch('http://127.0.0.1:5178/test/dashboard-preview.html')).ok, 'Vite startup')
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
    await evaluate(`{const element=${expression}; if(!element)throw Error('Missing click target: '+document.body.innerText); const header=document.querySelector('.site-header');element.scrollIntoView({block:header&&!header.contains(element)?'center':'nearest'});}`)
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
 async function change(selector,value){await evaluate(`{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))}`);await sleep(40)}
 async function fit(){assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'no page overflow');if(await evaluate('!!document.querySelector("dialog[open]")'))assert.equal(await evaluate('document.querySelector("dialog[open]").scrollWidth<=document.querySelector("dialog[open]").clientWidth'),true,'no modal overflow')}
 const tab=name=>`Array.from(document.querySelectorAll('[role=tab]')).find(e=>e.textContent===${JSON.stringify(name)})`;
 for(const width of [1280,768,375]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await send('Page.navigate',{url:'http://127.0.0.1:5178/test/dashboard-preview.html'});await until(()=>evaluate('!!window.dashboardFixture&&!!document.querySelector(".dashboard-hero")'));
  await evaluate('localStorage.clear()');await send('Page.reload');await until(()=>evaluate('!!document.querySelector(".profile-summary")'));await fit();
  assert.equal(await evaluate('document.querySelectorAll(".course-symbol").length'),0);
  assert.equal(await evaluate('document.querySelector(".profile-summary-interests p").textContent'),'Baking \u00b7 Crafting \u00b7 Movies \u00b7 Video Games \u00b7 Reading'.replaceAll('\\u00b7','\u00b7'));
  assert.equal(await evaluate('document.querySelectorAll(".profile-summary-interests .tags").length'),0);
  assert.equal(await evaluate('document.querySelector(".dashboard-hero-art").getAttribute("aria-hidden")'),'true');
  await screenshot(`dashboard-${width}.png`);await evaluate('window.scrollTo(0,document.scrollingElement.scrollHeight)');await sleep(80);assert.equal(await evaluate('document.querySelector(".site-header").getBoundingClientRect().top'),0);await screenshot(`dashboard-bottom-${width}.png`);await evaluate('window.scrollTo(0,0)');
  await click(button('Edit profile'));await until(()=>evaluate('!!document.querySelector("dialog[open]")'));assert.equal(await evaluate('document.activeElement.id'),'name');
  await screenshot(`profile-about-${width}.png`);await fit();
  // Native modal blocks the background; explicitly exercise the keyboard focus boundaries.
  await evaluate(`(()=>{const d=document.querySelector('dialog'),items=Array.from(d.querySelectorAll('button,input,select,summary,[tabindex]')).filter(e=>!e.disabled&&e.tabIndex>=0&&e.getClientRects().length);window.first=items[0];window.last=items.at(-1);window.last.focus()})()`);await key('Tab');assert.equal(await evaluate('document.activeElement===window.first'),true);
  await key('Tab',8);assert.equal(await evaluate('document.activeElement===window.last'),true);
  await change('#name','Mina Updated');await click(tab('Interests'));await screenshot(`profile-interests-${width}.png`);await fit();
  await click(button('Remove Reading interest'));await change('#interests-search','hiking');await click(button('Hiking'));assert.equal(await evaluate('document.querySelector(".interest-count").textContent'),'5/5 selected');
  await change('#interests-search','running');assert.equal(await evaluate('Array.from(document.querySelectorAll(".interest-option")).find(e=>e.textContent==="Running").disabled'),true);
  await click(tab('Privacy & messaging'));await click(q('[role=switch][aria-describedby="private-mode-help"]'));await change('#dm-permission','friends_only');await screenshot(`profile-privacy-${width}.png`);await fit();
  await click(tab('About me'));assert.equal(await evaluate('document.querySelector("#name").value'),'Mina Updated');assert.equal(await evaluate('window.dashboardFixture.saves'),0);
  await key('Escape');await until(()=>evaluate('document.querySelector("dialog").getAttribute("role")==="alertdialog"'));await click(button('Keep editing'));assert.equal(await evaluate('document.querySelector("#name").value'),'Mina Updated');
  await evaluate('window.dashboardFixture.failSave=true');await click(button('Save changes'));await until(()=>evaluate('document.querySelector("#profile-error").textContent.includes("Offline")'));assert.equal(await evaluate('document.querySelector("#name").value'),'Mina Updated');
  await click(button('Save changes'));await until(()=>evaluate('!document.querySelector("dialog[open]")'));assert.equal(await evaluate('document.activeElement.textContent.trim()'),'Edit profile');
  await send('Page.reload');await until(()=>evaluate('document.querySelector(".profile-identity h2")?.textContent==="Mina Updated"'));assert.equal(await evaluate('document.querySelector(".profile-visibility").textContent'),'Private profile');
  await click(button('Edit profile'));await click(tab('Privacy & messaging'));assert.equal(await evaluate('document.querySelector("#dm-permission").value'),'friends_only');await key('Escape');
  await click(button('Actions for CSE 310'));await key('ArrowDown');await key('Home');await key('Escape');assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'),'Actions for CSE 310');
  await click(button('Actions for CSE 310'));await click(button('Edit course'));await until(()=>evaluate('!!document.querySelector(".dashboard-course-dialog[open]")'));await screenshot(`course-editor-${width}.png`);await fit();await change('.dashboard-course-dialog label:nth-of-type(3) input','Alexandria-With-A-Very-Long-First-Name');await change('.dashboard-course-dialog label:nth-of-type(4) input','Van der Meer-Somelongfamilyname');await click(button('Save changes'));await until(()=>evaluate('!document.querySelector("dialog[open]")'));await fit();
  await click(tab('Recommendations'));await screenshot(`recommendations-${width}.png`);await click(tab('Classmates'));
  await click(button('Friends'));await until(()=>evaluate('!!document.querySelector(".friend-dialog[open]")'));await screenshot(`friends-${width}.png`);await click(button('Actions for Addison Young'));await screenshot(`friend-menu-${width}.png`);await key('Escape');await click(button('Close friends'));
  await click(`document.querySelector('[aria-label="Friend requests"] .friend-requests-trigger')`);await screenshot(`requests-${width}.png`);await click(button('Close friend requests'));
  await click(q('.blocked-students summary'));await screenshot(`connections-${width}.png`);await fit();
  await click(button('Add course'));await until(()=>evaluate('!!document.querySelector("#manual-classes")'));await fit();await screenshot(`manual-course-${width}.png`);await click(button('Add course'));
  await click(button('Import schedule'));await until(()=>evaluate('!!document.querySelector("#schedule-import-panel")'));await fit();await screenshot(`schedule-import-${width}.png`);
  await evaluate(`{const value=JSON.parse(localStorage.getItem('dashboard-profile'));localStorage.setItem('dashboard-profile',JSON.stringify({...value,name:'Alexandria With a Deliberately Long Family Name',major:null,year:null,residence_status:null}))}`);await send('Page.reload');await until(()=>evaluate('document.querySelector(".profile-identity h2")?.textContent.includes("Alexandria")'));await fit();assert.equal(await evaluate('document.querySelector(".profile-identity").textContent.includes("Not set")'),false);await screenshot(`profile-long-missing-${width}.png`);
  console.log(`PASS dashboard ${width}px: hero/profile/course/Connections, modal tabs/keyboard/limit/discard/retry/persistence, course menus, social dialogs, manual/import, normal scroll and fit; synthetic local data only`);
 }
 console.log(`Screenshots: ${profile}`);await send('Browser.close');
}finally{ws?.close();chrome.kill();vite.kill()}
