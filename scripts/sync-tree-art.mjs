import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {localAtlasUrl,remoteAtlasUrl} from '../src/tree/atlas.mjs';
const manifest=JSON.parse(await readFile(new URL('../data/sources/passive-tree-art.json',import.meta.url),'utf8'));
const revision=JSON.parse(await readFile(new URL('../data/sources/passive-tree.json',import.meta.url),'utf8')).commit;
if(revision!==manifest.commit)throw Error('The atlas and tree must be pinned to the same commit');
const args=process.argv.slice(2);
if(args.length&&!(args.length===2&&args[0]==='--from'))throw Error('Usage: sync-tree-art.mjs [--from PATH_TO_EXPORT_ASSETS]');
const files=['skills.json','skills.webp','skills-disabled.json','skills-disabled.webp'];
const output=await Promise.all(files.map(async name=>{
  const [size,sha]=manifest.files[name];
  const dest=localAtlasUrl(manifest.commit,name);
  const verify=bytes=>bytes.length===size&&createHash('sha1').update('blob '+size+'\0').update(bytes).digest('hex')===sha;
  if(!args.length){
    const cached=await readFile(dest).catch(()=>null);
    if(cached&&verify(cached))return {dest,name,bytes:null};
  }
  let bytes;
  if(args.length)bytes=await readFile(resolve(args[1],name));
  else{
    const response=await fetch(remoteAtlasUrl(manifest.commit,name),{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error(name+': HTTP '+response.status);
    bytes=Buffer.from(await response.arrayBuffer());
  }
  if(!verify(bytes))throw Error(name+': Git blob digest check failed');
  return {dest,name,bytes};
}));
for(const {dest,name,bytes} of output){
  if(!bytes)continue;
  const dir=new URL('./',dest); await mkdir(dir,{recursive:true});
  const tmp=new URL(name+'-'+randomUUID()+'.tmp',dir);
  try{await writeFile(tmp,bytes,{flag:'wx'});await rename(tmp,dest);}
  finally{await rm(tmp,{force:true});}
}
console.log('Verified '+output.length+' official passive tree atlas files ('+manifest.commit+')');
