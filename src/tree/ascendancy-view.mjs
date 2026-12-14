import {ASC_LIMIT,ascendancies,ascendancyGraph} from './ascendancy.mjs';
import {graphEdges} from './canvas-geometry.mjs';
import {plainPassive} from './search.mjs';
import {toggleNode} from './graph.mjs';
import {drawAscendancyFrame,drawTreeIcon} from './atlas.mjs';
const $=id=>document.getElementById(id);
const option=(id,title)=>new Option(title,id);
export function createAscendancyView(raw,getProfile,getArt,persist){
 const tooltip=$('ascTooltip'), choice=$('ascChoice'), canvas=$('ascCanvas'), list=$('ascNodes'), ctx=canvas.getContext('2d');
 let graph,focus,points=[],edges=[];
 function refresh(){
  const p=getProfile();
  const options=ascendancies(raw,p.classIndex);
  choice.replaceChildren(option('','Не выбрано'),...options.map(a=>option(a.id,a.name)));
  choice.value=p.ascendancy??''; choice.disabled=!options.length;
  graph=ascendancyGraph(raw,p.classIndex,p.ascendancy); focus=graph?.start; edges=graph?graphEdges(graph,raw.nodes):[];
  $('ascEmpty').hidden=!!graph; list.disabled=!graph;
  $('ascCoverage').textContent=options.length?'Эффекты восхождения пока не входят в расчёт урона. Узлы со специальными правилами отмечены и недоступны.':'Для этого класса в закреплённом экспорте нет подтверждённых восхождений.';
  render();
 }
 function draw(){
  const view=canvas.getBoundingClientRect(); if(!view.width||!view.height)return;
  const d=Math.min(devicePixelRatio||1,2),w=view.width,h=view.height;
  tooltip.hidden=true;
  canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);
  const glow=ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,Math.max(w,h)/2);
  glow.addColorStop(0,'#2b2120');glow.addColorStop(1,'#141112');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);points=[];canvas.dataset.drawnIcons='0';
  if(!graph)return;
  const p=getProfile(), nodes=[...graph.nodes.values()], art=getArt();
  const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),minX=Math.min(...xs),minY=Math.min(...ys), dx=Math.max(...xs)-minX,dy=Math.max(...ys)-minY;
  const scale=Math.min(Math.max(1,w-48)/Math.max(dx,1),Math.max(1,h-48)/Math.max(dy,1));
  const coords=n=>[(n.x-minX-dx/2)*scale+w/2,(n.y-minY-dy/2)*scale+h/2];
  const active=new Set([graph.start,...p.ascNodes]);
  for(const {a,b,arc} of edges){
   ctx.beginPath();
   if(arc)ctx.arc(...coords({x:arc.cx,y:arc.cy}),arc.r*scale,arc.start,arc.end,arc.ccw);
   else{ctx.moveTo(...coords(a));ctx.lineTo(...coords(b));}
   const allocated=active.has(a.id)&&active.has(b.id);
   ctx.strokeStyle=allocated?'#d8a85f':'#67544c';ctx.lineWidth=allocated?2:1.2;ctx.stroke();
  }
  ctx.lineWidth=1;
  let drawn=0;
  for(const n of nodes){
   const [x,y]=coords(n),r=n.kind==='normal'?8:12,on=active.has(n.id);
   points.push({n,x,y,r});
   ctx.globalAlpha=n.supported?1:.54;
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=on?'#866140':'#3e4543';ctx.fill();ctx.strokeStyle='#8c7657';ctx.stroke();
   if(drawTreeIcon(ctx,art,n.icon,on,x,y,r*.9,n.kind))drawn++;
   drawAscendancyFrame(ctx,art,n,on,x,y,r*1.3);
   ctx.globalAlpha=1;
   if(focus===n.id){ctx.beginPath();ctx.arc(x,y,r+3,0,2*Math.PI);ctx.strokeStyle='#f8d698';ctx.stroke();}
  }
  canvas.dataset.drawnIcons=String(drawn);
 }
 function select(id){focus=id;render();}
 function render(){
  const p=getProfile(), n=graph?.nodes.get(focus);
  $('ascPoints').textContent=(p.ascNodes?.length??0)+' / '+ASC_LIMIT+' очков восхождения';
  $('ascDescription').textContent=n?[n.name,...(n.stats??[])].map(plainPassive).join('\n'):'Выбери восхождение для текущего класса.';
  $('ascAllocate').disabled=!n?.supported||n.id===graph.start;
  $('ascAllocate').textContent=p.ascNodes?.includes(focus)?'Убрать очко':'Распределить';
  list.replaceChildren(option('','Выбрать узел'),...[...(graph?.nodes.values()??[])].filter(n=>n.id!==graph.start).map(n=>option(n.id,(n.supported?'':'Особое правило · ')+n.name)));
  list.value=n?.id===graph?.start?'':focus??'';
  draw();
 }
 list.onchange=()=>{if(graph?.nodes.has(list.value))select(list.value);};
 const pick=e=>{
  const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left,y=e.clientY-rect.top;
  const hits=points.map(a=>({...a,d:Math.hypot(a.x-x,a.y-y)})).filter(a=>a.d<=a.r+4);
  hits.sort((a,b)=>a.d-b.d);return {n:hits[0]?.n,x,y,w:rect.width,h:rect.height};
 };
 function showTip({n,x,y,w,h}){
  if(!n){tooltip.hidden=true;return;}
  if(tooltip.dataset.node!==n.id){
   const title=document.createElement('strong'), body=document.createElement('p');
   title.textContent=plainPassive(n.name);body.textContent=n.stats?.map(plainPassive).join('\n')||'Нет отдельного описания в экспорте.';
   tooltip.replaceChildren(title,body);tooltip.dataset.node=n.id;
  }
  tooltip.hidden=false;
  const l=x+tooltip.offsetWidth+15>w?x-tooltip.offsetWidth-12:x+12;
  const t=y+tooltip.offsetHeight+15>h?y-tooltip.offsetHeight-12:y+12;
  tooltip.style.left=Math.max(2,Math.min(w-tooltip.offsetWidth-2,l))+'px';
  tooltip.style.top=Math.max(2,Math.min(h-tooltip.offsetHeight-2,t))+'px';
 }
 canvas.onclick=e=>{const hit=pick(e);if(hit.n){select(hit.n.id);showTip(hit);}};
 canvas.onpointermove=e=>{if(e.pointerType!=='touch')showTip(pick(e));};
 canvas.onpointerleave=()=>{tooltip.hidden=true;};
 choice.onchange=()=>{
  const p=getProfile();if(p.ascNodes?.length&&!confirm('Сменить восхождение и сбросить его очки?')){choice.value=p.ascendancy;return;}
  p.ascendancy=choice.value||null;p.ascNodes=[];$('ascStatus').textContent='';persist();refresh();
 };
 $('ascAllocate').onclick=()=>{
  const p=getProfile();if(!graph?.nodes.get(focus)?.supported)return;
  const r=toggleNode(graph,new Set(p.ascNodes),focus,ASC_LIMIT);
  $('ascStatus').textContent=r.ok?'Сохранено в текущем профиле':r.reason;
  if(r.ok){p.ascNodes=[...r.selected];persist();render();}
 };
 new ResizeObserver(draw).observe(canvas);
 return {refresh,draw};
}
