/* Phase 6: layered procedural cultivation effects. */
const createFXCore=function coreFactory(){
 'use strict';
 const modes=['daily','tech','battle'],clamp=(v,a=0,b=1)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a,TAU=Math.PI*2;
 const budgets={low:{particles:18,dpr:1,fps:24,trail:3},medium:{particles:40,dpr:1.35,fps:30,trail:5},high:{particles:72,dpr:1.75,fps:45,trail:8}};
 function quality(mode,width,slow=false,reduced=false){return reduced||mode==='low'?'low':mode==='high'?'high':slow||width<540?'low':width<1000?'medium':'high';}
 function create(){let mode='daily',tech=0,battle=0,last=null,time=0,burstAt=-Infinity,lastBurst=-Infinity,enabled=true;
  function setMode(v){if(!modes.includes(v))return false;mode=v;if(v!=='battle')burstAt=-Infinity;return true;}
  function setEnabled(v){enabled=!!v;if(!enabled){tech=battle=0;burstAt=-Infinity;last=null;}}
  function burst(now){if(!enabled||mode!=='battle'||!Number.isFinite(now)||now-lastBurst<1800)return false;burstAt=lastBurst=now;return true;}
  function pause(){last=null;burstAt=-Infinity;}
  function tick(now,o={}){
   if(!Number.isFinite(now))now=last??0;
   const dt=last===null||now<last||now-last>350?0:Math.min(.1,(now-last)/1000);last=now;
   if(enabled){time+=dt*(o.reduced?.16:1);const a=1-Math.exp(-dt*8);tech+=((mode!=='daily'?1:0)-tech)*a;battle+=((mode==='battle'?1:0)-battle)*a;}
   if(Math.abs(tech)<.001&&mode==='daily')tech=0;if(Math.abs(battle)<.001&&mode!=='battle')battle=0;
   const age=(now-burstAt)/1000,b=enabled&&age>=0&&age<1.45?age/1.45:null,strength=clamp(o.intensity??.85);
   return {mode,tech:tech*strength,battle:battle*strength,burst:b,time,enabled,strength,reduced:!!o.reduced};
  }return {setMode,setEnabled,burst,pause,tick,get mode(){return mode;}};
 }
 function layout(w,h,view='portrait'){const full=view==='full';return {w,h,cx:w/2,cy:h*(full?.50:.51),r:Math.max(0,Math.min(w*.43,h*.39)),full};}
 function orbit(l,t){const a=t*.72+.9,z=Math.sin(a);return {x:l.cx+Math.cos(a)*l.r*.99,y:l.cy+z*l.r*.57+l.r*.16,z,angle:Math.cos(a)*.37+z*.16,alpha:clamp((Math.abs(Math.cos(a))-.40)/.25)};}
 const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453123;return v-Math.floor(v);};
 const seeds=Array.from({length:72},(_,i)=>[hash(i+1)*TAU,.12+hash(i+71)*.2,.63+.5*hash(i+31),hash(i+21),.08+.05*hash(i+83),.45+.5*hash(i+11),1+2*hash(i+91)]);
 function particle(i,l,t){const s=seeds[i],a=s[0]+t*s[1],r=l.r*s[2],p=(s[3]+t*s[4])%1;return {x:l.cx+Math.cos(a)*r,y:l.cy+Math.sin(a)*r*.72+(1-p)*l.r*.34,depth:Math.sin(a),alpha:Math.sin(Math.PI*p)*s[5],size:s[6]};}
 function inFace(p,l){const x=(p.x-l.cx)/(Math.max(1,l.r)*.61),y=(p.y-(l.cy-l.r*.28))/(Math.max(1,l.r)*.75);return x*x+y*y<1;}
 function envelope(age){return age===null?0:Math.sin(Math.PI*clamp(age))**1.5;}
 function energyMask(pixels,w,h,view){const out=new Uint8ClampedArray(pixels.length);let n=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,r=pixels[k],g=pixels[k+1],b=pixels[k+2],a=pixels[k+3];const region=view==='portrait'?y>=315&&y<=455&&x>=160&&x<=640:y>=72&&y<=147&&x>=75&&x<=157;
   if(!region||a<64||b<145||g<120||g-r<26||b-r<40)continue;out[k]=out[k+1]=out[k+2]=255;out[k+3]=Math.round(a*clamp((g-r-22)/80)*.85);if(out[k+3])n++;
  }return {pixels:out,count:n};
 }
 return {modes,budgets,quality,create,layout,orbit,particle,inFace,envelope,energyMask,clamp,TAU};
};
const createFXRenderer=function rendererFactory(C){
 'use strict';
 const tau=C.TAU,cyan='#69e9ff',gold='#f4d69a',violet='#b7a1ff';
 function path(c,pts,close=false){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));if(close)c.closePath();}
 function circle(c,x,y,r){c.beginPath();c.arc(x,y,Math.max(.01,r),0,tau);}
 function ring(c,l,s,b){
  const a=s.tech;if(a<.002)return;const {cx,cy,r}=l,t=s.time;c.save();c.translate(cx,cy-r*.08);c.globalAlpha=a*.76;c.lineWidth=1.25;c.strokeStyle=cyan;
  for(const f of [.69,.85,1]){circle(c,0,0,r*f);c.stroke();}
  c.strokeStyle=violet;c.lineWidth=2;c.rotate(t*.12);
  for(let i=0;i<8;i++){c.beginPath();c.arc(0,0,r*.93,i*tau/8+.06,(i+1)*tau/8-.12);c.stroke();}
  c.strokeStyle=gold;c.lineWidth=1;const count=b.particles>18?48:24;
  for(let i=0;i<count;i++){const a=i*tau/count,r0=r*(i%4===0?.89:.96);path(c,[[Math.cos(a)*r0,Math.sin(a)*r0],[Math.cos(a)*r*1.02,Math.sin(a)*r*1.02]]);c.stroke();}
  c.rotate(-t*.24);c.strokeStyle=cyan;c.globalAlpha=a*.32;
  for(let j=0;j<2;j++){const p=[];for(let i=0;i<3;i++){const v=i*tau/3+j*Math.PI/3;p.push([Math.cos(v)*r*.8,Math.sin(v)*r*.8]);}path(c,p,true);c.stroke();}c.restore();
 }
 function talisman(c,x,y,size,a,rotation,index,high){
  if(a<.002)return;c.save();c.translate(x,y);c.rotate(rotation);c.scale(size,size);c.globalAlpha=a;c.lineWidth=1.1;c.strokeStyle=cyan;c.fillStyle='rgba(15,54,86,.72)';if(high){c.shadowBlur=9;c.shadowColor=cyan;}
  path(c,[[-16,-35],[11,-35],[17,-28],[17,28],[10,35],[-16,35],[-20,28],[-20,-28]],true);c.fill();c.stroke();c.shadowBlur=0;
  c.strokeStyle=gold;path(c,[[-13,-25],[10,-25],[10,25],[-13,25]],true);c.stroke();c.strokeStyle='#c9f7ff';c.lineWidth=1.5;
  path(c,[[0,-19],[0,16],[-8,7],[8,7],[-7,-6],[7,-6]]);c.stroke();circle(c,0,-12,4);c.stroke();path(c,[[-7,20],[7,20]]);c.stroke();c.fillStyle=gold;c.font='7px monospace';c.textAlign='center';c.fillText('0'+(index+1),0,31);c.restore();
 }
 function sword(c,p,size,opacity,high){if(opacity<.002)return;c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.scale(size,size);c.globalAlpha=opacity;
  if(high){c.shadowColor=cyan;c.shadowBlur=15;}const g=c.createLinearGradient(-9,0,9,0);g.addColorStop(0,'#267bc0');g.addColorStop(.5,'#e7ffff');g.addColorStop(1,'#69d8f5');
  path(c,[[0,-90],[9,-62],[7,29],[0,38],[-7,29],[-9,-62]],true);c.fillStyle=g;c.fill();c.strokeStyle='#d6faff';c.lineWidth=1;c.stroke();c.shadowBlur=0;
  path(c,[[0,-78],[0,29]]);c.strokeStyle='#fbffff';c.stroke();path(c,[[-19,32],[-10,24],[0,30],[10,24],[19,32],[9,42],[-9,42]],true);c.fillStyle='#cfa968';c.fill();c.strokeStyle='#fff1c5';c.stroke();
  c.fillStyle='#182b4d';c.fillRect(-4,41,8,20);path(c,[[0,59],[7,65],[0,72],[-7,65]],true);c.fillStyle=cyan;c.fill();c.restore();
 }
 function draw(c,l,s,b,front){
  const stats={particles:0,swords:0,talismans:0};if(!s.enabled||l.r<1)return stats;
  const high=b.particles>18,a=s.tech,k=s.battle,t=s.time,burst=C.envelope(s.burst);
  if(!front)ring(c,l,s,b);
  if(a>.002){
   for(let i=0;i<4;i++){const side=i%2?1:-1,y=i<2?-.48:.43,x=l.cx+side*l.r*(.79+.035*Math.sin(t*.9+i)),p={x,y:l.cy+l.r*y+Math.sin(t*1.1+i)*l.r*.045},near=i>=2;
    if(near!==front||front&&C.inFace(p,l))continue;talisman(c,p.x,p.y,Math.max(.22,l.r/245),a*(near?.62:.82),side*.12+Math.sin(t+i)*.08,i,high);stats.talismans++;}
   const max=Math.floor(b.particles*(.45+.55*k));
   c.save();for(let i=0;i<max;i++){const p=C.particle(i,l,t);if((p.depth>0)!==front||front&&C.inFace(p,l))continue;c.globalAlpha=a*p.alpha*(front?.75:.50);c.fillStyle=i%5===0?gold:i%3===0?violet:cyan;circle(c,p.x,p.y,p.size*(high?1:.8));c.fill();stats.particles++;}c.restore();
  }
  if(k>.002){
   const p=C.orbit(l,t),near=p.z>0,size=Math.max(.25,l.r/190);
   if(near===front&&p.alpha>.005&&(!front||!C.inFace(p,l))){
    c.save();for(let i=b.trail;i>=1;i--){const q=C.orbit(l,t-i*.055);if((q.z>0)!==front||front&&C.inFace(q,l))continue;sword(c,q,size,k*q.alpha*.10*(1-i/(b.trail+1)),false);}sword(c,p,size,k*p.alpha,high);c.restore();stats.swords=1;
   }
  }
  if(burst>.001&&k>.002&&!front){
   c.save();const z=s.reduced?.94:.68+s.burst*.72;c.globalAlpha=burst*k*.65;c.strokeStyle=gold;c.lineWidth=2.5;circle(c,l.cx,l.cy,l.r*z);c.stroke();c.strokeStyle=cyan;c.lineWidth=1;circle(c,l.cx,l.cy,l.r*z*.92);c.stroke();
   if(!s.reduced){const n=high?20:10;for(let i=0;i<n;i++){const a=i*tau/n+t*.12,rr=l.r*(.7+s.burst*.62);path(c,[[l.cx+Math.cos(a)*rr*.91,l.cy+Math.sin(a)*rr*.91],[l.cx+Math.cos(a)*rr,l.cy+Math.sin(a)*rr]]);c.stroke();}}c.restore();
  }return stats;
 }return {draw};
};
const createFXStudio=function studioFactory(C,R){
 const model=C.create(),masks=new Map();let options={enabled:true,intensity:.85,quality:'auto',reduced:false},snap=model.tick(0,options),lastPaint=-Infinity,slow=false,avg=0,slowFrames=0,fastFrames=0,dirty=true,lastView='',lastW=0,lastH=0,lastD=0,lastQuality='',lastStatus=-Infinity,hadEffects=false;
 function configure(o){options={...options,...o};if('enabled'in o)model.setEnabled(options.enabled);dirty=true;}
 function setMode(v){const ok=model.setMode(v);if(ok)dirty=true;return ok;}
 function burst(now){const ok=model.burst(now);if(ok)dirty=true;return ok;}
 function pause(){model.pause();lastPaint=-Infinity;dirty=true;}
 function tick(now,w,h,view,back,front,dpr=1){
  snap=model.tick(now,options);if(w<=0||h<=0)return;
  const q=C.quality(options.quality,w,slow,options.reduced),b=C.budgets[q],d=Math.min(dpr||1,b.dpr),W=Math.max(1,Math.round(w*d)),H=Math.max(1,Math.round(h*d)),changed=W!==lastW||H!==lastH||d!==lastD||view!==lastView||q!==lastQuality;
  const active=snap.tech>.001||snap.battle>.001||snap.burst!==null;
  if(!dirty&&!changed&&now-lastPaint<1000/b.fps)return;
  if(!dirty&&!changed&&!active&&!hadEffects)return;
  const started=performance.now(),l=C.layout(w,h,view);
  for(const [c,f] of [[back,false],[front,true]]){if(c.width!==W)c.width=W;if(c.height!==H)c.height=H;const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.setTransform(d,0,0,d,0,0);R.draw(x,l,snap,b,f);}
  lastPaint=now;lastView=view;lastW=W;lastH=H;lastD=d;lastQuality=q;dirty=false;hadEffects=active;
  const elapsed=performance.now()-started;avg=avg?avg*.9+elapsed*.1:elapsed;
  if(options.quality==='auto'&&!options.reduced&&active){slowFrames=avg>9?slowFrames+1:0;fastFrames=avg<3?fastFrames+1:0;if(slowFrames>=12){slow=true;slowFrames=0;}if(fastFrames>=120){slow=false;fastFrames=0;}}
  if(now-lastStatus>500||!active){lastStatus=now;const label=document.getElementById('fxPerf');if(label)label.textContent=active?'特效 '+({high:'高',medium:'中',low:'省電'})[q]+' · 粒子預算 '+b.particles+' · '+avg.toFixed(1)+' ms/更新（不含角色與追蹤）':'特效待機';}
 }
 function make(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 function attached(ctx,view,source,now){
  if(!snap.enabled||snap.tech<.002||!source)return;let a=masks.get(view);
  if(!a){const w=source.width,h=source.height,mask=make(w,h),out=make(w,h),m=mask.getContext('2d'),o=out.getContext('2d'),im=m.createImageData(w,h),pixels=source.getContext('2d').getImageData(0,0,w,h).data;im.data.set(C.energyMask(pixels,w,h,view).pixels);m.putImageData(im,0,0);a={mask,out,o,at:-Infinity};masks.set(view,a);}
  if(now-a.at>=40||now<a.at){const {out,o,mask}=a,w=out.width,h=out.height;o.clearRect(0,0,w,h);o.globalCompositeOperation='source-over';o.drawImage(mask,0,0);o.globalCompositeOperation='source-in';
   const g=o.createLinearGradient(0,0,w,h),p=(snap.time*.35)%1;
   for(const [f,color] of [[0,'rgba(92,200,255,.15)'],[Math.max(0,p-.12),'rgba(92,200,255,.15)'],[p,'rgba(224,255,255,.95)'],[Math.min(1,p+.12),'rgba(122,200,255,.18)'],[1,'rgba(92,200,255,.15)']])g.addColorStop(f,color);
   o.fillStyle=g;o.fillRect(0,0,w,h);o.globalCompositeOperation='source-over';a.at=now;
  }ctx.save();ctx.globalAlpha*=Math.min(.85,snap.tech*(.55+.25*C.envelope(snap.burst)));ctx.drawImage(a.out,0,0);ctx.restore();
 }return {configure,setMode,burst,pause,tick,attached,get snapshot(){return snap;},get mode(){return model.mode;}};
};
if(typeof module!=='undefined'&&module.exports){const core=createFXCore();module.exports={core,renderer:createFXRenderer(core),studio:createFXStudio};}else{const core=createFXCore();window.YunhengFX=createFXStudio(core,createFXRenderer(core));}
