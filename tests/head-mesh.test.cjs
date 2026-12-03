const {test}=require('node:test');const assert=require('node:assert/strict');const M=require('../head-mesh.js');const data=require('../assets/rig.json');
const runChecks=function runChecks(M,data,assert){
  let n=0,minFactor=1;const check=(x,msg)=>{assert(x,msg);n++;};
  for(const [name,c] of Object.entries(M.profiles)){
    const rig=data.views[name],w=rig.width+2*c.pad,h=Math.max(...rig.layers.filter(l=>l.group==="head").map(l=>l.y+l.h))+2*c.pad;
    for(const yaw of [-1,-.5,0,.5,1])for(const pitch of [-1,0,1])for(const roll of [-1,0,1]){
      const p={yaw,pitch,roll},g=M.makeGrid(w,h,p,c);minFactor=Math.min(minFactor,g.factor);
      check(g.triangles.every(ids=>M.area(...ids.map(i=>g.vertices[i]))>1e-5),name+" no inverted mesh "+JSON.stringify(p));
      const fixed=M.point(c.cx,c.neckBottom,p,c);check(fixed[0]===c.cx&&fixed[1]===c.neckBottom,name+" neck fixed");
    }
    const q=M.point(c.cx,c.cy,{yaw:1,pitch:0,roll:0},c),q2=M.point(c.cx+c.rx*.7,c.cy,{yaw:1,pitch:0,roll:0},c);
    check(q[0]>c.cx&&Math.abs((q[0]-c.cx)-(q2[0]-c.cx-c.rx*.7))>.1,name+" nonuniform yaw");
    check(M.point(c.cx,c.cy,{yaw:0,pitch:1,roll:0},c)[1]>c.cy,name+" pitch");
    check(M.point(c.cx+c.rx*.5,c.cy,{yaw:0,pitch:0,roll:1},c)[1]>c.cy,name+" roll");
    const g=M.makeGrid(w,h,{yaw:0,pitch:0,roll:0},c);check(g.vertices.every(v=>Math.abs(v.X-v.x)<1e-8&&Math.abs(v.Y-v.y)<1e-8),name+" identity");
  }
  check(minFactor>=.4,"extreme pose retains meaningful movement");
  check(M.isNeutral(M.normalize({yaw:NaN,pitch:Infinity,roll:0})),"invalid input normalized");
  const w=64,h=48,c={cx:32,cy:22,rx:25,ry:22,neckTop:35,neckBottom:45,shift:3,tilt:.18,pad:0,rows:8,cols:8,seam:[5,5,59,43],radius:4};
  const src=new Uint8ClampedArray(w*h*4);for(let i=0;i<src.length;i+=4){src[i]=i%251;src[i+1]=100;src[i+2]=220;src[i+3]=255;}
  const dst=new Uint8ClampedArray(src.length);M.warp(src,dst,w,h,M.makeGrid(w,h,{yaw:0,pitch:0,roll:0},c));check(src.every((v,i)=>v===dst[i]),"identity raster byte exact");
  M.warp(src,dst,w,h,M.makeGrid(w,h,{yaw:.8,pitch:.5,roll:.3},c));let gaps=0;for(let y=12;y<35;y++)for(let x=12;x<52;x++)if(dst[(y*w+x)*4+3]!==255)gaps++;check(gaps===0,"opaque interior no triangle cracks");
  const body=new Uint8ClampedArray(src.length),hh=new Uint8ClampedArray(src.length);body.set([10,20,30,255],(20*w+30)*4);hh.set([220,130,100,255],(20*w+31)*4);
  const under=M.underpaint(body,hh,w,h,c);check(under[(20*w+31)*4+3]>0&&under[(20*w+32)*4+3]===0,"underpaint only neutral head coverage");
  return {assertions:n,minFactor};
};
test('phase 3 mesh, neck anchor, identity and crack-free sampling',()=>{const r=runChecks(M,data,assert.ok);assert(r.assertions>=190);});
