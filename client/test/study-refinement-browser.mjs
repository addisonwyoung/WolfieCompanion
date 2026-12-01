// Run: node client/test/study-refinement-browser.mjs. Installed Chrome + local fixture only.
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
  await until(async () => (await fetch('http://127.0.0.1:5178/test/study-refinement-preview.html')).ok, 'Vite startup')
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
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});await send('Page.navigate',{url:'http://127.0.0.1:5178/test/study-refinement-preview.html'});
 await until(()=>evaluate('!!document.querySelector(".study-group-card")'));
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await screenshot(`groups-${width}.png`);
 await click('document.querySelector(".study-group-card")');
 await until(()=>evaluate('!!document.querySelector(".study-detail")'));
 const meetingLayout=await evaluate(`(()=>{const heading=document.querySelector('#study-overlap-heading').getBoundingClientRect(),row=document.querySelector('.study-meeting-length'),label=row.querySelector('label').getBoundingClientRect(),input=row.querySelector('input').getBoundingClientRect(),help=row.querySelector('.field-help').getBoundingClientRect(),section=getComputedStyle(document.querySelector('.study-overlap'));return {heading:heading.bottom,row:row.getBoundingClientRect().top,label:label.y,input:input.y,help:help.y,padding:section.paddingTop,bg:section.backgroundColor,leave:getComputedStyle(document.querySelector('.study-leave-group')).backgroundColor}})()`);
 assert.ok(meetingLayout.row>=meetingLayout.heading,'duration controls below heading');assert.equal(meetingLayout.padding,'0px');assert.equal(meetingLayout.bg,'rgba(0, 0, 0, 0)');assert.equal(meetingLayout.leave,'rgb(255, 255, 255)','secondary leave control');
 assert.equal(await evaluate('!!document.querySelector(".study-detail-header details")'),false,'no single-action menu');
 if(width===1280){assert.ok(Math.abs(meetingLayout.label-meetingLayout.input)<20);assert.ok(Math.abs(meetingLayout.help-meetingLayout.input)<20,'duration example in horizontal row')}

 await screenshot(`availability-${width}.png`);
 await click(button('Members'));
 assert.equal(await evaluate('document.querySelectorAll(".study-member-row select").length'),2);
 await screenshot(`members-${width}.png`);
 await click(button('Tasks & notes'));await click(`Array.from(document.querySelectorAll('button')).find(e=>e.textContent.includes('Add note'))`);
 await fill('#study-task-title','Unsent note');
 assert.equal(await evaluate(`getComputedStyle(Array.from(document.querySelector('dialog[open]').querySelectorAll('button')).find(e=>e.textContent.trim()==='Cancel')).backgroundColor`),'rgb(255, 255, 255)','Cancel is secondary');
 assert.equal(await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),true,'modal initial focus');
 await evaluate('document.querySelector(".study-tabs button").focus()');assert.equal(await evaluate('document.querySelector("dialog[open]").contains(document.activeElement)'),true,'background is inert');
 await evaluate(`${q('dialog[open] button[aria-label="Close note creation"]')}.focus()`);await key('Tab',8);assert.equal(await evaluate('document.activeElement.textContent.trim()'),'Post note','reverse tab wraps');
 await key('Tab');assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'),'Close note creation','forward tab wraps');
 await key('Escape');assert.equal(await evaluate('!!document.querySelector("dialog[open]")'),false);await click(button('Availability'));await click(button('Tasks & notes'));await click(button('Add note'));
 assert.equal(await evaluate('document.querySelector("#study-task-title").value'),'Unsent note');
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await screenshot(`board-${width}.png`);
 await click(q('#study-task-title'));
 assert.equal(await evaluate('getComputedStyle(document.querySelector("#study-task-title")).outlineStyle'),'none','no second outline');assert.equal(await evaluate('getComputedStyle(document.querySelector("#study-task-title")).borderColor'),'rgb(173, 35, 52)','brand focus border');
 assert.ok(await evaluate('parseFloat(getComputedStyle(document.querySelector("#study-task-title")).marginTop)')>=6,'label spacing');
 await click(q('.study-task-form input[aria-label="Lavender"]'));await click(button('Post note'));
 await until(()=>evaluate('Array.from(document.querySelectorAll(".study-note h4")).some(e=>e.textContent==="Unsent note")'));
 const note=`Array.from(document.querySelectorAll('.study-note')).find(e=>e.querySelector('h4').textContent==='Unsent note')`;
 assert.equal(await evaluate(`${note}.style.getPropertyValue('--note-bg')`),'#EDE5F8');
 await click(`${note}.querySelector('summary')`);await click(`${note}.querySelector('input[aria-label="Peach"]')`);
 await until(()=>evaluate(`${note}.style.getPropertyValue('--note-bg')==='#FBE6D5'`));
 await key('Escape');await click(`${note}.querySelector('input[type=checkbox]')`);
 await until(()=>evaluate(`${note}.classList.contains('is-complete')`));
 assert.equal(await evaluate('document.querySelector(".study-completed-section").open'),false);await click(q('.study-completed-section > summary'));await click(`${note}.querySelector('input[type=checkbox]')`);
 await until(()=>evaluate(`!${note}.classList.contains('is-complete')`));
 assert.equal(await evaluate(`${note}.style.getPropertyValue('--note-bg')`),'#FBE6D5','reopening retains color');
 await evaluate('document.querySelector(".study-task-board").scrollIntoView({block:"start"})');await screenshot(`notes-${width}.png`);

 await click(`${note}.querySelector('summary')`);await click(`${note}.querySelector('.study-note-menu button')`);
 assert.equal(await evaluate('document.querySelector("dialog[open] h2").textContent'),'Edit note');
 assert.equal(await evaluate('document.querySelector("#study-task-title").value'),'Unsent note');
 const replaceField=async(selector,text)=>{await click(q(selector));await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text})};
 await replaceField('#study-task-title','Edited note');await fill('#study-task-details','Edited details');await click(q('dialog[open] input[aria-label="Blue"]'));await click(button('Save changes'));await until(()=>evaluate('!document.querySelector("dialog[open]")'));
 const edited=`Array.from(document.querySelectorAll('.study-note')).find(e=>e.querySelector('h4').textContent==='Edited note')`;
 await until(()=>evaluate(`!!${edited}`));assert.equal(await evaluate(`${edited}.style.getPropertyValue('--note-bg')`),'#E2ECF9');
 await evaluate('window.dispatchEvent(new Event("student-communication-settings-changed"))');await until(()=>evaluate(`${edited}.textContent.includes('Edited details')`));
 await click(`${edited}.querySelector('input[type=checkbox]')`);await until(()=>evaluate(`${edited}.classList.contains('is-complete')`));await click(q('.study-completed-section > summary'));
 await click(`${edited}.querySelector('summary')`);await screenshot(`before-completed-edit-${width}.png`);await click(`${edited}.querySelector('.study-note-menu button')`);await until(()=>evaluate('!!document.querySelector("dialog[open]")'),'open completed editor').catch(async error=>{console.log(await evaluate('document.querySelector(".study-task-board").innerText'));throw error});await replaceField('#study-task-title','Edited completed note');assert.equal(await evaluate('document.querySelector("#study-task-title").value'),'Edited completed note');await click(button('Save changes'));await until(()=>evaluate('!document.querySelector("dialog[open]")'));
 const finalNote=`Array.from(document.querySelectorAll('.study-note')).find(e=>e.querySelector('h4').textContent==='Edited completed note')`;
 await until(()=>evaluate(`!!${finalNote}`),'completed edit refresh').catch(async error=>{console.log(await evaluate('document.querySelector(".study-task-board").innerText'));throw error});assert.equal(await evaluate(`${finalNote}.classList.contains('is-complete')`),true,'edit preserves completion');

 await click(`${finalNote}.querySelector('summary')`);
 await evaluate(`${finalNote}.querySelector('.study-note-menu').scrollIntoView({block:'center'})`);await screenshot(`edit-menu-${width}.png`);
 const actionStyles=await evaluate(`Array.from(${finalNote}.querySelectorAll('.study-note-action')).map(e=>({border:getComputedStyle(e).borderTopWidth,icon:!!e.querySelector('svg[aria-hidden="true"]')}))`);
 assert.ok(actionStyles.every(action=>action.border==='0px'&&action.icon),'borderless menu actions with decorative icons');
 assert.equal(await evaluate(`${finalNote}.querySelector('legend').textContent`),'Note color');
 assert.equal(await evaluate(`${finalNote}.querySelector('fieldset').getAttribute('aria-label')`),'Note color for Edited completed note');
 await evaluate(`${finalNote}.querySelector('.study-note-edit').focus()`);await key('Tab');await key('Tab',8);await screenshot(`menu-focus-${width}.png`);
 assert.equal(await evaluate(`getComputedStyle(${finalNote}.querySelector('.study-note-edit')).outlineStyle`),'solid');

 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'edit menu overflow');
 const swatches=await evaluate(`Array.from(${finalNote}.querySelectorAll('.study-colors label')).map(e=>e.getBoundingClientRect().top)`);assert.equal(new Set(swatches).size,1,'six color swatches on one row');
 await click(`${finalNote}.querySelector('button[aria-label="Delete note: Edited completed note"]')`);
 await until(()=>evaluate(`!${finalNote}`));

 await until(()=>evaluate(`!${note}`));

 console.log(`PASS study workspace ${width}px: groups, availability, creator role controls, board, draft retention, overflow`);
 }


 for(const width of [1280,768,375]){
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});
 for(const state of ['single','multiple','waiting','none','colors','completed']){
 await send('Page.navigate',{url:`http://127.0.0.1:5178/test/study-refinement-preview.html?state=${state}`});await until(()=>evaluate('!!document.querySelector(".study-group-card")'));await click(q('.study-group-card'));
 if(['single','multiple','waiting','none'].includes(state)){
  if(state==='single'||state==='multiple'){
   assert.equal(await evaluate('document.querySelectorAll(".study-match-results li").length'),state==='single'?1:2);
   assert.equal(await evaluate('document.querySelector(".study-match-results h4").textContent'),"It's a match!");
  }else assert.equal(await evaluate(state==='waiting'?'!!document.querySelector(".study-waiting")':'!!document.querySelector(".study-no-match")'),true);
  await evaluate('document.querySelector(".study-overlap").scrollIntoView({block:"start"})');await screenshot(`${state}-${width}.png`);
  if(state==='single'){

   assert.ok(await evaluate('document.querySelector(".study-detail-header").textContent.includes("Shuai Mu")'),'professor display capitalization');
   for(const [value,normalized,valid,match] of [['45','45 min',true,true],['60','1 hr',true,true],['90','1 hr 30 min',true,true],['2h 15m','2 hrs 15 min',true,false],['1 hr 30','1 hr 30',false,false],['24h','24 hrs',true,false],['24h 1m','24h 1m',false,false],['1','1 min',true,true]]){
    await click(q('.study-overlap input'));await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:value});await click(q('#study-overlap-heading'));
    assert.equal(await evaluate('document.querySelector(".study-overlap input").value'),normalized,'duration normalization');
    assert.equal(await evaluate('document.querySelector(".study-overlap input").getAttribute("aria-invalid")==="true"'),!valid);
    assert.equal(await evaluate('!!document.querySelector(".study-match-results")'),match,'meeting duration filtering');
   }
   await screenshot(`duration-${width}.png`);
   await click(q('.study-overlap input'));await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.insertText',{text:'200'});
   await until(()=>evaluate('!!document.querySelector(".study-no-match")'));assert.equal(await evaluate('!!document.querySelector(".study-match-results")'),false,'duration filtering excludes green result');
  }
 }else{
  await click(button('Tasks & notes'));assert.equal(await evaluate('!!document.querySelector(".study-board-header small")'),false,'no redundant board summary');await evaluate('document.querySelector(".study-task-board").scrollIntoView({block:"start"})');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".study-task-board")).backgroundColor'),'rgb(230, 209, 177)');
  if(state==='colors'){
   assert.equal(await evaluate('document.querySelectorAll(".study-note").length'),6);
   const pins=await evaluate(`Array.from(document.querySelectorAll('.study-note')).map(node=>{const pin=getComputedStyle(node,'::before');return {size:pin.width,events:pin.pointerEvents,left:pin.left,bg:pin.backgroundImage}})`);
   assert.ok(pins.every(pin=>pin.size==='14px'&&pin.events==='none'&&pin.bg.includes('radial-gradient')));
  }else{
   assert.equal(await evaluate('document.querySelector(".study-completed-section").open'),false);await screenshot(`completed-collapsed-${width}.png`);await click(q('.study-completed-section > summary'));
   const completedStyles=await evaluate(`Array.from(document.querySelectorAll('.study-completed-section .study-note')).map(e=>({bg:getComputedStyle(e).backgroundColor,accent:getComputedStyle(e).borderLeftColor,width:getComputedStyle(e).borderLeftWidth,checked:getComputedStyle(e.querySelector('input[type=checkbox]')).accentColor}))`);
   assert.deepEqual(completedStyles.map(note=>note.bg),['rgb(255, 242, 198)','rgb(249, 225, 231)','rgb(226, 236, 249)','rgb(229, 239, 222)','rgb(237, 229, 248)','rgb(251, 230, 213)']);
   assert.ok(completedStyles.every(note=>note.width==='3px'&&note.checked==='rgb(115, 116, 113)'),'matching accent and neutral checked state');
   assert.equal(await evaluate('getComputedStyle(document.querySelector(".study-note"),"::before").content'),'none');
  }
  await screenshot(`${state}-${width}.png`);
 }
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${state} ${width}px overflow`);
 }
 await click(button('Members'));await click(button('Invite classmates'));await until(()=>evaluate('!!document.querySelector("#study-member-invitations:not([hidden])")'));
 await evaluate('document.querySelector("#study-member-invitations").scrollIntoView({block:"start"})');await screenshot(`invites-${width}.png`);await click(button('Close invitations'));assert.equal(await evaluate('document.activeElement.className'),'study-invite-trigger');
 console.log(`PASS presentation states ${width}px: single/multiple matches, duration, waiting, no overlap, six colors, pins, completed, invitations`);
 }
 await send('Page.navigate',{url:'http://127.0.0.1:5178/test/messaging-preview.html'});await until(()=>evaluate('!!window.messagingFixture'));
 await click(button('Recipient settings'));await click(`Array.from(document.querySelectorAll('button')).find(e=>e.textContent.includes('Edit profile'))`);
 for(const width of [1280,768,375]){
 await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===375});
 await until(()=>evaluate('!!document.querySelector(".profile input:not([type=checkbox])")'));
 await click(q('.profile input:not([type=checkbox])'));
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'profile overflow');
 assert.equal(await evaluate('getComputedStyle(document.activeElement).outlineStyle'),'none');assert.equal(await evaluate('getComputedStyle(document.activeElement).borderColor'),'rgb(173, 35, 52)','shared profile focus border');
 await screenshot(`profile-${width}.png`);
 console.log(`PASS shared Profile forms ${width}px: spacing, focus, overflow`);
 }
 console.log(`Screenshots: ${profile}`);await send('Browser.close')
}finally{ws?.close();chrome.kill();vite.kill()}
