// Run: node client/test/finishing-browser.mjs. Installed Chrome + local fixture only.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-finishing-'))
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
  const pending = new Map(), alerts = [], fileChoosers = []
  ws.onmessage = event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Page.fileChooserOpened') fileChoosers.push(data.params);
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




 await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Page.setInterceptFileChooserDialog',{enabled:true});
 const tab=name=>`Array.from(document.querySelectorAll('[role=tab]')).find(e=>e.textContent===${JSON.stringify(name)})`;
 async function change(selector,value){await evaluate(`{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))}`);await sleep(40)}
 async function fit(){assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'page fits');if(await evaluate('!!document.querySelector("dialog[open]")'))assert.equal(await evaluate('document.querySelector("dialog[open]").scrollWidth<=document.querySelector("dialog[open]").clientWidth'),true,'dialog fits')}
 for(const width of [1280,768,375]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await send('Page.navigate',{url:'http://127.0.0.1:5178/test/dashboard-preview.html'});await until(()=>evaluate('!!window.dashboardFixture&&!!document.querySelector(".dashboard")'));await evaluate('localStorage.clear()');await send('Page.reload');await until(()=>evaluate('!!document.querySelector(".profile-summary")'));
  // The real privacy hook and component, with a held synthetic request to observe pending state.
  await click(q('.blocked-students summary'));await until(()=>evaluate('!!document.querySelector(".blocked-students-empty")'));
  await evaluate('window.dashboardFixture.holdBlocks=true;window.blockCallsBefore=window.dashboardFixture.blockCalls;window.emptyNode=document.querySelector(".blocked-students-empty");window.dispatchEvent(new Event("blur"));window.dispatchEvent(new Event("focus"))');await until(()=>evaluate('window.dashboardFixture.blockCalls>window.blockCallsBefore'));
  assert.equal(await evaluate('document.querySelector(".blocked-students-empty")===window.emptyNode&&!document.querySelector(".blocked-students").textContent.includes("Loading blocked students")&&document.querySelector(".blocked-students").open'),true,'loaded empty blocked state remains visible, expanded, same DOM during focus refresh');
  await evaluate('window.dashboardFixture.holdBlocks=false;window.dashboardFixture.releaseBlocks()');await screenshot(`blocked-focus-stable-${width}.png`);
  await click(button('Edit profile'));await click(tab('Interests'));
  const counts=await evaluate('Array.from(document.querySelectorAll(".interest-category-count")).map(e=>e.getBoundingClientRect().right)');assert.ok(counts.every(right=>Math.abs(right-counts[0])<=1),'selected counts share right edge');
  assert.equal(await evaluate('Array.from(document.querySelectorAll(".interest-category-count")).some(e=>e.textContent==="0 selected")'),false);
  assert.equal(await evaluate('Array.from(document.querySelectorAll(".interest-category summary")).every(e=>{const n=e.querySelector(".interest-category-name").getBoundingClientRect(),c=e.querySelector(".interest-category-count")??e.querySelector(".interest-chevron");return n.right<=c.getBoundingClientRect().left})'),true,'category names do not overlap counts or chevrons');
  await screenshot(`interest-alignment-${width}.png`);await change('#interests-search','hiking');await click(button('Remove Reading interest'));await click(button('Hiking'));await fit();
  await click(tab('About me'));assert.equal(await evaluate('document.querySelector("#picture").getClientRects().length'),0,'native file control hidden');await screenshot(`photo-empty-${width}.png`);
  const before=fileChoosers.length;if(width===768){await evaluate(`${button('Upload photo')}.focus()`);await key('Enter')}else await click(button('Upload photo'));await until(()=>fileChoosers.length>before);
  await evaluate(`(()=>{const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='),c=>c.charCodeAt(0));const transfer=new DataTransfer();transfer.items.add(new File([bytes],'portrait.png',{type:'image/png'}));const input=document.querySelector('#picture');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await until(()=>evaluate('!!document.querySelector(".profile-picture-filename")'));await until(()=>evaluate('document.querySelector(".profile-picture-current img")?.naturalWidth>0'));await screenshot(`photo-selected-${width}.png`);assert.equal(await evaluate('window.dashboardFixture.saves'),0,'photo selection does not save');
  await click(button('Remove profile picture'));await click(button('Save changes'));await until(()=>evaluate('!document.querySelector("dialog[open]")'));
  await click(`Array.from(document.querySelectorAll('.course-select-button')).find(e=>e.querySelector('strong').textContent==='CSE 416')`);await click(tab('Recommendations'));await evaluate('window.scrollTo(0,scrollY+document.querySelector(".dashboard-people").getBoundingClientRect().top-document.querySelector(".site-header").getBoundingClientRect().height-16)');await sleep(100);await fit();await screenshot(`recommendation-cards-${width}.png`);
  const bars=await evaluate('Array.from(document.querySelectorAll(".compatibility-track")).map(e=>({score:e.getAttribute("aria-valuenow"),color:getComputedStyle(e.firstElementChild).backgroundColor,ratio:e.firstElementChild.getBoundingClientRect().width/e.getBoundingClientRect().width}))');
  // Removing Reading and adding Hiking does not alter the two fixture commonalities.
  assert.deepEqual(bars.map(e=>e.score),['52','42']);assert.ok(bars.every(e=>e.color==='rgb(230, 195, 92)'&&Math.abs(e.ratio-Number(e.score)/100)<.005));
  const cards=await evaluate('Array.from(document.querySelectorAll(".recommendation-card")).map(e=>({top:e.getBoundingClientRect().top,left:e.getBoundingClientRect().left,height:e.getBoundingClientRect().height}))');assert.equal(Math.abs(cards[0].top-cards[1].top)<1,width!==375,'responsive two/one column cards');
  assert.equal(await evaluate('document.querySelectorAll(".recommendation-request-sent").length'),2);
  console.log(`PASS finishing ${width}px: stable focus refresh (simulated), aligned categories, accessible native chooser, PNG preview/remove/deferred save, two/one column cards, unchanged 52/42 scores, golden proportional bars, pending actions`);
 }
 console.log(`Screenshots: ${profile}`);await send('Browser.close');
}finally{ws?.close();chrome.kill();vite.kill()}
