/* Phase 3: mesh kernel, shared by browser and Node tests. */
const createYunhengMesh = function meshFactory(){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),unit=v=>Number.isFinite(v)?clamp(v,-1,1):0;
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const profiles={
    portrait:{view:'portrait',cx:350,cy:250,rx:218,ry:245,neckTop:325,neckBottom:438,shift:24,tilt:.18,pad:72,cols:20,rows:18,seam:[320,385,475,460],radius:12},
    full:{view:'full',cx:120,cy:30,rx:30,ry:34,neckTop:39,neckBottom:63,shift:3.8,tilt:.18,pad:42,cols:14,rows:12,seam:[108,51,135,69],radius:3}
  };
  function normalize(p={}){return {yaw:unit(p.yaw),pitch:unit(p.pitch),roll:unit(p.roll)};}
  function isNeutral(p){return Math.max(Math.abs(p.yaw),Math.abs(p.pitch),Math.abs(p.roll))<.0001;}

  // Art-space landmarks, relative to the original asymmetric neutral drawing.
  const regions={
    portrait:[['eyeR',265,278,47,35,.64],['eyeL',378,237,51,37,.66],['browR',253,249,46,23,.48],['browL',378,207,48,25,.48],['nose',323,305,35,39,1.02],['mouth',349,344,49,31,.76],['cheekR',253,316,66,67,.35],['cheekL',413,289,70,69,.42],['chin',357,395,58,39,.46],['templeR',185,231,53,79,.12],['templeL',480,244,54,80,.12],['crown',350,105,140,94,.30]],
    full:[['eyeR',111.5,36.7,6,4,.64],['eyeL',129,35.6,6,4,.66],['browR',111,31,5,3,.48],['browL',129,30,5,3,.48],['nose',120,42,4.8,5.5,1.02],['mouth',120,48,6,4,.76],['cheekR',108,45,7,8,.35],['cheekL',134,44,7,8,.42],['chin',121,55,7,5,.46],['templeR',99,30,6,9,.12],['templeL',142,30,6,9,.12],['crown',120,13,19,13,.30]]
  };
  const keys=[-1,-.5,0,.5,1],angles={yaw:[-.40,-.18,0,.18,.40],pitch:[-.30,-.135,0,.135,.30],roll:[-.22,-.10,0,.10,.22]};
  function interpolate(axis,v){v=unit(v);const a=angles[axis];if(!a)return 0;const i=Math.min(3,Math.max(0,Math.floor((v+1)*2))),t=(v-keys[i])*2,y0=a[i],y1=a[i+1],d0=i===0?y1-y0:(a[i+1]-a[i-1])/2,d1=i===3?y1-y0:(a[i+2]-a[i])/2;return (2*t*t*t-3*t*t+1)*y0+(t*t*t-2*t*t+t)*d0+(-2*t*t*t+3*t*t)*y1+(t*t*t-t*t)*d1;}
  function regionalDepth(x,y,c){const q=c.rx/profiles[c.view].rx,X=x/q,Y=y/q;let sum=.18,weight=.65;
    for(const [,cx,cy,rx,ry,z] of regions[c.view]){const w=2.2*Math.exp(-1.7*((X-cx)/rx)**2-1.7*((Y-cy)/ry)**2);sum+=w*z;weight+=w;}
    let d=sum/weight;if(c.materialDepth){const h=c.materialDepth(X,Y);d=d*(1-h.front-h.rear)+.47*h.front+.12*h.rear;}return d;}
  function materialField(front,rear,w,h,step=8,radius=12){
    function integral(p){const a=new Float64Array((w+1)*(h+1));for(let y=1;y<=h;y++){let row=0;for(let x=1;x<=w;x++){row+=p[((y-1)*w+x-1)*4+3]/255;a[y*(w+1)+x]=a[(y-1)*(w+1)+x]+row;}}return a;}
    const A=integral(front),B=integral(rear),cols=Math.ceil(w/step)+1,rows=Math.ceil(h/step)+1,grid=[];
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const x=i*step,y=j*step,x0=Math.max(0,x-radius),x1=Math.min(w,x+radius),y0=Math.max(0,y-radius),y1=Math.min(h,y+radius);
      const mean=a=>x1<=x0||y1<=y0?0:(a[y1*(w+1)+x1]-a[y0*(w+1)+x1]-a[y1*(w+1)+x0]+a[y0*(w+1)+x0])/((x1-x0)*(y1-y0));grid.push([mean(A)*.85,mean(B)*.85]);}
    return (x,y)=>{if(x<0||y<0||x>=w||y>=h)return {front:0,rear:0};const a=x/step,b=y/step,i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,k=j*cols+i;const value=n=>clamp(grid[k][n]*(1-u)*(1-v)+grid[k+1][n]*u*(1-v)+grid[k+cols][n]*(1-u)*v+grid[k+cols+1][n]*u*v,0,.85);const f=value(0),r=value(1);return {front:f,rear:Math.min(r,1-f)};};
  }
  // Project the regional relief relative to its original texture coordinates.
  // Blend a bounded residual into the proven base field, with the same neck anchor.
  function regionalOffset(x,y,p,c){
    const a=interpolate('yaw',p.yaw),b=interpolate('pitch',p.pitch),r=interpolate('roll',p.roll);
    const u=clamp((x-c.cx)/c.rx,-1.25,1.25),v=clamp((y-c.cy)/c.ry,-1.25,1.25),d=regionalDepth(x,y,c);
    const z=d-.24,f=1/(1+.10*(u*Math.sin(a)-v*Math.sin(b)));
    const dx=c.rx*(.42*z*Math.sin(a)+.30*u*(Math.cos(a)-1)+.15*u*(f-1)-.12*v*Math.sin(r));
    const dy=c.rx*(.34*z*Math.sin(b)+.15*v*(Math.cos(b)-1)+.10*u*Math.sin(r)+.055*Math.sin(a)*u*v);
    const weight=(1-smooth((y-c.neckTop)/(c.neckBottom-c.neckTop)))*(1-smooth((Math.abs((x-c.cx)/c.rx)-1.05)/.65));
    return [dx*weight,dy*weight];
  }

  // Hierarchical 2D bones with inverse-bind matrices and normalized skin weights.
  // Coordinates are native artwork pixels. The same skeleton drives every LOD.
  const identity=()=>[1,0,0,1,0,0];
  function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
  const transform=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const translate=(x,y)=>[1,0,0,1,x,y];
  function local(x,y,a=0,sx=1,sy=1){const c=Math.cos(a),s=Math.sin(a);return [c*sx,s*sx,-s*sy,c*sy,x,y];}
  const skeletonCache={};
  function skeleton(view){
    if(skeletonCache[view])return skeletonCache[view];
    const c=profiles[view];if(!c)return [];
    const full=view==='full',b=[];
    function add(id,parent,x,y,rx=0,ry=0,group='head',z=0){b.push({id,parent,x,y,rx,ry,group,z});}
    add('root',null,c.cx,full?155:500,0,0,'body');
    add('torso','root',c.cx,full?95:465,0,0,'body');
    add('neck','torso',c.cx,c.neckBottom,0,0,'head');
    add('head','neck',c.cx,c.cy,c.rx,c.ry);
    for(const [id,x,y,rx,ry,z] of regions[view])add(id,'head',x,y,rx,ry,'face',z);
    const h=full?[[120,12,18,13],[100,20,10,14],[98,34,8,12],[141,20,10,14],[144,34,8,12],[138,40,5,12],[138,55,5,10]]:[[350,90,150,90],[155,135,55,95],[150,255,55,70],[505,125,60,85],[530,230,60,70],[483,292,19,42],[485,380,18,65]];
    const ids=['hairRoot','hairL1','hairL2','hairR1','hairR2','earring1','earring2'],parents=['head','hairRoot','hairL1','hairRoot','hairR1','head','earring1'];
    h.forEach(([x,y,rx,ry],i)=>add(ids[i],parents[i],x,y,rx,ry,'hair'));
    const body=full?[[81,83,35,48],[65,153,27,50],[155,83,35,48],[176,153,27,50],[93,160,53,90],[48,275,45,100],[146,160,53,90],[185,275,45,100],[94,164,24,105],[87,426,25,45],[146,164,24,105],[149,425,25,45]]:[[170,457,120,85],[90,585,100,90],[515,457,110,85],[610,585,100,90],[240,510,80,70],[220,610,80,70],[480,510,80,70],[515,610,80,70]];
    const bi=['sleeveL','armL','sleeveR','armR','tailL1','tailL2','tailR1','tailR2','legL','bootL','legR','bootR'],bp=['torso','sleeveL','torso','sleeveR','torso','tailL1','torso','tailR1','root','legL','root','legR'];
    body.forEach(([x,y,rx,ry],i)=>add(bi[i],bp[i],x,y,rx,ry,'body'));
    skeletonCache[view]=b;return b;
  }
  function boneMatrices(view,p={},motion={}){motion=motion||{};
    const c=profiles[view],bones=skeleton(view),world={},skin={},joints={};if(!c)return {world,skin,joints};
    const pose=normalize(p),a=interpolate('yaw',pose.yaw),b=interpolate('pitch',pose.pitch),r=pose.roll*c.tilt;
    const q=k=>unit(motion[k]||0);
    for(const bone of bones){
      const parent=bones.find(v=>v.id===bone.parent),x=bone.x-(parent?.x||0),y=bone.y-(parent?.y||0);
      let dx=0,dy=0,angle=0,sx=1,sy=1;
      if(bone.id==='head'){dx=pose.yaw*c.shift*1.04;dy=pose.pitch*c.shift*.88;angle=r;sx=1-.105*pose.yaw**2;sy=1-.07*pose.pitch**2;}
      if(bone.group==='face'){
        const u=(bone.x-c.cx)/c.rx,v=(bone.y-c.cy)/c.ry,z=bone.z-.24;
        dx=c.rx*(.40*z*Math.sin(a)-.075*pose.yaw*u*u+.035*pose.pitch*u*v);
        dy=c.rx*(.32*z*Math.sin(b)+.045*pose.yaw*u*v-.025*pose.pitch*v*v);
        sx=1-.075*pose.yaw*u;sy=1-.045*pose.pitch*v;
      }
      if(bone.group==='hair'){
        const channel={hairRoot:'hair',hairL1:'strandL',hairL2:'strandL',hairR1:'strandR',hairR2:'strandR',earring1:'earring',earring2:'earring'}[bone.id];
        angle=q(channel)*(bone.id.endsWith('2')?.09:.055);
        if(bone.id==='hairRoot')dx=q('hair')*c.rx*.015;
      }
      if(bone.group==='body'){
        const channel={sleeveL:'sleeveL',armL:'sleeveL',sleeveR:'sleeveR',armR:'sleeveR',tailL1:'tailL',tailL2:'tailL',tailR1:'tailR',tailR2:'tailR'}[bone.id];
        if(channel)angle=q(channel)*(bone.id.endsWith('2')?.025:.045);
      }
      const M=multiply(parent?world[parent.id]:identity(),local(x+dx,y+dy,angle,sx,sy));
      world[bone.id]=M;skin[bone.id]=multiply(M,translate(-bone.x,-bone.y));joints[bone.id]=transform(M,0,0);
    }
    return {world,skin,joints};
  }
  function skinWeights(view,x,y,group,materialDepth){
    const c=profiles[view],bones=skeleton(view),out={};
    if(!c)return {root:1};
    const gauss=b=>Math.exp(-1.8*((x-b.x)/b.rx)**2-1.8*((y-b.y)/b.ry)**2);
    if(group==='head'){
      const neck=1-smooth((y-c.neckTop)/(c.neckBottom-c.neckTop));
      const mask=materialDepth?materialDepth(x,y):null;
      out.neck=1-neck;out.head=.7;
      for(const b of bones){
        if(b.group==='face')out[b.id]=gauss(b)*(mask?1-.7*(mask.front+mask.rear):1)*1.8;
        if(b.group==='hair')out[b.id]=gauss(b)*(mask&&b.id.startsWith('hair')?.18+.82*(mask.front+mask.rear):1)*.9;
      }
      const sum=Object.entries(out).filter(([k])=>k!=='neck').reduce((a,[,v])=>a+v,0);
      for(const k of Object.keys(out))if(k!=='neck')out[k]*=neck/sum;
    }else{
      const full=view==='full',gate=full?smooth((y-65)/25):smooth((y-445)/55);
      out.root=1;
      for(const b of bones)if(b.group==='body'&&b.rx&&b.ry)out[b.id]=gauss(b)*2.3*gate;
      const sum=Object.values(out).reduce((a,v)=>a+v,0);for(const k of Object.keys(out))out[k]/=sum;
    }
    return out;
  }
  function skinPoint(view,x,y,group,matrices,materialDepth){
    const weights=skinWeights(view,x,y,group,materialDepth);let X=0,Y=0;
    for(const [id,w] of Object.entries(weights)){const p=transform(matrices.skin[id]||identity(),x,y);X+=p[0]*w;Y+=p[1]*w;}
    return [X,Y];
  }
  function bonePoint(x,y,p,c,matrices){
    const q=c.rx/profiles[c.view].rx,X=x/q,Y=y/q;
    const z=skinPoint(c.view,X,Y,'head',matrices||boneMatrices(c.view,p,c.boneMotion),c.materialDepth);
    return [z[0]*q,z[1]*q];
  }
  function bodyOffset(view,motion){const matrices=boneMatrices(view,{},motion);return (x,y)=>{const p=skinPoint(view,x,y,'body',matrices),lim=view==='portrait'?8:3.1;return [clamp(p[0]-x,-lim,lim),clamp(p[1]-y,-lim*.45,lim*.45)];};}
  function point(x,y,p,c){
    if(c.view&&profiles[c.view])return bonePoint(x,y,p,c,c.boneMatrices);
    const u=(x-c.cx)/c.rx,v=(y-c.cy)/c.ry;
    const depth=Math.exp(-1.55*u*u-.8*v*v);
    const weight=1-smooth((y-c.neckTop)/(c.neckBottom-c.neckTop));
    const perspective=1/(1+.12*p.yaw*clamp(u,-1.25,1.25)-.09*p.pitch*clamp(v,-1.25,1.25));
    const xx=(x-c.cx)*(1-.12*p.yaw*p.yaw)*perspective+p.yaw*c.shift*(.30+depth);
    const yy=(y-c.cy)*(1-.08*p.pitch*p.pitch)*perspective+p.pitch*c.shift*(.38+.64*depth)+p.yaw*c.shift*.13*u;
    const a=p.roll*c.tilt,cs=Math.cos(a),sn=Math.sin(a);
    const nx=c.cx+xx*cs-yy*sn,ny=c.cy+xx*sn+yy*cs;
    const d=c.view&&regions[c.view]?regionalOffset(x,y,p,c):[0,0];return [x+(nx-x)*weight+d[0],y+(ny-y)*weight+d[1]];
  }
  function area(a,b,c){return (b.X-a.X)*(c.Y-a.Y)-(b.Y-a.Y)*(c.X-a.X);}
  function makeGrid(w,h,requested,c){
    let p=normalize(requested),factor=1;const triangles=[];
    for(let j=0;j<c.rows;j++)for(let i=0;i<c.cols;i++){const a=j*(c.cols+1)+i,b=a+1,d=a+c.cols+1,e=d+1;triangles.push([a,b,e],[a,e,d]);}
    const minArea=w*h/c.cols/c.rows*.22;
    for(let attempt=0;attempt<14;attempt++){
      const vertices=[],profile=c.view?{...c,boneMatrices:boneMatrices(c.view,p,c.boneMotion)}:c;
      for(let j=0;j<=c.rows;j++)for(let i=0;i<=c.cols;i++){
        const x=i*w/c.cols,y=j*h/c.rows,q=point(x-c.pad,y-c.pad,p,profile);
        const d=c.extraOffset?c.extraOffset(x-c.pad,y-c.pad):[0,0];vertices.push({x,y,X:q[0]+c.pad+d[0]*factor,Y:q[1]+c.pad+d[1]*factor});
      }
      if(triangles.every(ids=>area(...ids.map(i=>vertices[i]))>=minArea))return {vertices,triangles,factor,pose:p};
      factor*=.8;p={yaw:requested.yaw*factor||0,pitch:requested.pitch*factor||0,roll:requested.roll*factor||0};p=normalize(p);
    }
    // A pathological input still produces a valid identity mesh.
    const safe=makeGrid(w,h,{yaw:0,pitch:0,roll:0},{...c,extraOffset:null});return {...safe,factor:0};
  }
  // Shared vertices + inverse triangle sampling in destination pixel space.
  // Premultiplied interpolation avoids black fringes and clip-edge cracks.
  function warp(src,dst,w,h,grid){
    dst.fill(0);
    for(const ids of grid.triangles){
      const [a,b,c]=ids.map(i=>grid.vertices[i]),det=area(a,b,c);
      if(det<=1e-8)continue;
      const x0=Math.max(0,Math.floor(Math.min(a.X,b.X,c.X))),x1=Math.min(w-1,Math.ceil(Math.max(a.X,b.X,c.X)));
      const y0=Math.max(0,Math.floor(Math.min(a.Y,b.Y,c.Y))),y1=Math.min(h-1,Math.ceil(Math.max(a.Y,b.Y,c.Y)));
      const inv=1/det;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=x+.5-a.X,dy=y+.5-a.Y;
        const s=(dx*(c.Y-a.Y)-dy*(c.X-a.X))*inv,t=((b.X-a.X)*dy-(b.Y-a.Y)*dx)*inv;
        if(s< -1e-7||t< -1e-7||s+t>1.0000001)continue;
        const X=a.x+s*(b.x-a.x)+t*(c.x-a.x)-.5,Y=a.y+s*(b.y-a.y)+t*(c.y-a.y)-.5;
        if(X<-.5||Y<-.5||X>w-.5||Y>h-.5)continue;
        const fx=clamp(X,0,w-1),fy=clamp(Y,0,h-1),ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy;
        const jx=Math.min(ix+1,w-1),jy=Math.min(iy+1,h-1);
        const k0=(iy*w+ix)*4,k1=(iy*w+jx)*4,k2=(jy*w+ix)*4,k3=(jy*w+jx)*4;
        const a0=src[k0+3]*(1-tx)*(1-ty),a1=src[k1+3]*tx*(1-ty),a2=src[k2+3]*(1-tx)*ty,a3=src[k3+3]*tx*ty,A=a0+a1+a2+a3;
        const k=(y*w+x)*4;if(A<.01)continue;
        dst[k]=(src[k0]*a0+src[k1]*a1+src[k2]*a2+src[k3]*a3)/A;
        dst[k+1]=(src[k0+1]*a0+src[k1+1]*a1+src[k2+1]*a2+src[k3+1]*a3)/A;
        dst[k+2]=(src[k0+2]*a0+src[k1+2]*a1+src[k2+2]*a2+src[k3+2]*a3)/A;
        dst[k+3]=A;
      }
    }
    return dst;
  }
  // Extend opaque collar pixels only under the original head, not background.
  function underpaint(body,head,w,h,c){
    const out=new Uint8ClampedArray(body.length),[x0,y0,x1,y1]=c.seam,r=c.radius;
    for(let y=Math.max(0,y0);y<Math.min(h,y1);y++)for(let x=Math.max(0,x0);x<Math.min(w,x1);x++){
      const k=(y*w+x)*4;if(head[k+3]<32||body[k+3]>16)continue;
      let best=r*r+1,at=-1;
      for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
        const d=dx*dx+dy*dy,xx=x+dx,yy=y+dy;if(d>=best||d>r*r||xx<0||xx>=w||yy<0||yy>=h)continue;
        const j=(yy*w+xx)*4;if(body[j+3]>=240){best=d;at=j;}
      }
      if(at>=0){out[k]=body[at];out[k+1]=body[at+1];out[k+2]=body[at+2];out[k+3]=Math.min(head[k+3],Math.round(255*(1-.32*Math.sqrt(best)/r)));}
    }
    return out;
  }
  return {profiles,regions,keys,angles,interpolate,regionalDepth,regionalOffset,materialField,normalize,isNeutral,point,makeGrid,area,warp,underpaint,skeleton,boneMatrices,skinWeights,skinPoint,bodyOffset};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createYunhengMesh();else window.YunhengMesh=createYunhengMesh();
