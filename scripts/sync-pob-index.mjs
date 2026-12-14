import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,unlink,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertDistinctIds,parsePobBases,parsePobGems} from '../src/data/pob-index.mjs';
const manifest=JSON.parse(await readFile(new URL('../data/sources/pob-index.json',import.meta.url),'utf8'));
const argv=process.argv.slice(2);
if(argv.length&&!(argv.length===2&&argv[0]==='--from'))throw new Error('Usage: npm run sync:pob-index -- [--from PATH_TO_PINNED_CHECKOUT]');
const from=argv[1];
const directory=new URL('../data/generated/',import.meta.url);
const dest=new URL('pob-index.json',directory);
const manifestSha=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
const rawBase='https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/'+manifest.commit+'/';
let bases=[],gems=[];
const paths=Object.entries(manifest.files);
for(let start=0;start<paths.length;start+=5){
  const outputs=await Promise.all(paths.slice(start,start+5).map(async([path,{bytes:size,sha256}])=>{
    let bytes;
    if(from)bytes=await readFile(resolve(from,path));
    else{
      const response=await fetch(rawBase+path,{signal:AbortSignal.timeout(60000)});
      if(!response.ok)throw new Error(path+': HTTP '+response.status);
      bytes=Buffer.from(await response.arrayBuffer());
    }
    if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==sha256)throw new Error('Integrity mismatch: '+path);
    const isGem=path.endsWith('/Gems.lua');
    return [isGem,(isGem?parsePobGems:parsePobBases)(bytes.toString('utf8'))];
  }));
  for(const [isGem,rows] of outputs)(isGem?gems:bases).push(...rows);
}
assertDistinctIds(bases);
assertDistinctIds(gems);
if(!bases.length||!gems.length)throw new Error('Empty PoB index');
const index={schemaVersion:1,source:{repository:manifest.repository,version:manifest.version,gameSeries:manifest.gameSeries,commit:manifest.commit,manifestSha},bases,gems};
await mkdir(directory,{recursive:true});
const tmp=resolve(fileURLToPath(directory),'pob-index.'+randomUUID()+'.tmp');
try{await writeFile(tmp,JSON.stringify(index)+'\n',{flag:'wx'});await rename(tmp,dest);}
finally{await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
console.log(JSON.stringify({version:manifest.version,gameSeries:manifest.gameSeries,bases:bases.length,gems:gems.length,supports:gems.filter(x=>x.support).length,output:'data/generated/pob-index.json'}));
