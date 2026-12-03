const {test}=require('node:test');const assert=require('node:assert/strict');const P=require('../physics-rig.js'),M=require('../head-mesh.js'),data=require('../assets/rig.json');
const checks=function checks(P,M,data,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;};
 const opts={wind:0,breath:false,amount:1},sim=P.create();let s=sim.update(0,{},opts),peak=0,distinct=false;
 check(P.channels.every(k=>s[k]===0),'initial rest');
 for(let i=1;i<=240;i++){s=sim.update(i*1000/60,{yaw:i<15?1:0,pitch:i<12?.7:0,roll:i<20?.5:0},opts);peak=Math.max(peak,Math.abs(s.earring));distinct||=Math.abs(s.hair-s.earring)>.001;check(P.channels.every(k=>Number.isFinite(s[k])&&Math.abs(s[k])<=P.config[k][3]+1e-9),'bounded spring');}
 check(peak>.01&&distinct,'independent inertia');check(P.channels.every(k=>Math.abs(s[k])<.002),'settles');
 s=sim.update(500000,{yaw:1},opts);check(P.channels.every(k=>s[k]===0),'long pause reset');s=sim.update(500016,{yaw:1},{enabled:false});check(!P.active(s,'head')&&!P.active(s,'body'),'disable reset');
 const a=P.create(),b=P.create();a.update(0,{},opts);b.update(0,{},opts);for(let i=1;i<=120;i++)a.update(i*1000/120,{yaw:Math.sin(i/120)},opts);for(let i=1;i<=30;i++)b.update(i*1000/30,{yaw:Math.sin(i/30)},opts);check(Math.abs(a.update(1000,{},opts).hair-b.update(1000,{},opts).hair)<.015,'rate consistency');
 const max=Object.fromEntries(P.channels.map(k=>[k,P.config[k][3]]));max.breath=1.5;
 for(const view of ['portrait','full'])for(const group of ['head','body']){
  const c=M.profiles[view],r=data.views[view];check(P.offset(view,group,...r.pivot,max).every(v=>v===0),'neck anchor');
  for(const sign of [-1,1])for(const q of [.5,.75,1]){
   const motion=Object.fromEntries(Object.entries(max).map(([k,v])=>[k,v*sign])),pad=group==='head'?c.pad:12,hh=group==='head'?Math.max(...r.layers.filter(l=>l.group==='head').map(l=>l.y+l.h)):r.height;
   const p={...c,pad,cols:group==='head'?c.cols:16,rows:group==='head'?c.rows:20};for(const k of ['cx','cy','rx','ry','neckTop','neckBottom','shift','pad','radius'])p[k]*=q;
   p.extraOffset=(x,y)=>P.offset(view,group,x/q,y/q,motion).map(v=>v*q);
   for(const pose of [{yaw:0,pitch:0,roll:0},{yaw:1,pitch:-1,roll:1},{yaw:-1,pitch:1,roll:-1}]){
    const grid=M.makeGrid(Math.ceil((r.width+2*pad)*q),Math.ceil((hh+2*pad)*q),group==='head'?pose:{yaw:0,pitch:0,roll:0},p);
    check(grid.triangles.every(ids=>M.area(...ids.map(i=>grid.vertices[i]))>0),'nonflipped');check(grid.factor>=.3,'bounded deformation');
   }
  }
 }
 for(const [view,g,x,y] of [['full','body',115,155],['full','body',50,480],['portrait','head',482,292],['full','head',135,46],['portrait','head',350,260],['full','body',115,330]])check(P.offset(view,g,x,y,max).every(v=>v===0),'protected anchor '+view+' '+x+' '+y);
 check(P.offset('portrait','head',490,450,max)[0]>0,'earring tip');check(P.offset('full','body',15,330,max)[0]>0,'hem');
 check(P.signature(max,'body')!==P.signature({...max,tailL:0},'body'),'cache key');
 const breath=P.create();breath.update(0,{},opts);for(let i=1;i<=60;i++)s=breath.update(i*1000/60,{},{wind:0});check(s.breath>.9,'breathing');
 return n;
};
test('phase 5 bounded springs and shared mesh',()=>{assert.equal(checks(P,M,data,assert.ok),404);});
