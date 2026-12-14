import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/index.html')).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const base='http://127.0.0.1:8765';
 await page.goto(base+'/index.html');await page.waitForFunction(()=>document.querySelector('#dps').textContent.trim()==='200');
 assert.equal((await page.locator('#dps').textContent()).trim(),'200');
 await page.goto(base+'/tree.html?node=2455');
 await page.waitForFunction(()=>document.querySelector('#name').textContent==='Attack Damage',{},{timeout:20000});
 assert.match(await page.locator('#node').textContent(),/59974/);
 assert.equal(await page.locator('#points').textContent(),'0 / 120');
 await page.locator('#toggle').click();assert.match(await page.locator('#status').textContent(),/Нет связи/);
 // Search for a neighbour via real tree graph.
 const neighbour=await page.evaluate(async()=>{const {buildGraph}=await import('./src/tree/graph.mjs');const raw=await fetch('./data/generated/passive-tree.json').then(r=>r.json());const g=buildGraph(raw,3);return [...g.nodes.get(g.start).links][0]});
 await page.goto(base+'/tree.html?node='+neighbour);
 await page.waitForFunction(id=>document.querySelector('#node').textContent.startsWith('ID '+id),neighbour);
 await page.locator('#toggle').click();assert.equal(await page.locator('#points').textContent(),'1 / 120');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#points').textContent==='1 / 120');
 await page.locator('#toggle').click();assert.equal(await page.locator('#points').textContent(),'0 / 120');
 await page.goto(base+'/planner.html');await page.locator('#skill option').first().waitFor({state:'attached'});
 await page.selectOption('#skill','cyclone');await page.selectOption('#level','20');
 assert.match(await page.locator('#result').textContent(),/56 DPS модели/);
 await page.selectOption('#skill','worldcutter');await page.selectOption('#level','20');await page.selectOption('#wcStage','3');
 assert.match(await page.locator('#result').textContent(),/1[\s\u00a0\u202f]?160 DPS модели/);
 await page.selectOption('#build','eviscerate');await page.selectOption('#stage','swap');
 assert.match(await page.locator('#progress').textContent(),/Greentusk/);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#stage').value==='swap');
 await page.goto(base+'/equipment.html');
 await page.locator('#slotName').waitFor();
 await page.locator('#clipboard').fill("Класс предмета: Одноручные мечи\nРедкость: Редкий\nПример\nМеч\n--------\nФизический урон: 80–120 (улучшено)\nУрон от молнии: 2-18\nШанс крит. попадания: 5,00%\nАтак в секунду: 1,25\n--------\nУровень предмета: 40\n--------\nДобавляет от 2 до 18 урона от молнии");
 await page.locator('#save').click();
 assert.match(await page.locator('#preview').textContent(),/137,5/);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#clipboard').value.includes('Меч'));
 await page.goto(base+'/planner.html');await page.locator('#gearWeapon option').nth(1).waitFor({state:'attached'});
 await page.selectOption('#gearWeapon','set1main');assert.equal(await page.locator('#physicalMin').inputValue(),'80');assert.equal(await page.locator('#lightningMax').inputValue(),'18');
 assert.deepEqual(errors,[]);
 console.log('Browser smoke test passed');
}finally{await browser?.close();server.kill()}
