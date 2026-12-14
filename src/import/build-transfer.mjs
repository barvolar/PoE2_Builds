import {slotFamily} from '../store/item-library.mjs';

export const transferFormat='poe2-builds-transfer';
export const transferVersion=1;
export const transferCodePrefix='POE2B1.';
export const transferJsonLimit=8*1024*1024;
const transferCodeBytes=transferJsonLimit+65536;
export const transferInputLimit=Math.ceil(transferCodeBytes*4/3)+transferCodePrefix.length+4096;
const encoder=new TextEncoder();
const utf8=new TextDecoder('utf-8',{fatal:true});
const idPattern=/^[A-Za-z0-9_-]{1,60}$/;
const canonicalItem=x=>x.family+'\0'+x.text.replace(/\r\n?/g,'\n').trim();

function assertWorkspaceShape(workspace){
 if(!workspace||workspace.schema!==1||!Array.isArray(workspace.buildGroups)||!workspace.buildGroups.length
 ||!Array.isArray(workspace.profiles)||!workspace.profiles.length||!Array.isArray(workspace.itemLibrary)
 ||typeof workspace.active!=='string'||typeof workspace.treeCommit!=='string')throw Error('Некорректный файл билдов');
 return workspace;
}

export function createBuildTransfer(workspace,{scope='build',groupId}={}){
 const data=assertWorkspaceShape(workspace);
 if(scope==='workspace')return {format:transferFormat,version:transferVersion,scope,workspace:structuredClone(data)};
 if(scope!=='build')throw Error('Неизвестный тип экспорта');
 const current=data.profiles.find(p=>p.id===data.active);
 const group=data.buildGroups.find(g=>g.id===(groupId??current?.groupId));
 if(!group)throw Error('Не найден билд для экспорта');
 const profiles=data.profiles.filter(p=>p.groupId===group.id);
 if(!profiles.length)throw Error('В билде нет версий для экспорта');
 const families=new Set();
 for(const profile of profiles){
  for(const [slot,text] of Object.entries(profile.items??{}))if(text&&slotFamily(slot))families.add(slotFamily(slot));
  for(const {slot} of profile.recoveredItems??[])if(slotFamily(slot))families.add(slotFamily(slot));
 }
 const active=profiles.some(p=>p.id===data.active)?data.active:profiles[0].id;
 return {format:transferFormat,version:transferVersion,scope,workspace:structuredClone({
  schema:1,treeCommit:data.treeCommit,active,buildGroups:[group],profiles,
  itemLibrary:data.itemLibrary.filter(x=>families.has(x.family))
 })};
}

function assertJsonSize(value){
 if(typeof value!=='string'||value.length>transferJsonLimit||encoder.encode(value).byteLength>transferJsonLimit)
  throw Error('Размер файла билда превышает 8 МБ');
 return value;
}

export function buildTransferJson(payload,{pretty=true}={}){
 if(!pretty)return assertJsonSize(JSON.stringify(payload));
 const json=JSON.stringify(payload,null,2);
 if(json.length<=transferJsonLimit&&encoder.encode(json).byteLength<=transferJsonLimit)return json;
 return assertJsonSize(JSON.stringify(payload));
}

function bytesToBase64url(bytes){
 let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
function base64urlToBytes(text){
 if(!/^[A-Za-z0-9_-]+$/.test(text)||text.length%4===1)throw Error('Некорректный код билда');
 if(text.length>Math.ceil(transferCodeBytes*4/3))throw Error('Код билда слишком большой');
 const raw=atob(text.replace(/-/g,'+').replace(/_/g,'/'));
 if(raw.length>transferCodeBytes)throw Error('Код билда слишком большой');
 return Uint8Array.from(raw,x=>x.charCodeAt(0));
}

async function readBounded(stream,limit,label){
 const reader=stream.getReader(), chunks=[];
 let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>limit){await reader.cancel();throw Error(label);}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const result=new Uint8Array(size);
 let i=0;for(const value of chunks){result.set(value,i);i+=value.byteLength;}
 return result;
}

export async function encodeBuildTransfer(payload){
 if(typeof CompressionStream!=='function')throw Error('Этот браузер не создаёт коды. Скачай JSON.');
 const bytes=encoder.encode(buildTransferJson(payload,{pretty:false}));
 const packed=await readBounded(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),transferCodeBytes,'Код билда слишком большой');
 return transferCodePrefix+bytesToBase64url(packed);
}

