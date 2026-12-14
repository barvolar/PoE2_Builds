import {slots} from './profiles.mjs';
import {seedItemLibrary,validateItemLibrary} from './item-library.mjs';
export function defaultBuild(id,name){
 return {id,name,classIndex:3,build:"eviscerate",stage:"act1",budget:5,nodes:[],items:{},skill:"charged-slash",level:3,mode:"base",weaponSlot:"set1main",support:false,crit:null,hit:100,more:1,increased:0,extraSpeed:0,cycle:1,hits:1,wcStage:1,auto:true,checked:[],notes:""};
}

export function validateWorkspace(raw,slots,skills){
 if(!raw||raw.schema!==1||!Array.isArray(raw.profiles)||raw.profiles.length<1||raw.profiles.length>30||typeof raw.treeCommit!=="string")throw Error("Некорректный файл билдов");
 const ids=new Set(),profiles=raw.profiles.map(p=>{
 if(!p||typeof p.id!=="string"||!/^[a-zA-Z0-9_-]{1,60}$/.test(p.id)||ids.has(p.id)||typeof p.name!=="string"||!p.name.trim()||p.name.length>80||!Number.isInteger(p.classIndex)||p.classIndex<0||p.classIndex>11||!Number.isInteger(p.budget)||p.budget<0||p.budget>300||!Array.isArray(p.nodes)||p.nodes.length>p.budget||new Set(p.nodes).size!==p.nodes.length||p.nodes.some(x=>typeof x!=="string"||!/^\d+$/.test(x))||!p.items||typeof p.items!=="object"||Array.isArray(p.items))throw Error("Некорректный профиль");
 ids.add(p.id);const s=skills.find(s=>s.id===p.skill);if(!s||!Number.isInteger(p.level)||p.level<s.minLevel||p.level>=s.minLevel+s.coefficients.length)throw Error("Некорректный камень");
 const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
 if(!["base","ready","projectiles"].includes(p.mode)||!slots.slice(0,6).includes(p.weaponSlot)||typeof p.support!=="boolean"||typeof p.auto!=="boolean"||!(p.crit===null||finite(p.crit,0,100))||!finite(p.hit,0,100)||!finite(p.more,0,100)||!finite(p.increased,-100,100000)||!finite(p.extraSpeed,-99,100000)||!finite(p.cycle,.001,3600)||!Number.isInteger(p.hits)||!finite(p.hits,1,10000)||!Number.isInteger(p.wcStage)||!finite(p.wcStage,1,3)||!["eviscerate","cyclone-worldcutter"].includes(p.build)||typeof p.stage!=="string"||!Array.isArray(p.checked)||p.checked.length>500||p.checked.some(x=>typeof x!=="string"||x.length>200)||typeof p.notes!=="string"||p.notes.length>10000)throw Error("Некорректные настройки");
 const items={};for(const [k,v] of Object.entries(p.items)){if(!slots.includes(k)||typeof v!=="string"||v.length>50000)throw Error("Некорректный предмет");items[k]=v}
 return {...defaultBuild(p.id,p.name),...Object.fromEntries(Object.keys(defaultBuild(p.id,p.name)).map(k=>[k,p[k]])),items,nodes:[...p.nodes],checked:[...p.checked]};
 });
 if(!ids.has(raw.active))throw Error("Не найден активный билд");
 const itemLibrary=raw.itemLibrary===undefined?seedItemLibrary(profiles):validateItemLibrary(raw.itemLibrary);
 return {schema:1,treeCommit:raw.treeCommit,active:raw.active,profiles,itemLibrary};
}
export const workspaceKey='poe2-workspace-v1';
export function loadWorkspace(manifest,catalog){const raw=localStorage.getItem(workspaceKey);if(raw){const data=validateWorkspace(JSON.parse(raw),slots,catalog.skills);if(data.treeCommit!==manifest.commit)throw Error('Снимок дерева изменился. Нужна миграция, старые данные сохранены.');return data}return {schema:1,treeCommit:manifest.commit,active:'default',profiles:[defaultBuild('default','Мой дуэлянт')],itemLibrary:[]}}
export function saveWorkspace(data,catalog){localStorage.setItem(workspaceKey,JSON.stringify(validateWorkspace(data,slots,catalog.skills)))}
