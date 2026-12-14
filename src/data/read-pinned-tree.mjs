import {inspectTree} from './inspect-tree.mjs';
export async function readPinnedTree(){
 const manifest=await fetch('./data/sources/passive-tree.json',{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('Манифест дерева недоступен');return r.json()});
 const remote='https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/'+manifest.commit+'/'+manifest.file;
 let reason='данные не получены';
 for(const url of ['./data/generated/passive-tree.json',remote])try{
  const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
  if(!response.ok){reason='HTTP '+response.status;continue;}
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength!==manifest.bytes){reason='размер файла не совпадает';continue;}
  const prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),all=new Uint8Array(prefix.length+bytes.byteLength);
  all.set(prefix);all.set(new Uint8Array(bytes),prefix.length);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-1',all))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==manifest.gitBlobSha){reason='контрольная сумма не совпадает';continue;}
  const raw=JSON.parse(new TextDecoder().decode(bytes));inspectTree(raw);return {raw,manifest};
 }catch(e){reason=e.message;}
 throw Error('Не удалось получить официальное дерево: '+reason);
}
