import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {ASC_LIMIT,ascendancies,ascendancyGraph,validateAscendancy} from '../src/tree/ascendancy.mjs';
import {toggleNode} from '../src/tree/graph.mjs';
const url=new URL('../data/generated/passive-tree.json',import.meta.url);
test('official Knight: eligible starts, legal allocation and refund, independent cap',{skip:!existsSync(url)},()=>{
 const raw=JSON.parse(readFileSync(url));
 const [master,knight]=ascendancies(raw,3);
 assert.equal(knight.name,'Knight');
 assert.equal(ascendancyGraph(raw,1,knight.id),null);
 assert.ok(!ascendancies(raw,3).some(x=>!x.name));
 assert.equal(ASC_LIMIT,8);
 const g=ascendancyGraph(raw,3,knight.id), start=g.nodes.get(g.start);
 const [a,b]=[...start.links].filter(id=>g.nodes.get(id).supported).flatMap(id=>[...g.nodes.get(id).links].filter(to=>to!==g.start&&!start.links.has(to)&&g.nodes.get(to).supported).map(to=>[id,to]))[0];
 assert.equal(toggleNode(g,new Set(),b,ASC_LIMIT).ok,false);
 assert.equal(toggleNode(g,new Set([a,b]),a,ASC_LIMIT).ok,false);
 assert.equal(toggleNode(g,new Set([a,b]),b,ASC_LIMIT).ok,true);
 assert.equal(validateAscendancy(raw,3,knight.id,[a,b]),true);
 assert.equal(validateAscendancy(raw,3,master.id,[a,b]),false);
 assert.equal(validateAscendancy(raw,3,knight.id,[b]),false);
 const selected=new Set();
 while(selected.size<ASC_LIMIT){
  const next=[...g.nodes.values()].find(x=>x.supported&&!selected.has(x.id)&&toggleNode(g,selected,x.id,ASC_LIMIT).ok);
  assert.ok(next);selected.add(next.id);
 }
 const another=[...g.nodes.values()].find(x=>x.supported&&!selected.has(x.id)&&toggleNode(g,selected,x.id,ASC_LIMIT+1).ok);
 assert.match(toggleNode(g,selected,another.id,ASC_LIMIT).reason,/Лимит/);
 assert.equal(validateAscendancy(raw,3,knight.id,[...selected,another.id]),false);
});
