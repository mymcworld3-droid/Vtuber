const {test}=require('node:test');const assert=require('node:assert/strict');const E=require('../rig-editor-core.js'),P=require('../live-protocol.js'),M=require('../head-mesh.js');
test('paired facial joints stay ordered and bounded, gaze suppressed on closure',()=>{
 const c=E.defaults(),s=E.expression({blinkL:1,blinkR:.5,gazeXL:1,gazeXR:1,round:1,wide:1,jaw:2});assert.equal(s.gazeXL,0);assert.equal(s.gazeXR,.25);assert.equal(s.jaw,1);assert.ok(s.wide<.4);
 for(const b of c.bones){if(b.id==='lidUpperL'||b.id==='lipUpper')b.y+=30;}
 for(const roll of [-1,0,1]){const m=E.matrices(c,{...s,roll,yaw:.8});for(const [a,b,p,max] of [['lidUpperL','lidLowerL','eyeL',16],['lipUpper','lipLower','mouth',18]]){const j=m.joints,w=m.world[p],g=(j[b][0]-j[a][0])*w[2]+(j[b][1]-j[a][1])*w[3];assert.ok(g>=1-1e-8&&g<=max+1e-8);}}
 const g=E.grid(c,s);assert.ok(g.triangles.every(t=>M.area(...t.map(i=>g.vertices[i]))>0));assert.equal(P.snapshot({rigId:7,state:s}).rigId,7);assert.equal(P.snapshot({rigId:-1}).rigId,0);
});
