const {test}=require('node:test');const assert=require('node:assert/strict');const F=require('../face-rig.js');
const checks=function checks(F,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;};
 const t=F.tracking({eyeLookOutLeft:.8,eyeLookInRight:.8,eyeBlinkLeft:.9,browDownRight:.8,jawOpen:.5,mouthPucker:.7});
 check(t.gazeXL===1&&t.gazeXR===1,"mirrored gaze");check(t.blinkL===1&&t.blinkR===0,"independent blink");check(t.browR<0&&t.browL===0,"independent brows");check(t.round>0&&t.jaw>0,"mouth channels");
 check(F.tracking({eyeLookUpLeft:1}).gazeYL===-1,"vertical gaze");
 check(F.tracking({eyeLookOutRight:1}).gazeXR===-1,"right gaze");
 check(F.tracking({eyeLookInLeft:1}).gazeXL===-1,"left gaze");
 const z=F.zero(),b=F.blend({...z,gazeXL:.7,blinkR:.4},F.preset('smile',0),.5);check(b.gazeXL===.7&&b.blinkR===.4&&b.smile===.4,"blend preserves unselected channels");
 check(F.blend(z,F.preset('wink',0),1).blinkL===1,"wink");
 check(F.mouthShape({round:1}).width<F.mouthShape({wide:1}).width,"round vs wide");
 check(F.mouthShape({jaw:1}).height>F.mouthShape(z).height,"jaw");
 check(F.mouthShape({smileL:1}).right>F.mouthShape({smileL:1}).left,"asymmetric smile");
 for(const kind of ['eye','brow'])for(const x of [-1,0,1])for(const y of [-1,0,1])for(const blink of [0,.5,1]){
  const p={kind,x,y,blink,brow:x};for(const [u,v] of [[-1,0],[1,0],[0,-1],[0,1]]){const a=F.inverse(u,v,p);check(Math.abs(a[0]-u)<1e-8&&Math.abs(a[1]-v)<1e-8,"pinned boundary");}
  const a=F.inverse(.1,.1,p);check(a.every(Number.isFinite),"finite local mesh");
 }
 check(F.inverse(0,0,{kind:'eye',x:1,y:0,blink:0})[0]<0,"iris inverse shift");
 check(F.inverse(0,.1,{kind:'eye',x:0,y:0,blink:1})[1]>.1,"lid compression");
 const w=32,h=24,src=new Uint8ClampedArray(w*h*4),dst=new Uint8ClampedArray(src.length);for(let i=0;i<src.length;i+=4){src[i]=70;src[i+1]=40;src[i+2]=140;src[i+3]=255;}
 F.patch(src,dst,w,h,{kind:'eye',x:.7,y:.3,blink:.8});check(dst[3]===0&&dst[(12*w+16)*4+3]===255,"feather and opaque core");check(dst[(12*w+16)*4]===70,"no dark edge color");
 const one=F.step(z,{jaw:1},33.334,.65,1),two=F.step(F.step(z,{jaw:1},16.667,.65,1),{jaw:1},16.667,.65,1);check(Math.abs(one.jaw-two.jaw)<1e-10,"time-based smoothing");
 check(F.quality('high',true)===1&&F.quality('low',false)===.5&&F.quality('auto',true)===.5,"quality selection");
 check(F.signature(z,1)!==F.signature({...z,gazeXL:.3},1),"gaze invalidates cache");check(F.signature(z,1)!==F.signature(z,2),"revision invalidates cache");
 return n;
};
test('phase 4 facial tracking, local deformation, interpolation and cache',()=>{assert.equal(checks(F,assert.ok),290);});