export async function decodeBuildTransfer(text){
 if(typeof text!=='string'||text.length>transferInputLimit)throw Error('Импортируемый текст слишком большой');
 const value=text.trim();
 if(!value)throw Error('Вставь код или JSON билда');
 if(!value.startsWith(transferCodePrefix)){
  return JSON.parse(assertJsonSize(value));
 }
 if(typeof DecompressionStream!=='function')throw Error('Браузер не распаковывает коды. Импортируй JSON.');
 const packed=base64urlToBytes(value.slice(transferCodePrefix.length).replace(/\s+/g,''));
 const unpacked=await readBounded(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')),transferJsonLimit,'Распакованный билд превышает 8 МБ');
 return JSON.parse(utf8.decode(unpacked));
}

function summarizeImported(workspace,scope,warnings=[]){
 const names=workspace.buildGroups.map(g=>g.name);
 return {scope,names,groupCount:names.length,versionCount:workspace.profiles.length,alternativeCount:workspace.itemLibrary.length,
  recoveredCount:workspace.profiles.reduce((n,p)=>n+(p.recoveredItems?.length??0),0),warnings};
}

// Parsing/staging never writes and never makes network calls. Optional PoB parser is injected.
export async function stageBuildTransfer(text,{validateData,parseExternal}){
 if(typeof text!=='string'||text.length>transferInputLimit)throw Error('Импортируемый текст слишком большой');
 const value=text.trim();
 if(!value)throw Error('Вставь код или JSON билда');
 if(value.startsWith(transferCodePrefix)||value.startsWith('{')||value.startsWith('[')){
  let envelope;
  try{envelope=await decodeBuildTransfer(text);}
  catch(e){if(e instanceof SyntaxError)throw Error('Не удалось прочитать JSON билда');throw e;}
  if(envelope?.format===transferFormat){
   if(envelope.version!==transferVersion||!['build','workspace'].includes(envelope.scope))throw Error('Эта версия файла пока не поддерживается');
   const workspace=assertWorkspaceShape(validateData(envelope.workspace));
   if(envelope.scope==='build'&&workspace.buildGroups.length!==1)throw Error('Файл одного билда должен содержать один билд');
   return {workspace,...summarizeImported(workspace,envelope.scope)};
  }
  if(envelope?.schema===1){
   const workspace=assertWorkspaceShape(validateData(envelope));
   return {workspace,...summarizeImported(workspace,'legacy')};
  }
  throw Error('Этот JSON не похож на файл билдов или рабочую копию');
 }
 if(value.startsWith('POE2B'))throw Error('Этот формат кода пока не поддерживается');
 const external=parseExternal?await parseExternal(value):null;
 if(!external)throw Error('Вставь код PoE2 Builds, JSON или поддерживаемый код PoB2');
 const workspace=assertWorkspaceShape(validateData(external.workspace??external));
 const warnings=Array.isArray(external.warnings)?external.warnings.filter(w=>typeof w==='string').slice(0,20).map(w=>w.slice(0,240)):[];
 return {workspace,...summarizeImported(workspace,'external',warnings)};
}

export function mergeBuildTransfer(current,stage,{validateData,makeId}){
 const base=assertWorkspaceShape(current),incoming=assertWorkspaceShape(stage.workspace);
 if(base.treeCommit!==incoming.treeCommit)throw Error('Снимок дерева импортируемого билда не совпадает. Текущие билды не изменены.');
 const ids=new Set([...base.buildGroups,...base.profiles,...base.itemLibrary,...incoming.buildGroups,...incoming.profiles,...incoming.itemLibrary].map(x=>x.id));
 function fresh(){
  for(let n=0;n<64;n++){
   const id=makeId();if(typeof id==='string'&&idPattern.test(id)&&!ids.has(id)){ids.add(id);return id;}
  }
  throw Error('Не удалось создать новые идентификаторы');
 }
 const groupIds=new Map(), profileIds=new Map();
 const groups=incoming.buildGroups.map(g=>{const id=fresh();groupIds.set(g.id,id);return {...g,id};});
 const profiles=incoming.profiles.map(p=>{
  const id=fresh();profileIds.set(p.id,id);
  const groupId=groupIds.get(p.groupId);if(!groupId)throw Error('Импортируемая версия не привязана к билду');
  return {...structuredClone(p),id,groupId};
 });
 const alternatives=base.itemLibrary.map(x=>({...x})), seen=new Set(alternatives.map(canonicalItem));
 for(const item of incoming.itemLibrary){
  const key=canonicalItem(item);if(seen.has(key))continue;
  alternatives.push({...item,id:fresh()});seen.add(key);
 }
 const result={...base,buildGroups:[...base.buildGroups.map(g=>({...g})),...groups],profiles:[...base.profiles.map(p=>structuredClone(p)),...profiles],
  itemLibrary:alternatives,active:profileIds.get(incoming.active)??profiles[0].id};
 return assertWorkspaceShape(validateData(result));
}
