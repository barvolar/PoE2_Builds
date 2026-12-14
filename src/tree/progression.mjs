import {shortestRoute} from './routes.mjs';
const groups=['early','middle','late'];
const starter={id:'44605',name:'Guts and Glory',group:'starter'};
export function buildTreeProgression(graph,profile,catalog){
 const stage=catalog.builds.find(x=>x.id===profile.build)?.stages.find(x=>x.id===profile.stage);
 const stageLabel=stage?.label||'Этап не выбран', maxGroup=groups.indexOf(stage?.treeGroup);
 const steps=[],unresolved=[];
 const finish=(reason='')=>({steps,unresolved,stageLabel,partial:true,reason});
 if(graph.classIndex!==3)return finish('Для этого класса маршрут не проверен.');
 const owned=new Set(profile.nodes.filter(id=>graph.nodes.has(id)&&id!==graph.start)),planned=new Set(owned);
 const candidates=[starter];
 for(const group of groups.slice(0,maxGroup+1))for(const target of catalog.targets[group]||[]){
  if(target.ids.length!==1){unresolved.push({name:target.name,group,reason:target.ids.length?'Название неоднозначно':'Узел не подтверждён'});continue;}
  candidates.push({name:target.name,id:target.ids[0],group});
 }
 const seen=new Set(),budget=profile.budget;
 for(const {id,name,group} of candidates){
  if(seen.has(id))continue;
  seen.add(id);
  const route=shortestRoute(graph,planned,id);
  if(route===null){unresolved.push({name,group,reason:'В этом дереве нет доступного пути'});continue;}
  const allocated=owned.has(id)||id===graph.start,includedEarlier=!allocated&&planned.has(id);
  const anchor=route.length?[graph.start,...planned].find(n=>graph.nodes.get(route[0]).links.has(n)):null;
  for(const node of route)planned.add(node);
  steps.push({id,name,group,route,anchor,cost:route.length,cumulative:planned.size-owned.size,totalPoints:planned.size,fits:planned.size<=budget,allocated,includedEarlier});
 }
 return finish(maxGroup<0?'Дерево этапа не подтверждено; показан стартовый ориентир.':'Ориентиры этапа. Это расчётный путь, а не точное дерево автора.');
}
