export function buildGraph(raw,classIndex){
 if(!Number.isInteger(classIndex)||!raw.classes[classIndex])throw Error("Неизвестный класс");
 const klass=raw.classes[classIndex], nodes=new Map();
 let start=null;
 for(const [id,n] of Object.entries(raw.nodes)){
  if(id==="root"||!Number.isFinite(n.x)||!Number.isFinite(n.y)||n.ascendancyId||n.isMastery||n.isBlighted||n.unlockConstraint||n.isMultipleChoice||n.isMultipleChoiceOption||n.isMultipleChoiceVariant||n.hideConnection||n.isFree)continue;
  const isStart=Array.isArray(n.classStartIndex);
  if(isStart&&!n.classStartIndex.includes(classIndex))continue;
  if(isStart){if(start!==null)throw Error("Несколько стартовых узлов");start=id}
  const overrideId=klass.overridePairs?.[id];
  const override=overrideId==null?null:raw.skillOverrides?.[overrideId];
  if(overrideId!=null&&!override)throw Error("Отсутствует переопределение "+overrideId);
  const merged={...n,...override};
  nodes.set(id,{id,skill:merged.skill,icon:merged.icon??null,name:merged.name||id,stats:merged.stats||[],x:n.x,y:n.y,kind:isStart?"start":merged.isKeystone?"keystone":merged.isNotable?"notable":merged.isJewelSocket?"socket":merged.isGenericAttribute?"attribute":"normal",links:new Set(),overrideId:overrideId??null});
 }
 if(start===null)throw Error("Нет стартовой точки");
 for(const [id,n] of nodes)for(const to of [...raw.nodes[id].in,...raw.nodes[id].out].map(String)){if(to!==id&&nodes.has(to)){n.links.add(to);nodes.get(to).links.add(id)}}
 return {nodes,start,classIndex,className:klass.name};
}

export function reachable(graph,allowed){
 const seen=new Set([graph.start]),queue=[graph.start];
 for(let i=0;i<queue.length;i++)for(const id of graph.nodes.get(queue[i]).links)if(!seen.has(id)&&allowed.has(id)){seen.add(id);queue.push(id)}
 return seen;
}

export function toggleNode(graph,selected,id,budget){
 if(!graph.nodes.has(id)||id===graph.start)return {ok:false,reason:"Узел недоступен"};
 if(selected.has(id)){
  const next=new Set(selected);next.delete(id);
  if(reachable(graph,next).size!==next.size+1)return {ok:false,reason:"Удаление разорвёт дерево"};
  return {ok:true,selected:next};
 }
 if(selected.size>=budget)return {ok:false,reason:"Лимит очков исчерпан"};
 if(![...graph.nodes.get(id).links].some(x=>x===graph.start||selected.has(x)))return {ok:false,reason:"Нет связи с выбранными пассивками"};
 return {ok:true,selected:new Set([...selected,id])};
}

export function restoreSelection(graph,ids,budget){
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=="string"||id===graph.start||!graph.nodes.has(id)))return null;
 const chosen=new Set(ids);if(chosen.size>budget||reachable(graph,chosen).size!==chosen.size+1)return null;return chosen;
}
