import test from 'node:test';
import assert from 'node:assert/strict';
import {findPassiveNodes,plainPassive} from '../src/tree/search.mjs';
const a={id:'59915',name:'Attack Damage',stats:['10% increased Attack Damage']};
const b={id:'2455',name:'Attack Speed',stats:['5% increased [AttackSpeed|Attack Speed]']};
const c={id:'599151',name:'Lightning Force',stats:['Increased Lightning Damage','with Attack Skills']};
const d={id:'88',name:'Проверка',stats:['Сопротивление хаосу']};
const graph={nodes:new Map([a,b,c,d].map(n=>[n.id,n]))};
test('tree search covers exact IDs, English names, descriptor terms, and known RU aliases',()=>{
 assert.deepEqual(findPassiveNodes(graph,'59915'),[a]);
 assert.deepEqual(findPassiveNodes(graph,'ID: 59915'),[a]);
 assert.deepEqual(findPassiveNodes(graph,'урон от атак'),[a]);
 assert.deepEqual(findPassiveNodes(graph,'attack LIGHTNING'),[c]);
 assert.deepEqual(findPassiveNodes(graph,'"attack speed"'),[b]);
 assert.deepEqual(findPassiveNodes(graph,'сопротивление хаосу'),[d]);
 assert.equal(plainPassive('[AttackSpeed|Attack Speed]'),'Attack Speed');
 assert.deepEqual(findPassiveNodes(graph,'[('),[]);
 assert.deepEqual(findPassiveNodes(graph,'  '),[]);
});
