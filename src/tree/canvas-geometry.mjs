const TAU=Math.PI*2;
export const edgeId=(a,b)=>a<b?a+':'+b:b+':'+a;
// Official export describes an orbit center when the edge is curved.
// Ignore unverified/degenerate circles rather than guessing from node groups.
export function orbitArc(a,b,connection){
 const cx=connection?.orbitX,cy=connection?.orbitY;
 if(!Number.isFinite(cx)||!Number.isFinite(cy))return null;
 const r=Math.hypot(a.x-cx,a.y-cy),r2=Math.hypot(b.x-cx,b.y-cy);
 if(r<1||Math.abs(r-r2)>.25)return null;
 const start=Math.atan2(a.y-cy,a.x-cx),end=Math.atan2(b.y-cy,b.x-cx);
 const turn=((end-start+Math.PI)%TAU+TAU)%TAU-Math.PI;
 if(Math.abs(turn)<.001)return null;
 return {cx,cy,r,start,end:start+turn,ccw:turn<0};
}
export function graphEdges(graph,rawNodes){
 const official=new Map(),edges=[];
 for(const a of graph.nodes.values())for(const c of rawNodes[a.id]?.connections||[]){
  const b=graph.nodes.get(String(c.to));
  if(!b||!a.links.has(b.id))continue;
  const arc=orbitArc(a,b,c);if(arc)official.set(edgeId(a.id,b.id),arc);
 }
 for(const a of graph.nodes.values())for(const id of a.links){
  if(a.id>=id)continue;
  edges.push({a,b:graph.nodes.get(id),key:edgeId(a.id,id),arc:official.get(edgeId(a.id,id))||null});
 }
 return edges;
}
export function closestPassive(graph,x,y,project,radius){
 let result=null,best=Infinity;
 for(const n of graph.nodes.values()){
  const [nx,ny]=project(n),d=Math.hypot(x-nx,y-ny);
  if(d<=radius(n)+5&&d<best){result=n;best=d;}
 }
 return result;
}
