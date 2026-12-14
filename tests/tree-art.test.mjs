import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {atlasFrame,drawTreeIcon,drawTreeFrame,localAtlasUrl,remoteAtlasUrl} from '../src/tree/atlas.mjs';
test('tree atlas: validates crops and uses original active/inactive layers',()=>{
  const frame={x:1,y:2,w:3,h:4}, icon='Art/Test.png';
  const frames={['normalActive:'+icon]:{frame},['normalInactive:'+icon]:{frame:{...frame,x:4}}};
  assert.deepEqual(atlasFrame(frames,icon,true,10,10),frame);
  assert.equal(atlasFrame(frames,icon,true,3,10),null);
  const bitmap={width:10,height:10};
  const calls=[], clip=[], ctx={drawImage:(...args)=>calls.push(args),save:()=>clip.push('save'),beginPath:()=>clip.push('begin'),arc:(...args)=>clip.push(args),clip:()=>clip.push('clip'),restore:()=>clip.push('restore')};
  assert.equal(drawTreeIcon(ctx,{},icon,false,10,20,5),false);
  assert.equal(drawTreeIcon(ctx,{inactive:{frames,bitmap}},icon,false,10,20,5),true);
  assert.deepEqual(calls,[[bitmap,4,2,3,4,5,15,10,10]]);
  assert.deepEqual(clip,['save','begin',[10,20,5,0,Math.PI*2],'clip','restore']);
  const ring={frames:{'frame:KeystoneFrameAllocated':{frame}},bitmap};
  assert.equal(drawTreeFrame(ctx,{frame:ring},'keystone',true,10,20,6),true);
  assert.equal(drawTreeFrame(ctx,{frame:ring},'keystone',false,10,20,6),false);
});
import {buildGraph} from '../src/tree/graph.mjs';
const {commit}=JSON.parse(readFileSync(new URL('../data/sources/passive-tree-art.json',import.meta.url)));
test('tree atlas: only pinned official source and valid filenames',()=>{
  assert.match(remoteAtlasUrl(commit,'skills.webp'),new RegExp(commit+'/assets/skills.webp$'));
  assert.throws(()=>remoteAtlasUrl('master','skills.webp'));
  assert.throws(()=>localAtlasUrl(commit,'../other.webp'));
});
const url=localAtlasUrl(commit,'skills.json');
const readAtlas=name=>JSON.parse(readFileSync(localAtlasUrl(commit,name))).frames;
test('real atlas covers every displayed node in the pinned starting class',{skip:!existsSync(url)},()=>{
  const tree=JSON.parse(readFileSync(new URL('../data/generated/passive-tree.json',import.meta.url)));
  const active=readAtlas('skills.json'), inactive=readAtlas('skills-disabled.json');
  const graph=buildGraph(tree,0);
  assert.ok(graph.nodes.size>4000);
  let keystones=0;
  for(const node of graph.nodes.values()){
    const {icon,kind}=node;
    if(kind==='keystone')keystones++;
    assert.ok(atlasFrame(active,icon,true,8192,8192,kind),node.name);
    assert.ok(atlasFrame(inactive,icon,false,8192,8192,kind),node.name);
  }
  assert.equal(keystones,38);
});
test('real frame atlas includes the selected ordinary, notable and keystone rings',{skip:!existsSync(localAtlasUrl(commit,'frame.json'))},()=>{
  const frames=readAtlas('frame.json'), bitmap={width:8192,height:8192};
  for(const active of [false,true])for(const kind of ['normal','notable','keystone','socket']){
    assert.ok(drawTreeFrame({drawImage(){}},{frame:{frames,bitmap}},kind,active,20,20,10),kind);
  }
});
