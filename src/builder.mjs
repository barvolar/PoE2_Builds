import {bindBuildTransfer} from './ui/transfer.mjs';
import {milestones,milestoneIds,guideStageFor,copyVersion,sortVersions} from './store/build-versions.mjs';
import {createAscendancyView} from './tree/ascendancy-view.mjs';
import {ASC_LIMIT,ascendancies,validateAscendancy} from './tree/ascendancy.mjs';
import {checkEquippedItem} from './store/item-slot-rules.mjs';
import {loadTreeAtlas,drawTreeIcon,drawTreeFrame} from './tree/atlas.mjs';
import {graphEdges,edgeId,closestPassive} from './tree/canvas-geometry.mjs';
import {buildTreeProgression} from './tree/progression.mjs';
import {findPassiveNodes,plainPassive} from './tree/search.mjs';
import {skillArt} from './data/skill-art.mjs';
import {renderSkillCards} from './ui/skill-cards.mjs';
import {slots,readProfiles} from './store/profiles.mjs';
import {defaultBuild,validateWorkspace,loadWorkspace,saveWorkspace,restoreSafeEquipment} from './store/workspace.mjs';
import {readPinnedTree} from './data/read-pinned-tree.mjs';
import {buildGraph,restoreSelection,toggleNode} from './tree/graph.mjs';
import {shortestRoute,suggestTargets} from './tree/routes.mjs';
import {skillSetIds,getActiveSkill,validateSkillSetup,selectActiveSkill,setSkillEnabled,addCalculationSkill,addUnmodeledSkill,calculationProfile} from './store/skill-setup.mjs';
import {evaluateBuild,summarizeEquipment} from './engine/build.mjs';
import {parseEquipment,weaponSummary} from './import/equipment.mjs';
import {resolveItemArt} from './data/item-art.mjs';
import {listLibraryItems,rememberItem,slotFamily,withLibraryItem} from './store/item-library.mjs';
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;if(cls)a.className=cls;return a},fmt=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2}),report=s=>$('status').textContent=s;
const catalog=await fetch('./data/catalog.json').then(r=>r.json()),{raw,manifest}=await readPinnedTree();
let data;try{data=loadWorkspace(manifest,catalog)}catch(e){report(e.message);throw e}
let treeAtlas,atlasRequest,treeMatches=[],matchIds=new Set(),currentMatch=-1;
let treeEdges=[],progression,pathChoice=null,pathScope='',activePathEdges=new Set(),activePathNodes=new Set(),hoverId=null;
let p,graph,focus,slot='set1main',libraryId='',tab='progress',query='',scale=.15,ox=0,oy=0,W=0,H=0,drag=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d');
const labels={set1main:'Комплект 1 · осн.',set1off:'Комплект 1 · доп.',set2main:'Комплект 2 · осн.',set2off:'Комплект 2 · доп.',set3main:'Комплект 3 · осн.',set3off:'Комплект 3 · доп.',helmet:'Шлем',body:'Нагрудник',gloves:'Перчатки',boots:'Сапоги',belt:'Пояс',amulet:'Амулет',ring1:'Кольцо 1',ring2:'Кольцо 2',charm1:'Оберег 1',charm2:'Оберег 2',charm3:'Оберег 3',flaskLife:'Флакон здоровья',flaskMana:'Флакон маны'};
const skillNames={'charged-slash':'Заряженный разрез · Charged Slash',cyclone:'Cyclone',worldcutter:'Worldcutter',eviscerate:'Eviscerate'};
const plain=plainPassive;
const select=(id,arr,value)=>{const s=$(id);s.replaceChildren();for(const [v,t] of arr){const o=el('option',t);o.value=v;s.append(o)}s.value=arr.some(([v])=>String(v)===String(value))?String(value):String(arr[0]?.[0]??'');};
const persist=()=>{try{saveWorkspace(data,catalog);report('Сохранено локально · '+p.name);return true}catch(e){report('Не сохранено: '+e.message);return false}};
const commit=()=>{persist();metrics();renderRoutes();compare();renderVersionControls();if(tab==='gear')renderLibraryComparison();if(tab==='tree'){renderTreePath();draw();}};
const safeGraph=x=>buildGraph(raw,x.classIndex);
const ascView=createAscendancyView(raw,()=>p,()=>treeAtlas,()=>{persist();metrics();});
function validateAll(next){if(next.treeCommit!==manifest.commit)throw Error('Другая версия дерева');for(const q of next.profiles)if(!restoreSelection(safeGraph(q),q.nodes,q.budget)||!validateAscendancy(raw,q.classIndex,q.ascendancy??null,q.ascNodes??[]))throw Error('Разорванное дерево: '+q.name);return next}
function activate(){p=data.profiles.find(x=>x.id===data.active);graph=safeGraph(p);treeEdges=graphEdges(graph,raw.nodes);if(!restoreSelection(graph,p.nodes,p.budget))throw Error('Разорванное дерево профиля');focus=graph.start;ascView.refresh();renderVersionControls();select('klass',raw.classes.map((c,i)=>[i,c.name]),p.classIndex);select('build',catalog.builds.map(b=>[b.id,b.name]),p.build);$('budget').value=p.budget;$('notes').value=p.notes;setStages();renderGuide();renderGear();renderSkills();search();if(tab==='tree')renderTreePath();center(graph.nodes.get(graph.start),.16);treeInfo();metrics();compare();persist()}
function show(t){hideTreeTooltip();tab=t;for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==t;for(const b of document.querySelectorAll('#tabs button'))b.classList.toggle('active',b.dataset.tab===t);if(t==='ascPanel'){atlasRequest??=loadTreeAtlas().then(value=>{treeAtlas=value;ascView.draw();if(tab==='tree')renderTreePath();draw()}).catch(()=>{});ascView.refresh();}if(t==='tree'){atlasRequest??=loadTreeAtlas().then(value=>{treeAtlas=value;ascView.draw();if(tab==='tree')renderTreePath();draw()}).catch(()=>{});renderTreePath();resize();center(graph.nodes.get(focus)||graph.nodes.get(graph.start),Math.max(scale,.12));treeInfo()}}
for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>show(b.dataset.tab);
function newId(){return 'p_'+crypto.randomUUID().replaceAll('-','')}
const versions=()=>sortVersions(data.profiles.filter(q=>q.groupId===p.groupId));
const milestoneName=id=>milestones.find(row=>row[0]===id)?.[1]??'Свой вариант';
const labelVersion=q=>q.name===milestoneName(q.milestone)?q.name:q.name+' · '+milestoneName(q.milestone);
function renderVersionControls(){
 const inBuild=versions(), activeGroup=data.buildGroups.find(g=>g.id===p.groupId);
 select('profile',data.buildGroups.map(g=>[g.id,g.name]),activeGroup.id);
 select('version',inBuild.map(q=>[q.id,labelVersion(q)]),p.id);
 select('other',data.profiles.filter(q=>q.id!==p.id).map(q=>[q.id,(data.buildGroups.find(g=>g.id===q.groupId)?.name??'Билд')+' / '+labelVersion(q)]),$('other').value);
 select('milestone',[['','Свой вариант'],...milestones],p.milestone??'');
 $('characterLevel').value=p.characterLevel??'';
 $('delete').disabled=inBuild.length<=1;
 $('deleteGroup').disabled=data.buildGroups.length<=1;
 const buttons=milestones.map(([id,text])=>{
  const matching=inBuild.filter(q=>q.milestone===id);
  const target=matching.find(q=>q.id===p.id)??matching[0];
  const b=el('button');b.type='button';b.dataset.milestone=id;
  b.setAttribute('aria-current',String(p.milestone===id));
  b.append(el('span',text),el('small',target?(matching.length>1?matching.length+' варианта':'Открыть версию'):'Создать копию'));
  b.onclick=()=>target?selectVersion(target.id):append(copyVersion(p,newId(),text,id,catalog));
  return b;
 });
 $('milestones').replaceChildren(...buttons);
 $('pobSourceReview').hidden=!p.importedSource;
 $('pobSourceWarnings').replaceChildren(...(p.importedSource?.warnings??[]).map(w=>el('li',w)));
}
const selectVersion=id=>{if(data.profiles.some(q=>q.id===id)){data.active=id;activate()}};
const groupSelections=new Map();
$('profile').onchange=()=>{
 groupSelections.set(p.groupId,p.id);
 const id=$('profile').value;
 const q=data.profiles.find(q=>q.groupId===id&&q.id===groupSelections.get(id))??sortVersions(data.profiles.filter(q=>q.groupId===id))[0];
 if(q)selectVersion(q.id);
};
$('version').onchange=()=>selectVersion($('version').value);
function append(q,group=null){
 if(data.profiles.length>=30){report('Лимит: 30 сохранённых версий');return}
 q.groupId=group?.id??q.groupId??p.groupId;q.milestone??=null;q.characterLevel??=null;
 Object.assign(q,restoreSafeEquipment(q.items,q.recoveredItems));q.skillSetup=validateSkillSetup(q.skillSetup,q,catalog.skills);q.ascendancy??=null;q.ascNodes??=[];
 if(group)data.buildGroups.push(group);
 rememberEquipped(q.items);data.profiles.push(q);selectVersion(q.id);
}
function getName(question,suggestion){
 const name=prompt(question,suggestion)?.trim();
 if(name?.length>80){report('Имя может содержать не более 80 символов');return null}
 return name||null;
}
$('new').onclick=()=>{
 const name=getName('Имя нового билда','Новый билд');
 if(name)append({...defaultBuild(newId(),'Акт 1'),milestone:'act1'},{id:newId(),name});
};
$('renameGroup').onclick=()=>{
 const group=data.buildGroups.find(g=>g.id===p.groupId),name=getName('Имя билда',group.name);
 if(name){group.name=name;renderVersionControls();metrics();persist();}
};
$('clone').onclick=()=>append(copyVersion(p,newId(),(p.name+' · копия').slice(0,80),p.milestone,catalog));
$('blankVersion').onclick=()=>{
 const name=getName('Имя пустой версии','Свой вариант');
 if(name)append({...defaultBuild(newId(),name),groupId:p.groupId,classIndex:p.classIndex,build:p.build,stage:p.stage});
};
$('rename').onclick=()=>{const name=getName('Имя версии',p.name);if(name){p.name=name;renderVersionControls();metrics();persist();}};
$('delete').onclick=()=>{
 const other=versions().find(q=>q.id!==p.id);
 if(other&&confirm('Удалить версию «'+p.name+'»?')){data.profiles=data.profiles.filter(q=>q.id!==p.id);selectVersion(other.id);}
};
$('deleteGroup').onclick=()=>{
 const group=data.buildGroups.find(g=>g.id===p.groupId),other=data.profiles.find(q=>q.groupId!==group.id);
 if(other&&confirm('Удалить билд «'+group.name+'» и все его версии?')){
  data.profiles=data.profiles.filter(q=>q.groupId!==group.id);data.buildGroups=data.buildGroups.filter(g=>g.id!==group.id);selectVersion(other.id);
 }
};
$('milestone').onchange=()=>{
 const stage=$('milestone').value;
 p.milestone=milestoneIds.has(stage)?stage:null;p.stage=guideStageFor(p,p.milestone,catalog);
 setStages();renderGuide();renderGearPriority();commit();
};
$('characterLevel').onchange=()=>{
 const input=$('characterLevel'),n=input.value===''?null:Number(input.value);
 if(input.validity.badInput||n!==null&&(!Number.isInteger(n)||n<1||n>100)){input.value=p.characterLevel??'';report('Уровень персонажа должен быть от 1 до 100');return;}
 p.characterLevel=n;commit();
};
$('demo').onclick=async()=>{
 try{
  const verified=await fetch('./data/presets/verified-starter.json');
  if(!verified.ok)throw Error('Проверенный старт недоступен');
  const template=await verified.json(),guide=currentGuide(),q={...template,id:newId(),name:'Акт 1 · проверено',build:guide.id,milestone:'act1'};
  validateAll({schema:1,treeCommit:manifest.commit,active:q.id,profiles:[q]});
  append(q,{id:newId(),name:guide.name+' · старт'});
 }catch(e){report(e.message)}
};
const transfer=bindBuildTransfer({
 getData:()=>data,validateData:value=>validateAll(validateWorkspace(value,slots,catalog.skills)),
 applyData:next=>{saveWorkspace(next,catalog);data=next;groupSelections.clear();activate();},
 makeId:newId,
 parseExternal:async text=>{
  const {parsePob2Transfer}=await import('./import/poe2-pob-adapter.mjs');
  return parsePob2Transfer(text,{raw,manifest,catalog,makeId:newId});
 }
});
$('export').onclick=transfer.openExport;
$('import').onclick=transfer.openImport;
$('downloadPobSource').onclick=()=>{
 if(!p.importedSource)return;
 const url=URL.createObjectURL(new Blob([p.importedSource.xml],{type:'text/plain;charset=utf-8'}));
 const link=el('a');link.href=url;link.download='pob2-original.xml.txt';document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
};

