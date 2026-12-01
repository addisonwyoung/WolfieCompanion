// Run: node client/test/study-landing-browser.mjs. Targeted landing/header checks only.
// All persistence/delays/failures below are synthetic; no Supabase connection.
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const profile = await mkdtemp(path.join(tmpdir(), 'wolfie-study-landing-'))
const chromePath = process.env.CHROME_PATH ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5182', '--strictPort'], { cwd: client, windowsHide: true, stdio: 'ignore' })
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-background-networking', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
let ws
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(fn, label = 'local render') {
  for (let n = 0; n < 600; n++) { try { const result = await fn(); if (result) return result } catch { /* wait for startup/render */ } await sleep(50) }
  throw new Error(`Timed out: ${label}`)
}
try {
  await until(async () => (await fetch('http://127.0.0.1:5182/test/study-refinement-preview.html')).ok, 'Vite startup')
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
 async function screenshot(name){const result=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(profile,name),Buffer.from(result.data,'base64'))}
 async function navigate(mode){const loaded=new Promise(resolve=>{onLoad=resolve});await send('Page.navigate',{url:`http://127.0.0.1:5182/test/study-refinement-preview.html?landing=${mode}&state=single`});await loaded;await until(()=>evaluate(mode==='empty'?'!!document.querySelector(".study-empty h3")':`document.querySelectorAll(".study-group-card").length===${mode==='many'?12:2}`))}
 await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 for(const width of [1280,768,375]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await navigate('cards');
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'landing fits');
  assert.equal(await evaluate('document.querySelector(".study-hero-eyebrow").textContent'),'BETTER TOGETHER');
  assert.equal(await evaluate('document.querySelector(".study-group-count").textContent'),'2 groups');
  assert.equal(await evaluate('document.querySelectorAll(".study-pending-count").length'),1,'only nonzero pending badge');
  assert.equal(await evaluate('document.querySelector(".study-pending-count").textContent.trim()'),'1 pending invitation');
  const pendingStyle=await evaluate('(()=>{const s=getComputedStyle(document.querySelector(".study-pending-count"));return {background:s.backgroundColor,color:s.color,padding:s.padding,borderRadius:s.borderRadius}})()');const theme=await evaluate('document.querySelector(".study-group-card").dataset.groupColor'),background=await evaluate('getComputedStyle(document.querySelector(".study-card-cover")).backgroundColor');
  assert.notEqual(background,'rgb(255, 255, 255)');
  assert.equal(await evaluate('Array.from(document.querySelectorAll(".study-stationery-art,.study-cover-art")).every(svg=>svg.getAttribute("aria-hidden")==="true"&&svg.getAttribute("focusable")==="false")'),true,'art is decorative');
  const cards=await evaluate('Array.from(document.querySelectorAll(".study-group-card")).slice(0,2).map(e=>({top:e.getBoundingClientRect().top,left:e.getBoundingClientRect().left}))');if(width>700){assert.ok(Math.abs(cards[0].top-cards[1].top)<2&&cards[1].left>cards[0].left,'two card columns')}else{assert.ok(cards[1].top>cards[0].top&&Math.abs(cards[0].left-cards[1].left)<2,'single column on small screens')}
  await screenshot(`landing-${width}.png`);
  await evaluate('document.querySelector(".study-group-card").focus()');await key('Enter');await until(()=>evaluate('!!document.querySelector(".study-colored-header")'));
  assert.equal(await evaluate('document.querySelector(".study-colored-header").dataset.groupColor'),theme);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".study-colored-header")).backgroundColor'),background,'same cover and header color');
  assert.equal(await evaluate('document.querySelector(".study-landing-hero").hidden'),true);
  await until(()=>evaluate('!!document.querySelector(".study-match-results")'));
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".study-own-availability .study-time-list li")).backgroundColor'),'rgb(255, 255, 255)','availability rows remain white');
  assert.equal(await evaluate('document.querySelector(".study-meeting-length input").value'),'1');
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'opened group fits');
  assert.deepEqual(await evaluate('(()=>{const s=getComputedStyle(document.querySelector(".study-header-pending .study-pending-count"));return {background:s.backgroundColor,color:s.color,padding:s.padding,borderRadius:s.borderRadius}})()'),pendingStyle,'same amber badge in header and landing');
  assert.equal(await evaluate('document.querySelector(".study-count-separator").textContent.charCodeAt(0)'),183,'middle-dot separator');assert.equal(await evaluate('!!document.querySelector(".study-header-members svg[aria-hidden]")||!!document.querySelector(".study-header-members [aria-hidden=true] svg")'),true,'decorative member icon');
  const compact=await evaluate('(()=>{const match=document.querySelector(".study-match-results .study-overlap-list li"),saved=document.querySelector(".study-own-availability .study-time-list li"),button=saved.querySelector("button"),label=document.querySelector(".study-meeting-length label"),labels=Array.from(document.querySelectorAll(".study-meeting-length label")),b=button.getBoundingClientRect(),row=saved.getBoundingClientRect();return {labelStyles:labels.map(e=>({size:getComputedStyle(e).fontSize,weight:getComputedStyle(e).fontWeight})),inputWidth:document.querySelector(".study-meeting-length input").getBoundingClientRect().width,padding:[match,saved].map(e=>[getComputedStyle(e).paddingTop,getComputedStyle(e).paddingBottom,getComputedStyle(e).minHeight]),full:[match,saved].every(e=>Math.abs(e.getBoundingClientRect().width-e.parentElement.clientWidth)<2),touch:b.height>=44&&b.width>=44&&b.top>=row.top-1&&b.bottom<=row.bottom+1,headerMin:getComputedStyle(document.querySelector(".study-colored-header")).minHeight}})()');
  assert.ok(compact.labelStyles.every(s=>s.size==='16px'&&s.weight==='500'),'duration units typography');assert.equal(compact.inputWidth,48,'input dimensions unchanged');assert.deepEqual(compact.padding,[['10px','10px','0px'],['10px','10px','0px']]);assert.equal(compact.full,true,'cards remain full width');assert.equal(compact.touch,true,'Remove touch target fits compact row');assert.equal(compact.headerMin,'160px');
  await screenshot(`opened-${width}.png`);
  await click(`Array.from(document.querySelectorAll('.study-tabs button')).find(e=>e.textContent==='Tasks & notes')`);assert.equal(await evaluate('!!document.querySelector(".study-task-board")'),true);
  await click(`Array.from(document.querySelectorAll('.study-tabs button')).find(e=>e.textContent==='Members')`);assert.equal(await evaluate('!!document.querySelector(".study-invite-trigger")'),true);
  await click(q('.study-back'));await until(()=>evaluate('!document.querySelector(".study-detail")'));assert.equal(await evaluate('document.querySelector(".study-group-card").dataset.groupColor'),theme);
  await navigate('cards');assert.equal(await evaluate('document.querySelector(".study-group-card").dataset.groupColor'),theme,'theme survives refresh');
  if(process.argv.includes('--header-only')){console.log(`PASS compact study header ${width}px: shared amber badge/icon/separator, 16px units, content-sized full-width cards and 44px touch targets`);continue}
  await navigate('empty');assert.equal(await evaluate('document.querySelector(".study-group-count").textContent'),'0 groups');assert.equal(await evaluate('Math.abs(document.querySelector("#root > footer").getBoundingClientRect().bottom-innerHeight)<2'),true,'short page footer at viewport bottom');await screenshot(`empty-${width}.png`);
  await click(`document.querySelector('.study-landing-hero button')`);await until(()=>evaluate('!!document.querySelector(".study-creation-dialog[open]")'));assert.equal(await evaluate('document.querySelector(".study-creation-dialog").getAttribute("aria-labelledby")'),'study-setup-heading');await key('Escape');await until(()=>evaluate('!document.querySelector("dialog[open]")'));
  await navigate('many');assert.equal(await evaluate('document.documentElement.scrollHeight>innerHeight+400'),true,'long landing naturally scrolls');await evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');await sleep(100);assert.equal(await evaluate('document.scrollingElement.scrollTop>0'),true);assert.equal(await evaluate('Math.abs(document.querySelector(".site-header").getBoundingClientRect().top)<2'),true,'sticky navigation preserved');assert.equal(await evaluate('document.querySelector("#root > footer").getBoundingClientRect().bottom<=innerHeight+2'),true,'footer reachable');assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await screenshot(`many-bottom-${width}.png`);
  console.log(`PASS Study landing ${width}px: hero, covers, deterministic shared header, authorized badges/counts, keyboard entry, preserved workspace, short/long footer, natural scroll`);
 }
 console.log(`Screenshots: ${profile}`);await send('Browser.close');
}finally{ws?.close();chrome.kill();vite.kill()}
