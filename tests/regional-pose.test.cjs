const {test}=require('node:test');const assert=require('node:assert/strict');const M=require('../head-mesh.js'),F=require('../face-rig.js'),data=require('../assets/rig.json');
test('phase 12 keyframe interpolation and regional relief',()=>{
 for(const axis of ['yaw','pitch','roll']){
  M.keys.forEach((k,i)=>assert.ok(Math.abs(M.interpolate(axis,k)-M.angles[axis][i])<1e-12));
  for(const k of [-.5,0,.5]){const e=1e-5,a=M.interpolate(axis,k-e),b=M.interpolate(axis,k),c=M.interpolate(axis,k+e);assert.ok(Math.abs((b-a)-(c-b))<1e-8);}
  assert.equal(M.interpolate(axis,Infinity),0);assert.equal(M.interpolate(axis,9),M.angles[axis][4]);
 }
 for(const [view,c] of Object.entries(M.profiles)){
  const points=Object.fromEntries(M.regions[view].map(([k,x,y])=>[k,[x,y]]));
  assert.ok(M.regionalDepth(...points.nose,c)>M.regionalDepth(...points.templeR,c));
  assert.ok(M.regionalDepth(...points.nose,c)>M.regionalDepth(...points.cheekR,c));
  const p={yaw:.8,pitch:.5,roll:.3};
  for(const [x,y] of Object.values(points)){
   const neutral=M.point(x,y,{yaw:0,pitch:0,roll:0},c);assert.ok(Math.hypot(neutral[0]-x,neutral[1]-y)<1e-9);
   const d=M.point(x,y,p,c);assert.ok(d.every(Number.isFinite));
   for(const q of [.5,.75]){const z=M.point(x*q,y*q,p,F.scaledProfile(c,q));assert.ok(Math.hypot(z[0]-d[0]*q,z[1]-d[1]*q)<1e-8);}
  }
  for(const x of [c.cx-c.rx,c.cx,c.cx+c.rx])assert.deepEqual(M.point(x,c.neckBottom,p,c),[x,c.neckBottom]);
  const v=data.views[view],h=Math.max(...v.layers.filter(l=>l.group==='head').map(l=>l.y+l.h));
  for(const q of [.5,.75,1])for(const yaw of [-1,-.5,0,.5,1])for(const pitch of [-1,0,1])for(const roll of [-1,0,1]){
    const g=M.makeGrid(Math.ceil((v.width+2*c.pad)*q),Math.ceil((h+2*c.pad)*q),{yaw,pitch,roll},F.scaledProfile({...c,cols:view==='full'?22:30,rows:view==='full'?18:26},q));assert.ok(g.factor>=.4);assert.ok(g.triangles.every(ids=>M.area(...ids.map(i=>g.vertices[i]))>0));
  }
 }
});
test('phase 12 material mask sampling is bounded and continuous',()=>{
 const w=32,h=24,a=new Uint8ClampedArray(w*h*4),b=new Uint8ClampedArray(a.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)(x<16?a:b)[(y*w+x)*4+3]=255;
 const field=M.materialField(a,b,w,h,4,4);
 assert.ok(field(4,12).front>field(4,12).rear);assert.ok(field(28,12).rear>field(28,12).front);
 for(let y=0;y<h;y+=.5)for(let x=0;x<w;x+=.5){const f=field(x,y);assert.ok(f.front>=0&&f.rear>=0&&f.front+f.rear<=1+1e-12);}
 const a0=field(16-1e-5,12),a1=field(16+1e-5,12);assert.ok(Math.abs(a0.front-a1.front)<1e-4);
 assert.deepEqual(field(-1,0),{front:0,rear:0});
});
