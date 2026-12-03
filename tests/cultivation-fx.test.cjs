const {test}=require('node:test');const assert=require('node:assert/strict');const {core,renderer,studio}=require('../cultivation-fx.js');
const checks=function checks(C,R,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;},s=C.create();let f=s.tick(0);check(f.tech===0&&f.battle===0,'daily quiet');check(!s.setMode('invalid'),'invalid mode');check(!s.burst(1),'daily no burst');check(s.setMode('tech'),'tech mode');
 for(let i=1;i<=60;i++){f=s.tick(i*16.667,{intensity:1});check(f.tech>=0&&f.tech<=1&&f.battle===0,'tech blend bounds');}check(f.tech>.99,'tech fade reaches target');check(s.setMode('battle'),'battle');
 for(let i=61;i<=120;i++)f=s.tick(i*16.667,{intensity:1});check(f.battle>.99,'battle crossfade');check(s.burst(2010),'burst accepted');check(!s.burst(2020),'cooldown');f=s.tick(2500);check(f.burst>0&&f.burst<1,'burst ongoing');f=s.tick(3600);check(f.burst===null,'burst ends');check(s.burst(3900),'burst after cooldown');s.setMode('tech');s.setMode('battle');check(!s.burst(4000),'mode switching cannot bypass cooldown');
 s.setMode('daily');for(let i=1;i<=100;i++)f=s.tick(3900+i*16.667);check(f.burst===null&&f.tech===0&&f.battle===0,'daily clears');s.setEnabled(false);f=s.tick(6000);check(!f.enabled&&f.tech===0&&!s.burst(6001),'disabled');s.setEnabled(true);s.setMode('battle');s.tick(6010);f=s.tick(6026);const t=f.time;s.pause();f=s.tick(99999);check(f.time===t&&f.burst===null,'pause no jumps');
 for(const w of [320,540,1024,1920])for(const h of [320,720,1080])for(const view of ['portrait','full']){
  const l=C.layout(w,h,view);check(l.r<=w*.43&&l.r<=h*.39,'layout');
  for(let i=0;i<20;i++){const p=C.orbit(l,i*.5);check(p.alpha>=0&&p.alpha<=1&&p.z>=-1&&p.z<=1&&Number.isFinite(p.x+p.y+p.angle),'orbit');const a=C.particle(i,l,i*.5);check(a.alpha>=0&&a.alpha<=1&&Number.isFinite(a.x+a.y),'particle');}
 }
 check(C.quality('auto',360)==='low'&&C.quality('auto',900)==='medium'&&C.quality('auto',1200)==='high','responsive quality');check(C.quality('high',1920,false,true)==='low'&&C.quality('auto',1920,true)==='low','adaptive/reduced');
 const px=new Uint8ClampedArray(680*655*4),i=(400*680+300)*4,j=(300*680+300)*4,k=(400*680+301)*4;px.set([30,190,240,255],i);px.set([30,190,240,255],j);px.set([210,180,150,255],k);const mask=C.energyMask(px,680,655,'portrait');check(mask.count===1&&mask.pixels[i+3]>0&&mask.pixels[j+3]===0&&mask.pixels[k+3]===0,'original cyan torso mask');
 const ops={save:0,restore:0,draw:0},grad={addColorStop(p){check(p>=0&&p<=1,'gradient range');}},ctx={globalAlpha:1,save(){ops.save++;},restore(){ops.restore++;},translate(){},rotate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},arc(x,y,r){assert(Number.isFinite(x+y+r)&&r>0,'valid arc');},stroke(){ops.draw++;},fill(){ops.draw++;},fillRect(){},fillText(){},createLinearGradient(){return grad;}};
 const l=C.layout(900,700),b=C.budgets.low;
 for(let i=0;i<40;i++){const ss={tech:1,battle:1,time:i*.25,burst:.4,enabled:true,reduced:i%2===0},back=R.draw(ctx,l,ss,b,false),front=R.draw(ctx,l,ss,b,true);check(back.particles+front.particles<=b.particles,'particle budget');check(back.swords+front.swords<=1,'exclusive sword depth');check(back.talismans+front.talismans<=4,'talisman budget');}
 check(ops.draw>0&&ops.save===ops.restore,'render context balance');return n;
};
const studioChecks=function studioChecks(C,R,S,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;};let clears=0,draws=0,reads=0;
 const make=()=>{const ctx={globalAlpha:1,setTransform(){},clearRect(){clears++;},save(){},restore(){},translate(){},rotate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},arc(){},stroke(){draws++;},fill(){draws++;},fillRect(){},fillText(){},drawImage(){draws++;},createLinearGradient(){return {addColorStop(){}};},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},getImageData(x,y,w,h){reads++;return this.createImageData(w,h);},putImageData(){}};return {width:0,height:0,getContext(){return ctx;}};};
 const win={createElement:make,getElementById:()=>({textContent:''})};
 const studio=new Function('document','performance','C','R','return ('+S.toString()+')(C,R);')(win,{now:()=>0},C,R),back=make(),front=make(),body=make();body.width=230;body.height=497;
 studio.tick(0,360,640,'full',back,front,3);check(back.width===360&&front.height===640,'mobile DPR cap');const idle=clears;studio.tick(100,360,640,'full',back,front,3);check(clears===idle,'daily skips paint');
 studio.setMode('battle');for(let i=1;i<=70;i++)studio.tick(100+i*16.667,360,640,'full',back,front,3);
 check(studio.mode==='battle'&&draws>0,'studio paints');check(studio.burst(1300),'studio burst');studio.attached(back.getContext(), 'full',body,1300);studio.attached(back.getContext(),'full',body,1320);check(reads===1,'mask read once');
 studio.setMode('daily');for(let i=1;i<=100;i++)studio.tick(1300+i*16.667,360,640,'full',back,front,3);check(studio.snapshot.tech===0,'fade complete');const done=clears;studio.tick(4000,360,640,'full',back,front,3);check(clears===done,'daily stops repaint after fade');
 studio.configure({quality:'high'});studio.tick(4050,360,640,'full',back,front,3);check(back.width===630,'explicit high DPR');studio.configure({reduced:true});studio.tick(4100,360,640,'full',back,front,3);check(back.width===360,'reduced overrides high');
 studio.configure({enabled:false});studio.tick(4200,360,640,'full',back,front,3);check(!studio.snapshot.enabled,'off clears');return n;
};
test('phase 6 state, depth, particles and mask',()=>{assert.equal(checks(core,renderer,assert.ok),1493);});
test('phase 6 canvas lifecycle and mobile budget',()=>{assert.equal(studioChecks(core,renderer,studio,assert.ok),10);});
