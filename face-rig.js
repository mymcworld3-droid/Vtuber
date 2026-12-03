/* Phase 4: facial parameters, local texture deformation and rendering. */
const createYunhengFace=function faceFactory(){
 'use strict';
 const clamp=(x,a=0,b=1)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):0;
 const signed=['gazeXL','gazeYL','gazeXR','gazeYR','browL','browR'];
 const keys=['blinkL','blinkR','jaw','smile','gazeXL','gazeYL','gazeXR','gazeYR','browL','browR','round','wide','frown','smileL','smileR'];
 const zero=()=>Object.fromEntries(keys.map(k=>[k,0]));
 const get=(b,k)=>clamp(b?.[k]);
 function tracking(b){
   // L/R are the performer's anatomical sides; avatar is mirrored on screen.
   return {blinkL:clamp(get(b,'eyeBlinkLeft')*1.25),blinkR:clamp(get(b,'eyeBlinkRight')*1.25),
    gazeXL:clamp((get(b,'eyeLookOutLeft')-get(b,'eyeLookInLeft'))*1.6,-1,1),
    gazeXR:clamp((get(b,'eyeLookInRight')-get(b,'eyeLookOutRight'))*1.6,-1,1),
    gazeYL:clamp((get(b,'eyeLookDownLeft')-get(b,'eyeLookUpLeft'))*1.5,-1,1),
    gazeYR:clamp((get(b,'eyeLookDownRight')-get(b,'eyeLookUpRight'))*1.5,-1,1),
    browL:clamp(get(b,'browOuterUpLeft')+.5*get(b,'browInnerUp')-get(b,'browDownLeft'),-1,1),
    browR:clamp(get(b,'browOuterUpRight')+.5*get(b,'browInnerUp')-get(b,'browDownRight'),-1,1),
    jaw:clamp(get(b,'jawOpen')*1.55),round:clamp(Math.max(get(b,'mouthFunnel'),get(b,'mouthPucker'))*1.25),
    wide:clamp((get(b,'mouthStretchLeft')+get(b,'mouthStretchRight'))*.75),
    smile:clamp((get(b,'mouthSmileLeft')+get(b,'mouthSmileRight'))*.7),
    smileL:get(b,'mouthSmileLeft'),smileR:get(b,'mouthSmileRight'),frown:clamp((get(b,'mouthFrownLeft')+get(b,'mouthFrownRight'))*.7)};
 }
 function mix(a,b,t){return a+(b-a)*t;}
 function blend(live,preset,weight){const out={...live};for(const k of keys)if(Object.prototype.hasOwnProperty.call(preset,k))out[k]=clamp(mix(clamp(live[k],signed.includes(k)?-1:0,1),preset[k],clamp(weight)),signed.includes(k)?-1:0,1);return out;}
 function preset(name,t){return ({neutral:zero(),smile:{smile:.8,smileL:.8,smileR:.8,jaw:.13,frown:0,browL:.1,browR:.1,round:0},surprise:{jaw:.9,round:.8,blinkL:0,blinkR:0,browL:.8,browR:.8},blink:{blinkL:1,blinkR:1},talk:{jaw:.12+.72*Math.abs(Math.sin(t*5)),round:.35+.3*Math.sin(t*3),wide:.35},angry:{browL:-.85,browR:-.85,frown:.65,smile:0,smileL:0,smileR:0},wink:{blinkL:1,blinkR:0,smile:.5,smileL:.5,smileR:.5}})[name]||{};}
 function step(current,target,dt,smooth,strength){const out={};for(const k of [...keys,'yaw','pitch','roll']){const lo=signed.includes(k)||['yaw','pitch','roll'].includes(k)?-1:0;const v=clamp((target[k]||0)*strength,lo,1);const prev=clamp(current[k],lo,1);const retain=clamp(smooth,0,.95)*(k.startsWith('blink')?.55:1);const a=1-Math.pow(retain,clamp(dt,1,100)/16.667);out[k]=mix(prev,v,a);}return out;}
 function smooth(t){t=clamp(t);return t*t*(3-2*t);}
 // Inverse local mesh: pinned perimeter; iris region shifts within the eye,
 // eyelid band compresses independently; eyebrow patch bends without moving hair.
 function inverse(u,v,p){
   const w=(1-smooth((Math.abs(u)-.65)/.35))*(1-smooth((Math.abs(v)-.65)/.35));
   if(p.kind==='eye'){
     const blink=clamp(p.blink),gx=clamp(p.x,-1,1),gy=clamp(p.y,-1,1);
     const aperture=Math.exp(-3.2*u*u-5*v*v)*w*(1-blink);
     const x=u-gx*.22*aperture;
     const band=.45,comp=band*(1-.94*blink);
     const av=Math.abs(v),mapped=av<comp?av*band/Math.max(.02,comp):band+(av-comp)*(1-band)/(1-comp);
     return [x, mix(v,Math.sign(v)*mapped,w)-gy*.18*aperture];
   }
   if(p.kind==='brow')return [u,v+clamp(p.brow,-1,1)*.31*w];
   return [u,v];
 }
 function sample(src,w,h,x,y,out,i){
   x=clamp(x,0,w-1);y=clamp(y,0,h-1);
   const ix=Math.floor(x),iy=Math.floor(y),jx=Math.min(w-1,ix+1),jy=Math.min(h-1,iy+1),tx=x-ix,ty=y-iy;
   const a=(iy*w+ix)*4,b=(iy*w+jx)*4,c=(jy*w+ix)*4,d=(jy*w+jx)*4;
   const wa=(1-tx)*(1-ty)*src[a+3],wb=tx*(1-ty)*src[b+3],wc=(1-tx)*ty*src[c+3],wd=tx*ty*src[d+3],A=wa+wb+wc+wd;
   if(A<.001){out[i]=out[i+1]=out[i+2]=out[i+3]=0;return;}
   for(let k=0;k<3;k++)out[i+k]=(src[a+k]*wa+src[b+k]*wb+src[c+k]*wc+src[d+k]*wd)/A;out[i+3]=A;
 }
 function patch(src,dst,w,h,p){
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const u=(x+.5)*2/w-1,v=(y+.5)*2/h-1,[a,b]=inverse(u,v,p),i=(y*w+x)*4;
     sample(src,w,h,(a+1)*w/2-.5,(b+1)*h/2-.5,dst,i);
     // Elliptical feather; never cover external hairstyle or patch boundary.
     const r=Math.hypot(u,v);dst[i+3]*=1-smooth((r-.72)/.28);
   }
   return dst;
 }
 function mouthShape(s){
   const jaw=clamp(s.jaw),round=clamp(s.round),wide=clamp(s.wide),smile=clamp(s.smile),frown=clamp(s.frown);
   return {width:31*(1-.42*round+.24*wide+.09*smile),height:2+20*jaw+5*round+3*smile,left:4*smile+3*clamp(s.smileR)-5*frown,right:4*smile+3*clamp(s.smileL)-5*frown,alpha:clamp(Math.max(jaw*3,round*2,wide*2,smile*2,frown*2,clamp(s.smileL)*2,clamp(s.smileR)*2))};
 }

 // Phase 10: calibrated local replacements, no changes outside each patch.
 function eyeInverse(u,v,p){
   const blink=clamp(p.blink),gx=clamp(p.x,-1,1),gy=clamp(p.y,-1,1);
   const edge=(1-smooth((Math.abs(u)-.70)/.30))*(1-smooth((Math.abs(v)-.78)/.22));
   const iris=Math.exp(-5*u*u-8*v*v)*edge*(1-blink);
   // Close towards the lower lid. The upper lash, not the pupil, becomes the final line.
   const center=.13*blink, half=.46*(1-.90*blink);
   const srcCenter=-.27*blink, lo=-.49,hi=.49;
   let yy;
   if(v<center-half)yy=-1+(v+1)*(lo+1)/Math.max(.01,center-half+1);
   else if(v>center+half)yy=hi+(v-center-half)*(1-hi)/Math.max(.01,1-center-half);
   else {const t=(v-center)/Math.max(.01,half);yy=srcCenter+t*(t<0?srcCenter-lo:hi-srcCenter);}
   return [u-.16*gx*iris,mix(v,mix(v,yy,blink>.001?1:0),edge)-.11*gy*iris];
 }
 function refinedPatch(src,dst,w,h,p){
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const u=(x+.5)*2/w-1,v=(y+.5)*2/h-1,i=(y*w+x)*4;
     const r=Math.hypot(u,v),coverage=1-smooth((r-.83)/.17);
     if(p.kind==='mouth'){
       // Inpaint the original lip from adjacent skin along the local normal.
       const a=new Float64Array(4),b=new Float64Array(4);
       sample(src,w,h,x,h*.13,a,0);sample(src,w,h,x,h*.87,b,0);
       const t=smooth((v+.74)/1.48);
       const clear=(1-smooth((Math.abs(u)-.79)/.19))*(1-smooth((Math.abs(v)-.24)/.45));
       for(let k=0;k<3;k++)dst[i+k]=mix(a[k],b[k],t);
       dst[i+3]=src[i+3]*clear;
     }else{
       const [a,b]=p.kind==='eye'?eyeInverse(u,v,p):inverse(u,v,{...p,brow:clamp(p.brow,-1,1)*.65});
       sample(src,w,h,(a+1)*w/2-.5,(b+1)*h/2-.5,dst,i);
       dst[i+3]*=coverage;
     }
   }
   return dst;
 }
 function quality(mode,slow){return mode==='high'?1:mode==='low'?.5:slow?.5:.75;}
 function scaledProfile(c,q){const n={...c};for(const k of ['cx','cy','rx','ry','neckTop','neckBottom','shift','pad','radius'])n[k]=c[k]*q;n.cols=Math.max(8,Math.round(c.cols*q));n.rows=Math.max(8,Math.round(c.rows*q));return n;}
 const signature=(state,extra)=>extra+'|'+['yaw','pitch','roll',...keys].map(k=>Math.round((state[k]||0)*100)).join(',');
 return {keys,signed,zero,tracking,blend,preset,step,inverse,patch,eyeInverse,refinedPatch,mouthShape,quality,scaledProfile,signature};
};
const createYunhengFaceRenderer=function rendererFactory(F){
 const profiles={
  portrait:{eyes:[{x:265,y:278,a:-.32,w:76,h:45,side:'R'},{x:378,y:237,a:-.32,w:86,h:46,side:'L'}],brows:[{x:253,y:249,a:-.30,w:56,h:19,side:'R'},{x:378,y:207,a:-.30,w:72,h:22,side:'L'}],mouth:{x:349,y:344,a:-.30,w:86,h:44,q:1}},
  full:{eyes:[{x:111.5,y:36.7,a:-.12,w:14,h:10,side:'R'},{x:129,y:35.6,a:-.12,w:14,h:10,side:'L'}],brows:[{x:111,y:31,a:0,w:12,h:5,side:'R'},{x:129,y:30,a:0,w:12,h:5,side:'L'}],mouth:{x:120,y:48,a:0,w:14,h:9,q:.13}}
 };
 profiles.fallback=profiles.portrait;const sets={};
 function create(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 function make(source,p){const c=create(p.w,p.h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(p.w/2,p.h/2);ctx.rotate(-p.a);ctx.translate(-p.x,-p.y);ctx.drawImage(source,0,0);const out=create(p.w,p.h),o=out.getContext('2d');return {...p,src:ctx.getImageData(0,0,p.w,p.h).data,out,o,image:o.createImageData(p.w,p.h),key:''};}
 function init(view,source){const p=profiles[view];if(!p||!source)return;const m=make(source,p.mouth);F.refinedPatch(m.src,m.image.data,m.w,m.h,{kind:'mouth'});m.o.putImageData(m.image,0,0);sets[view]={eyes:p.eyes.map(v=>make(source,v)),brows:p.brows.map(v=>make(source,v)),mouth:m};}
 function part(ctx,p,params){const values=Object.values(params).filter(v=>typeof v==='number');if(values.every(v=>Math.abs(v)<.01))return;const key=JSON.stringify(params);if(key!==p.key){F.refinedPatch(p.src,p.image.data,p.w,p.h,params);p.o.putImageData(p.image,0,0);p.key=key;}ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.drawImage(p.out,-p.w/2,-p.h/2);ctx.restore();}
 function mouth(ctx,view,s){
   const m=F.mouthShape(s),p=sets[view].mouth;if(m.alpha<.015)return;
   const jaw=Math.max(0,Math.min(1,s.jaw||0)),round=Math.max(0,Math.min(1,s.round||0));
   const w=Math.min(31,m.width*.91),h=Math.min(15,1.4+jaw*13+round*3),left=m.left*.55,right=m.right*.55;
   // Replace the closed lip first; never draw a second mouth on top of it.
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.globalAlpha*=m.alpha;ctx.drawImage(p.out,-p.w/2,-p.h/2);ctx.scale(p.q,p.q);
   ctx.beginPath();ctx.moveTo(-w,-left);ctx.quadraticCurveTo(0,-h*.22,w,-right);
   if(jaw<.10&&round<.15){ctx.strokeStyle='#69404a';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.stroke();ctx.restore();return;}
   ctx.quadraticCurveTo(w*.62,h*.72,0,h);ctx.quadraticCurveTo(-w*.62,h*.72,-w,-left);ctx.closePath();
   ctx.fillStyle='#603641';ctx.fill();ctx.strokeStyle='#8e555d';ctx.lineWidth=.85;ctx.stroke();
   if(h>5.5){ctx.clip();if(jaw>.25&&round<.65){ctx.fillStyle='#f5e8e1';ctx.beginPath();ctx.ellipse(0,-.25,w*.76,Math.min(3.2,h*.24),0,0,Math.PI*2);ctx.fill();}
     ctx.fillStyle='#b96979';ctx.beginPath();ctx.ellipse(0,h*.98,w*.48,h*.34,0,0,Math.PI*2);ctx.fill();}
   ctx.restore();
 }
 function draw(view,ctx,s){const set=sets[view];if(!set)return;for(const p of set.brows)part(ctx,p,{kind:'brow',brow:s['brow'+p.side]||0});for(const p of set.eyes)part(ctx,p,{kind:'eye',blink:s['blink'+p.side]||0,x:s['gazeX'+p.side]||0,y:s['gazeY'+p.side]||0});mouth(ctx,view,s);}
 return {init,draw};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createYunhengFace();else{window.YunhengFace=createYunhengFace();window.YunhengFaceRenderer=createYunhengFaceRenderer(window.YunhengFace);}
