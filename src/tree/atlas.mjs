const manifestUrl = new URL('../../data/sources/passive-tree-art.json', import.meta.url);
export function remoteAtlasUrl(commit, filename) {
  if (!/^[a-f0-9]{40}$/.test(commit) || !/^skills(?:-disabled)?\.(?:json|webp)$/.test(filename)) throw Error('Invalid tree art source');
  return 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/'+commit+'/assets/'+filename;
}
export function localAtlasUrl(commit, filename) {
  remoteAtlasUrl(commit, filename);
  return new URL('../generated/tree-art/'+commit+'/'+filename, manifestUrl);
}
export function atlasFrame(frames, icon, active, width, height) {
  if (!icon || typeof icon !== 'string') return null;
  const entry=frames?.[(active?'normalActive:':'normalInactive:')+icon]?.frame;
  if (!entry) return null;
  const {x,y,w,h}=entry;
  if (![x,y,w,h].every(Number.isSafeInteger)||x<0||y<0||w<1||h<1||x+w>width||y+h>height) return null;
  return {x,y,w,h};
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
  async function load(active){
    const base=active?'skills':'skills-disabled';
    const [json,webp]=await Promise.all(['.json','.webp'].map(ext=>verifiedBytes(commit,base+ext,files[base+ext])));
    const {frames}=JSON.parse(new TextDecoder().decode(json));
    if(!frames||typeof frames!=='object')throw Error('No atlas frames');
    const bitmap=await createImageBitmap(new Blob([webp],{type:'image/webp'}));
    return {frames,bitmap};
  }
  const [active,inactive]=await Promise.allSettled([load(true),load(false)]);
  return {active:active.value,inactive:inactive.value};
}
export function drawTreeIcon(ctx, atlas, icon, active, x, y, radius) {
  const layer=active?atlas?.active:atlas?.inactive;
  if(!layer||!Number.isFinite(radius)||radius<=0) return false;
  const {bitmap,frames}=layer;
  const frame=atlasFrame(frames,icon,active,bitmap.width,bitmap.height);
  if(!frame)return false;
  ctx.drawImage(bitmap,frame.x,frame.y,frame.w,frame.h,x-radius,y-radius,2*radius,2*radius);
  return true;
}
