/* Local-only OBS relay. Node.js >= 18, no dependencies. */
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const E=require('./rig-editor-core.js'),P=require('./live-protocol.js'),Cubism=require('./cubism-bridge.js').core;
const staticFiles=new Set(['index.html','output.html','live-protocol.js','live-client.js','output.js','rig.js','head-mesh.js','face-rig.js','rig-editor.html','rig-editor-core.js','rig-editor.js','voice-rig.js','physics-rig.js','cultivation-fx.js','cubism-bridge.js','assets/rig-data.js','assets/rig.json','assets/aligned-atlas.png','assets/reference-parts.zip','vendor/live2dcubismcore.min.js']);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.zip':'application/zip','.moc3':'application/octet-stream'};
function modelCatalog(manifest){
 if(!manifest)return null;
 const root=fs.realpathSync(path.dirname(path.resolve(manifest))),name=path.basename(manifest);Cubism.relative(name);
 if(!name.endsWith('.model3.json'))throw Error('Specify a .model3.json file');
 const manifestPath=fs.realpathSync(path.resolve(manifest));if(!manifestPath.startsWith(root+path.sep)||fs.statSync(manifestPath).size>2*1024*1024)throw Error('Invalid manifest location or size');
 const refs=[name,...Cubism.references(JSON.parse(fs.readFileSync(manifestPath,'utf8')))];let total=0;
 const files=refs.map((ref,i)=>{const file=fs.realpathSync(path.join(root,ref));if(!file.startsWith(root+path.sep))throw Error('Model resource escapes folder');const st=fs.statSync(file);if(!st.isFile()||st.size>64*1024*1024||(i===0&&st.size>2*1024*1024)||(total+=st.size)>180*1024*1024)throw Error('Model resource size limit');return {ref,file,size:st.size};});
 return {name,files};
}
function createServer({port=8765,token=crypto.randomBytes(24).toString('hex'),manifest=null,root=__dirname,clock=Date.now}={}){
 if(!/^[a-f0-9]{48}$/.test(token))throw Error('Invalid token');
 const relay=P.relay(),catalog=modelCatalog(manifest),hosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
 let rigId=0,rigConfig=null;
 function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
 function file(res,name){const st=fs.statSync(name);if(!st.isFile())return json(res,404,{error:'not found'});res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream','Content-Length':st.size,'Cache-Control':'no-store'});const stream=fs.createReadStream(name);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}
 function validToken(x){return typeof x==='string'&&/^[a-f0-9]{48}$/.test(x)&&crypto.timingSafeEqual(Buffer.from(x),Buffer.from(token));}
 async function body(req,limit=16384){let size=0,parts=[];for await(const c of req){size+=c.length;if(size>limit)throw Error('body too large');parts.push(c);}const x=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!x||typeof x!=='object'||Array.isArray(x))throw Error('invalid object');return x;}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
  if(!hosts.has(req.headers.host))return json(res,403,{error:'loopback host required'});
  if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'origin denied'});
  try{
   const u=new URL(req.url,'http://'+req.headers.host),p=u.pathname,now=clock();
   if(p==='/'||p==='/index.html')res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()');
   if(p.startsWith('/api/')){
    if(!validToken(req.headers['x-studio-token']))return json(res,401,{error:'token required'});
    if(req.method==='POST'&&req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'origin required'});
    if(p==='/api/rig'&&req.method==='POST'){const config=E.validate(await body(req,2*1024*1024));rigConfig=config;return json(res,200,{id:++rigId});}
    if(p==='/api/rig'&&req.method==='GET')return json(res,200,{id:rigId,config:rigConfig});
    if(p==='/api/state'&&req.method==='POST'){const b=await body(req);return json(res,200,{seq:relay.publish(b,clock()),output:relay.status(clock())});}
    if(p==='/api/state'&&req.method==='GET')return json(res,200,{packet:relay.read(now)});
    if(p==='/api/stats'&&req.method==='POST'){relay.report(await body(req),clock());return json(res,200,{ok:true});}
    if(p==='/api/model'&&req.method==='GET')return json(res,200,catalog?{name:catalog.name,files:catalog.files.map(({ref,size})=>({ref,size}))}:null);
    if(/^\/api\/model\/\d+$/.test(p)&&req.method==='GET'){const f=catalog?.files[Number(p.split('/').pop())];return f?file(res,f.file):json(res,404,{error:'missing model file'});}
    return json(res,404,{error:'unknown API'});
   }
   if(req.method!=='GET')return json(res,405,{error:'GET only'});
   const name=p==='/'?'index.html':p.slice(1);if(!staticFiles.has(name))return json(res,404,{error:'not found'});const base=fs.realpathSync(root),target=fs.realpathSync(path.join(base,name));if(!target.startsWith(base+path.sep))return json(res,403,{error:'file outside root'});return file(res,target);
  }catch(e){if(!res.headersSent)json(res,e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'not found':'request failed'});else res.destroy();}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;return {server,token,port};
}
if(require.main===module){const args=process.argv.slice(2);let port=8765,manifest=null;for(let i=0;i<args.length;i++){if(args[i]==='--port')port=Number(args[++i]);else if(args[i]==='--model')manifest=args[++i];else throw Error('Usage: node studio-server.cjs [--port 8765] [--model /path/avatar.model3.json]');}
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
 const {server,token}=createServer({port,manifest});server.listen(port,'127.0.0.1',()=>{console.log('控制台: http://127.0.0.1:'+port+'/#'+token);console.log('OBS: http://127.0.0.1:'+port+'/output.html#'+token);console.log('僅本機使用；請勿分享連結。');});
}
module.exports={createServer,modelCatalog};
