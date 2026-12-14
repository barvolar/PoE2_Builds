import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.POE2_PORT||8765);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
const mime={'.webp':'image/webp','.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const pages=new Set(['index.html','tree.html','planner.html','equipment.html','builder.html']);
const server=createServer(async(req,res)=>{
 try{
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
 const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),name=path==='/'?'builder.html':path.slice(1);
 if(name.includes('\\')||name.split('/').some(s=>s==='..'||s.startsWith('.'))||(!pages.has(name)&&!name.startsWith('src/')&&!name.startsWith('data/'))){res.writeHead(404);res.end();return}
 const full=resolve(root,name),rel=relative(root,full);if(rel.startsWith('..'+sep)||rel==='..'||!mime[extname(full)]){res.writeHead(404);res.end();return}
 const bytes=await readFile(full);res.writeHead(200,{'Content-Type':mime[extname(full)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:bytes)
 }catch{res.writeHead(404);res.end()}
});
server.on('error',e=>{console.error(e.message);process.exitCode=1});
server.listen(port,'127.0.0.1',()=>{const url='http://127.0.0.1:'+port+'/';console.log('PoE2 Builds: '+url+' (Ctrl+C to stop)');if(process.argv.includes('--open')&&process.platform==='win32'){const child=spawn('cmd.exe',['/d','/c','start','',url],{stdio:'ignore',windowsHide:true});child.on('error',()=>console.log('Open the URL manually.'));child.unref()}});
