// Optional end-to-end smoke check: node tests/basketball-browser.mjs (requires Chrome).
// The temporary server exposes test handles only in its in-memory copy of main.js.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../Web/', import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
const server=createServer(async(req,res)=>{try{let path=join(root,new URL(req.url,'http://x').pathname);if((await stat(path)).isDirectory())path=join(path,'index.html');let body=await readFile(path);if(path===join(root,'js/main.js'))body=Buffer.from(body.toString().replace('  // the fishing spots on the maps,','  globalThis.__basketballTest = { basketball, controllerManager, cameraSystem };\n  // the fishing spots on the maps,').replace('  // Initialize the UI and chase camera', '  globalThis.__basketballTest.gamepadControls = gamepadControls;\n  // Initialize the UI and chase camera'));res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(47841,'127.0.0.1',r));
const profile=mkdtempSync(join(tmpdir(), 'aa-basketball-'));
const chrome=spawn(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--mute-audio','--remote-debugging-port=47842',`--user-data-dir=${profile}`,'--window-size=1440,1000','--no-first-run','--no-default-browser-check','--enable-gpu','--use-angle=metal','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try{
 let target;for(let i=0;i<60&&!target;i++){await sleep(200);try{target=(await(await fetch('http://127.0.0.1:47842/json')).json()).find(t=>t.type==='page');}catch{}}
 assert.ok(target,'Chrome starts');ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r));
 let seq=0;const waiting=new Map(),errors=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){waiting.get(m.id)?.(m);waiting.delete(m.id);}else if(m.method==='Runtime.exceptionThrown'){const error=m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text;errors.push(error);console.log('ERROR',error);}else if(m.method==='Runtime.consoleAPICalled'){const line=m.params.args.map(a=>a.value??a.description??'').join(' ');if(/\[stack\]|basketball|Error/.test(line))console.log('LOG',line.slice(0,600));}});
 const cdp=(method,params={})=>new Promise(r=>{const id=++seq;waiting.set(id,r);ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const m=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(m.result?.exceptionDetails)throw Error(m.result.exceptionDetails.exception?.description);return m.result?.result?.value;};
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
 await cdp('Page.navigate',{url:'http://127.0.0.1:47841/?tier=light'});
 let loaded=false;for(let i=0;i<120;i++){await sleep(2000);loaded=await evaluate(`!!window.__basketballTest && getComputedStyle(document.getElementById('loading-overlay')).opacity === '0'`);if(i%10===0)console.log('LOADING',await evaluate("document.getElementById('loading-status')?.textContent"));if(loaded)break;}assert.ok(loaded,'Game loads');console.log('PASS game loads');

 await evaluate(`(()=>{const {basketball:b,controllerManager:cm,cameraSystem:cs}=__basketballTest;const c=b.courts.find(c=>c.hoops.length===2)||b.courts[0];cm.setMode('person');const p=cm.entities.person;p.position.set(c.cx,cm.getGroundHeight(c.cx,c.cz,'person'),c.cz);p.heading=Math.atan2(c.hoops[0].x-c.cx,c.hoops[0].z-c.cz);p.speed=0;p.fallen=null;p.rig.placed=false;cs.setPreset?.('chase');return c.id;})()`);
 for(let i=0;i<50;i++){await sleep(200);if(await evaluate('__basketballTest.basketball.active'))break;}assert.equal(await evaluate('__basketballTest.basketball.active'),true,'Auto entry');console.log('PASS auto entry');
 // Regression: the static scene does not propagate transforms automatically.
 // Inspect matrixWorld directly: getWorldPosition() would update it and hide the original bug.
 const renderedBall=await evaluate(`(()=>{const {basketball:b,controllerManager:cm,cameraSystem:cs}=__basketballTest;
   const e=b.ball.matrixWorld.elements,p=b.ball.position,ndc=p.clone().project(cs.camera);
   window.__basketballDraws=0;b.ball.onAfterRender=()=>window.__basketballDraws++;
   return {error:Math.hypot(e[12]-p.x,e[13]-p.y,e[14]-p.z),nearPlayer:p.distanceTo(cm.entities.person.position),visible:b.ball.visible&&b.group.visible,ndc:{x:ndc.x,y:ndc.y,z:ndc.z}};})()`);
 assert.ok(renderedBall.error<0.0001,'Basketball world matrix follows the actual ball');
 assert.ok(renderedBall.nearPlayer<2,'Possessed ball is beside the player');
 assert.ok(renderedBall.visible&&Math.abs(renderedBall.ndc.x)<1&&Math.abs(renderedBall.ndc.y)<1,'Ball is in the visible camera frame');
 await sleep(350);assert.ok(await evaluate('window.__basketballDraws>0'),'Basketball is submitted for rendering');
 console.log('PASS basketball world transform, camera visibility and rendered frames');
 const beforeStrafe=await evaluate(`(()=>{const p=__basketballTest.controllerManager.entities.person;return {x:p.position.x,z:p.position.z,heading:p.heading};})()`);
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w'});
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyD',key:'d'});await sleep(450);
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyD',key:'d'});
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w'});
 const afterStrafe=await evaluate(`(()=>{const p=__basketballTest.controllerManager.entities.person;return {x:p.position.x,z:p.position.z,heading:p.heading};})()`);
 assert.ok(Math.hypot(afterStrafe.x-beforeStrafe.x,afterStrafe.z-beforeStrafe.z)>0.1,'W+D follows a smooth turning path');
 assert.ok(Math.abs(afterStrafe.heading-beforeStrafe.heading)>0.8,'D freely turns the character instead of locking onto the hoop');console.log('PASS smooth W+D turning');
 const footwork=await evaluate(`(()=>{const r=__basketballTest.controllerManager.entities.person.rig;return {plants:r.basketFeet.feet.filter(f=>f.t===1).length,separation:Math.hypot(r.basketFeet.feet[0].x-r.basketFeet.feet[1].x,r.basketFeet.feet[0].z-r.basketFeet.feet[1].z)};})()`);
 assert.ok(footwork.plants>=1,'At least one foot stays planted during a shuffle');
 assert.ok(footwork.separation<1,'Shuffle foot spacing stays within a natural stance');console.log('PASS planted shuffle footwork');

 await sleep(350);

 const heldShot=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(join(tmpdir(),'basketball-holding.png'),Buffer.from(heldShot.result.data,'base64'));
 // Trackpad drag and wheel input must ease camera changes instead of stepping them per event.
 const pointer=await evaluate(`(()=>{const c=__basketballTest.cameraSystem;const canvas=c.domElement;const r=canvas.getBoundingClientRect();c.resetOrbit();
   canvas.dispatchEvent(new WheelEvent('wheel',{deltaX:14.5,deltaY:7.5,deltaMode:0,bubbles:true,cancelable:true}));
   return {yaw:c.orbitYawOffset,x:r.left+r.width*0.5,y:r.top+r.height*0.5};})()`);
 assert.equal(pointer.yaw,0,'Trackpad input is queued, not snapped');await sleep(250);
 assert.ok(await evaluate('__basketballTest.cameraSystem.orbitYawOffset < -0.02'),'Trackpad scroll orbits');
 const beforePinch=await evaluate('__basketballTest.cameraSystem.zoomMultiplier');
 await evaluate(`__basketballTest.cameraSystem.domElement.dispatchEvent(new WheelEvent('wheel',{deltaX:0,deltaY:-20,ctrlKey:true,bubbles:true,cancelable:true}))`);await sleep(250);
 assert.ok(await evaluate('__basketballTest.cameraSystem.zoomMultiplier')<beforePinch,'Pinch zooms');
 await evaluate('__basketballTest.cameraSystem.resetOrbit()');console.log('PASS smooth trackpad orbit and pinch zoom');
 const shot=async()=>{await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'Space',key:' ',windowsVirtualKeyCode:32});await sleep(700);await evaluate('__basketballTest.basketball.on.charge = 0.7');await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'Space',key:' ',windowsVirtualKeyCode:32});};
 await shot();console.log('SHOT',await evaluate(`({phase:__basketballTest.basketball.on?.phase,stats:document.querySelector('.basketball-stats').textContent})`));
 assert.equal(await evaluate('__basketballTest.basketball.on.attempts'),1);
 for(let i=0;i<60;i++){await sleep(200);if(await evaluate('__basketballTest.basketball.on.resolved === 1'))break;}
 assert.equal(await evaluate('__basketballTest.basketball.on.makes'),1,'A well-timed shot scores in the running game');console.log('PASS made basket');
 const image=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(join(tmpdir(), 'basketball-local.png'),Buffer.from(image.result.data,'base64'));
 console.log('AFTER_SHOT',await evaluate(`({phase:__basketballTest.basketball.on?.phase,makes:__basketballTest.basketball.on?.makes,resolved:__basketballTest.basketball.on?.resolved,position:__basketballTest.basketball.on?.ball})`));
 await evaluate(`__basketballTest.basketball.action('recall')`);assert.equal(await evaluate('__basketballTest.basketball.on.phase'),'holding');console.log('PASS recall');
 for(const [code,key] of [['KeyQ','q'],['KeyE','e'],['ShiftLeft','Shift']]){await sleep(1150);await cdp('Input.dispatchKeyEvent',{type:'keyDown',code,key});await cdp('Input.dispatchKeyEvent',{type:'keyUp',code,key});assert.ok(await evaluate('!!__basketballTest.basketball.on.move'),code+' move');console.log('PASS move',code);
   await sleep(code==='KeyE'?350:220);
   const frame=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(join(tmpdir(),`basketball-${code}.png`),Buffer.from(frame.result.data,'base64'));
 }

 await sleep(1150);
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'Space',key:' '});await sleep(300);await evaluate(`window.dispatchEvent(new Event('blur'))`);await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'Space',key:' '});assert.equal(await evaluate('__basketballTest.basketball.on.attempts'),1);console.log('PASS blur cancels shot');

 // Exercise the real adapter with Lamp-style pad packets, inside one task so no live frame replaces them.
 const padResult = await evaluate(`(()=>{
   const {basketball:b,gamepadControls:g,controllerManager:cm}=__basketballTest;
   const packet=(down=0,lt=0)=>({down,lt,rt:0,lx:0,ly:0,rx:0,ry:0});
   g.supply(packet());g.reset();g.update(1/60);
   g.supply(packet(2));g.update(1/60);const crossover=b.on.move?.kind;
   b.on.move=null;b.on.cooldown=0;g.supply(packet());g.update(1/60);
   g.supply(packet(8));g.update(1/60);const spin=b.on.move?.kind;
   b.on.move=null;b.on.cooldown=0;g.supply(packet());g.update(1/60);
   g.supply(packet(0,1));g.update(1/60);const stepback=b.on.move?.kind;
   b.on.move=null;b.on.cooldown=0;g.supply(packet());g.update(1/60);
   const previous=b.on.target;g.supply(packet(32));g.update(1/60);const switched=b.on.target!==previous;
   // Switch back before shooting, preserving the original facing direction.
   b.on.target=previous;g.supply(packet());g.update(1/60);
   g.supply(packet(1));g.update(1/60);const charging=b.charging;b.on.charge=0.7;
   g.supply(packet());g.update(1/60);const shot=b.on.phase==='flight';
   g.supply(packet(16));g.update(1/60);const recalled=b.on.phase==='holding';
   g.supply(null);g.reset();return {crossover,spin,stepback,switched,charging,shot,recalled,mode:cm.activeMode};
 })()`);
 assert.deepEqual(padResult,{crossover:'crossover',spin:'spin',stepback:'stepback',switched:true,charging:true,shot:true,recalled:true,mode:'person'});console.log('PASS gamepad shooting, moves, target, recall');
 // A map opened while holding Shoot must cancel, not fire when it closes.
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'Space',key:' '});await sleep(200);
 const attemptsBeforeMap=await evaluate('__basketballTest.basketball.on.attempts');
 await evaluate("document.getElementById('btn-open-map').click()");
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'Space',key:' '});
 assert.equal(await evaluate('__basketballTest.basketball.charging'),false);
 await evaluate("document.getElementById('close-fullmap-btn').click()");
 assert.equal(await evaluate('__basketballTest.basketball.on.attempts'),attemptsBeforeMap);console.log('PASS map cancels charge');
 // Trusted touch events validate pointer capture, hold/release, and the on-screen controls.
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true});
 await sleep(300);
 const button=await evaluate(`(()=>{const r=document.querySelector('.basketball-hud [data-action="shoot"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...button,id:1}]});await sleep(200);
 assert.equal(await evaluate('__basketballTest.basketball.charging'),true,'Touch starts charging');
 await evaluate('__basketballTest.basketball.on.charge=0.7');
 await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await evaluate('__basketballTest.basketball.on.attempts'),attemptsBeforeMap+1);console.log('PASS touch shoot');
 for(let i=0;i<20;i++){if(await evaluate("!document.querySelector('.basketball-hud [data-action=recall]').disabled"))break;await sleep(50);}
 await evaluate("document.querySelector('.basketball-hud [data-action=recall]').click()");
 assert.equal(await evaluate('__basketballTest.basketball.on.phase'),'holding');
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
 await evaluate(`__basketballTest.basketball.quit()`);await sleep(1200);assert.equal(await evaluate('__basketballTest.basketball.active'),false);console.log('PASS stop suppresses reentry');
 await evaluate(`(()=>{const b=__basketballTest.basketball,c=b.courts.find(c=>c.id===b.suppressed),p=b.cm.entities.person;p.position.x=c.cx+100;})()`);await sleep(400);
 await evaluate(`(()=>{const b=__basketballTest.basketball,c=b.courts.find(c=>c.hoops.length===2)||b.courts[0],p=b.cm.entities.person;p.position.set(c.cx,b.cm.getGroundHeight(c.cx,c.cz,'person'),c.cz);p.speed=0;})()`);await sleep(1500);assert.equal(await evaluate('__basketballTest.basketball.active'),true);console.log('PASS reenter');
 const snap=await evaluate('__basketballTest.basketball.snapshot()');assert.equal(snap.version,1);
 await evaluate(`(()=>{const b=__basketballTest.basketball,s=b.snapshot();b.quit(false);b.restore(s);})()`);assert.equal(await evaluate('__basketballTest.basketball.active'),true);console.log('PASS snapshot restore');
 await evaluate(`__basketballTest.controllerManager.setMode('car')`);await sleep(300);assert.equal(await evaluate('__basketballTest.basketball.active'),false);assert.equal(await evaluate("document.querySelector('.basketball-hud').hidden"),true);console.log('PASS mode change cleanup');
 assert.deepEqual(errors,[],'No runtime exceptions');console.log('PASS no runtime exceptions');console.log('SCREENSHOT', join(tmpdir(), 'basketball-local.png'));
}finally{ws?.close();chrome.kill('SIGTERM');server.close();setTimeout(()=>{try{rmSync(profile,{recursive:true,force:true})}catch{}},1000);}
