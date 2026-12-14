import {restoreSelection} from './graph.mjs';
export const ASC_LIMIT=8;
export function ascendancies(raw,index){
 return (raw.classes[index]?.ascendancies??[]).flatMap(a=>{
  const starts=Object.entries(raw.nodes).filter(([,n])=>n.isAscendancyStart&&n.ascendancyId===a.id);
  if(starts.length!==1||!a.name)return [];
  return [{id:a.id,name:a.name,start:starts[0][0]}];
 });
}
export function ascendancyGraph(raw,index,id){
 const a=ascendancies(raw,index).find(a=>a.id===id);if(!a)return null;
 const nodes=new Map();
 for(const [key,n] of Object.entries(raw.nodes)){
  if(n.ascendancyId!==id||!Number.isFinite(n.x)||!Number.isFinite(n.y))continue;
  const supported=!(n.isMastery||n.isMultipleChoice||n.isMultipleChoiceOption||n.isMultipleChoiceVariant||n.unlockConstraint||n.hideConnection||n.isFree);
  nodes.set(key,{...n,id:key,links:new Set(),supported,kind:key===a.start?'start':n.isNotable?'notable':'normal'});
 }
 if(!nodes.has(a.start))return null;
 for(const n of nodes.values())for(const edge of [...(n.in??[]),...(n.out??[])].map(String)){
  const other=nodes.get(edge);if(other&&other!==n){n.links.add(edge);other.links.add(n.id);}
 }
 return {...a,nodes};
}
export function validateAscendancy(raw,index,id,nodes){
 if(id===null)return nodes.length===0;
 const g=ascendancyGraph(raw,index,id);
 return Boolean(g&&nodes.every(n=>g.nodes.get(n)?.supported)&&restoreSelection(g,nodes,ASC_LIMIT));
}
