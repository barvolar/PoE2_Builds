import {checkEquippedItem} from './store/item-slot-rules.mjs';
import {loadTreeAtlas,drawTreeIcon} from './tree/atlas.mjs';
import {findPassiveNodes,plainPassive} from './tree/search.mjs';
import {skillArt} from './data/skill-art.mjs';
import {renderSkillCards} from './ui/skill-cards.mjs';
import {slots,readProfiles} from './store/profiles.mjs';
import {defaultBuild,validateWorkspace,loadWorkspace,saveWorkspace,restoreSafeEquipment} from './store/workspace.mjs';
import {readPinnedTree} from './data/read-pinned-tree.mjs';
import {buildGraph,restoreSelection,toggleNode} from './tree/graph.mjs';
import {shortestRoute,suggestTargets} from './tree/routes.mjs';
import {evaluateBuild} from './engine/build.mjs';
import {parseEquipment,weaponSummary} from './import/equipment.mjs';
import {resolveItemArt} from './data/item-art.mjs';
import {listLibraryItems,rememberItem,slotFamily,withLibraryItem} from './store/item-library.mjs';
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;if(cls)a.className=cls;return a},fmt=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2}),report=s=>$('status').textContent=s;
const catalog=await fetch('./data/catalog.json').then(r=>r.json()),{raw,manifest}=await readPinnedTree();
let data;try{data=loadWorkspace(manifest,catalog)}catch(e){report(e.message);throw e}
let treeAtlas,atlasRequest,treeMatches=[],matchIds=new Set(),currentMatch=-1;
let p,graph,focus,slot='set1main',libraryId='',tab='progress',query='',scale=.15,ox=0,oy=0,W=0,H=0,drag=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const labels={set1main:'Комплект 1 · осн.',set1off:'Комплект 1 · доп.',set2main:'Комплект 2 · осн.',set2off:'Комплект 2 · доп.',set3main:'Комплект 3 · осн.',set3off:'Комплект 3 · доп.',helmet:'Шлем',body:'Нагрудник',gloves:'Перчатки',boots:'Сапоги',belt:'Пояс',amulet:'Амулет',ring1:'Кольцо 1',ring2:'Кольцо 2',charm1:'Оберег 1',charm2:'Оберег 2',charm3:'Оберег 3',flaskLife:'Флакон здоровья',flaskMana:'Флакон маны'};
const skillNames={'charged-slash':'Заряженный разрез · Charged Slash',cyclone:'Cyclone',worldcutter:'Worldcutter',eviscerate:'Eviscerate'};
const plain=plainPassive;
const select=(id,arr,value)=>{const s=$(id);s.replaceChildren();for(const [v,t] of arr){const o=el('option',t);o.value=v;s.append(o)}s.value=arr.some(([v])=>String(v)===String(value))?String(value):String(arr[0]?.[0]??'');};
const persist=()=>{try{saveWorkspace(data,catalog);report('Сохранено локально · '+p.name);return true}catch(e){report('Не сохранено: '+e.message);return false}};
const commit=()=>{persist();metrics();renderRoutes();compare();select('version',data.profiles.map(x=>[x.id,x.name+' · '+(catalog.builds.find(b=>b.id===x.build)?.stages.find(t=>t.id===x.stage)?.label||x.stage)]),p.id);if(tab==='gear')renderLibraryComparison()};
const safeGraph=x=>buildGraph(raw,x.classIndex);
function validateAll(next){if(next.treeCommit!==manifest.commit)throw Error('Другая версия дерева');for(const q of next.profiles)if(!restoreSelection(safeGraph(q),q.nodes,q.budget))throw Error('Разорванное дерево: '+q.name);return next}
function activate(){p=data.profiles.find(x=>x.id===data.active);graph=safeGraph(p);if(!restoreSelection(graph,p.nodes,p.budget))throw Error('Разорванное дерево профиля');focus=graph.start;select('profile',data.profiles.map(x=>[x.id,x.name]),p.id);select('version',data.profiles.map(x=>[x.id,x.name+' · '+(catalog.builds.find(b=>b.id===x.build)?.stages.find(t=>t.id===x.stage)?.label||x.stage)]),p.id);select('klass',raw.classes.map((c,i)=>[i,c.name]),p.classIndex);$('delete').disabled=data.profiles.length===1;select('build',catalog.builds.map(b=>[b.id,b.name]),p.build);$('budget').value=p.budget;$('notes').value=p.notes;setStages();renderGuide();renderGear();renderSkills();search();center(graph.nodes.get(graph.start),.16);treeInfo();metrics();select('other',data.profiles.filter(x=>x.id!==p.id).map(x=>[x.id,x.name]),$('other').value);compare();persist()}
function show(t){tab=t;for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==t;for(const b of document.querySelectorAll('#tabs button'))b.classList.toggle('active',b.dataset.tab===t);if(t==='tree'){atlasRequest??=loadTreeAtlas().then(value=>{treeAtlas=value;draw()}).catch(()=>{});resize();center(graph.nodes.get(focus)||graph.nodes.get(graph.start),Math.max(scale,.12));treeInfo()}}
for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>show(b.dataset.tab);
function newId(){return 'p_'+crypto.randomUUID().replaceAll('-','')}
$('profile').onchange=()=>{data.active=$('profile').value;activate()};$('version').onchange=()=>{data.active=$('version').value;activate()};
function append(q){if(data.profiles.length>=30){report('Лимит профилей');return}Object.assign(q,restoreSafeEquipment(q.items,q.recoveredItems));rememberEquipped(q.items);data.profiles.push(q);data.active=q.id;activate()}
$('new').onclick=()=>{const name=prompt('Имя нового билда','Новый билд')?.trim();if(name&&name.length<=80)append(defaultBuild(newId(),name))};
$('clone').onclick=()=>append({...JSON.parse(JSON.stringify(p)),id:newId(),name:(p.name+' · копия').slice(0,80)});
$('rename').onclick=()=>{const n=prompt('Имя',p.name)?.trim();if(n&&n.length<=80){p.name=n;activate()}};
$('delete').onclick=()=>{if(data.profiles.length>1&&confirm('Удалить '+p.name+'?')){data.profiles=data.profiles.filter(x=>x.id!==p.id);data.active=data.profiles[0].id;activate()}};
$('demo').onclick=async()=>{try{const d=await fetch('./data/presets/verified-starter.json').then(r=>r.json());const q={...d,id:newId()};validateAll({schema:1,treeCommit:manifest.commit,active:q.id,profiles:[q]});append(q)}catch(e){report(e.message)}};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='poe2-builds.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('import').onchange=async()=>{try{const f=$('import').files[0];if(!f)return;if(f.size>8000000)throw Error('Файл слишком большой');const next=validateAll(validateWorkspace(JSON.parse(await f.text()),slots,catalog.skills));if(confirm('Заменить все профили билдов?')){saveWorkspace(next,catalog);data=next;activate()}}catch(e){report(e.message)}finally{$('import').value=''}};
function currentGuide(){return catalog.builds.find(x=>x.id===p.build)}
function setStages(){const b=currentGuide();if(!b.stages.some(s=>s.id===p.stage))p.stage=b.stages[0].id;select('stage',b.stages.map(s=>[s.id,s.label]),p.stage)}
function renderGuide(){const b=currentGuide(),s=b.stages.find(x=>x.id===p.stage),box=$('guide');box.replaceChildren(el('p',b.warning,'warn'),el('h3',s.level),el('p',s.play),el('p',s.gear));for(const name of s.skills){const k=p.build+':'+p.stage+':'+name,l=el('label',undefined,'check'),c=el('input');c.type='checkbox';c.checked=p.checked.includes(k);c.onchange=()=>{p.checked=p.checked.filter(x=>x!==k);if(c.checked)p.checked.push(k);persist()};l.append(c,el('span',skillNames[Object.keys(skillNames).find(id=>catalog.skills.find(s=>s.id===id)?.name===name)]||name));box.append(l)}for(const s2 of s.supports||[])box.append(el('p',s2.skill+': '+s2.names.join(', ')));const a=el('a','Исходный гайд');a.href=catalog.sources[s.source];a.target='_blank';a.rel='noopener';box.append(a);$('priority').replaceChildren();for(const [k,v] of Object.entries(catalog.gear)){const c=el('div',undefined,'card');c.append(el('strong',labels[k]||({weapon:'Оружие',rings:'Кольца'})[k]||k),el('p',v.join(' · ')));$('priority').append(c)}renderRoutes()}
$('build').onchange=()=>{p.build=$('build').value;setStages();renderGuide();renderGearPriority();commit()};$('stage').onchange=()=>{p.stage=$('stage').value;renderGuide();renderGearPriority();commit()};
$('budget').onchange=()=>{const v=Number($('budget').value);if(!Number.isInteger(v)||v<p.nodes.length||v>300||v<0){$('budget').value=p.budget;report('Лимит должен быть не меньше выбранных очков');return}p.budget=v;treeInfo();commit()};
$('notes').onchange=()=>{p.notes=$('notes').value.slice(0,10000);persist()};
function renderRoutes(){if(!graph)return;const s=currentGuide().stages.find(x=>x.id===p.stage);const box=$('routes');box.replaceChildren();if(p.classIndex!==3){box.append(el('p','Рекомендации рассчитаны для дуэлянта.','warn'));return}const starter={name:'Guts and Glory',ids:['44605']};const groups=s.treeGroup==='late'?['early','middle','late']:s.treeGroup==='middle'?['early','middle']:['early'];const targets=[starter,...groups.flatMap(k=>catalog.targets[k]||[])];const routes=suggestTargets(graph,new Set(p.nodes),targets,p.budget);for(const r of routes.slice(0,12)){const row=el('div',undefined,'card route'),b=el('button',r.fits?'Добавить путь':'Посмотреть');b.onclick=()=>{if(r.fits){p.nodes=[...p.nodes,...r.route];commit()}focus=r.id;show('tree');center(graph.nodes.get(focus),.17);treeInfo()};row.append(el('span',r.name+' · '+r.route.length+' очк.'+(r.fits?'':' · не хватает очков')),b);box.append(row)}if(!routes.length)box.append(el('p','Нет доступных подтверждённых целей.'))}
function renderGear(){
 gearNotice('');$('gearTooltip').hidden=true;
 const set=$('gearSet').value||'1',box=$('slots'),visible=['set'+set+'main','helmet','set'+set+'off','ring1','body','amulet','ring2','gloves','belt','boots','flaskLife','charm1','charm2','charm3','flaskMana'];
 if(!visible.includes(slot))slot='set'+set+'main';
 box.replaceChildren();
 for(const id of visible){const raw=p.items[id],key=id.startsWith('set')?(id.endsWith('main')?'main':'off'):id,b=el('button',undefined,'equipment-slot slot-'+key);b.classList.toggle('active',id===slot);b.classList.toggle('filled',!!raw);const item=raw?parseEquipment(raw):null,art=resolveItemArt(item);b.append(el('small',labels[id],'slot-label'));if(art){const image=el('img',undefined,'item-art');image.alt='';image.referrerPolicy='no-referrer';image.decoding='async';image.addEventListener('error',()=>{image.remove();b.classList.remove('has-art')},{once:true});b.classList.add('has-art');image.src=art.url;b.append(image)}b.append(el('span',item?.name||'Пусто','slot-item'));if(item){const rarity=String(item.rarity||'').toLowerCase();const tier=/редкий|rare/.test(rarity)?'rare':/уникальный|unique/.test(rarity)?'unique':/магический|magic/.test(rarity)?'magic':'normal';b.classList.add('rarity-'+tier);if(item.base&&item.base!==item.name)b.append(el('span',item.base,'slot-base'));const w=weaponSummary(item);if(w?.total!=null)b.append(el('span',fmt(w.total)+' DPS оружия','slot-base'));attachGearTooltip(b,item,raw,tier)}else b.classList.add('empty');b.setAttribute('aria-pressed',String(id===slot));b.onclick=()=>{slot=id;renderGear()};box.append(b)}
 select('gearList',visible.map(id=>[id,labels[id]+' · '+(p.items[id]?(parseEquipment(p.items[id]).name||'Предмет'):'Пусто')]),slot);
 $('slotName').textContent=labels[slot];$('clipboard').value=p.items[slot]||'';$('itemSearch').value=$('itemSearch').dataset.family===slotFamily(slot)?$('itemSearch').value:'';$('itemSearch').dataset.family=slotFamily(slot);itemInfo();renderGearPriority();renderLibrary();renderRecoveredGear()
}
function attachGearTooltip(button,item,raw,tier){
 const tip=$('gearTooltip');
 const show=()=>{
  const lines=raw.replace(/\r/g,'').split('\n'), body=lines.findIndex(line=>/^[-–—−]{3,}$/.test(line.trim()));
  tip.className='gear-tip rarity-'+tier;
  tip.replaceChildren(el('strong',item.name||'Предмет'),el('span',item.base===item.name?'':item.base||''),el('pre',lines.slice(body<0?lines.length:body+1).join('\n').trim().slice(0,3500)));
  tip.hidden=false;button.setAttribute('aria-describedby',tip.id);
  const r=button.getBoundingClientRect(),t=tip.getBoundingClientRect(),w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;
  const left=r.right+t.width+10<=w?r.right+6:Math.max(8,Math.min(w-t.width-8,r.left-t.width-6));
  const top=Math.max(8,Math.min(h-t.height-8,r.top));
  tip.style.left=left+'px';tip.style.top=top+'px';
 };
 const hide=()=>{tip.hidden=true;button.removeAttribute('aria-describedby')};
 button.addEventListener('mouseenter',show);button.addEventListener('focus',show);
 button.addEventListener('mouseleave',hide);button.addEventListener('blur',hide);
 button.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
}
function renderGearPriority(){const box=$('gearPriority');box.hidden=!$('showPriority').checked;box.replaceChildren();if(box.hidden)return;const stage=currentGuide().stages.find(x=>x.id===p.stage),family=slotFamily(slot),key=family==='ring'?'rings':/Hand$/.test(family)?'weapon':family,values=catalog.gear[key];const card=el('div',undefined,'card');card.append(el('h3',labels[slot]+' · '+stage.label),el('p',values?values.join(' → '):'Нет подтверждённых приоритетов для этого слота.'),el('p','Примечание этапа: '+stage.gear,'muted'));box.append(card)}
$('gearSet').onchange=renderGear;$('gearList').onchange=()=>{slot=$('gearList').value;renderGear()};$('showPriority').onchange=renderGearPriority;
function itemInfo(){try{const raw=$('clipboard').value;if(!raw){$('itemInfo').textContent='';return}const a=parseEquipment(raw),w=weaponSummary(a);$('itemInfo').textContent=(a.name||'Предмет')+'\n'+(w?'Сырой DPS оружия: '+(w.total===null?'неизвестно':fmt(w.total))+'\n':'')+'Броня / уклонение / щит: '+Object.values(a.defence).map(v=>v??'—').join(' / ')+'\n'+a.warnings.join('\n')+'\n'+a.unparsed.join('\n')}catch(e){$('itemInfo').textContent=e.message}}
function gearNotice(message){$('gearNotice').textContent=message;$('gearNotice').hidden=!message;if(message)report(message)}
function renderRecoveredGear(){
 const box=$('recoveredItems');box.replaceChildren();$('recoveredGear').hidden=!p.recoveredItems?.length;
 for(const entry of p.recoveredItems||[]){
  const button=el('button','В редактор');button.type='button';
  button.onclick=()=>{$('clipboard').value=entry.text;itemInfo();$('clipboard').focus();};
  box.append(el('p',(parseEquipment(entry.text).name||'Предмет')+' · '+entry.reason),button);
 }
}
function selectedLibraryItem(){return data.itemLibrary.find(a=>a.id===libraryId&&a.family===slotFamily(slot))}
function renderLibrary(){
 const items=listLibraryItems(data.itemLibrary,slot,$('itemSearch').value);
 select('itemLibrary',items.map(a=>{const parsed=parseEquipment(a.text);const title=parsed.name||'Предмет';return [a.id,[title,parsed.base!==title?parsed.base:null,p.items[slot]===a.text?'надет':null].filter(Boolean).join(' · ')]}),libraryId);
 libraryId=$('itemLibrary').value;
 $('itemLibraryCount').textContent=items.length+' из '+listLibraryItems(data.itemLibrary,slot).length+' предметов в категории';
 renderLibraryComparison();
}
function renderLibraryComparison(){
 const item=selectedLibraryItem(),box=$('libraryComparison');box.replaceChildren();
 const current=!!item&&item.text===p.items[slot];
 const validity=item?checkEquippedItem(slot,item.text,p.items):null;
 $('equipLibraryItem').disabled=!item||current||!validity?.ok;
 $('copyLibraryItem').disabled=!item;
 $('deleteLibraryItem').disabled=!item;
 if(!item||current)return;
 if(!validity.ok){box.append(el('p',validity.reason,'warn'));return;}
 const existing=evaluation(p),alternative=evaluation(withLibraryItem(p,slot,item));
 box.append(el('strong','Замена в текущей версии'));
 if(existing.result&&alternative.result){
  const before=existing.result,after=alternative.result,diff=after.d.dps-before.d.dps;
  box.append(el('p','DPS модели: '+fmt(before.d.dps)+' → '+fmt(after.d.dps)+' ('+(diff>0?'+':'')+fmt(diff)+')'));
  const keys=['armour','evasion','energyShield'],names=['броня','уклонение','щит'];
  const defence=keys.flatMap((k,i)=>before.defence[k]!==after.defence[k]?[names[i]+' '+fmt(before.defence[k])+' → '+fmt(after.defence[k])]:[]);
  if(defence.length)box.append(el('p','Базовая защита предметов: '+defence.join(' · ')));
  box.append(el('p','Только учтённые свойства. Неподдержанные модификаторы не моделируются.','muted'));
 }else{
  const cause=alternative.error||existing.error;
  box.append(el('p','DPS сравнить нельзя: '+cause,'warn'));
 }
}
$('itemSearch').oninput=renderLibrary;
$('itemLibrary').onchange=()=>{libraryId=$('itemLibrary').value;renderLibraryComparison()};
$('equipLibraryItem').onclick=()=>{const item=selectedLibraryItem();if(!item)return;try{p.items=withLibraryItem(p,slot,item).items;renderGear();commit()}catch(e){gearNotice(e.message)}};
$('copyLibraryItem').onclick=()=>{const item=selectedLibraryItem();if(item){$('clipboard').value=item.text;itemInfo();$('clipboard').focus()}};
$('deleteLibraryItem').onclick=()=>{const item=selectedLibraryItem();if(!item||!confirm('Убрать предмет из библиотеки? Надетые копии останутся.'))return;data.itemLibrary=data.itemLibrary.filter(a=>a.id!==item.id);renderLibrary();commit()};
function saveItemFromEditor(equip){
 try{
  const text=$('clipboard').value;
  if(equip){const compatible=checkEquippedItem(slot,text,p.items);if(!compatible.ok)throw Error(compatible.reason);}
  const saved=rememberItem(data.itemLibrary,slot,text,newId());libraryId=saved.id;data.itemLibrary=saved.library;gearNotice('');
  $('itemSearch').value='';
  if(equip){p.items=withLibraryItem(p,slot,selectedLibraryItem()).items;renderGear()}else renderLibrary();
  commit();
 }catch(e){gearNotice(e.message)}
}
function rememberEquipped(items){
 for(const [id,text] of Object.entries(items))try{data.itemLibrary=rememberItem(data.itemLibrary,id,text,newId()).library}catch{/* Existing legacy snapshots are preserved even when the library is full or undecodable. */}
}
$('clipboard').oninput=()=>{gearNotice('');itemInfo()};
$('saveItem').onclick=()=>saveItemFromEditor(true);
$('saveLibraryItem').onclick=()=>saveItemFromEditor(false);
$('newItem').onclick=()=>{
 $('clipboard').value='Класс предмета: \nРедкость: Редкий\nНовый предмет\n--------\n';
 itemInfo();$('clipboard').focus();const position=$('clipboard').value.indexOf('\n');$('clipboard').setSelectionRange(position,position);
};
$('clearItem').onclick=()=>{delete p.items[slot];renderGear();commit()};
$('legacy').onclick=()=>{if(!confirm('Перенести экипировку из старого активного профиля?'))return;const old=readProfiles();const items=old.profiles.find(x=>x.id===old.active).items;try{const next=restoreSafeEquipment({...p.items,...items},p.recoveredItems);rememberEquipped(next.items);Object.assign(p,next);renderGear();commit()}catch(e){gearNotice(e.message)}};
function renderSkills(){select('skill',catalog.skills.map(s=>[s.id,skillNames[s.id]]),p.skill);
 renderSkillCards($('skillCards'),{
  skills:catalog.skills.map(x=>({id:x.id,name:skillNames[x.id],type:x.id==='worldcutter'?'Умение: двуручный меч':'Умение: меч'})),
  selectedId:p.skill,supportEnabled:p.support,icons:skillArt,onSelect:id=>{$('skill').value=id;$('skill').onchange()}
 });const s=catalog.skills.find(s=>s.id===p.skill);select('level',s.coefficients.map((_,i)=>[s.minLevel+i,'Уровень '+(s.minLevel+i)]),p.level);select('weaponSlot',slots.slice(0,6).map(k=>[k,labels[k]]),p.weaponSlot);for(const k of ['mode','wcStage','cycle','hits','crit','hit','increased','more','extraSpeed'])$(k).value=p[k]??'';for(const k of ['auto','support'])$(k).checked=p[k];$('modeField').hidden=$('mode').disabled=p.skill!=='charged-slash';$('wcStageField').hidden=$('wcStage').disabled=p.skill!=='worldcutter';$('cycle').disabled=p.auto;const a=el('a','Источник коэффициентов');a.href=s.source;a.target='_blank';a.rel='noopener';$('skillInfo').replaceChildren(el('span',s.notes+' '),a)}
