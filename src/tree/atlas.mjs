const manifestUrl = new URL('../../data/sources/passive-tree-art.json', import.meta.url);
export function remoteAtlasUrl(commit, filename) {
  if (!/^[a-f0-9]{40}$/.test(commit) || !/^(?:skills(?:-disabled)?|frame)\.(?:json|webp)$/.test(filename)) throw Error('Invalid tree art source');
  return 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/'+commit+'/assets/'+filename;
}
export function localAtlasUrl(commit, filename) {
  remoteAtlasUrl(commit, filename);
  return new URL('../generated/tree-art/'+commit+'/'+filename, manifestUrl);
}
function frameByKey(frames, key, width, height) {
  const entry=frames?.[key]?.frame;
  if (!entry) return null;
  const {x,y,w,h}=entry;
  if (![x,y,w,h].every(Number.isSafeInteger)||x<0||y<0||w<1||h<1||x+w>width||y+h>height) return null;
  return {x,y,w,h};
}
export function atlasFrame(frames, icon, active, width, height, kind) {
  if (!icon || typeof icon !== 'string') return null;
  const order=kind==='keystone'?['keystone','notable','normal']:kind==='notable'?['notable','normal','keystone']:['normal','notable','keystone'];
  for(const name of order){
    const frame=frameByKey(frames,name+(active?'Active:':'Inactive:')+icon,width,height);
    if(frame)return frame;
  }
  return null;
}
async function verifiedBytes(commit, filename, [size,sha]) {
  const local=localAtlasUrl(commit,filename), remote=remoteAtlasUrl(commit,filename);
  for (const url of [local,remote]) try{
    const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
    if (!response.ok) continue;
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length!==size)continue;
    const header=new TextEncoder().encode('blob '+size+'\0'), all=new Uint8Array(header.length+size);
    all.set(header);all.set(bytes,header.length);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),n=>n.toString(16).padStart(2,'0')).join('');
    if(hash===sha)return bytes;
  }catch{/* Fall back to the exact official source, or render without art. */}
  throw Error('Verified tree atlas unavailable: '+filename);
}
export async function loadTreeAtlas() {
  const response=await fetch(manifestUrl,{signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('Tree atlas manifest unavailable');
  const {commit,files}=await response.json();
  async function load(base){
    const [json,webp]=await Promise.all(['.json','.webp'].map(ext=>verifiedBytes(commit,base+ext,files[base+ext])));
    const {frames}=JSON.parse(new TextDecoder().decode(json));
    if(!frames||typeof frames!=='object')throw Error('No atlas frames');
    const bitmap=await createImageBitmap(new Blob([webp],{type:'image/webp'}));
    return {frames,bitmap};
  }
  const [active,inactive,frame]=await Promise.allSettled(['skills','skills-disabled','frame'].map(load));
  return {active:active.value,inactive:inactive.value,frame:frame.value};
}
export function drawTreeIcon(ctx, atlas, icon, active, x, y, radius, kind) {
  if(!Number.isFinite(radius)||radius<=0) return false;
  for(const state of [active,!active]){
    const layer=state?atlas?.active:atlas?.inactive;
    if(!layer)continue;
    const {bitmap,frames}=layer;
    const frame=atlasFrame(frames,icon,state,bitmap.width,bitmap.height,kind);
    if(!frame)continue;
    ctx.save();
    try{
      ctx.beginPath();
      ctx.arc(x,y,radius,0,Math.PI*2);
      ctx.clip();
      ctx.drawImage(bitmap,frame.x,frame.y,frame.w,frame.h,x-radius,y-radius,2*radius,2*radius);
    }finally{ctx.restore();}
    return true;
  }
  return false;
}
export function drawTreeFrame(ctx, atlas, kind, active, x, y, radius) {
  if(!atlas?.frame||!Number.isFinite(radius)||radius<=0)return false;
  const {frames,bitmap}=atlas.frame;
  const prefix={keystone:'KeystoneFrame',notable:'NotableFrame',socket:'JewelFrame'}[kind];
  const key=prefix?prefix+(active?'Allocated':'Unallocated'):active?'PSSkillFrameActive':'PSSkillFrame';
  const frame=frameByKey(frames,'frame:'+key,bitmap.width,bitmap.height);
  if(!frame)return false;
  ctx.drawImage(bitmap,frame.x,frame.y,frame.w,frame.h,x-radius,y-radius,2*radius,2*radius);
  return true;
}

export function drawAscendancyFrame(ctx, atlas, node, active, x, y, radius) {
  if(!atlas?.frame||!Number.isFinite(radius)||radius<=0)return false;
  const key=node.kind==='start'?'AscendancyStartNode':'AscendancyFrame'+(node.isMultipleChoice||node.isMultipleChoiceOption||node.isMultipleChoiceVariant?'Multichoice':node.kind==='notable'?'Notable':'Normal')+(active?'Allocated':'Unallocated');
  const {frames,bitmap}=atlas.frame;
  const frame=frameByKey(frames,'frame:'+key,bitmap.width,bitmap.height);
  if(!frame)return false;
  ctx.drawImage(bitmap,frame.x,frame.y,frame.w,frame.h,x-radius,y-radius,2*radius,2*radius);
  return true;
}
