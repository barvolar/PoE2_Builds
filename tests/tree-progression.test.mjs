import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {buildGraph,restoreSelection} from '../src/tree/graph.mjs';
import {buildTreeProgression} from '../src/tree/progression.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../data/'+p,import.meta.url),'utf8'));
const input=new URL('../data/generated/passive-tree.json',import.meta.url);
test('real staged route honors source sequence, counting and links without mutating profile',{skip:!existsSync(input)},()=>{
 const graph=buildGraph(read('generated/passive-tree.json'),3),catalog=read('catalog.json');
 const p={build:'cyclone-worldcutter',stage:'act1',nodes:[],budget:5};
 const result=buildTreeProgression(graph,p,catalog);
 assert.deepEqual(result.steps.map(s=>s.id),['44605','51867','15435','3608','25513','47363']);
 assert.equal(result.steps[0].cost,5);assert.equal(result.steps[1].cumulative,15);
 const nodes=new Set();
 for(const step of result.steps){
  let anchor=step.anchor;
  if(step.route.length)assert.ok(anchor===graph.start||nodes.has(anchor));
  for(const id of step.route){assert.ok(graph.nodes.get(id).links.has(anchor));anchor=id;nodes.add(id);}
  assert.equal(step.totalPoints,nodes.size);
  assert.ok(restoreSelection(graph,[...nodes],nodes.size));
  assert.equal(step.fits,nodes.size<=p.budget);
 }
 assert.deepEqual(p.nodes,[]);
 assert.ok(result.unresolved.length);
 const noRoute=buildTreeProgression(graph,{...p,build:'eviscerate',stage:'swap'},catalog);
 assert.deepEqual(noRoute.steps.map(s=>s.id),['44605']);
 assert.match(noRoute.reason,/не подтверждено/);
});
