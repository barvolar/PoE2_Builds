import {inspectTree} from './inspect-tree.mjs';
export async function readPinnedTree(){
 const manifest=await fetch('./data/sources/passive-tree.json').then(r=>{if(!r.ok)throw Error('Манифест дерева недоступен');return r.json()});
 let r=await fetch('./data/generated/passive-tree.json');if(!r.ok)r=await fetch('https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/'+manifest.commit+'/'+manifest.file);
 if(!r.ok)throw Error('Не удалось получить дерево');
 const bytes=await r.arrayBuffer(),prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),all=new Uint8Array(prefix.length+bytes.byteLength);
 all.set(prefix);all.set(new Uint8Array(bytes),prefix.length);
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-1',all))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==manifest.gitBlobSha||bytes.byteLength!==manifest.bytes)throw Error('Контрольная сумма дерева не совпадает');
 const raw=JSON.parse(new TextDecoder().decode(bytes));inspectTree(raw);return {raw,manifest};
}