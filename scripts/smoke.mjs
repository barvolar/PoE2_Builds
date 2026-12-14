import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const server=spawn(process.execPath,['scripts/serve.mjs'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/index.html')).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 browser=await chromium.launch({headless:true,...(process.env.POE2_CHROMIUM_PATH?{executablePath:process.env.POE2_CHROMIUM_PATH}:{})});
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
 await page.goto(base+'/tree.html?node=59915');
 await page.waitForFunction(()=>document.querySelector('#node').textContent.startsWith('ID 59915'));
 await page.locator('#toggle').click();assert.equal(await page.locator('#points').textContent(),'1 / 120');
 await page.goto(base+'/planner.html');await page.locator('#skill option').first().waitFor({state:'attached'});
 await page.selectOption('#skill','cyclone');await page.selectOption('#level','20');
 await page.locator('#useTree').check();
 await page.waitForFunction(()=>document.querySelector('#treeStatus').textContent.includes('Increased +10%'));
 assert.match(await page.locator('#result').textContent(),/61,6 DPS модели/);
 await page.locator('#useTree').uncheck();
 assert.match(await page.locator('#result').textContent(),/56 DPS модели/);
 const forbidden=await page.request.get(base+'/.git/config');assert.equal(forbidden.status(),404);
 // The browser sandbox may not route CDN traffic directly. The optional real-art
 // run downloads and validates the original bytes with Node, then sends them to Chromium.
 const artCache=new Map();
 await page.route('https://cdn.poe2db.tw/**',async route=>{
  if(process.env.POE2_SMOKE_REAL_ART!=='1')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2"/></svg>'});
  const url=route.request().url();
  try{
   if(!artCache.has(url))artCache.set(url,(async()=>{
    const r=await fetch(url,{signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,200);
    assert.equal(r.headers.get('content-type')?.split(';')[0],'image/webp');
    const bytes=Buffer.from(await r.arrayBuffer());
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');
    assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    return bytes;
   })());
   await route.fulfill({contentType:'image/webp',body:await artCache.get(url)});
  }catch(e){errors.push(String(e));await route.abort();}
 });
 await page.goto(base+'/');await page.locator('#profile option').first().waitFor({state:'attached'});
 await page.locator('#demo').click();await page.waitForFunction(()=>document.querySelector('#metrics').textContent.includes('30,98'));
 await page.locator('[data-tab="gear"]').click();
 assert.equal(await page.locator('#slots .item-art').count(),5);
 assert.equal(await page.locator('#slots .slot-symbol').count(),0);
 await page.waitForFunction(()=>[...document.querySelectorAll('#slots .item-art')].every(i=>i.complete&&i.naturalWidth>0));
 await page.locator('#slots .slot-main').click();
 assert.match(await page.locator('#clipboard').inputValue(),/Ржавый длинный меч/);
 await page.selectOption('#gearSet','2');
 assert.equal(await page.locator('#slots .slot-main .item-art').count(),0);
 await page.selectOption('#gearSet','1');
 assert.equal(await page.locator('#slots .item-art').count(),5);
 await page.locator('#showPriority').check();assert.equal(await page.locator('#gearPriority').isVisible(),true);
 await page.locator('#showPriority').uncheck();
 // Only compatible equipment is listed and neither save action may bypass slot checks.
 const rawSword=await page.locator('#clipboard').inputValue();
 await page.locator('#slots .slot-body').click();
 const bodyBefore=await page.locator('#slots .slot-body').textContent();
 await page.locator('#clipboard').fill(rawSword);
 await page.locator('#saveItem').click();
 assert.match(await page.locator('#gearNotice').textContent(),/нельзя надеть/);
 assert.equal(await page.locator('#slots .slot-body').textContent(),bodyBefore);
 await page.locator('#saveLibraryItem').click();
 assert.match(await page.locator('#gearNotice').textContent(),/нельзя надеть/);
 await page.locator('#slots .slot-main').click();

 
 await page.locator('[data-tab="skills"]').click();
 assert.equal(await page.locator('#skillCards [data-skill-id]').count(),1);
 assert.deepEqual(await page.locator('#statsSkill option').evaluateAll(o=>o.map(x=>x.value)),['charged-slash']);
 assert.equal(await page.locator('#skillCards [aria-pressed=true]').count(),1);
 await page.waitForFunction(()=>[...document.querySelectorAll('#skillCards .skill-card-icon')].length===1&&[...document.querySelectorAll('#skillCards .skill-card-icon')].every(i=>i.complete&&i.naturalWidth>0));

 assert.equal(await page.locator('#hits').isVisible(),false);
 await page.locator('#basicSkillSettings summary').click();await page.selectOption('#mode','ready');assert.match(await page.locator('#metrics').textContent(),/23,63/);
 await page.selectOption('#mode','projectiles');assert.match(await page.locator('#metrics').textContent(),/29,4/);
 await page.locator('#clone').click();await page.locator('#support').uncheck();assert.match(await page.locator('#metrics').textContent(),/24,68/);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#metrics').textContent.includes('24,68'));
 // Left picker follows explicitly added active skill groups and never lists a support.
 await page.locator('[data-tab="skills"]').click();await page.selectOption('#addSkillModel','cyclone');await page.locator('#addSkill').click();
 assert.equal(await page.locator('#statsSkill').inputValue(),'cyclone');
 assert.deepEqual(await page.locator('#statsSkill option').evaluateAll(o=>o.map(x=>x.value)),['charged-slash','cyclone']);
 assert.doesNotMatch(await page.locator('#metrics').textContent(),/24,68/);
 await page.selectOption('#statsSkill','charged-slash');assert.match(await page.locator('#metrics').textContent(),/24,68/);
 await page.locator('.skill-edit summary').click();await page.locator('#customSkillName').fill('Ледяная бомба');
 await page.locator('#addCustomSkill').click();
 assert.match(await page.locator('#metrics').textContent(),/нет модели DPS/);
 assert.equal(await page.locator('#metrics .stats-hero').count(),0);
 assert.match(await page.locator('#defenceStats').textContent(),/Броня105/);
 await page.selectOption('#statsSet','set2');
 assert.equal(await page.locator('#statsSkill').isDisabled(),true);
 assert.match(await page.locator('#metrics').textContent(),/Нет активных умений/);
 await page.selectOption('#addSkillModel','worldcutter');await page.locator('#addSkill').click();
 assert.equal(await page.locator('#statsSkill').inputValue(),'worldcutter');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#statsSkill').value==='worldcutter');
 assert.equal(await page.locator('#statsSet').inputValue(),'set2');
 await page.selectOption('#statsSet','set1');assert.match(await page.locator('#metrics').textContent(),/нет модели DPS/);
 await page.selectOption('#statsSkill','charged-slash');assert.match(await page.locator('#metrics').textContent(),/24,68/);
 await page.locator('[data-tab="tree"]').click();assert.match(await page.locator('#points').textContent(),/5 \/ 5/);
 await page.locator('#search').fill('урон от атак');
 await page.locator('#search').press('Enter');
 assert.match(await page.locator('#matchCount').textContent(),/^1 \/ /);
 await page.locator('#search').fill('59915');
 await page.locator('#search').press('Enter');
 assert.match(await page.locator('#nodeStats').textContent(),/ID 59915/);
 // Inspect a real passive just by hovering its centered canvas position.
 const canvas=page.locator('#canvas'),bounds=await canvas.boundingBox();
 await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
 await page.waitForFunction(()=>document.querySelector('#treeTooltip').dataset.node==='59915'&&!document.querySelector('#treeTooltip').hidden);
 assert.match(await page.locator('#treeTooltip').textContent(),/10% increased Attack Damage/);
 await page.locator('#treePath button').first().click();
 assert.match(await page.locator('#nodeStats').textContent(),/ID 44605/);
 assert.equal(await page.locator('#points').textContent(),'Распределено 5 / 5');
 await page.locator('#showTreePath').uncheck();
 assert.equal(await canvas.getAttribute('data-path-edges'),'0');
 await page.locator('#showTreePath').check();

 if(existsSync('data/generated/tree-art')){
  await page.waitForFunction(()=>Number(document.querySelector('#canvas').dataset.drawnIcons)>0);
 }
 await page.locator('#search').press('Escape');
 assert.equal(await page.locator('#matches button').count(),0);
 const guideGroup=await page.locator('#profile').inputValue(), copiedVersion=await page.locator('#version').inputValue();
 await page.selectOption('#profile','my-duelist');
 await page.locator('#treePath button[data-node="44605"]').click();
 assert.equal(await page.locator('#points').textContent(),'Распределено 0 / 5');
 assert.equal(await canvas.getAttribute('data-path-edges'),'5');
 await page.selectOption('#profile',guideGroup);
 assert.equal(await page.locator('#version').inputValue(),copiedVersion);


 await page.locator('[data-tab="compare"]').click();
 const active=await page.locator('#version').inputValue();
 const alternatives=await page.locator('#other option').evaluateAll(options=>options.map(o=>o.value));
 assert.ok(alternatives.length>=2);
 assert.ok(!alternatives.includes(active));
 for(const id of alternatives){await page.selectOption('#other',id);assert.notEqual(await page.locator('#other').inputValue(),active);assert.doesNotMatch(await page.locator('#comparison').textContent(),/Нужен второй профиль/)}
 const original=await page.locator('#version option').evaluateAll(options=>options.find(o=>o.textContent.includes('копия'))?.value);
 assert.equal(original,active);
 const source=await page.locator('#version option').evaluateAll(options=>options.find(o=>!o.textContent.includes('копия')&&o.value!=='default')?.value);
 assert.ok(source);
 await page.selectOption('#other',source);
 assert.match(await page.locator('#comparison').textContent(),/Сценарии различаются/);
 await page.selectOption('#version',source);
 assert.deepEqual(await page.locator('#statsSkill option').evaluateAll(o=>o.map(x=>x.value)),['charged-slash']);
 assert.notEqual(await page.locator('#other').inputValue(),source);
 await page.selectOption('#other',active);
 assert.match(await page.locator('#comparison').textContent(),/Сценарии различаются/);
 // Equipment alternatives are shared, but equipping into one version cannot alter another.
 await page.locator('[data-tab="gear"]').click();
 await page.locator('#slots .slot-main').click();
 const equippedBefore=await page.locator('#clipboard').inputValue();
 await page.locator('#slots .slot-main').hover();
 assert.match(await page.locator('#gearTooltip').textContent(),/Атак в секунду/);
 assert.equal(await page.locator('#gearTooltip').isVisible(),true);
 const alternative=['Item Class: Two Hand Swords','Rarity: Rare','Smoke Alternative','Corroded Longsword','--------','Physical Damage: 35-55','Critical Hit Chance: 5.00%','Attacks per Second: 1.30','--------','Item Level: 14'].join('\n');
 await page.locator('#clipboard').fill(alternative);
 await page.locator('#saveLibraryItem').click();
 assert.match(await page.locator('#itemLibrary option:checked').textContent(),/Smoke Alternative/);
 assert.match(await page.locator('#slots .slot-main').textContent(),/Ржавый длинный меч/);
 assert.match(await page.locator('#libraryComparison').textContent(),/DPS модели/);
 await page.locator('#equipLibraryItem').click();
 assert.match(await page.locator('#slots .slot-main').textContent(),/Smoke Alternative/);
 await page.selectOption('#version',active);
 await page.locator('#slots .slot-main').click();
 assert.equal(await page.locator('#clipboard').inputValue(),equippedBefore);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#slots .slot-main')?.textContent.includes('Ржавый длинный меч'));
 await page.locator('[data-tab="gear"]').click();
 await page.locator('#itemSearch').fill('Smoke Alternative');
 assert.equal(await page.locator('#itemLibrary option').count(),1);
 await page.selectOption('#version',source);
 assert.match(await page.locator('#slots .slot-main').textContent(),/Smoke Alternative/);
 // The Act 2 button makes an independent snapshot within the same build.
 await page.locator('[data-tab="progress"]').click();
 const savedGroup=await page.locator('#profile').inputValue();
 await page.locator('#milestones [data-milestone="act2"]').click();
 const act2=await page.locator('#version').inputValue();
 assert.notEqual(act2,source);
 assert.equal(await page.locator('#profile').inputValue(),savedGroup);
 assert.equal(await page.locator('#stage').inputValue(),'act2');
 await page.locator('#characterLevel').fill('22');await page.locator('#characterLevel').press('Tab');
 assert.match(await page.locator('#defenceStats').textContent(),/Уровень22/);
 await page.selectOption('#version',source);
 assert.equal(await page.locator('#characterLevel').inputValue(),'');
 await page.selectOption('#version',act2);
 assert.equal(await page.locator('#characterLevel').inputValue(),'22');
 // Native code / file uses a preview step and adds a copy without touching any previous version.
 await page.locator('#export').click();
 await page.waitForFunction(()=>document.querySelector('#transferOutput').value.startsWith('POE2B1.'));
 const code=await page.locator('#transferOutput').inputValue();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadTransfer').click()]);
 assert.equal(download.suggestedFilename(),'poe2-build.json');
 const bytes=readFileSync(await download.path());
 await page.locator('#closeTransfer').click();
 const read=()=>page.evaluate(()=>localStorage.getItem('poe2-workspace-v1'));
 const before=await read();
 await page.locator('#import').click();
 await page.locator('#transferFile').setInputFiles({name:'poe2-build.json',mimeType:'application/json',buffer:bytes});
 await page.locator('#transferSummary').waitFor();
 assert.equal(await read(),before);
 await page.locator('#transferInput').fill(code);
 await page.locator('#stageTransfer').click();
 await page.locator('#transferSummary').waitFor();
 assert.match(await page.locator('#transferSummary').textContent(),/версий: 3/);
 assert.equal(await read(),before);
 await page.locator('#addTransfer').click();
 await page.locator('#buildTransfer').waitFor({state:'hidden'});
 const prior=JSON.parse(before),after=JSON.parse(await read());
 assert.equal(after.buildGroups.length,prior.buildGroups.length+1);
 assert.deepEqual(after.profiles.slice(0,prior.profiles.length),prior.profiles);
 assert.equal(after.itemLibrary.length,prior.itemLibrary.length);
 assert.equal(after.profiles.find(p=>p.id===after.active).characterLevel,22);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('#characterLevel').value==='22');
 // The direct PoB2 code comes from checked serializer methods, not a crafted UI shortcut.
 const externalCode=readFileSync('tests/fixtures/pob2-v025.txt','utf8');
 await page.locator('#import').click();
 await page.locator('#transferInput').fill(externalCode);
 const beforePoB=await read();
 await page.locator('#stageTransfer').click();
 await page.locator('#transferSummary').waitFor();
 assert.match(await page.locator('#transferSummary').textContent(),/Код PoB2/);
 assert.equal(await read(),beforePoB);
 await page.locator('#addTransfer').click();
 await page.locator('#buildTransfer').waitFor({state:'hidden'});
 await page.locator('[data-tab="progress"]').click();
 const savedPob=JSON.parse(await read());
 const imported=savedPob.profiles.find(p=>p.id===savedPob.active);
 assert.equal(imported.ascendancy,'Witch1');
 assert.equal(imported.characterLevel,31);
 assert.equal(imported.skillSetup.set,'set2');
 assert.equal(imported.skillSetup.sets.set2.groups[0].name,'Fireball');
 assert.equal(imported.importedSource.format,'pob2-code');
 if(existsSync('data/generated/pob-index.json')){
  assert.match(imported.items.set2main,/^Item Class: Wands/);
  assert.equal(imported.recoveredItems.length,0);
 }
 assert.match(await page.locator('#metrics').textContent(),/нет модели DPS/);
 assert.equal(await page.locator('#pobSourceReview').isVisible(),true);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('#export').click();
 await page.locator('#buildTransfer').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.locator('#closeTransfer').click();
 // Independent browser context with a saved profile from before skill sets existed.
 const legacy=await browser.newPage({viewport:{width:1280,height:800}});
 legacy.on('pageerror',e=>errors.push(String(e)));
 const old=JSON.parse(readFileSync('data/presets/verified-starter.json','utf8'));
 const pin=JSON.parse(readFileSync('data/sources/passive-tree.json','utf8'));
 old.mode='ready';
 await legacy.addInitScript(saved=>{
  if(!localStorage.getItem('poe2-workspace-v1'))localStorage.setItem('poe2-workspace-v1',JSON.stringify(saved));
 },{schema:1,treeCommit:pin.commit,active:old.id,profiles:[old]});
 await legacy.goto(base+'/');
 await legacy.waitForFunction(()=>document.querySelector('#metrics').textContent.includes('23,63'));
 assert.deepEqual(await legacy.locator('#statsSkill option').evaluateAll(o=>o.map(x=>x.value)),['charged-slash']);
 assert.equal(await legacy.evaluate(()=>JSON.parse(localStorage.getItem('poe2-workspace-v1')).profiles[0].skillSetup.sets.set1.groups.length),1);
 await legacy.close();
 assert.deepEqual(errors,[]);
 console.log('Browser smoke test passed');
}finally{await browser?.close();server.kill()}
