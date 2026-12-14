export function shortestRoute(graph,selected,target){
 if(!graph.nodes.has(target))return null;if(selected.has(target)||target===graph.start)return [];
 const seen=new Set([graph.start,...selected]),queue=[...seen],prev=new Map();
 for(let i=0;i<queue.length;i++)for(const id of graph.nodes.get(queue[i]).links){if(seen.has(id))continue;seen.add(id);prev.set(id,queue[i]);if(id===target){const path=[];let x=id;while(prev.has(x)){path.push(x);x=prev.get(x)}return path.reverse()}queue.push(id)}return null;
}

export function suggestTargets(graph,selected,targets,budget){
 return targets.filter(t=>t.ids.length===1).map(t=>({name:t.name,id:t.ids[0],route:shortestRoute(graph,selected,t.ids[0])})).filter(t=>t.route!==null&&t.route.length>0).map(t=>({...t,fits:selected.size+t.route.length<=budget})).sort((a,b)=>a.route.length-b.route.length||a.id.localeCompare(b.id));
}
