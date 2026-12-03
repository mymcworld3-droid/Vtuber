const {test}=require('node:test');const assert=require('node:assert/strict');const E=require('../rig-editor-core.js'),M=require('../head-mesh.js');
test('upper-body face rig defaults, hierarchy, inverse bind and validated import',()=>{
 const c=E.validate(E.defaults());assert.equal(c.bones.length,46);assert.ok(!c.bones.some(b=>/^(leg|boot)/.test(b.id)));
 for(const id of ['lidUpperL','lidLowerR','irisL','lipUpper','lipLower','jaw','browInnerL'])assert.ok(c.bones.some(b=>b.id===id));
 const m=E.matrices(c);for(const b of c.bones){assert.deepEqual(m.joints[b.id],[b.x,b.y]);assert.deepEqual(m.skin[b.id],[1,0,0,1,0,0]);}
 assert.deepEqual(E.validate(JSON.parse(JSON.stringify(c))),c);
 const bad=E.copy(c);bad.bones.find(b=>b.id==='head').parent='eyeL';assert.throws(()=>E.validate(bad),/循環/);
 const invalid=E.copy(c);invalid.weights[0]={root:.2};assert.throws(()=>E.validate(invalid),/總和/);
});
test('FK, IK, brush, mesh and joint limits',()=>{
 const c=E.defaults(),b=c.bones.find(b=>b.id==='sleeveL'),end='armL',rest=E.matrices(c).joints[end];
 b.angle=15;const moved=E.matrices(c).joints[end];assert.ok(Math.hypot(moved[0]-rest[0],moved[1]-rest[1])>10);
 b.angle=0;const error=E.ik(c,end,moved);assert.ok(error<1);assert.ok(b.angle<=b.max);
 const i=E.vertices.findIndex(v=>v[0]===340&&v[1]===340),w=E.weights(c,i).lipUpper||0;
 assert.ok(E.paint(c,'lipUpper',340,340,35,.3)>0);assert.ok(E.weights(c,i).lipUpper>w);
 for(const a of Object.values(c.weights))assert.ok(Math.abs(Object.values(a).reduce((a,b)=>a+b,0)-1)<1e-8);
 assert.ok(E.moveVertex(c,i,342,342));assert.ok(!E.moveVertex(c,i,680,655));
 const g=E.grid(c,{yaw:1,pitch:1,roll:1,blinkL:1,jaw:1});assert.ok(g.triangles.every(t=>M.area(...t.map(i=>g.vertices[i]))>0));assert.ok(g.factor>0);
 assert.deepEqual(E.validate(c),c);
});
test('bounded secondary motion and reset',()=>{const c=E.defaults(),b=c.bones.find(b=>b.id==='hairL1');b.physics.enabled=true;b.physics.gravity=12;const p=E.spring();let x;for(let i=0;i<180;i++)x=p.step(c,i/60,1/60);assert.ok(Math.abs(x.hairL1)>1&&Math.abs(x.hairL1)<=25);c.physics=false;assert.equal(p.step(c,4,.016).hairL1,0);});
