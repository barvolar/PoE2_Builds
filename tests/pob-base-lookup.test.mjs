import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupPobBases} from '../src/data/pob-base-lookup.mjs';
test('exact ID/name agreement and ambiguity are required before typing a PoB base',()=>{
 const rows=[
  {id:'Metadata/Items/Test/A',name:{en:'Same base'},type:'Helmet'},
  {id:'Metadata/Items/Test/B',name:{en:'Same base'},type:'Boots'},
  {id:'Metadata/Items/Flasks/FourFlaskLife1',name:{en:'Lesser Life Flask'},type:'Flask'}
 ];
 const match=lookupPobBases(rows);
 assert.equal(match({baseName:'Same base'}),null);
 assert.equal(match({baseName:'Same base',baseId:rows[1].id}),'Boots');
 assert.equal(match({baseName:'Another base',baseId:rows[1].id}),null);
 assert.equal(match({baseName:'Same'}),undefined);
 assert.equal(match({baseName:'Lesser Life Flask'}),'Life Flasks');
 assert.throws(()=>lookupPobBases([rows[0],rows[0]]),/Invalid/);
});
