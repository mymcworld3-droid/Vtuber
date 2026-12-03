const {test}=require('node:test');const assert=require('node:assert/strict');const M=require('../head-mesh.js');
test('skeletal hierarchy, inverse bind, normalized skin and child motion',()=>{
 for(const [view,c] of Object.entries(M.profiles)){
  const bones=M.skeleton(view),rest=M.boneMatrices(view,{}),move=M.boneMatrices(view,{yaw:.8,pitch:.3,roll:.2},{strandL:.3,earring:.2,tailL:.3});
  assert.equal(new Set(bones.map(b=>b.id)).size,bones.length);assert.ok(bones.length>=30);
  for(const b of bones){assert.deepEqual(rest.joints[b.id],[b.x,b.y]);assert.deepEqual(rest.skin[b.id],[1,0,0,1,0,0]);if(b.parent)assert.ok(bones.findIndex(x=>x.id===b.parent)<bones.indexOf(b));}
  for(let x=c.cx-c.rx;x<=c.cx+c.rx;x+=c.rx/9)for(let y=c.cy-c.ry;y<=c.neckBottom+20;y+=c.ry/9){
   const w=M.skinWeights(view,x,y,'head');assert.ok(Math.abs(Object.values(w).reduce((a,b)=>a+b,0)-1)<1e-10);assert.ok(Object.values(w).every(v=>v>=0));
   const p=M.skinPoint(view,x,y,'head',rest);assert.ok(Math.hypot(p[0]-x,p[1]-y)<1e-9);
  }
  assert.deepEqual(M.skinWeights(view,c.cx,c.neckBottom,'head').neck,1);
  assert.notDeepEqual(move.joints.head,rest.joints.head);assert.notDeepEqual(move.joints.hairL2,rest.joints.hairL2);
  const a=M.boneMatrices(view,{}, {strandL:0}),b=M.boneMatrices(view,{}, {strandL:.3});assert.notDeepEqual(a.joints.hairL2,b.joints.hairL2);assert.deepEqual(a.joints.head,b.joints.head);
  const off=M.bodyOffset(view,{sleeveL:.2,tailL:.3}),p=off(view==='full'?48:90,view==='full'?275:585);assert.ok(Math.hypot(...p)>.01);
 }
});
