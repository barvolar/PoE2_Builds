import {parseEquipment} from '../import/equipment.mjs';
import {slots} from './profiles.mjs';
import {checkItemSlot,checkEquippedItem} from './item-slot-rules.mjs';

const MAX_ITEMS=300,MAX_CHARS=1_000_000;
const families=new Set(slots.map(slotFamily));
const canon=text=>text.replace(/\r\n?/g,"\n").trim();

export function slotFamily(slot){
 if(!slots.includes(slot))return null;
 if(/^set[123]main$/.test(slot))return 'mainHand';
 if(/^set[123]off$/.test(slot))return 'offHand';
 if(/^ring[12]$/.test(slot))return 'ring';
 if(/^charm[123]$/.test(slot))return 'charm';
 return slot;
}
export function validateItemLibrary(raw){
 if(!Array.isArray(raw)||raw.length>MAX_ITEMS)throw Error('Некорректная библиотека предметов');
 const ids=new Set(),variants=new Set();let size=0;
 return raw.map(a=>{
  if(!a||typeof a.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(a.id)||ids.has(a.id)||!families.has(a.family)||typeof a.text!=='string'||!a.text.trim()||a.text.length>50000)throw Error('Некорректный предмет библиотеки');
  const key=a.family+'\0'+canon(a.text);size+=a.text.length;
  if(size>MAX_CHARS||variants.has(key))throw Error('Повтор или превышен лимит библиотеки');
  ids.add(a.id);variants.add(key);
  return {id:a.id,family:a.family,text:a.text};
 });
}

// Schema-1 files without a library remain valid. Seed discoverable legacy items without
// touching equipped snapshots or blocking startup if an old file is unusually large.
export function seedItemLibrary(profiles){
 const initial=[],variants=new Set();let size=0;
 for(const p of profiles)for(const [slot,text] of Object.entries(p.items)){
  const family=slotFamily(slot), normalized=canon(text), key=family+'\0'+normalized;
  if(!family||!normalized||variants.has(key)||size+text.length>MAX_CHARS)continue;
  if(initial.length>=MAX_ITEMS)return initial;
  variants.add(key);size+=text.length;
  initial.push({id:'m_'+(initial.length+1),family,text});
 }
 return initial;
}

export function rememberItem(library,slot,text,id){
 const family=slotFamily(slot), parsed=parseEquipment(text), compatible=checkItemSlot(slot,text);
 if(!compatible.ok)throw Error(compatible.reason);
 if(!family||!parsed.rarity||!parsed.name)throw Error('Добавь строки редкости и названия или вставь предмет из игры');
 const normalized=canon(text), existing=library.find(a=>a.family===family&&canon(a.text)===normalized);
 if(existing)return {library,id:existing.id};
 return {library:validateItemLibrary([...library,{id,family,text:normalized}]),id};
}

export function listLibraryItems(library,slot,query=''){
 const match=String(query).toLowerCase().trim().split(/\s+/).filter(Boolean);
 return library.filter(a=>a.family===slotFamily(slot)&&checkItemSlot(slot,a.text).ok&&(!match.length||match.every(m=>a.text.toLowerCase().includes(m))));
}

export function withLibraryItem(profile,slot,item){
 if(!item||item.family!==slotFamily(slot)||typeof item.text!=='string')throw Error('Предмет не относится к этому слоту');
 const compatible=checkEquippedItem(slot,item.text,profile.items);
 if(!compatible.ok)throw Error(compatible.reason);
 return {...profile,items:{...profile.items,[slot]:item.text}};
}
