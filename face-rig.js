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
   const srcCenter=-.27*blink, lo=-.46,hi=.46;
   let yy;
   if(v<center-half)yy=-1+(v+1)*(lo+1)/Math.max(.01,center-half+1);
   else if(v>center+half)yy=hi+(v-center-half)*(1-hi)/Math.max(.01,1-center-half);
   else {const t=(v-center)/Math.max(.01,half);yy=srcCenter+t*(t<0?srcCenter-lo:hi-srcCenter);}
   return [u-.16*gx*iris,mix(v,yy,edge)-.11*gy*iris];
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

 function inside(x,y,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
 const eyeGeometry={
  portraitR:{ap:[[16,22],[22,16],[33,15],[48,16],[59,21],[58,28],[53,33],[39,36],[28,34],[20,30]],iris:[46,24,13,16],pupil:[48,23,4.3,7],hair:[[[0,0],[8,0],[10,16],[13,22],[12,35],[18,45],[0,45]],[[58,0],[66,0],[76,17],[76,45],[66,45],[64,30],[60,19]],[[17,0],[22,0],[24,12],[27,16],[21,16],[18,10]]]},
  portraitL:{ap:[[16,24],[25,18],[36,15],[53,15],[67,19],[72,23],[66,29],[55,33],[39,34],[26,32]],iris:[46,23,15,16],pupil:[46,21,4.6,7],hair:[[[59,0],[65,0],[69,11],[79,21],[74,24],[67,17],[62,10]],[[0,0],[10,0],[5,16],[0,23]],[[83,0],[86,0],[86,46],[77,46],[80,30],[82,20]]]},
  fullR:{ap:[[2,5],[4,3],[9,3],[11,5],[9,7],[5,8]],iris:[7.5,5,2.5,3.2],pupil:[7.7,4.5,.85,1.2],hair:[]},
  fullL:{ap:[[2,5],[4,3],[10,3],[12,5],[10,7],[5,7]],iris:[7,5,2.6,3.2],pupil:[7,4.4,.85,1.2],hair:[]}
 };
 function eyeLayers(src,w,h,g){
  const layers=Object.fromEntries(['sclera','iris','pupil','upperLid','lowerLid','hairOccluder','skin'].map(k=>[k,new Uint8ClampedArray(src.length)]));
  const [cx,cy,rx,ry]=g.iris,[px,py,prx,pry]=g.pupil;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4,X=x+.5,Y=y+.5;
   const hair=g.hair.some(p=>inside(X,Y,p)),ap=inside(X,Y,g.ap);
   const iris=((X-cx)/rx)**2+((Y-cy)/ry)**2<=1;
   const pupil=((X-px)/prx)**2+((Y-py)/pry)**2<=1;
   const k=hair?'hairOccluder':ap?(iris?(pupil?'pupil':'iris'):'sclera'):(Y<cy?'upperLid':'lowerLid');
   layers[k].set(src.subarray(i,i+4),i);
   // Reconstruct hidden sclera under iris from original whites and a soft shadow.
   // This is a bounded local approximation; not a hand-painted hidden eye.
   if(ap&&!hair){
    const shade=1-.19*Math.max(0,1-(Y-g.ap[1][1])/Math.max(1,ry));
    const j=i;layers.skin[j]=Math.round(250*shade);layers.skin[j+1]=Math.round(238*shade);layers.skin[j+2]=Math.round(247*shade);layers.skin[j+3]=src[i+3];
   }
  }
  return layers;
 }

 // Natural portrait eyelids. A column-wise aperture is defined by the registered
 // original eye polygon. The lid is a true coverage mask, not just compression.
 function apertureSpan(g,x){
   const hits=[];for(let i=0;i<g.ap.length;i++){const a=g.ap[i],b=g.ap[(i+1)%g.ap.length];if((a[0]<=x&&x<b[0])||(b[0]<=x&&x<a[0]))hits.push(a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0]));}
   return hits.length>=2?[Math.min(...hits),Math.max(...hits)]:null;
 }
 function naturalEye(src,dst,w,h,g,p){
   dst.fill(0);const blink=clamp(p.blink),closure=smooth(blink),open=1-closure;
   const dx=clamp(p.x,-1,1)*w*.075,dy=clamp(p.y,-1,1)*h*.07;
   const iris=g.iris,upper=new Float64Array(4),lower=new Float64Array(4),color=new Float64Array(4);
   const coverage=new Uint8Array(w*h),hairMask=new Uint8Array(w*h);let visible=0,highlights=0;
   const ellipse=(x,y)=>((x-iris[0])/iris[2])**2+((y-iris[1])/iris[3])**2;
   function skin(x,y,dir,out){
     // Select the first plausible original skin sample outside the eye and hair.
     let best=-Infinity;for(let d=1;d<=8;d++){const yy=clamp(Math.round(y+dir*d),0,h-1),xx=clamp(Math.floor(x),0,w-1),i=(yy*w+xx)*4;
       if(g.hair.some(poly=>inside(xx+.5,yy+.5,poly)))continue;
       const R=src[i],G=src[i+1],B=src[i+2],warm=R-G>=3&&R-B>=4;
       const score=(warm?80:0)+2*(R-B)+.6*(R-G)+R*.12-d*2;if(src[i+3]>230&&R>135&&score>best){best=score;out.set(src.subarray(i,i+4));}}
     if(best===-Infinity)sample(src,w,h,x-.5,clamp(y+dir*3,0,h-1),out,0);
   }
   for(let x=0;x<w;x++){
     const X=x+.5,span=apertureSpan(g,X);if(!span)continue;
     const [top,bottom]=span,center=top+.64*(bottom-top),lo=center+(top-center)*open,hi=center+(bottom-center)*open;
     skin(X,top-2,-1,upper);skin(X,bottom+2,1,lower);
     for(let y=0;y<h;y++){
       const Y=y+.5,i=(y*w+x)*4,k=y*w+x,hair=g.hair.some(poly=>inside(X,Y,poly));
       if(hair){hairMask[k]=1;continue;}
       const edge=Math.max(top-Y,Y-bottom,0),margin=2.2*closure,feather=1-smooth(Math.max(0,edge-margin)/3.2);if(feather<=0)continue;
       // Interior eye pixels are only drawn within the shrinking aperture.
       // A closed eye has exactly zero ocular coverage, including highlights.
       const insideOpen=open>1e-5&&Y>=lo&&Y<=hi&&bottom-top>.25;
       const t=smooth((Y-top)/Math.max(1,bottom-top));
       for(let j=0;j<3;j++)color[j]=mix(upper[j],lower[j],t);
       if(insideOpen){
         const sy=top+(Y-lo)/Math.max(.0001,hi-lo)*(bottom-top),sx=X-dx,iy=sy-dy;
         const sourceSpan=apertureSpan(g,sx),valid=sourceSpan&&iy>=sourceSpan[0]&&iy<=sourceSpan[1]&&!g.hair.some(poly=>inside(sx,iy,poly));
         // Move original iris, pupil and reflected highlights together, clipped to eyelids.
         if(valid&&ellipse(sx,iy)<=1){sample(src,w,h,sx-.5,iy-.5,color,0);if(color[0]>195&&color[1]>180&&color[2]>195)highlights++;}
         else if(ellipse(X,sy)>1){sample(src,w,h,X-.5,sy-.5,color,0);}
         else {const shade=1-.12*(1-t);color[0]=246*shade;color[1]=235*shade;color[2]=246*shade;}
         coverage[k]=255;visible++;
       }
       // Upper lash follows the lid. At complete closure use one thin joined line.
       const line=closure*smooth(1-Math.abs(Y-lo)/1.35);
       if(line>0){const lash=[91,68,99];for(let j=0;j<3;j++)color[j]=mix(color[j],lash[j],line);}
       const influence=insideOpen?Math.max(closure,Math.min(1,Math.hypot(dx,dy)/2)):closure;
       for(let j=0;j<3;j++)dst[i+j]=mix(src[i+j],color[j],influence);
       dst[i+3]=src[i+3]*feather;
     }
   }
   return {coverage,hairMask,visible,highlights};
 }
 function naturalMouth(s){
   const m=mouthShape(s),jaw=clamp(s.jaw),round=clamp(s.round);
   // Jaw, not rounding alone, determines whether the lips actually separate.
   const gap=14*smooth((jaw-.035)/.84)+3*round*smooth((jaw-.035)/.3);
   return {width:Math.min(35,m.width*.91),gap,upper:-gap*.22,lower:gap*.78,left:m.left*.55,right:m.right*.55,alpha:m.alpha,closed:gap<.18};
 }
 function splitPatch(src,w,h,split){const a=new Uint8ClampedArray(src.length),b=new Uint8ClampedArray(src.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;(split(x,y)?a:b).set(src.subarray(i,i+4),i);}return [a,b];}
 function quality(mode,slow){return mode==='high'?1:mode==='low'?.5:slow?.5:.75;}
 function scaledProfile(c,q){const n={...c};for(const k of ['cx','cy','rx','ry','neckTop','neckBottom','shift','pad','radius'])n[k]=c[k]*q;n.cols=Math.max(8,Math.round(c.cols*q));n.rows=Math.max(8,Math.round(c.rows*q));return n;}
 const signature=(state,extra)=>extra+'|'+['yaw','pitch','roll',...keys].map(k=>Math.round((state[k]||0)*100)).join(',');
 function animatedEyeLayers(pixels,w,h,g,blink){
 const result=Object.fromEntries(['upperLid','lowerLid','aperture','occluder'].map(k=>[k,new Uint8ClampedArray(pixels.length)]));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(!pixels[i+3])continue;
  const X=x+.5,Y=y+.5,[u,v]=eyeInverse(X*2/w-1,Y*2/h-1,{blink,x:0,y:0}),sx=(u+1)*w/2,sy=(v+1)*h/2;
  const k=g.hair.some(p=>inside(X,Y,p))?'occluder':inside(sx,sy,g.ap)?'aperture':sy<g.iris[1]?'upperLid':'lowerLid';
  result[k].set(pixels.subarray(i,i+4),i);
 }return result;
 }
 return {keys,signed,zero,tracking,blend,preset,step,inverse,patch,eyeInverse,refinedPatch,eyeGeometry,eyeLayers,naturalEye,naturalMouth,apertureSpan,animatedEyeLayers,splitPatch,mouthShape,quality,scaledProfile,signature};
};
const createYunhengFaceRenderer=function rendererFactory(F){
 const profiles={
  portrait:{eyes:[{x:265,y:278,a:-.32,w:76,h:45,side:'R'},{x:378,y:237,a:-.32,w:86,h:46,side:'L'}],brows:[{x:253,y:249,a:-.30,w:56,h:19,side:'R'},{x:378,y:207,a:-.30,w:72,h:22,side:'L'}],mouth:{x:349,y:344,a:-.30,w:86,h:44,q:1}},
  full:{eyes:[{x:111.5,y:36.7,a:-.12,w:14,h:10,side:'R'},{x:129,y:35.6,a:-.12,w:14,h:10,side:'L'}],brows:[{x:111,y:31,a:0,w:12,h:5,side:'R'},{x:129,y:30,a:0,w:12,h:5,side:'L'}],mouth:{x:120,y:48,a:0,w:14,h:9,q:.13}}
 };
 profiles.fallback=profiles.portrait;const sets={};
 function create(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 function make(source,p){const c=create(p.w,p.h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(p.w/2,p.h/2);ctx.rotate(-p.a);ctx.translate(-p.x,-p.y);ctx.drawImage(source,0,0);const out=create(p.w,p.h),o=out.getContext('2d');return {...p,src:ctx.getImageData(0,0,p.w,p.h).data,out,o,image:o.createImageData(p.w,p.h),key:''};}
 function texture(w,h,pixels){const c=create(w,h),x=c.getContext('2d'),im=x.createImageData(w,h);im.data.set(pixels);x.putImageData(im,0,0);return c;}
 function eye(source,p,view){const e=make(source,p),g=F.eyeGeometry[(view==='full'?'full':'portrait')+p.side],layers=F.eyeLayers(e.src,e.w,e.h,g);
   e.geometry=g;e.hairPixels=layers.hairOccluder;e.layers=Object.fromEntries(Object.entries(layers).map(([k,v])=>[k,texture(e.w,e.h,v)]));e.animated=Object.fromEntries(['upperLid','lowerLid','aperture','occluder'].map(k=>[k,create(e.w,e.h)]));e.gaze=create(e.w,e.h);e.gazeCtx=e.gaze.getContext('2d');return e;}
 function init(view,source){const p=profiles[view];if(!p||!source)return;const m=make(source,p.mouth);F.refinedPatch(m.src,m.image.data,m.w,m.h,{kind:'mouth'});m.o.putImageData(m.image,0,0);sets[view]={eyes:p.eyes.map(v=>eye(source,v,view)),brows:p.brows.map(v=>make(source,v)),mouth:m};}
 function gaze(p,params){
   const c=p.gazeCtx,g=p.geometry,l=p.layers,blink=Math.max(0,Math.min(1,params.blink||0));
   const strength=(1-blink)**2,dx=(params.x||0)*p.w*.075,dy=(params.y||0)*p.h*.075;
   c.clearRect(0,0,p.w,p.h);c.save();c.beginPath();g.ap.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();
   c.drawImage(l.skin,0,0);c.drawImage(l.sclera,0,0);
   c.drawImage(l.iris,dx,dy);c.drawImage(l.pupil,dx,dy);c.drawImage(l.hairOccluder,0,0);c.restore();
   return strength;
 }
 function part(ctx,p,params){if(p.geometry&&params.natural){
   const key=JSON.stringify(params);if(key!==p.key){p.naturalStats=F.naturalEye(p.src,p.image.data,p.w,p.h,p.geometry,params);p.o.putImageData(p.image,0,0);p.key=key;}
   if(Math.abs(params.blink)+Math.abs(params.x)+Math.abs(params.y)<.005)return;
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.drawImage(p.out,-p.w/2,-p.h/2);ctx.restore();return;
 }const values=Object.values(params).filter(v=>typeof v==='number');if(values.every(v=>Math.abs(v)<.01))return;const key=JSON.stringify(params);if(key!==p.key){F.refinedPatch(p.src,p.image.data,p.w,p.h,p.geometry?{...params,x:0,y:0}:params);
 if(p.geometry){
  const pixels=p.image.data;for(let i=0;i<pixels.length;i+=4)if(p.hairPixels[i+3]){pixels[i]=p.src[i];pixels[i+1]=p.src[i+1];pixels[i+2]=p.src[i+2];}
  const parts=F.animatedEyeLayers(pixels,p.w,p.h,p.geometry,params.blink||0);p.o.clearRect(0,0,p.w,p.h);
  for(const [name,data] of Object.entries(parts)){const c=p.animated[name],x=c.getContext('2d'),im=x.createImageData(p.w,p.h);im.data.set(data);x.putImageData(im,0,0);p.o.drawImage(c,0,0);}
  if(Math.abs(params.x)+Math.abs(params.y)>.015){const a=gaze(p,params);p.o.save();p.o.globalAlpha=a*Math.min(1,Math.hypot(params.x,params.y)*1.5);p.o.drawImage(p.gaze,0,0);p.o.restore();}
 }else p.o.putImageData(p.image,0,0);p.key=key;}ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.drawImage(p.out,-p.w/2,-p.h/2);ctx.restore();}
 function mouth(ctx,view,s,natural=false){
   const m=F.mouthShape(s),p=sets[view].mouth;if(m.alpha<.015)return;
   const jaw=Math.max(0,Math.min(1,s.jaw||0)),round=Math.max(0,Math.min(1,s.round||0));
   const geometry=natural?F.naturalMouth(s):null,w=geometry?geometry.width:Math.min(35,m.width*.91),h=geometry?geometry.gap:Math.min(16,1.4+jaw*13+round*3),left=m.left*.55,right=m.right*.55;
   if(!p.layers)p.layers=Object.fromEntries(['upperLip','lowerLip','cavity','teeth','tongue'].map(k=>[k,create(p.w*2,p.h*2)]));
   function shape(c){c.beginPath();c.moveTo(-w,-left);c.quadraticCurveTo(0,-h*.22,w,-right);c.quadraticCurveTo(w*.62,h*.72,0,h);c.quadraticCurveTo(-w*.62,h*.72,-w,-left);c.closePath();}
   const closed=geometry?geometry.closed:jaw<.10&&round<.15;
   for(const [name,layer] of Object.entries(p.layers)){const c=layer.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,layer.width,layer.height);c.save();c.translate(layer.width/2,layer.height/2);c.scale(2*p.q,2*p.q);
     if(name==='upperLip'){c.beginPath();c.moveTo(-w,-left);c.quadraticCurveTo(0,-h*.22,w,-right);c.strokeStyle=closed?'#69404a':'#8e555d';c.lineWidth=closed?1.6:.85;c.lineCap='round';c.stroke();}
     else if(!closed){
       if(name==='cavity'){shape(c);c.fillStyle='#603641';c.fill();}
       if(name==='lowerLip'){c.beginPath();c.moveTo(w,-right);c.quadraticCurveTo(w*.62,h*.72,0,h);c.quadraticCurveTo(-w*.62,h*.72,-w,-left);c.strokeStyle='#8e555d';c.lineWidth=.85;c.stroke();}
       if(h>5.5&&(name==='teeth'||name==='tongue')){shape(c);c.clip();if(name==='teeth'&&jaw>.12&&round<.82){c.globalAlpha=Math.max(0,Math.min(1,(jaw-.12)/.2,(.82-round)/.22));c.fillStyle='#f5e8e1';c.beginPath();c.ellipse(0,-.25,w*.76,Math.min(3.2,h*.24),0,0,Math.PI*2);c.fill();}if(name==='tongue'){c.fillStyle='#b96979';c.beginPath();c.ellipse(0,h*.98,w*.48,h*.34,0,0,Math.PI*2);c.fill();}}
     }c.restore();
   }
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.a);ctx.globalAlpha*=m.alpha;ctx.drawImage(p.out,-p.w/2,-p.h/2);
   for(const name of ['cavity','teeth','tongue','upperLip','lowerLip'])ctx.drawImage(p.layers[name],-p.w/2,-p.h/2,p.w,p.h);ctx.restore();
 }
 function draw(view,ctx,s,options={}){const set=sets[view];if(!set)return;const natural=view==='portrait'&&options.natural===true;for(const p of set.brows)part(ctx,p,{kind:'brow',brow:s['brow'+p.side]||0});for(const p of set.eyes)part(ctx,p,{kind:'eye',blink:s['blink'+p.side]||0,x:s['gazeX'+p.side]||0,y:s['gazeY'+p.side]||0,natural});mouth(ctx,view,s,natural);}
 function getLayers(view){const s=sets[view];if(!s)return {};const out={};for(const p of s.eyes){for(const [k,c] of Object.entries(p.layers))out['eye'+p.side+'_'+k]=c;for(const [k,c] of Object.entries(p.animated))out['eye'+p.side+'_animated_'+k]=c;}for(const p of s.brows)out['brow'+p.side]=texture(p.w,p.h,p.src);out.mouth_skin=s.mouth.out;for(const [k,c] of Object.entries(s.mouth.layers||{}))out['mouth_'+k]=c;return out;}
 function getLayerInfo(view){const s=sets[view];if(!s)return {};const out={};function add(name,p,c,kind){out[name]={center:[p.x,p.y],rotation:p.a,drawSize:[p.w,p.h],textureSize:[c.width,c.height],kind};}
 for(const p of s.eyes){for(const [k,c] of Object.entries(p.layers))add('eye'+p.side+'_'+k,p,c,'source');for(const [k,c] of Object.entries(p.animated))add('eye'+p.side+'_animated_'+k,p,c,'animated');}
 for(const p of s.brows)add('brow'+p.side,p,{width:p.w,height:p.h},'source');add('mouth_skin',s.mouth,s.mouth.out,'reconstructed');for(const [k,c] of Object.entries(s.mouth.layers||{}))add('mouth_'+k,s.mouth,c,'animated');return out;}
 function getNaturalStats(view){const s=sets[view];if(!s)return {};return Object.fromEntries(s.eyes.map(p=>[p.side,p.naturalStats?{visible:p.naturalStats.visible,highlights:p.naturalStats.highlights,hairPixels:p.naturalStats.hairMask.reduce((a,b)=>a+b,0)}:null]));}
 return {init,draw,getLayers,getLayerInfo,getNaturalStats};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createYunhengFace();else{window.YunhengFace=createYunhengFace();window.YunhengFaceRenderer=createYunhengFaceRenderer(window.YunhengFace);}