$('skill').onchange=()=>{p.skill=$('skill').value;const s=catalog.skills.find(x=>x.id===p.skill);p.level=Math.max(s.minLevel,Math.min(p.level,s.minLevel+s.coefficients.length-1));p.auto=['charged-slash','cyclone'].includes(p.skill);p.mode='base';renderSkills();commit()};
for(const k of ['mode','weaponSlot'])$(k).onchange=()=>{p[k]=$(k).value;commit()};
for(const k of ['auto','support'])$(k).onchange=()=>{p[k]=$(k).checked;renderSkills();commit()};
for(const k of ['level','wcStage','cycle','hits','crit','hit','increased','more','extraSpeed'])$(k).onchange=()=>{const old=p[k];p[k]=k==='crit'&&$(k).value===''?null:$(k).value.trim()===''?NaN:Number($(k).value);try{validateWorkspace(data,slots,catalog.skills)}catch(e){p[k]=old;renderSkills();report(e.message);return}commit()};
function evaluation(q){try{return {result:evaluateBuild(q,safeGraph(q),catalog)}}catch(e){return {error:e.message}}}
function metrics(){const box=$('metrics');$('buildName').textContent=p.name+' · '+graph.className;const {result:r,error}=evaluation(p);box.replaceChildren();$('warnings').replaceChildren();$('details').textContent='';if(!r){box.append(el('p',error,'warn'));return}const metric=(name,value)=>{const d=el('div',undefined,'metric');d.append(el('small',name),el('div',value,'number'));box.append(d)};metric('DPS модели, без защиты цели',fmt(r.d.dps));metric('Средний удар карточки',fmt(r.roundedAverage));metric('Диапазон урона',r.tip.total.join('–'));metric('Урон за цикл',fmt(r.d.total));metric('Скорость (циклов/с)',fmt(1/r.cycle));metric('Очки дерева',p.nodes.length+' / '+p.budget);$('warnings').append(el('p','Только прямые попадания · крит '+fmt(r.crit)+'% · не игровой боевой DPS','warn'),el('p','Сумма базовой защиты предметов (не итог персонажа): '+Object.values(r.defence).join(' / ')),el('p','Резисты только распознанной брони: '+Object.entries(r.resistances).map(([k,v])=>k+' '+v+'%').join(' · ')),el('p','Неучтённых строк пассивок: '+r.passives.notApplied.length+'; экипировки: '+r.unknown.length));$('details').textContent='Диапазоны: '+JSON.stringify(r.tip.ranges)+'\nУчтено:\n'+r.passives.applied.map(x=>x.text).join('\n')+'\nНе учтено:\n'+r.passives.notApplied.map(x=>x.text).concat(r.unknown).join('\n')}
function compare(){const other=data.profiles.find(x=>x.id===$('other').value),box=$('comparison');box.replaceChildren();if(!other){box.append(el('p','Нужен второй профиль.'));return}const a=evaluation(p),b=evaluation(other);box.append(el('p',p.name+': '+(a.error||fmt(a.result.d.dps)+' DPS модели')),el('p',other.name+': '+(b.error||fmt(b.result.d.dps)+' DPS модели')));if(a.result&&b.result){const same=['skill','level','mode','support','hits','hit','wcStage','auto','crit','more','increased','extraSpeed','cycle'].every(k=>p[k]===other[k]);box.append(el('p',same?'Сценарии совпадают.':'Сценарии различаются; процент прироста не выводится.',same?'good':'warn'));if(same&&a.result.d.dps>0)box.append(el('strong','Разница B к A: '+fmt((b.result.d.dps/a.result.d.dps-1)*100)+'%'))}}
$('other').onchange=compare;
$('klass').onchange=()=>{if(p.nodes.length&&!confirm('Сменить класс и очистить его дерево?')){$('klass').value=p.classIndex;return}p.classIndex=Number($('klass').value);p.nodes=[];activate()};
function treeInfo(){$('points').textContent='Распределено '+p.nodes.length+' / '+p.budget;const n=graph.nodes.get(focus);$('nodeName').textContent=n?plain(n.name):'Пассивка';$('nodeStats').textContent=n?'ID '+n.id+'\n'+n.stats.map(plain).join('\n'):'';$('allocate').disabled=!n||n.id===graph.start;$('allocate').textContent=p.nodes.includes(focus)?'Убрать очко':'Распределить';const route=shortestRoute(graph,new Set(p.nodes),focus);$('route').disabled=!route?.length||route.length+p.nodes.length>p.budget;$('route').textContent=route?.length?'Добавить путь ('+route.length+')':'Добавить путь';draw()}
$('allocate').onclick=()=>{const r=toggleNode(graph,new Set(p.nodes),focus,p.budget);if(!r.ok){report(r.reason);return}p.nodes=[...r.selected];treeInfo();commit()};
$('route').onclick=()=>{const r=shortestRoute(graph,new Set(p.nodes),focus);if(r&&r.length+p.nodes.length<=p.budget){p.nodes.push(...r);treeInfo();commit()}};
$('resetTree').onclick=()=>{if(confirm('Сбросить дерево этого профиля?')){p.nodes=[];treeInfo();commit()}};
function renderTreeMatches(){
 $('matchCount').textContent=!query?'Введите запрос':!treeMatches.length?'Нет совпадений':(currentMatch<0?'':(currentMatch+1)+' / ')+treeMatches.length;
 for(const id of ['prevMatch','nextMatch'])$(id).disabled=!treeMatches.length;
 for(const entry of $('matches').children)entry.setAttribute('aria-current',String(entry.dataset.node===treeMatches[currentMatch]?.id));
}
function moveMatch(next){
 if(!treeMatches.length)return;
 currentMatch=(next+treeMatches.length)%treeMatches.length;
 const n=treeMatches[currentMatch];focus=n.id;
 center(n,Math.max(scale,.20));renderTreeMatches();treeInfo();
}
function search(){
 query=$('search').value.trim();treeMatches=findPassiveNodes(graph,query);matchIds=new Set(treeMatches.map(n=>n.id));
 currentMatch=-1;$('matches').replaceChildren();
 for(const [i,n] of treeMatches.slice(0,60).entries()){
  const b=el('button',plain(n.name)+' · '+n.id);b.dataset.node=n.id;b.onclick=()=>moveMatch(i);$('matches').append(b);
 }
 renderTreeMatches();draw();
}
$('search').oninput=search;
$('search').onkeydown=e=>{
 if(e.key==='Enter'){e.preventDefault();moveMatch(currentMatch<0?(e.shiftKey?treeMatches.length-1:0):currentMatch+(e.shiftKey?-1:1));}
 if(e.key==='Escape'){e.preventDefault();$('search').value='';search();}
};
$('prevMatch').onclick=()=>moveMatch(currentMatch<0?treeMatches.length-1:currentMatch-1);
$('nextMatch').onclick=()=>moveMatch(currentMatch+1);
document.addEventListener('keydown',e=>{if(tab==='tree'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('search').focus();$('search').select()}});
function resize(){const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;W=r.width;H=r.height;const d=Math.min(devicePixelRatio||1,2);canvas.width=W*d;canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0);draw()}
new ResizeObserver(resize).observe(canvas);
function center(n,s){if(!n)return;scale=s;ox=W/2-n.x*scale;oy=H/2-n.y*scale;draw()}
function rad(n){return Math.max(2,Math.min(13,(n.kind==='start'?95:n.kind==='keystone'?75:n.kind==='notable'?55:35)*scale))}
function draw(){
 if(!graph||!W||!H)return;
 const background=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)/8,W/2,H/2,Math.max(W,H)/1.4);
 background.addColorStop(0,'#1b2020');background.addColorStop(1,'#0e1114');ctx.fillStyle=background;ctx.fillRect(0,0,W,H);
 const active=new Set([graph.start,...p.nodes]),pos=n=>[n.x*scale+ox,n.y*scale+oy];
 for(const on of [false,true]){
  ctx.beginPath();
  for(const [id,n] of graph.nodes)for(const to of n.links){
   if(id>=to||(active.has(id)&&active.has(to))!==on)continue;
   const [x,y]=pos(n),[a,b]=pos(graph.nodes.get(to));
   if((x<-20&&a<-20)||(x>W+20&&a>W+20)||(y<-20&&b<-20)||(y>H+20&&b>H+20))continue;
   ctx.moveTo(x,y);ctx.lineTo(a,b);
  }
  ctx.strokeStyle=on?'#e7bb67':'#394446';ctx.lineWidth=on?2:1;ctx.stroke();
 }
 let drawnIcons=0;
 for(const [id,n] of graph.nodes){
  const [x,y]=pos(n);if(x<-20||y<-20||x>W+20||y>H+20)continue;
  const r=rad(n),isActive=active.has(id),isMatch=matchIds.has(id),focused=id===focus;
  ctx.globalAlpha=query&&!isMatch&&!focused&&!isActive ? .38 : 1;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=isActive?'#725737':n.kind==='keystone'?'#514238':n.kind==='notable'?'#39464a':'#263339';ctx.fill();
  if(r>=4&&drawTreeIcon(ctx,treeAtlas,n.icon,isActive,x,y,r*1.10))drawnIcons++;
  ctx.globalAlpha=1;
  if(isMatch||focused||isActive){
   ctx.beginPath();ctx.arc(x,y,r+(isMatch?2:1),0,Math.PI*2);
   ctx.strokeStyle=focused?'#fff0c2':isMatch?'#7ceab8':'#e5b66b';ctx.lineWidth=isMatch||focused?2:1;ctx.stroke();
  }
 }
 canvas.dataset.drawnIcons=String(drawnIcons);
}
function zoom(f,x=W/2,y=H/2){const n=Math.max(.012,Math.min(.8,scale*f));ox=x-(x-ox)*n/scale;oy=y-(y-oy)*n/scale;scale=n;draw()}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)};
canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,ox,oy,moved:false};canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){ox=drag.ox+dx;oy=drag.oy+dy;draw()}};
canvas.onpointercancel=()=>drag=null;canvas.onpointerup=e=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved)return;const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,dist=Infinity;for(const [id,n] of graph.nodes){const d=Math.hypot(n.x*scale+ox-x,n.y*scale+oy-y);if(d<=rad(n)+5&&d<dist){best=id;dist=d}}if(best){focus=best;treeInfo()}};
$('plus').onclick=()=>zoom(1.3);$('minus').onclick=()=>zoom(1/1.3);$('home').onclick=()=>center(graph.nodes.get(graph.start),.16);$('fit').onclick=()=>{const a=[...graph.nodes.values()],xs=a.map(n=>n.x),ys=a.map(n=>n.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);center({x:(minX+maxX)/2,y:(minY+maxY)/2},Math.min((W-40)/(maxX-minX),(H-40)/(maxY-minY)))};
activate();show('progress');
