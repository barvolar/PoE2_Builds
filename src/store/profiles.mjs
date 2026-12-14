export const slots=["set1main","set1off","set2main","set2off","set3main","set3off","helmet","body","gloves","boots","belt","amulet","ring1","ring2","charm1","charm2","charm3","flaskLife","flaskMana"];
export const storageKey='poe2-gear-profiles-v1';
export function validateProfiles(raw,slots){
 if(!raw||raw.schema!==1||!Array.isArray(raw.profiles)||raw.profiles.length<1||raw.profiles.length>30)throw Error("Неверный формат билдов");
 const ids=new Set(),profiles=raw.profiles.map(p=>{
  if(!p||typeof p.id!=="string"||!/^[a-zA-Z0-9_-]{1,60}$/.test(p.id)||ids.has(p.id)||typeof p.name!=="string"||!p.name.trim()||p.name.length>80||!p.items||typeof p.items!=="object")throw Error("Некорректный билд");
  ids.add(p.id);const items={};
  for(const [k,v] of Object.entries(p.items)){if(!slots.includes(k)||typeof v!=="string"||v.length>50000)throw Error("Некорректный предмет: "+k);items[k]=v}
  return {id:p.id,name:p.name,items};
 });
 if(!ids.has(raw.active))throw Error("Не найден активный билд");
 return {schema:1,active:raw.active,profiles};
}
export function readProfiles(){try{const raw=JSON.parse(localStorage.getItem(storageKey)||'null');if(raw)return validateProfiles(raw,slots)}catch{}return {schema:1,active:'default',profiles:[{id:'default',name:'Дуэлянт',items:{}}]}}
export function writeProfiles(data){localStorage.setItem(storageKey,JSON.stringify(validateProfiles(data,slots)))}
