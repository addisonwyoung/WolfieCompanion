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
 async function shot(name){const result=await send('Page.captureScreenshot',{format:'png'});await writeFile(path.join(profile,name),Buffer.from(result.data,'base64'))}
 async function go(page){const loaded=new Promise(resolve=>{onLoad=resolve});await send('Page.navigate',{url:'http://127.0.0.1:5184/test/'+page});await loaded}

 await send('Page.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*']});await send('Emulation.setFocusEmulationEnabled',{enabled:true});
 await go('dashboard-preview.html?welcome=1');await until(()=>evaluate('!!document.querySelector(".dashboard-next-item")'));
 await sleep(650);assert.equal(await evaluate('document.querySelector(".dashboard-welcome h1").textContent'),'Welcome, Mina');
 for(const width of (process.argv.includes('--banner-only')?[1280,375]:[1280,1000,375])){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await sleep(100);
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'dashboard fits');
  const layout=await evaluate('(()=>{const p=document.querySelector(".profile-summary").getBoundingClientRect(),c=document.querySelector(".dashboard-connections").getBoundingClientRect(),courses=document.querySelector(".course-browser").getBoundingClientRect();return {p:p.toJSON(),c:c.toJSON(),courses:courses.toJSON()}})()');
  if(width===1280){assert.ok(Math.abs(layout.p.x-layout.c.x)<2&&layout.c.y>=layout.p.bottom&&layout.courses.x>layout.p.x&&Math.abs(layout.p.width-300)<2,'Git desktop sidebar restored');assert.equal(await evaluate('getComputedStyle(document.querySelector(".course-controls")).gridTemplateColumns.split(" ").length'),4,'original four-course grid');assert.equal(await evaluate('getComputedStyle(document.querySelector(".dashboard")).columnGap'),'26px')}
  else if(width===1000)assert.ok(Math.abs(layout.p.x-layout.c.x)<2&&layout.c.y>=layout.p.bottom&&layout.courses.x>layout.p.x&&layout.p.width>=240);
  else assert.ok(Math.abs(layout.p.x-layout.courses.x)<2&&layout.c.y>layout.p.y&&layout.courses.y>layout.c.y);
  await shot(`dashboard-${width}.png`)
 }
 if(process.argv.includes('--dashboard-only')||process.argv.includes('--banner-only')){
  assert.equal(await evaluate('document.querySelector(".dashboard-briefing-top").textContent'),'Coming up next');
  const summary=await evaluate('(()=>{const s=getComputedStyle(document.querySelector(".dashboard-coursework-summary"));return {background:s.backgroundColor,padding:s.padding,radius:s.borderRadius}})()');assert.deepEqual(summary,{background:'rgba(0, 0, 0, 0)',padding:'0px',radius:'0px'});
  assert.equal(await evaluate('document.querySelector(".dashboard-next-deadline").textContent.includes(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric"}).format(new Date()))'),false,'same-year deadline omits year');
  console.log('PASS brief Dashboard visual check: Git desktop ordering/proportions/four-course grid, narrow sidebar/mobile resizing, plain banner summary and same-year deadline.');console.log(`Screenshots: ${profile}`);await send('Browser.close');
 }else{
 await evaluate('window.welcomeAnimation=document.querySelector(".dashboard-welcome").getAnimations()[0];window.dashboardFixture.welcomeEmpty=true;window.dispatchEvent(new Event("focus"))');await until(()=>evaluate('document.querySelector(".dashboard-coursework-summary").textContent.includes("all caught up!")'));assert.equal(await evaluate('document.querySelector(".dashboard-welcome").getAnimations()[0]===window.welcomeAnimation'),true,'refresh does not replay animation');
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.equal(await evaluate('getComputedStyle(document.querySelector(".dashboard-welcome")).animationName'),'none');await send('Emulation.setEmulatedMedia',{features:[]});
 await click(button('Edit profile'));await until(()=>evaluate('!!document.querySelector(".profile-editor-dialog[open]")'));await click(q('#year'));await until(()=>evaluate('!!document.querySelector(".themed-options")'));await shot('profile-dropdown.png');await key('End');await key('Enter');assert.equal(await evaluate('document.querySelector("#year-native").value'),'Graduate');assert.equal(await evaluate('document.querySelector("#year").textContent.includes("Graduate")'),true);await click(button('Cancel'));await click(button('Discard changes'));await until(()=>evaluate('!document.querySelector(".profile-editor-dialog[open]")'));
 await evaluate('document.querySelector(".manual-classes > button").click()');await until(()=>evaluate('!!document.querySelector(".manual-course-close")'));await evaluate('document.querySelector(".manual-course-close").scrollIntoView({block:"center",behavior:"instant"})');await shot('add-course-close.png');await click(q('.manual-course-close'));assert.equal(await evaluate('document.querySelector(".manual-classes > button").getAttribute("aria-expanded")'),'false');
 await evaluate('localStorage.setItem("wolfie-academic-browser-fixture:a",JSON.stringify([{id:"10000000-0000-0000-0000-000000000010",title:"Local upcoming item",user_course_id:"10000000-0000-0000-0000-000000000021",due_date:"2099-12-02",due_time:"14:00",completed_at:null,type:"assignment",notes:null,location:null}]))');await go('academic-preview.html');await until(()=>evaluate('!!document.querySelector(".academic-upcoming .academic-group-heading")'));
 assert.ok(['none','normal'].includes(await evaluate('getComputedStyle(document.querySelector(".academic-group-heading"),"::before").content')),'decorative gray shape removed');
 await click(q('[role="combobox"][aria-label="Filter by type"]'));await key('ArrowDown');await key('Enter');assert.equal(await evaluate(`document.querySelector('select[aria-label="Filter by type"]').value`),'assignment');await shot('academic-dropdown.png');
 await click(q('.academic-intro > button'));await until(()=>evaluate('!!document.querySelector(".academic-dialog[open]")'));await click(q('.academic-dialog [role="combobox"][aria-label="Type"]'));await key('Home');await key('ArrowDown');await key('Enter');assert.equal(await evaluate('new FormData(document.querySelector(".academic-dialog form")).get("type")'),'exam','native form values preserved');await key('Escape');
 await go('campus-preview.html');await until(()=>evaluate('!!document.querySelector(".campus-legend label")'));assert.equal(await evaluate('document.querySelector("#campus-heading").textContent'),'Campus Map');assert.equal(await evaluate('getComputedStyle(document.querySelector(".campus-legend label.is-selected")).backgroundColor'),'rgb(240, 235, 227)');await shot('campus-map-filters.png');
 console.log('PASS brief visual walkthrough: three Dashboard widths, empty/refresh/reduced-motion state, themed keyboard selection/form values, Add course close, academic heading and Campus Map filters.');console.log(`Screenshots: ${profile}`);await send('Browser.close');
 }
}finally{ws?.close();chrome.kill();vite.kill()}