function currentGuide(){return catalog.builds.find(x=>x.id===p.build)}
function setStages(){const b=currentGuide();if(!b.stages.some(s=>s.id===p.stage))p.stage=b.stages[0].id;const options=b.stages.map(s=>[s.id,s.label]);select('stage',options,p.stage);select('treeStage',options,p.stage)}
function renderGuide(){const b=currentGuide(),s=b.stages.find(x=>x.id===p.stage),box=$('guide');box.replaceChildren(el('p',b.warning,'warn'),el('h3',s.level),el('p',s.evidence==='verified-starter'?'Есть сохранённый старт из русского клиента.':'Ориентир, не проверенный игровой пресет.','muted'),el('p',s.play),el('p',s.gear));for(const name of s.skills){const k=p.build+':'+p.stage+':'+name,l=el('label',undefined,'check'),c=el('input');c.type='checkbox';c.checked=p.checked.includes(k);c.onchange=()=>{p.checked=p.checked.filter(x=>x!==k);if(c.checked)p.checked.push(k);persist()};l.append(c,el('span',skillNames[Object.keys(skillNames).find(id=>catalog.skills.find(s=>s.id===id)?.name===name)]||name));box.append(l)}for(const s2 of s.supports||[])box.append(el('p',s2.skill+': '+s2.names.join(', ')));const a=el('a','Исходный гайд');a.href=catalog.sources[s.source];a.target='_blank';a.rel='noopener';box.append(a);$('priority').replaceChildren();for(const [k,v] of Object.entries(catalog.gear)){const c=el('div',undefined,'card');c.append(el('strong',labels[k]||({weapon:'Оружие',rings:'Кольца'})[k]||k),el('p',v.join(' · ')));$('priority').append(c)}renderRoutes()}
$('build').onchange=()=>{p.build=$('build').value;setStages();renderGuide();renderGearPriority();commit()};function changeStage(e){p.stage=e.target.value;setStages();renderGuide();renderGearPriority();commit()}$('stage').onchange=changeStage;$('treeStage').onchange=changeStage;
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
const setNames={set1:'I',set2:'II',set3:'III'};
const skillTitle=g=>g.model?skillNames[g.model]:g.name;
const skillOptions=()=>p.skillSetup.sets[p.skillSetup.set].groups.filter(g=>g.enabled).map(g=>[g.id,skillTitle(g)]);
function skillNotice(text){$('skillNotice').textContent=text;$('skillNotice').hidden=!text}
function setSelectedSkill(id){selectActiveSkill(p.skillSetup,id);renderSkills();commit();}
function changeCalculationSet(set){
 if(!skillSetIds.includes(set))return;
 p.skillSetup.set=set;skillNotice('');renderSkills();commit();
}
$('statsSet').onchange=e=>changeCalculationSet(e.target.value);
$('statsSkill').onchange=e=>setSelectedSkill(e.target.value);
$('skill').onchange=e=>setSelectedSkill(e.target.value);
$('addSkill').onclick=()=>{
 const model=catalog.skills.find(s=>s.id===$('addSkillModel').value);if(!model)return;
 try{addCalculationSkill(p.skillSetup,model);skillNotice('');renderSkills();commit();}catch(e){skillNotice(e.message);}
};
$('addCustomSkill').onclick=()=>{
 try{
  addUnmodeledSkill(p.skillSetup,'custom_'+newId(),$('customSkillName').value,catalog.skills);
  $('customSkillName').value='';skillNotice('');renderSkills();commit();
 }catch(e){skillNotice(e.message);}
};
$('customSkillName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('addCustomSkill').click()}};
function renderSkills(){
 const set=p.skillSetup.set, {groups,selected}=p.skillSetup.sets[set], available=groups.filter(g=>g.enabled);
 const group=getActiveSkill(p.skillSetup);
 $('skillSetLabel').textContent='Комплект '+setNames[set]+'. Слева можно переключить комплект или выбрать одно из добавленных умений.';
 $('skillSetEmpty').hidden=available.length>0;
 select('skill',skillOptions(),selected);
 renderSkillCards($('skillCards'),{
  skills:available.map(g=>({id:g.id,name:skillTitle(g),type:g.model?(g.model==='worldcutter'?'Умение: двуручный меч':'Умение: меч'):'Без модели DPS'})),
  selectedId:selected,supportEnabled:group?.settings?.support,icons:skillArt,onSelect:setSelectedSkill
 });
 const models=catalog.skills.filter(m=>!available.some(g=>g.id===m.id));
 select('addSkillModel',models.length?models.map(m=>[m.id,skillNames[m.id]]):[['','Все известные умения уже добавлены']],$('addSkillModel').value);
 $('addSkill').disabled=$('addSkillModel').disabled=models.length===0;
 const manager=$('manageSkillGroups'),previous=document.activeElement?.dataset.skillToggle;
 $('skillGroupSettings').hidden=groups.length===0;manager.replaceChildren(...groups.map(g=>{
  const label=el('label'),check=el('input');check.type='checkbox';check.checked=g.enabled;check.dataset.skillToggle=g.id;
  check.onchange=()=>{setSkillEnabled(p.skillSetup,g.id,check.checked);renderSkills();commit();};
  label.append(check,el('span',skillTitle(g)));return label;
 }));
 if(previous)Array.from(manager.querySelectorAll('input')).find(e=>e.dataset.skillToggle===previous)?.focus({preventScroll:true});
 $('modeledSkillSettings').hidden=!group?.model;
 if(!group?.model)return;
 const s=catalog.skills.find(s=>s.id===group.model), cfg=group.settings;
 select('level',s.coefficients.map((_,i)=>[s.minLevel+i,'Уровень '+(s.minLevel+i)]),cfg.level);
 select('weaponSlot',slots.slice(0,6).filter(k=>k.startsWith(set)).map(k=>[k,labels[k]]),cfg.weaponSlot);
 for(const k of ['mode','wcStage','cycle','hits','crit','hit','increased','more','extraSpeed'])$(k).value=cfg[k]??'';
 for(const k of ['auto','support'])$(k).checked=cfg[k];
 $('modeField').hidden=$('mode').disabled=group.model!=='charged-slash';
 $('wcStageField').hidden=$('wcStage').disabled=group.model!=='worldcutter';$('cycle').disabled=cfg.auto;
 const a=el('a','Источник коэффициентов');a.href=s.source;a.target='_blank';a.rel='noopener';$('skillInfo').replaceChildren(el('span',s.notes+' '),a);
}
function changeSkillSetting(k,v){
 const settings=getActiveSkill(p.skillSetup)?.settings;if(!settings)return;
 const old=settings[k];settings[k]=v;
 try{validateSkillSetup(p.skillSetup,p,catalog.skills);}
 catch(e){settings[k]=old;renderSkills();skillNotice(e.message);return;}
 // Keep the original convenience fields usable in older exports/engine entry points.
 Object.assign(p,settings,{skill:getActiveSkill(p.skillSetup).model});
 skillNotice('');renderSkills();commit();
}
for(const k of ['mode','weaponSlot'])$(k).onchange=()=>changeSkillSetting(k,$(k).value);
for(const k of ['auto','support'])$(k).onchange=()=>changeSkillSetting(k,$(k).checked);
for(const k of ['level','wcStage','cycle','hits','crit','hit','increased','more','extraSpeed'])$(k).onchange=()=>changeSkillSetting(k,k==='crit'&&$(k).value===''?null:$(k).value.trim()===''?NaN:Number($(k).value));
function evaluation(q){try{const input=calculationProfile(q);return {result:evaluateBuild(input,safeGraph(q),catalog),input}}catch(e){return {error:e.message}}}
function statGroup(title,rows){
 const section=el('section',undefined,'stats-group'),list=el('dl');
 for(const [name,value] of rows){const row=el('div',undefined,'stats-line');row.append(el('dt',name),el('dd',value));list.append(row);}
 section.append(el('h3',title),list);return section;
}
function metrics(){
 const asc=p.ascendancy?ascendancies(raw,p.classIndex).find(x=>x.id===p.ascendancy):null;
 $('buildName').textContent=[data.buildGroups.find(g=>g.id===p.groupId)?.name,p.name,graph.className,asc?.name].filter(Boolean).join(' · ');
 $('statsSet').value=p.skillSetup.set;
 const options=skillOptions();select('statsSkill',options.length?options:[['','Нет активных умений']],getActiveSkill(p.skillSetup)?.id);
 $('statsSkill').disabled=options.length===0;
 const box=$('metrics'), warnings=$('warnings'), details=$('details'), {result:r,error}=evaluation(p);
 box.replaceChildren();warnings.replaceChildren();details.textContent='';
 if(r){
  const hero=el('div',undefined,'stats-hero');hero.append(el('small','DPS модели, без защиты цели'),el('strong',fmt(r.d.dps)));box.append(hero);
  box.append(statGroup('Урон умения',[
   ['Средний удар карточки',fmt(r.roundedAverage)],['Диапазон урона',r.tip.total.join('–')],['Урон за цикл',fmt(r.d.total)],
   ['Скорость (циклов/с)',fmt(1/r.cycle)],['Шанс крит. удара',fmt(r.crit)+'%']
  ]));
  warnings.append(el('p','Только прямые попадания. Это не боевой DPS с защитой цели.'));
  details.textContent='Диапазоны: '+JSON.stringify(r.tip.ranges)+'\nУчтено:\n'+r.passives.applied.map(x=>x.text).join('\n')+'\nНе учтено:\n'+r.passives.notApplied.map(x=>x.text).concat(r.unknown).join('\n');
 }else{
  const note=el('p',error,'stats-unavailable');note.setAttribute('role','status');box.append(note);
 }
 const {defence,resistances,unknown}=r??summarizeEquipment(p);
 $('defenceStats').replaceChildren(
  statGroup('Персонаж',[['Уровень',p.characterLevel??'Не указан'],['Очки дерева',p.nodes.length+' / '+p.budget],['Очки восхождения',(p.ascNodes?.length??0)+' / '+ASC_LIMIT]]),
  statGroup('Защита предметов',[['Броня',fmt(defence.armour)],['Уклонение',fmt(defence.evasion)],['Энергетический щит',fmt(defence.energyShield)]]),
  statGroup('Сопротивления от распознанной брони',[
   ['Огонь',fmt(resistances.fire)+'%'],['Холод',fmt(resistances.cold)+'%'],['Молния',fmt(resistances.lightning)+'%'],['Хаос',fmt(resistances.chaos)+'%']
  ])
 );
 if(asc)warnings.append(el('p','Эффекты восхождения пока не входят в расчёт.'));
 warnings.append(el('p','Защита и сопротивления показаны по учтённым предметам, не по всем источникам персонажа.'),
  el('p',(r?'Неучтённых строк пассивок: '+r.passives.notApplied.length+'; экипировки: ':'Неучтённых строк экипировки: ')+unknown.length));
}
function compare(){const other=data.profiles.find(x=>x.id===$('other').value),box=$('comparison');box.replaceChildren();if(!other){box.append(el('p','Нужна вторая версия для сравнения.'));return}const a=evaluation(p),b=evaluation(other);box.append(el('p',p.name+': '+(a.error||fmt(a.result.d.dps)+' DPS модели')),el('p',other.name+': '+(b.error||fmt(b.result.d.dps)+' DPS модели')));if(a.result&&b.result){const same=['skill','level','mode','support','hits','hit','wcStage','auto','crit','more','increased','extraSpeed','cycle'].every(k=>a.input[k]===b.input[k]);box.append(el('p',same?'Сценарии совпадают.':'Сценарии различаются; процент прироста не выводится.',same?'good':'warn'));if(same&&a.result.d.dps>0)box.append(el('strong','Разница B к A: '+fmt((b.result.d.dps/a.result.d.dps-1)*100)+'%'))}}
$('other').onchange=compare;
$('klass').onchange=()=>{if((p.nodes.length||p.ascNodes?.length)&&!confirm('Сменить класс и очистить его дерево и восхождение?')){$('klass').value=p.classIndex;return}p.classIndex=Number($('klass').value);p.nodes=[];p.ascendancy=null;p.ascNodes=[];activate()};
const passiveKinds={start:'Старт класса',keystone:'Ключевая пассивка',notable:'Значимая пассивка',socket:'Гнездо самоцвета',attribute:'Характеристика',normal:'Пассивное умение'};
const project=n=>[n.x*scale+ox,n.y*scale+oy];
function hideTreeTooltip(){hoverId=null;$('treeTooltip').hidden=true;}
function showTreeTooltip(n,x,y){
 if(!n){hideTreeTooltip();return;}
 const box=$('treeTooltip');
 if(hoverId!==n.id){
  const stats=n.stats.map(plain).join('\n');
  box.replaceChildren(el('strong',plain(n.name)),el('small',passiveKinds[n.kind]||'Пассивка','tooltip-type'),el('p',stats||'В официальных данных у этого узла нет отдельного описания.'));
  box.dataset.node=n.id;hoverId=n.id;
 }
 box.hidden=false;
 const left=x+box.offsetWidth+15>W?x-box.offsetWidth-12:x+12;
 const top=y+box.offsetHeight+15>H?y-box.offsetHeight-12:y+12;
 box.style.left=Math.max(2,Math.min(W-box.offsetWidth-2,left))+'px';
 box.style.top=Math.max(2,Math.min(H-box.offsetHeight-2,top))+'px';
}
function renderTreePath(){
 progression=buildTreeProgression(graph,p,catalog);
 const scope=p.id+'|'+p.build+'|'+p.stage+'|'+graph.classIndex;
 if(scope!==pathScope){pathScope=scope;pathChoice=null;}
 if(!progression.steps.some(x=>x.id===pathChoice))pathChoice=(progression.steps.find(x=>!x.allocated)||progression.steps.at(-1))?.id??null;
 $('pathStage').textContent=progression.stageLabel;
 const box=$('treePath'),oldFocus=box.contains(document.activeElement)?document.activeElement.dataset.node:null;
 box.replaceChildren();
 for(const [i,step] of progression.steps.entries()){
  const n=graph.nodes.get(step.id),button=el('button',undefined,'path-step');
  button.type='button';button.dataset.node=step.id;
  const thumb=el('canvas',undefined,'step-art');thumb.width=thumb.height=56;thumb.setAttribute('aria-hidden','true');
  const g=thumb.getContext('2d');g.scale(2,2);
  drawPassive(g,n,step.allocated,14,14,10);
  const details=el('span'),cost=step.allocated?'Выбрано · '+step.totalPoints+' всего':step.includedEarlier?'По предыдущему пути · '+step.totalPoints+' всего':'+'+step.cost+' · '+step.totalPoints+' всего'+(step.fits?'':' · позже');
  details.append(el('span',plain(n.name||step.name),'step-name'),el('span',cost,'step-cost'));
  button.append(el('span',String(i+1),'step-number'),thumb,details);
  button.onclick=()=>{
   pathChoice=step.id;updatePathHighlight();hideTreeTooltip();
   focus=n.id;
   const segment=[step.anchor,...step.route].map(id=>graph.nodes.get(id)).filter(Boolean);
   if(segment.length>1){
    const xs=segment.map(v=>v.x),ys=segment.map(v=>v.y),dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
    const fit=Math.min(.29,(W-70)/Math.max(dx,1),(H-70)/Math.max(dy,1));
    center({x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2},Math.max(.034,fit));
   }else center(n,Math.max(scale,.16));
   treeInfo();
  };
  const row=el('li');row.append(button);box.append(row);
 }
 const n=progression.unresolved.length;
 $('pathNote').textContent=progression.reason+(n?' Не включено непроверенных целей: '+n+'.':'');
 updatePathHighlight();
 if(oldFocus)box.querySelector('[data-node="'+oldFocus+'"]')?.focus({preventScroll:true});
}
function updatePathHighlight(){
 activePathEdges=new Set();activePathNodes=new Set();
 for(const button of $('treePath').querySelectorAll('button')){
  const current=button.dataset.node===pathChoice;button.classList.toggle('active',current);button.setAttribute('aria-current',String(current));
 }
 if(!$('showTreePath').checked||!pathChoice)return;
 for(const step of progression?.steps||[]){
  let prev=step.anchor;
  for(const node of step.route){
   if(prev){activePathEdges.add(edgeId(prev,node));activePathNodes.add(prev);}
   activePathNodes.add(node);prev=node;
  }
  if(step.id===pathChoice){activePathNodes.add(step.id);break;}
 }
}
$('showTreePath').onchange=()=>{updatePathHighlight();draw();};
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
function center(n,s){if(!n)return;hideTreeTooltip();scale=s;ox=W/2-n.x*scale;oy=H/2-n.y*scale;draw()}
function rad(n){return Math.max(2,Math.min(13,(n.kind==='start'?95:n.kind==='keystone'?75:n.kind==='notable'?55:35)*scale))}
function drawPassive(context,n,allocated,x,y,r){
 context.beginPath();context.arc(x,y,r,0,Math.PI*2);context.fillStyle=allocated?'#725737':n.kind==='keystone'?'#514238':n.kind==='notable'?'#39464a':'#25313b';context.fill();
 const hasArt=r>=3.8&&drawTreeIcon(context,treeAtlas,n.icon,allocated,x,y,r*.92,n.kind);
 const framed=r>=3.8&&drawTreeFrame(context,treeAtlas,n.kind,allocated,x,y,r*1.35);
 if(!framed){context.lineWidth=Math.max(.6,r*.11);context.strokeStyle=allocated?'#c29754':n.kind==='notable'?'#837257':'#585b53';context.stroke();}
 if(!hasArt&&r>=3.8){
  context.beginPath();context.arc(x,y,Math.max(1,r*.25),0,Math.PI*2);
  context.fillStyle=allocated?'#e1ba76':'#9b8c72';context.fill();
 }
 return hasArt;
}
function draw(){
 if(!graph||!W||!H)return;
 const background=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)/8,W/2,H/2,Math.max(W,H)/1.4);
 background.addColorStop(0,'#1a1b19');background.addColorStop(1,'#0b0c0d');ctx.fillStyle=background;ctx.fillRect(0,0,W,H);
 const active=new Set([graph.start,...p.nodes]);
 for(const tier of ['base','path','selected']){
  ctx.beginPath();
  for(const edge of treeEdges){
   const {a,b,arc,key}=edge,on=active.has(a.id)&&active.has(b.id);
   if((on?'selected':activePathEdges.has(key)?'path':'base')!==tier)continue;
   const [x,y]=project(a),[nx,ny]=project(b);
   if(arc){
    const cx=arc.cx*scale+ox,cy=arc.cy*scale+oy,r=arc.r*scale;
    if(cx+r<-24||cy+r<-24||cx-r>W+24||cy-r>H+24)continue;
    ctx.moveTo(cx+Math.cos(arc.start)*r,cy+Math.sin(arc.start)*r);
    ctx.arc(cx,cy,r,arc.start,arc.end,arc.ccw);
   }else{
    if((x<-20&&nx<-20)||(x>W+20&&nx>W+20)||(y<-20&&ny<-20)||(y>H+20&&ny>H+20))continue;
    ctx.moveTo(x,y);ctx.lineTo(nx,ny);
   }
  }
  ctx.strokeStyle=tier==='selected'?'#d7ad62':tier==='path'?'#78b9d1':'#413b30';
  ctx.lineWidth=tier==='base'?1:tier==='path'?2:2.2;ctx.stroke();
 }
 let drawnIcons=0;
 for(const [id,n] of graph.nodes){
  const [x,y]=project(n);if(x<-24||y<-24||x>W+24||y>H+24)continue;
  const r=rad(n),isActive=active.has(id),isMatch=matchIds.has(id),focused=id===focus,onRoute=activePathNodes.has(id);
  ctx.globalAlpha=query&&!isMatch&&!focused&&!isActive&&!onRoute ? .38 : 1;
  if(drawPassive(ctx,n,isActive,x,y,r))drawnIcons++;
  ctx.globalAlpha=1;
  if(isMatch||focused||onRoute&&!isActive){
   ctx.beginPath();ctx.arc(x,y,r+2,0,Math.PI*2);
   ctx.strokeStyle=focused?'#fff0c2':isMatch?'#7ceab8':'#78b9d1';ctx.lineWidth=isMatch||focused?1.8:1.05;ctx.stroke();
  }
 }
 canvas.dataset.drawnIcons=String(drawnIcons);
 canvas.dataset.pathEdges=String(activePathEdges.size);
}
function zoom(f,x=W/2,y=H/2){hideTreeTooltip();const n=Math.max(.012,Math.min(.8,scale*f));ox=x-(x-ox)*n/scale;oy=y-(y-oy)*n/scale;scale=n;draw()}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX,e.offsetY)};
canvas.onpointerdown=e=>{hideTreeTooltip();drag={x:e.clientX,y:e.clientY,ox,oy,moved:false};canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{
 if(!drag){const bounds=canvas.getBoundingClientRect(),x=e.clientX-bounds.left,y=e.clientY-bounds.top;showTreeTooltip(closestPassive(graph,x,y,project,rad),x,y);return;}
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;
 if(drag.moved){hideTreeTooltip();ox=drag.ox+dx;oy=drag.oy+dy;draw();}
};
canvas.onpointerleave=hideTreeTooltip;
canvas.onpointercancel=()=>{drag=null;hideTreeTooltip()};
canvas.onpointerup=e=>{
 if(!drag)return;
 const moved=drag.moved;drag=null;if(moved)return;
 const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 const n=closestPassive(graph,x,y,project,rad);
 if(n){focus=n.id;treeInfo();showTreeTooltip(n,x,y);}
};
$('plus').onclick=()=>zoom(1.3);$('minus').onclick=()=>zoom(1/1.3);$('home').onclick=()=>center(graph.nodes.get(graph.start),.16);$('fit').onclick=()=>{const a=[...graph.nodes.values()],xs=a.map(n=>n.x),ys=a.map(n=>n.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);center({x:(minX+maxX)/2,y:(minY+maxY)/2},Math.min((W-40)/(maxX-minX),(H-40)/(maxY-minY)))};
activate();show('progress');
