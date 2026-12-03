/* Explicit static publishing allowlist. No local SDK, model, relay or tokens. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist');
const files=['index.html','output.html','live-protocol.js','live-client.js','output.js','rig.js','head-mesh.js','face-rig.js','rig-editor.html','rig-editor-core.js','rig-editor.js','voice-rig.js','physics-rig.js','cultivation-fx.js','cubism-bridge.js','assets/rig-data.js','assets/rig.json','assets/aligned-atlas.png','assets/reference-parts.zip'];
fs.rmSync(dist,{recursive:true,force:true});for(const f of files){const dest=path.join(dist,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,f),dest);}
fs.writeFileSync(path.join(dist,'.nojekyll'),'');console.log('Static demo assembled; no SDK or relay published.');
