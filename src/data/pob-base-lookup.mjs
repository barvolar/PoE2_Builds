const types=Object.freeze({
 'Amulet':'Amulets','One Hand Axe':'One Hand Axes','Two Hand Axe':'Two Hand Axes','Belt':'Belts',
 'Body Armour':'Body Armours','Boots':'Boots','Bow':'Bows','Claw':'Claws','Crossbow':'Crossbows',
 'Dagger':'Daggers','Fishing Rod':'Fishing Rods','Flail':'Flails','Charm':'Charms','Focus':'Foci',
 'Gloves':'Gloves','Helmet':'Helmets','One Hand Mace':'One Hand Maces','Two Hand Mace':'Two Hand Maces',
 'Quiver':'Quivers','Ring':'Rings','Sceptre':'Sceptres','Shield':'Shields','Spear':'Spears',
 'One Hand Sword':'One Hand Swords','Two Hand Sword':'Two Hand Swords','Talisman':'Talismans',
 'TrapTool':'Traps','Wand':'Wands'
});
const exact=name=>typeof name==='string'?name.trim().normalize('NFC'):'';
function itemClass({id,type}){
 if(type==='Flask')return /^Metadata\/Items\/Flasks\/FourFlaskLife\d/.test(id)?'Life Flasks':/^Metadata\/Items\/Flasks\/FourFlaskMana\d/.test(id)?'Mana Flasks':null;
 if(type==='Staff')return id.includes('/Quarterstaves/')||id.includes('/Quarterstaffs/')?'Quarterstaves':id.includes('/Staves/')?'Staves':null;
 return Object.hasOwn(types,type)?types[type]:null;
}
export function lookupPobBases(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Invalid PoB bases');
 const byId=new Map(),byName=new Map();
 for(const row of rows){
  const name=exact(row?.name?.en),id=row?.id;
  if(!name||name.length>200||typeof id!=='string'||!/^Metadata\/[Ii]tems\/[A-Za-z0-9_/-]{1,250}$/.test(id)||typeof row.type!=='string'||byId.has(id))throw Error('Invalid PoB base');
  const label=itemClass(row);
  byId.set(id,{name,label});
  if(!byName.has(name))byName.set(name,new Set());
  byName.get(name).add(label);
 }
 return ({baseName,baseId})=>{
  const name=exact(baseName);
  if(!name)return null;
  if(baseId){const row=byId.get(baseId);return row?.name===name?row.label:null;}
  const choices=byName.get(name);
  return !choices?undefined:choices.size===1?[...choices][0]:null;
 };
}
const indexURL=new URL('../../data/generated/pob-index.json',import.meta.url);
const manifestURL=new URL('../../data/sources/pob-index.json',import.meta.url);
let cache;
export function loadLocalPobBases(){
 return cache??=(async()=>{
  try{
   const r=await fetch(indexURL,{signal:AbortSignal.timeout(2500)});
   if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))return null;
   const body=await r.text();
   if(body.length>2_000_000)return null;
   const data=JSON.parse(body);
   const p=await fetch(manifestURL,{signal:AbortSignal.timeout(2500)});
   if(!p.ok)return null;
   const manifest=await p.json();
   if(data.schemaVersion!==1||data.source?.commit!==manifest.commit)return null;
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest)));
   const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   if(hash!==data.source.manifestSha)return null;
   return lookupPobBases(data.bases);
  }catch{return null;}
 })();
}
