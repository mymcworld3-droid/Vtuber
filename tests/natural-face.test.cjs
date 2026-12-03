const {test}=require('node:test');const assert=require('node:assert/strict');const E=require('../rig-editor-core.js'),F=require('../face-rig.js'),M=require('../head-mesh.js');
test('portrait aperture closes completely, hair is not replaced, and mouth closure is continuous',()=>{
 for(const side of ['L','R']){const g=F.eyeGeometry['portrait'+side],w=side==='L'?86:76,h=side==='L'?46:45,src=new Uint8ClampedArray(w*h*4),dst=new Uint8ClampedArray(src.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;src.set([235,209,202,255],i);const span=F.apertureSpan(g,x+.5);if(span&&y+.5>=span[0]&&y+.5<=span[1])src.set([100,70,170,255],i);}
  let last=Infinity;for(let b=0;b<=1.0001;b+=.125){const m=F.naturalEye(src,dst,w,h,g,{blink:b,x:1,y:-1});assert.ok(m.visible<=last);last=m.visible;for(let i=0;i<m.hairMask.length;i++)if(m.hairMask[i])assert.equal(dst[i*4+3],0);if(b===1){assert.equal(m.visible,0);assert.equal(m.highlights,0);assert.ok(m.coverage.every(v=>v===0));}}
 }
 assert.equal(F.naturalMouth({jaw:0,round:1}).gap,0);assert.ok(F.naturalMouth({smile:1}).closed);let last=0;for(let jaw=0;jaw<=1.001;jaw+=.01){const m=F.naturalMouth({jaw,round:.5});assert.ok(m.gap>=last&&m.gap<=17);last=m.gap;}
});
test('portrait muscle chains and material-aware weights preserve normalized skin',()=>{
 const c=E.defaults(),a=E.matrices(c),b=E.matrices(c,{jaw:1,smile:.7,smileL:1,blinkL:1,roll:.5,pitch:.5},{breath:.8});
 assert.notDeepEqual(a.joints.cheekL,b.joints.cheekL);assert.notDeepEqual(a.skin.nose,b.skin.nose);assert.notDeepEqual(a.joints.jaw,b.joints.jaw);assert.notDeepEqual(a.joints.neck,b.joints.neck);assert.notDeepEqual(a.joints.sleeveL,b.joints.sleeveL);
 const i=E.vertices.findIndex(v=>v[0]===265&&v[1]===280);const sumFace=w=>Object.entries(w).filter(([id])=>c.bones.find(b=>b.id===id).group==='face').reduce((s,[,v])=>s+v,0);
 E.setMaterialField(null);const base=sumFace(E.weights(c,i));E.setMaterialField(()=>({front:.85,rear:0}));assert.ok(sumFace(E.weights(c,i))<base);E.setMaterialField(null);
 for(let i=0;i<c.vertices.length;i++){const w=E.weights(c,i);assert.ok(Math.abs(Object.values(w).reduce((a,b)=>a+b,0)-1)<1e-9);}
 for(const yaw of [-1,0,1])for(const pitch of [-1,1])for(const roll of [-1,1]){const g=E.grid(c,{yaw,pitch,roll,jaw:1,smile:1,blinkL:1});assert.ok(g.factor>0&&g.triangles.every(t=>M.area(...t.map(i=>g.vertices[i]))>0));}
});
