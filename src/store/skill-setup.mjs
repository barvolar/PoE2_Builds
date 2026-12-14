export const skillSetIds=['set1','set2','set3'];
const scope=slot=>slot?.slice(0,4);
const fields=['level','mode','weaponSlot','support','crit','hit','more','increased','extraSpeed','cycle','hits','wcStage','auto'];
const pick=p=>Object.fromEntries(fields.map(k=>[k,p[k]]));
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;

export function emptySkillSetup(set='set1'){
 return {set,sets:Object.fromEntries(skillSetIds.map(key=>[key,{selected:null,groups:[]}]))};
}

function normalizeSettings(s,model,set){
 if(!s||!Number.isInteger(s.level)||s.level<model.minLevel||s.level>=model.minLevel+model.coefficients.length
 ||!['base','ready','projectiles'].includes(s.mode)||![set+'main',set+'off'].includes(s.weaponSlot)
 ||typeof s.support!=='boolean'||typeof s.auto!=='boolean'||!(s.crit===null||finite(s.crit,0,100))
 ||!finite(s.hit,0,100)||!finite(s.more,0,100)||!finite(s.increased,-100,100000)
 ||!finite(s.extraSpeed,-99,100000)||!finite(s.cycle,.001,3600)||!Number.isInteger(s.hits)
 ||!finite(s.hits,1,10000)||!Number.isInteger(s.wcStage)||!finite(s.wcStage,1,3))throw Error('Некорректные настройки умения');
 return pick(s);
}

function activeSelection(setState){
 return setState.groups.find(g=>g.id===setState.selected&&g.enabled)?.id
   ?? setState.groups.find(g=>g.enabled)?.id ?? null;
}

export function validateSkillSetup(saved,legacy,models){
 if(saved===undefined){
  const set=scope(legacy.weaponSlot),r=emptySkillSetup(set),model=models.find(x=>x.id===legacy.skill);
  if(!skillSetIds.includes(set)||!model)throw Error('Некорректное прежнее умение');
  r.sets[set]={selected:model.id,groups:[{id:model.id,model:model.id,name:null,enabled:true,settings:normalizeSettings(legacy,model,set)}]};
  return r;
 }
 if(!saved||!skillSetIds.includes(saved.set)||!saved.sets||typeof saved.sets!=='object')throw Error('Некорректные комплекты умений');
 const r=emptySkillSetup(saved.set);
 for(const set of skillSetIds){
  const source=saved.sets[set],ids=new Set(),names=new Set();
  if(!source||!Array.isArray(source.groups)||source.groups.length>24||!(source.selected===null||typeof source.selected==='string'))
   throw Error('Некорректный комплект умений');
  const groups=source.groups.map(g=>{
   if(!g||typeof g.id!=='string'||!/^[a-z0-9_-]{1,60}$/i.test(g.id)||ids.has(g.id)||typeof g.enabled!=='boolean')
    throw Error('Некорректная запись умения');
   ids.add(g.id);
   if(g.model===null){
    const name=typeof g.name==='string'?g.name.trim():'', key=name.toLocaleLowerCase('ru-RU');
    if(!/^custom_/.test(g.id)||!name||name.length>80||/[\u0000-\u001f]/.test(name)||names.has(key)||models.some(x=>x.name.toLocaleLowerCase('ru-RU')===key))throw Error('Некорректное название активного умения');
    names.add(key);
    return {id:g.id,model:null,name,enabled:g.enabled,settings:null};
   }
   const model=models.find(x=>x.id===g.model&&g.id===x.id);
   if(!model)throw Error('Неизвестная модель умения');
   return {id:g.id,model:g.model,name:null,enabled:g.enabled,settings:normalizeSettings(g.settings,model,set)};
  });
  const result={groups,selected:source.selected};
  result.selected=activeSelection(result);
  r.sets[set]=result;
 }
 return r;
}

export function getActiveSkill(setup){
 const state=setup.sets[setup.set];
 return state.groups.find(g=>g.id===state.selected&&g.enabled)??null;
}

export function selectActiveSkill(setup,id){
 const state=setup.sets[setup.set];
 if(!state.groups.some(g=>g.id===id&&g.enabled))throw Error('Это умение не активно в выбранном комплекте');
 state.selected=id;
}

export function setSkillEnabled(setup,id,enabled){
 const state=setup.sets[setup.set], group=state.groups.find(g=>g.id===id);
 if(!group)throw Error('Умение не найдено');
 group.enabled=enabled;
 state.selected=activeSelection(state);
}

export function addCalculationSkill(setup,model){
 const set=setup.set,state=setup.sets[set],existing=state.groups.find(g=>g.id===model.id);
 if(existing){existing.enabled=true;state.selected=existing.id;return;}
 if(state.groups.length>=24)throw Error('Не больше 24 активных умений в комплекте');
 state.groups.push({
  id:model.id,model:model.id,name:null,enabled:true,
  settings:{level:model.minLevel,mode:'base',weaponSlot:set+'main',support:false,crit:null,hit:100,more:1,increased:0,
   extraSpeed:0,cycle:1,hits:1,wcStage:1,auto:['charged-slash','cyclone'].includes(model.id)}
 });
 state.selected=model.id;
}

export function addUnmodeledSkill(setup,id,raw,models){
 const state=setup.sets[setup.set],name=raw.trim(),key=name.toLocaleLowerCase('ru-RU');
 if(!name||name.length>80||/[\u0000-\u001f]/.test(name))throw Error('Введи название активного умения');
 if(/elemental armament|стихийн\S+ вооружени|оружие стихий|\bsupport\b|(^|\s)поддержк\p{L}*/iu.test(name))throw Error('Здесь добавляются активные умения, не поддержки');
 if(models.some(m=>m.name.toLocaleLowerCase('ru-RU')===key))throw Error('Выбери это умение из списка расчётных моделей');
 const existing=state.groups.find(g=>g.model===null&&g.name.toLocaleLowerCase('ru-RU')===key);
 if(existing){existing.enabled=true;state.selected=existing.id;return;}
 if(state.groups.length>=24)throw Error('Не больше 24 активных умений в комплекте');
 state.groups.push({id,model:null,name,enabled:true,settings:null});state.selected=id;
}

export function calculationProfile(profile){
 if(profile.skillSetup===undefined)return profile;
 const group=getActiveSkill(profile.skillSetup);
 if(!group)throw Error('Нет активных умений в этом комплекте. Добавь их во вкладке «Умения».');
 if(!group.model)throw Error('Для этого умения пока нет модели DPS.');
 return {...profile,...group.settings,skill:group.model};
}
