export const milestones=Object.freeze([
 ['act1','Акт 1'],['act2','Акт 2'],['act3','Акт 3'],['act4','Акт 4'],['act5','Акт 5'],['act6','Акт 6'],
 ['maps','Начало карт'],['budget','Бюджетный эндгейм'],['middle','Средний бюджет'],['high','Высокий бюджет'],['final','Финальный билд']
].map(Object.freeze));
export const milestoneIds=new Set(milestones.map(([id])=>id));
const knownGuides={'eviscerate':'Eviscerate','cyclone-worldcutter':'Cyclone / Worldcutter'};
const idPattern=/^[A-Za-z0-9_-]{1,60}$/;
export function guideStageFor(profile,milestone,catalog){
 if(!milestone)return profile.stage;
 const stages=catalog.builds.find(x=>x.id===profile.build)?.stages??[];
 if(stages.some(x=>x.id===milestone))return milestone;
 if(!milestone.startsWith('act')){
  const terminal=profile.build==='eviscerate'?'swap':'maps';
  if(stages.some(x=>x.id===terminal))return terminal;
 }
 return profile.stage;
}
export function normalizeVersionGroups(groups,profiles){
 const legacy=groups===undefined;
 if(!legacy&&(!Array.isArray(groups)||!groups.length||groups.length>30))throw Error('Некорректный список билдов');
 const byId=new Map();
 for(const group of groups??[]){
  if(!group||typeof group.id!=='string'||!idPattern.test(group.id)||byId.has(group.id)
   ||typeof group.name!=='string'||!group.name.trim()||group.name.length>80)throw Error('Некорректное имя или ID билда');
  byId.set(group.id,{id:group.id,name:group.name.trim()});
 }
 const used=new Set();
 const normalized=profiles.map(profile=>{
  let groupId=profile.groupId, milestone=profile.milestone;
  if(legacy){
   groupId='guide-'+profile.build;
   if(!byId.has(groupId))byId.set(groupId,{id:groupId,name:knownGuides[profile.build]??profile.name});
   if(milestone===undefined)milestone=milestoneIds.has(profile.stage)?profile.stage:null;
  }else if(typeof groupId!=='string'||!byId.has(groupId))throw Error('Версия ссылается на отсутствующий билд');
  used.add(groupId);
  const characterLevel=profile.characterLevel===undefined?null:profile.characterLevel;
  if(characterLevel!==null&&(!Number.isInteger(characterLevel)||characterLevel<1||characterLevel>100))throw Error('Уровень персонажа должен быть от 1 до 100');
  if(milestone===undefined)milestone=null;
  if(milestone!==null&&!milestoneIds.has(milestone))throw Error('Неизвестный этап версии');
  return {...profile,groupId,milestone,characterLevel};
 });
 if(!legacy&&used.size!==byId.size)throw Error('У билда должна быть хотя бы одна версия');
 return {buildGroups:[...byId.values()],profiles:normalized};
}
export function copyVersion(profile,id,name,milestone,catalog){
 const next=structuredClone(profile);
 next.id=id;next.name=name;next.milestone=milestone;if(milestone!==profile.milestone)next.stage=guideStageFor(profile,milestone,catalog);
 return next;
}
export function sortVersions(profiles){
 const order=id=>milestoneIds.has(id)?milestones.findIndex(x=>x[0]===id):milestones.length;
 return [...profiles].sort((a,b)=>order(a.milestone)-order(b.milestone));
}
