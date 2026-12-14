import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const pin='9a094f80853e72e5ca4a71530363dd5ea478dcb0';
const root=process.argv[2];
if(!root||process.argv.length!==3)throw new Error('Usage: npm run verify:pob -- PATH_TO_PINNED_POB_CHECKOUT');
const cwd=resolve(root);
const git=(...args)=>spawnSync('git',['-C',cwd,...args],{encoding:'utf8',timeout:20000});
const head=git('rev-parse','HEAD');
if(head.error||head.status!==0||head.stdout.trim()!==pin)throw new Error('Wrong PoB checkout; expected '+pin);
const status=git('status','--porcelain','--untracked-files=no');
if(status.error||status.status!==0||status.stdout.trim())throw new Error('PoB tracked files are not clean');
const env={...process.env,LUA_PATH:'../runtime/lua/?.lua;../runtime/lua/?/init.lua;;'};
delete env.CI;
const proc=spawnSync(process.env.POE2_LUAJIT||'luajit',[fileURLToPath(new URL('./pob-probe.lua',import.meta.url))],{
 cwd:resolve(cwd,'src'),env,encoding:'utf8',timeout:90000,maxBuffer:2*1024*1024
});
if(proc.error)throw proc.error;
if(proc.status!==0)throw new Error('PoB failed to run:\n'+proc.stdout+proc.stderr);
const output=JSON.parse(proc.stdout.trim().split('\n').at(-1));
assert.equal(output.rev,pin);
assert.equal(output.physicalMinBase,2);
assert.equal(output.coldSummedMinBase,0.5);
assert.ok(Number.isFinite(output.hitDps)&&output.hitDps>0);
console.log(JSON.stringify(output));
