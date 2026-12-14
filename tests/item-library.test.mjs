import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {slots} from '../src/store/profiles.mjs';
import {validateWorkspace} from '../src/store/workspace.mjs';
import {listLibraryItems,rememberItem,seedItemLibrary,slotFamily,validateItemLibrary,withLibraryItem} from '../src/store/item-library.mjs';

const read=async p=>JSON.parse(await readFile(new URL('../data/'+p,import.meta.url),'utf8'));
const catalog=await read('catalog.json'),manifest=await read('sources/passive-tree.json'),sample=await read('presets/verified-starter.json');
const sword=sample.items.set1main;
const alternative=['Item Class: Two Hand Swords','Rarity: Rare','Practice Cut','Longsword','--------','Physical Damage: 15-24','Critical Hit Chance: 5.00%','Attacks per Second: 1.30'].join('\n');
const wrap=(profiles)=>({schema:1,treeCommit:manifest.commit,active:profiles[0].id,profiles});

test('legacy workspace seeds real RU clipboard items once and preserves every equipped snapshot',()=>{
 const clone={...sample,id:'copy',items:{...sample.items}};
 const migrated=validateWorkspace(wrap([sample,clone]),slots,catalog.skills);
 assert.deepEqual(migrated.profiles.map(x=>x.items),[sample.items,clone.items]);
 assert.ok(migrated.profiles.every(x=>x.ascendancy===null&&x.ascNodes.length===0));
 assert.equal(migrated.itemLibrary.length,Object.keys(sample.items).length);
 assert.equal(listLibraryItems(migrated.itemLibrary,'set3main','ржавый меч')[0].text,sword);
 assert.deepEqual(validateWorkspace(JSON.parse(JSON.stringify(migrated)),slots,catalog.skills),migrated);
});
test('alternatives can save raw English copy and be searched together with original RU data',()=>{
 const library=rememberItem(seedItemLibrary([sample]),'set1main',alternative,'alt').library;
 assert.equal(listLibraryItems(library,'set1main').length,2);
 assert.equal(listLibraryItems(library,'set2main','practice two hand')[0].id,'alt');
 assert.equal(listLibraryItems(library,'set1off','Practice Cut').length,0);
 assert.equal(slotFamily('ring1'),slotFamily('ring2'));
 assert.equal(slotFamily('charm1'),slotFamily('charm3'));
 assert.equal(slotFamily('unknown'),null);
});
test('equip makes an independent profile snapshot and delete from library cannot clear an equipped version',()=>{
 const clone={...sample,id:'clone',items:{...sample.items}};
 const library=rememberItem(seedItemLibrary([sample]),'set1main',alternative,'alt').library;
 const alt=library.find(x=>x.id==='alt');
 const swapped=withLibraryItem(clone,'set1main',alt);
 assert.equal(swapped.items.set1main,alternative);
 assert.equal(clone.items.set1main,sword);
 assert.equal(sample.items.set1main,sword);
 assert.throws(()=>withLibraryItem(clone,'helmet',alt));
 const loaded=validateWorkspace({...wrap([sample,swapped]),itemLibrary:library.filter(x=>x.id!=='alt')},slots,catalog.skills);
 assert.equal(loaded.profiles[1].items.set1main,alternative);
 assert.equal(loaded.profiles[0].items.set1main,sword);
 assert.equal(loaded.itemLibrary.some(x=>x.id==='alt'),false);
});
test('identical CRLF copies in the same slot family dedupe; invalid clipboard and imported library rejected',()=>{
 const initial=rememberItem([],'set1main',alternative,'a').library;
 assert.deepEqual(rememberItem(initial,'set2main',alternative.replaceAll('\n','\r\n'),'b'),{library:initial,id:'a'});
 assert.throws(()=>rememberItem(initial,'set1main','no item header','b'),/Класс предмета/);
 assert.throws(()=>validateItemLibrary([{id:'a',family:'bad',text:alternative}]));
 assert.throws(()=>validateItemLibrary([...initial,{...initial[0],id:'b'}]));
 assert.throws(()=>validateWorkspace({...wrap([sample]),itemLibrary:null},slots,catalog.skills));
});

test('a weapon typed into a body slot is rejected, including a forged library item',()=>{
 assert.throws(()=>rememberItem([],'body',sword,'bad'),/нельзя надеть/);
 const forged={id:'bad',family:'body',text:sword};
 assert.deepEqual(listLibraryItems([forged],'body'),[]);
 assert.throws(()=>withLibraryItem(sample,'body',forged),/нельзя надеть/);
});
test('migration removes incompatible slots and weapon pairs without losing the exact raw text',()=>{
 const shield='Item Class: Bucklers\nRarity: Normal\nTest Shield\n--------';
 const bad={...sample,items:{...sample.items,body:sword,set1off:shield}};
 const result=validateWorkspace(wrap([bad]),slots,catalog.skills);
 const profile=result.profiles[0];
 assert.equal(profile.items.body,undefined);
 assert.equal(profile.items.set1off,undefined);
 assert.equal(profile.items.set1main,sword);
 assert.deepEqual(profile.recoveredItems.map(({slot,text})=>[slot,text]),[['body',sword],['set1off',shield]]);
 assert.deepEqual(validateWorkspace(JSON.parse(JSON.stringify(result)),slots,catalog.skills),result);
});
