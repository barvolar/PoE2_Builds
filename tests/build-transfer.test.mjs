import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createBuildTransfer,buildTransferJson,encodeBuildTransfer,decodeBuildTransfer,stageBuildTransfer,mergeBuildTransfer,
 transferFormat,transferJsonLimit,transferInputLimit,transferCodePrefix} from '../src/import/build-transfer.mjs';
import {validateItemLibrary} from '../src/store/item-library.mjs';

const profile=(id,groupId,overrides={})=>({...{
 id,groupId,characterLevel:42,milestone:'act3',items:{set1main:'Экипировка'},nodes:['5'],ascendancy:'Titan',ascNodes:['10'],
 skillSetup:{set:'set1',sets:{set1:{selected:'charged-slash',groups:[{id:'charged-slash'}]}}},recoveredItems:[{slot:'ring1',text:'Исходный текст',reason:'invalid slot'}]
},...overrides});
const item=(id,family,text)=>({id,family,text});
const state=()=>({
 schema:1,treeCommit:'official-verified-tree',active:'p2',
 buildGroups:[{id:'build1',name:'Один билд'},{id:'build2',name:'Другой билд'}],
 profiles:[profile('p1','build1',{milestone:'act1',characterLevel:1}),profile('p2','build1'),profile('p3','build2',{items:{helmet:'Шлем другого билда'},recoveredItems:[]})],
 itemLibrary:[item('i1','mainHand','Меч\n12–21'),item('i2','ring','Перстень'),item('i3','helmet','Шлем')]
});
const validateData=value=>{
 if(!value||value.schema!==1)throw Error('invalid profile');
 const copy=structuredClone(value);
 validateItemLibrary(copy.itemLibrary);
 if(!copy.profiles.some(x=>x.id===copy.active))throw Error('invalid active');
 for(const p of copy.profiles)if(!copy.buildGroups.some(g=>g.id===p.groupId))throw Error('invalid group');
 return copy;
};

test('build scope includes every version and alternatives for used or recovered slot families',()=>{
 const original=state();const transfer=createBuildTransfer(original);
 assert.equal(transfer.scope,'build');
 assert.deepEqual(transfer.workspace.profiles,original.profiles.slice(0,2));
 assert.deepEqual(transfer.workspace.itemLibrary,original.itemLibrary.slice(0,2));
 assert.deepEqual(transfer.workspace.buildGroups,[original.buildGroups[0]]);
 assert.equal(transfer.workspace.active,'p2');
 transfer.workspace.profiles[0].skillSetup.sets.set1.groups[0].id='changed';
 assert.equal(original.profiles[0].skillSetup.sets.set1.groups[0].id,'charged-slash');
 const selected=createBuildTransfer(original,{groupId:'build2'});
 assert.equal(selected.workspace.active,'p3');
 assert.deepEqual(selected.workspace.itemLibrary,[original.itemLibrary[2]]);
});

test('native JSON and wrapped GZIP share code round-trip Unicode, a workspace, and version data',async()=>{
 const original=state(), file=createBuildTransfer(original,{scope:'workspace'});
 const code=await encodeBuildTransfer(file);
 assert.ok(code.startsWith(transferCodePrefix));
 const split=code.slice(0,20)+'\n'+code.slice(20);
 assert.deepEqual(await decodeBuildTransfer(split),file);
 const decoded=await stageBuildTransfer(buildTransferJson(file),{validateData});
 assert.deepEqual(decoded.workspace,original);
 assert.equal(decoded.versionCount,3);
 assert.equal(decoded.groupCount,2);
 assert.equal(decoded.recoveredCount,2);
});

test('staged import preserves current state and merges copies with fresh links and deduplicated alternatives',async()=>{
 const original=state(), frozen=JSON.stringify(original);
 const from=state();
 from.itemLibrary[0].text='  Меч\r\n12–21\r\n';
 from.itemLibrary[1].text='Другая руна';
 const file=createBuildTransfer(from);
 const staged=await stageBuildTransfer(await encodeBuildTransfer(file),{validateData});
 let counter=0;
 const merged=mergeBuildTransfer(original,staged,{validateData,makeId:()=>++counter===1?'build2':'fresh'+counter});
 assert.equal(JSON.stringify(original),frozen);
 assert.equal(merged.buildGroups.length,3);
 assert.equal(merged.profiles.length,5);
 assert.equal(merged.itemLibrary.length,4);
 assert.equal(merged.itemLibrary.at(-1).text,'Другая руна');
 assert.notEqual(merged.profiles[3].id,'p1');
 assert.equal(merged.profiles[3].groupId,merged.buildGroups[2].id);
 assert.equal(merged.profiles[4].groupId,merged.buildGroups[2].id);
 assert.equal(merged.active,merged.profiles[4].id);
 assert.deepEqual(merged.profiles[4].skillSetup,from.profiles[1].skillSetup);
 assert.deepEqual(merged.profiles[4].ascNodes,['10']);
 assert.equal(merged.profiles[4].recoveredItems[0].text,'Исходный текст');
});

test('rejects native version mismatches, bad base64, incompatible tree and oversized direct/expanded input',async()=>{
 const original=state(), transfer=createBuildTransfer(original);
 await assert.rejects(stageBuildTransfer(buildTransferJson({...transfer,format:transferFormat,version:99}),{validateData}),/версия файла/);
 await assert.rejects(stageBuildTransfer(transferCodePrefix+'a!',{validateData}),/Некорректный код/);
 assert.throws(()=>mergeBuildTransfer({...original,treeCommit:'other'},{workspace:transfer.workspace},{validateData,makeId:()=> 'fresh'}),/дерева/);
 await assert.rejects(decodeBuildTransfer('a'.repeat(transferInputLimit+1)),/слишком большой/);
 const tooLarge='{"x":"'+('Ж'.repeat(transferJsonLimit/2))+'"}';
 await assert.rejects(decodeBuildTransfer(tooLarge),/8 МБ/);
 const gzip=gzipSync(tooLarge).toString('base64url');
 await assert.rejects(decodeBuildTransfer(transferCodePrefix+gzip),/Распакованный билд превышает 8 МБ/);
});

test('legacy raw JSON stages, external callback is explicit, and no unknown text is silently applied',async()=>{
 const raw=state(), stage=await stageBuildTransfer(buildTransferJson(raw),{validateData});
 assert.equal(stage.scope,'legacy');
 let count=0;
 const parseExternal=text=>{count++;assert.equal(text,'test-pob');return {workspace:raw,warnings:['Пример предупреждения']};};
 const external=await stageBuildTransfer('test-pob',{validateData,parseExternal});
 assert.equal(external.scope,'external');
 assert.deepEqual(external.warnings,['Пример предупреждения']);
 await assert.rejects(stageBuildTransfer('<not-pob>',{validateData}),/Вставь код/);
 await stageBuildTransfer(await encodeBuildTransfer(createBuildTransfer(raw)),{validateData,parseExternal});
 assert.equal(count,1);
});
