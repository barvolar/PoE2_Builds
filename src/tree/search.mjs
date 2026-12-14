export const plainPassive=value=>String(value??'').replace(/\[([^\]|]+)\|([^\]]+)\]/g,'$2').replace(/\[([^\]]+)\]/g,'$1');
const normalize=text=>plainPassive(text).normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
const aliases=[
 ['скорость атаки','attack speed'],['урон от атак','attack damage'],['урон атак','attack damage'],
 ['физический урон','physical damage'],['урон от огня','fire damage'],['урон от холода','cold damage'],
 ['урон от молнии','lightning damage'],['урон от хаоса','chaos damage'],
 ['критический удар','critical hit'],['энергетический щит','energy shield'],
 ['сопротивление','resistance'],['здоровье','life'],['мана','mana'],['меткость','accuracy'],
 ['броня','armour'],['уклонение','evasion'],['блок','block'],['урон','damage']
];
const translate=text=>aliases.reduce((s,[from,to])=>s.replaceAll(from,to.includes(' ')?'"'+to+'"':to),text);
const indexes=new WeakMap();
function indexNodes(graph){
 if(!indexes.has(graph))indexes.set(graph,[...graph.nodes.values()].map(node=>{
  const id=String(node.id),name=normalize(node.name),body=normalize(node.stats.join(' ')+' '+(node.nameRu??'')+' '+(node.statsRu??[]).join(' '));
  return {node,id,name,haystack:name+' '+body+' '+id};
 }));
 return indexes.get(graph);
}
export function findPassiveNodes(graph,query){
 const raw=normalize(query);
 if(!raw)return [];
 const translated=translate(raw), terms=translated.match(/"[^"]+"|[^\s]+/g)?.map(t=>t.replace(/^"|"$/g,'')).filter(Boolean)||[];
 if(!terms.length)return [];
 const rankText=translated.replaceAll('"','');
 const number=/^(?:id\s*[:#]?\s*|#)?(\d+)$/.exec(raw);
 return indexNodes(graph).flatMap(({node,id,name,haystack})=>{
  if(number)return id===number[1]?[{node,rank:0}]:[];
  if(!terms.every(term=>haystack.includes(term))&&!haystack.includes(raw))return [];
  return [{node,rank:name===rankText?0:name.startsWith(rankText)?1:name.includes(rankText)?2:3}];
 }).sort((a,b)=>a.rank-b.rank||a.node.name.localeCompare(b.node.name)||Number(a.node.id)-Number(b.node.id)).map(x=>x.node);
}
