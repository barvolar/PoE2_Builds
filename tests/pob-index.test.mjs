import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {assertDistinctIds,parsePobBases,parsePobGems} from '../src/data/pob-index.mjs';
const a='Metadata/Items/Gems/Nominal';
const y='Metadata/Items/Gems/Different';
const gem=(key,id,type='Support')=>[
  '\t["'+key+'"] = {','\t\tname = "Test Gem",','\t\tgameId = "'+id+'",','\t\tgrantedEffectId = "Fixture",',
  '\t\ttags = {','\t\t\tname = "Not the name",','\t\t},','\t\tgemType = "'+type+'",','\t\tTier = 2,','\t},'
].join('\n');
test('gem index uses the actual game ID, retaining duplicate PoB table keys as metadata',()=>{
 const rows=assertDistinctIds(parsePobGems(gem(a,a)+'\n'+gem(a,y,'Spell')));
 assert.deepEqual(rows.map(x=>[x.id,x.pobKey,x.name.en,x.support]),[[a,a,'Test Gem',true],[y,a,'Test Gem',false]]);
 assert.throws(()=>assertDistinctIds(parsePobGems(gem(a,a)+'\n'+gem(a,a))),/Duplicate stable ID/);
});
test('base index retains metadata path and handles CRLF; rejects incomplete generated grammar',()=>{
 const base='itemBases["Metadata/Items/Sword"] = {\r\n\tname = "Test Sword",\r\n\ttype = "One Hand Sword",\r\n\tsocketLimit = 3,\r\n}\r\n';
 assert.deepEqual(parsePobBases(base),[{id:'Metadata/Items/Sword',name:{en:'Test Sword'},type:'One Hand Sword',socketLimit:3}]);
 assert.throws(()=>parsePobBases(base.replace(' = {',' = format')),/Incomplete/);
 assert.throws(()=>parsePobGems(gem(a,a).replace('gemType','unexpectedField')),/Missing gem identifier/);
});
const generated=new URL('../data/generated/pob-index.json',import.meta.url);
test('real pinned index keeps verified record counts and a representative original base',{skip:!existsSync(generated)},()=>{
 const index=JSON.parse(readFileSync(generated,'utf8'));
 assert.equal(index.source.commit,'9a094f80853e72e5ca4a71530363dd5ea478dcb0');
 assert.equal(index.bases.length,1832);
 assert.equal(index.gems.length,971);
 assert.equal(index.gems.filter(x=>x.support).length,568);
 assert.ok(index.bases.some(x=>x.name.en==='Corroded Longsword'));
 assert.ok(index.gems.some(x=>x.grantedEffectId==='SupportRapidAttacksPlayer'));
 assertDistinctIds(index.bases);
 assertDistinctIds(index.gems);
});
