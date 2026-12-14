import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {atlasFrame,drawTreeIcon,localAtlasUrl,remoteAtlasUrl} from '../src/tree/atlas.mjs';
test('tree atlas: validates crops and uses original active/inactive layers',()=>{
  const frame={x:1,y:2,w:3,h:4}, icon='Art/Test.png';
  const frames={['normalActive:'+icon]:{frame},['normalInactive:'+icon]:{frame:{...frame,x:4}}};
  assert.deepEqual(atlasFrame(frames,icon,true,10,10),frame);
  assert.equal(atlasFrame(frames,icon,true,3,10),null);
  const bitmap={width:10,height:10};
  const calls=[], ctx={drawImage:(...args)=>calls.push(args)};
  assert.equal(drawTreeIcon(ctx,{},icon,false,10,20,5),false);
  assert.equal(drawTreeIcon(ctx,{inactive:{frames,bitmap}},icon,false,10,20,5),true);
  assert.deepEqual(calls,[[bitmap,4,2,3,4,5,15,10,10]]);
});
const {commit}=JSON.parse(readFileSync(new URL('../data/sources/passive-tree-art.json',import.meta.url)));
test('tree atlas: only pinned official source and valid filenames',()=>{
  assert.match(remoteAtlasUrl(commit,'skills.webp'),new RegExp(commit+'/assets/skills.webp$'));
  assert.throws(()=>remoteAtlasUrl('master','skills.webp'));
  assert.throws(()=>localAtlasUrl(commit,'../other.webp'));
});
const url=localAtlasUrl(commit,'skills.json');
test('real atlas covers an actual node in the pinned tree',{skip:!existsSync(url)},()=>{
  const tree=JSON.parse(readFileSync(new URL('../data/generated/passive-tree.json',import.meta.url)));
  const {frames}=JSON.parse(readFileSync(url));
  const icon=Object.values(tree.nodes).find(node=>node.icon&&frames['normalActive:'+node.icon])?.icon;
  assert.ok(icon);
  assert.ok(atlasFrame(frames,icon,true,8192,8192));
});
