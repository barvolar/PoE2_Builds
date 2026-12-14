import {loadLocalPobBases} from '../data/pob-base-lookup.mjs';
import {defaultBuild,restoreSafeEquipment} from '../store/workspace.mjs';
import {addCalculationSkill,addUnmodeledSkill,setSkillEnabled,selectActiveSkill} from '../store/skill-setup.mjs';
import {slots} from '../store/profiles.mjs';
import {checkItemSlot} from '../store/item-slot-rules.mjs';
import {itemArtCatalog} from '../data/item-art.mjs';
import {parseEquipment} from './equipment.mjs';
import {buildGraph,restoreSelection} from '../tree/graph.mjs';
import {ASC_LIMIT,ascendancies,ascendancyGraph,validateAscendancy} from '../tree/ascendancy.mjs';
const directSlots={'Helmet':'helmet','Body Armour':'body','Gloves':'gloves','Boots':'boots','Amulet':'amulet','Belt':'belt','Ring 1':'ring1','Ring 2':'ring2','Charm 1':'charm1','Charm 2':'charm2','Charm 3':'charm3','Flask 1':'flaskLife','Flask 2':'flaskMana'};
const so=(all,id)=>all.find(x=>x.id===id)??all[0];
function toSlot(label){
 if(Object.hasOwn(directSlots,label))return directSlots[label];
 const match=/^Weapon ([12])( Swap| Set 3)?$/.exec(label);
 return match?'set'+(match[2]===' Set 3'?3:match[2]?2:1)+(match[1]==='1'?'main':'off'):null;
}
function classifyItem(item,lookup){
 const value=item.replace(/\r\n?/g,'\n').trim();
 const parsed=parseEquipment(value);
 if(parsed.itemClass)return value;
 const idRows=value.split('\n').map(l=>/^Base Type Id:\s*(.+)$/i.exec(l.trim())).filter(Boolean);
 const baseName=/^(?:normal|обычн)/i.test(parsed.rarity??'')?parsed.name:parsed.base;
 if(idRows.length>1)return value;
 const label=lookup?.({baseName,baseId:idRows[0]?.[1]});
 if(label)return 'Item Class: '+label+'\n'+value;
 // An explicit ID that failed corroboration must not be overridden by a name guess.
 if(idRows.length||label===null)return value;
 const candidates=itemArtCatalog.filter(row=>row.names.some(name=>name===(parsed.base??parsed.name)));
 const classes=[...new Set(candidates.map(x=>x.classes[1]))].filter(Boolean);
 return classes.length===1?'Item Class: '+classes[0]+'\n'+value:value;
}
function importTree(spec,q,raw,character,warnings){
 if(!spec)return;
 if(spec.treeVersion!=='1_0'||spec.compatible===false||spec.allocationReadable===false
  ||spec.classInternalId!=null&&String(spec.classInternalId)!==String(q.classIndex)){
  warnings.push('Дерево другой версии или класса оставлено в оригинале PoB2.');
  return;
 }
 const g=buildGraph(raw,q.classIndex);
 const asc=ascendancies(raw,q.classIndex).find(a=>a.id===spec.ascendancyInternalId||a.name===character.ascendancyName);
 const aGraph=asc&&ascendancyGraph(raw,q.classIndex,asc.id);
 const weaponOnly=new Set((spec.weaponSets??[]).flat().map(String));
 const ids=(spec.nodes??[]).map(String).filter(id=>id!==g.start&&id!==aGraph?.start&&!weaponOnly.has(id));
 const ascIds=ids.filter(id=>aGraph?.nodes.has(id));
 const mainIds=ids.filter(id=>!aGraph?.nodes.has(id));
 if(asc||!ascIds.length){
  if(asc&&ascIds.length<=ASC_LIMIT&&validateAscendancy(raw,q.classIndex,asc.id,ascIds)){q.ascendancy=asc.id;q.ascNodes=ascIds;}
  else if(ascIds.length)warnings.push('Часть узлов восхождения не поддерживается.');
 }
 if(mainIds.length<=300&&restoreSelection(g,mainIds,300)){
  q.nodes=mainIds;q.budget=Math.max(5,mainIds.length);
 }else warnings.push('Пассивки не совпали с узлами закреплённого дерева. Оставлены в исходнике, без подстановок.');
 if(weaponOnly.size||spec.sockets?.length||spec.masteryEffects?.length||spec.overrides?.length)warnings.push('Оружейные очки, самоцветы или особые переопределения сохранены в исходнике, но не применены.');
}
function importGear(dto,q,warnings,lookup){
 const active=so(dto.items.sets,dto.items.activeSetId);if(!active)return;
 const items={},recoveredItems=[];
 let ignored=0;
 for(const entry of active.slots){
  if(!entry.itemId||entry.itemId==='0')continue;
  const slot=toSlot(entry.name), item=dto.items.byId[entry.itemId]?.raw;
  if(!slot||!slots.includes(slot)||entry.active===false||!item||item.length>50000){ignored++;continue;}
  const typed=classifyItem(item,lookup), check=checkItemSlot(slot,typed);
  if(!check.ok||Object.hasOwn(items,slot)){
   if(recoveredItems.length<64)recoveredItems.push({slot,text:item,reason:'Из PoB2: тип предмета не определён или не подходит к ячейке.'});
   ignored++;continue;
  }
  items[slot]=typed;
 }
 Object.assign(q,restoreSafeEquipment(items,recoveredItems));
 if(ignored||q.recoveredItems.length)warnings.push('Не все предметы из PoB2 можно надеть: проверь архив и оригинал. Без итоговых свойств оружия DPS не выводится.');
 if(dto.items.sets.length>1)warnings.push('Подключён только активный набор экипировки PoB2. Остальные наборы есть в исходнике.');
}
function importSkills(dto,q,catalog,makeId,warnings){
 const active=so(dto.skills.sets,dto.skills.activeSetId);if(!active)return;
 const mainWeapons=so(dto.items.sets,dto.items.activeSetId)?.weaponSet??dto.items.weaponSet;
 const activeSet=[1,2,3].includes(Number(mainWeapons))?'set'+mainWeapons:'set1';
 let omitted=0;
 const prefs={};
 for(let index=0;index<active.groups.length;index++){
  const group=active.groups[index],gem=group.gems[0];
  const name=gem?.name?.trim();
  if(group.removed||!name||gem.skillId?.startsWith('Support')||gem.gemId?.includes('/SupportGem')){omitted++;continue;}
  const allowed=group.weaponSets??[];
  for(let i=0;i<3;i++){
   if(allowed[i]===false||i===2&&allowed[i]==null&&(allowed[0]===false||allowed[1]===false))continue;
   q.skillSetup.set='set'+(i+1);
   const model=catalog.skills.find(x=>x.name.toLowerCase()===name.toLowerCase());
   const set=q.skillSetup.sets[q.skillSetup.set];
   if(set.groups.some(x=>(model&&x.model===model.id)||x.name?.toLowerCase()===name.toLowerCase())){omitted++;continue;}
   try{
    if(model){
     addCalculationSkill(q.skillSetup,model);
     const settings=set.groups.find(g=>g.id===set.selected).settings;
     if(!Number.isInteger(gem.level)||gem.level<model.minLevel||gem.level>=model.minLevel+model.coefficients.length){
      set.groups=set.groups.filter(g=>g.id!==model.id);set.selected=set.groups.find(g=>g.enabled)?.id??null;omitted++;continue;
     }
     settings.level=gem.level;
     settings.support=group.gems.slice(1).some(g=>g.enabled!==false&&g.gemId==='Metadata/Items/Gems/SupportGemPrimalArmament');
    }else addUnmodeledSkill(q.skillSetup,'custom_'+makeId(),name,catalog.skills);
    const id=set.selected;
    if(group.enabled===false||gem.enabled===false)setSkillEnabled(q.skillSetup,id,false);
    else if(dto.character.mainSocketGroup===index+1)prefs[q.skillSetup.set]=id;
   }catch{omitted++;}
  }
 }
 for(const [key,set] of Object.entries(q.skillSetup.sets)){
  q.skillSetup.set=key;
  const id=prefs[key]??set.groups.find(g=>g.enabled)?.id;
  if(id)selectActiveSkill(q.skillSetup,id);
 }
 q.skillSetup.set=activeSet;
 if(omitted||dto.skills.sets.length>1||active.groups.some(g=>g.gems.length>1||g.gems.some(x=>x.quality)))warnings.push('Не все группы, поддержки и качество моделируются. Исходные группы сохранены в PoB2 XML.');
}
export function adaptPob2(dto,{raw,manifest,catalog,makeId,lookup}){
 const className=dto.character.className;
 const classIndex=raw.classes.findIndex(c=>c.name===className);
 if(classIndex<0)throw Error('Не удалось однозначно определить класс в PoB2.');
 if(dto.source.xml.length>1_000_000)throw Error('Исходник PoB2 слишком большой для сохранения в браузере.');
 const group={id:makeId(),name:(className+' · импорт PoB2').slice(0,80)};
 const q={...defaultBuild(makeId(),'Импорт PoB2'),classIndex,groupId:group.id,milestone:null};
 q.characterLevel=Number.isInteger(dto.character.level)&&dto.character.level>=1&&dto.character.level<=100?dto.character.level:null;
 const warnings=(dto.warnings??[]).slice(0,10).map(x=>String(x.message).slice(0,500));
 importTree(dto.trees.specs[(dto.trees.activeSpecIndex??1)-1],q,raw,dto.character,warnings);
 importGear(dto,q,warnings,lookup);importSkills(dto,q,catalog,makeId,warnings);
 warnings.unshift('Перенесено: обычных пассивок '+q.nodes.length+' · пассивок восхождения '+q.ascNodes.length+' · предметов в слотах '+Object.keys(q.items).length+'.');
 warnings.push('Конфигурация боя и точный DPS из PoB2 не переносятся. Исходник можно скачать в «Прокачке».');
 q.importedSource={format:dto.source.kind,xml:dto.source.xml,warnings:[...new Set(warnings)].slice(0,24)};
 return {workspace:{schema:1,treeCommit:manifest.commit,active:q.id,buildGroups:[group],profiles:[q]},warnings:q.importedSource.warnings};
}
export async function parsePob2Transfer(text,context){
 if(/^https?:\/\//i.test(text))throw Error('Ссылки на PoB2 пока не поддерживаются. Вставь сам код из PoB2 или открой XML.');
 const {readPob2Build}=await import('./pob2.mjs');
 const dto=await readPob2Build(text);
 const lookup=context.lookup??(dto.items.sets.length?await loadLocalPobBases():null);
 return adaptPob2(dto,{...context,lookup});
}
