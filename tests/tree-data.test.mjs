import test from 'node:test';import assert from 'node:assert/strict';import {inspectTree} from '../src/data/inspect-tree.mjs';
const good={classes:[{}],nodes:{root:{out:['1'],in:[]},1:{x:1,y:2,in:[],out:[]}},groups:{1:{}}};
test('valid tree',()=>assert.equal(inspectTree(good).nodes,1));
test('bad classes',()=>assert.throws(()=>inspectTree({...good,classes:[]})));
test('bad edge',()=>assert.throws(()=>inspectTree({...good,nodes:{...good.nodes,root:{out:['2'],in:[]}}})));
test('bad coordinate',()=>assert.throws(()=>inspectTree({...good,nodes:{...good.nodes,1:{x:null,y:2,in:[],out:[]}}})));
