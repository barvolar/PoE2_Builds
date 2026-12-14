import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeId,orbitArc,graphEdges,closestPassive} from '../src/tree/canvas-geometry.mjs';
test('uses the shorter official arc and never guesses missing geometry',()=>{
 const a={x:Math.cos(3)*50,y:Math.sin(3)*50},b={x:Math.cos(-3)*50,y:Math.sin(-3)*50};
 const arc=orbitArc(a,b,{orbitX:0,orbitY:0});
 assert.ok(arc&&!arc.ccw&&arc.end-arc.start<.29);
 assert.equal(orbitArc(a,b),null);
 assert.equal(orbitArc(a,{x:7,y:0},{orbitX:0,orbitY:0}),null);
});
test('indexes official edges and picks only the closest node in hit range',()=>{
 const a={id:'1',x:10,y:0,links:new Set(['2'])},b={id:'2',x:0,y:10,links:new Set(['1'])};
 const graph={nodes:new Map([[a.id,a],[b.id,b]])};
 const edges=graphEdges(graph,{'2':{connections:[{to:'1',orbitX:0,orbitY:0}]}});
 assert.equal(edges.length,1);assert.equal(edges[0].key,edgeId('2','1'));assert.ok(edges[0].arc);
 assert.equal(closestPassive(graph,1,9,n=>[n.x,n.y],()=>3),b);
 assert.equal(closestPassive(graph,100,100,n=>[n.x,n.y],()=>3),null);
});
