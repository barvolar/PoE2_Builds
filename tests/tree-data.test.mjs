import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectTree} from '../src/data/inspect-tree.mjs';
test('tree structural gate 1',()=>assert.equal((()=>inspectTree({nodes:{root:{},1:{skill:1}},groups:{1:{}},constants:{},classes:[{}]}).nodes===1)(),true));
test('tree structural gate 2',()=>assert.equal((()=>{try{inspectTree({nodes:{},groups:{1:{}},constants:{}});return false}catch{return true}})(),true));
test('tree structural gate 3',()=>assert.equal((()=>{try{inspectTree({nodes:{root:{}},groups:{1:{}},constants:{}});return false}catch{return true}})(),true));
test('tree structural gate 4',()=>assert.equal((()=>{try{inspectTree({nodes:{1:null},groups:{1:{}},constants:{}});return false}catch{return true}})(),true));
