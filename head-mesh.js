/* Phase 3: mesh kernel, shared by browser and Node tests. */
const createYunhengMesh = function meshFactory(){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),unit=v=>Number.isFinite(v)?clamp(v,-1,1):0;
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const profiles={
    portrait:{cx:350,cy:250,rx:218,ry:245,neckTop:325,neckBottom:438,shift:24,tilt:.18,pad:72,cols:20,rows:18,seam:[320,385,475,460],radius:12},
    full:{cx:120,cy:30,rx:30,ry:34,neckTop:39,neckBottom:63,shift:3.8,tilt:.18,pad:42,cols:14,rows:12,seam:[108,51,135,69],radius:3}
  };
  function normalize(p={}){return {yaw:unit(p.yaw),pitch:unit(p.pitch),roll:unit(p.roll)};}
  function isNeutral(p){return Math.max(Math.abs(p.yaw),Math.abs(p.pitch),Math.abs(p.roll))<.0001;}
  function point(x,y,p,c){
    const u=(x-c.cx)/c.rx,v=(y-c.cy)/c.ry;
    const depth=Math.exp(-1.55*u*u-.8*v*v);
    const weight=1-smooth((y-c.neckTop)/(c.neckBottom-c.neckTop));
    const perspective=1/(1+.12*p.yaw*clamp(u,-1.25,1.25)-.09*p.pitch*clamp(v,-1.25,1.25));
    const xx=(x-c.cx)*(1-.12*p.yaw*p.yaw)*perspective+p.yaw*c.shift*(.30+depth);
    const yy=(y-c.cy)*(1-.08*p.pitch*p.pitch)*perspective+p.pitch*c.shift*(.38+.64*depth)+p.yaw*c.shift*.13*u;
    const a=p.roll*c.tilt,cs=Math.cos(a),sn=Math.sin(a);
    const nx=c.cx+xx*cs-yy*sn,ny=c.cy+xx*sn+yy*cs;
    return [x+(nx-x)*weight,y+(ny-y)*weight];
  }
  function area(a,b,c){return (b.X-a.X)*(c.Y-a.Y)-(b.Y-a.Y)*(c.X-a.X);}
  function makeGrid(w,h,requested,c){
    let p=normalize(requested),factor=1;const triangles=[];
    for(let j=0;j<c.rows;j++)for(let i=0;i<c.cols;i++){const a=j*(c.cols+1)+i,b=a+1,d=a+c.cols+1,e=d+1;triangles.push([a,b,e],[a,e,d]);}
    const minArea=w*h/c.cols/c.rows*.22;
    for(let attempt=0;attempt<14;attempt++){
      const vertices=[];
      for(let j=0;j<=c.rows;j++)for(let i=0;i<=c.cols;i++){
        const x=i*w/c.cols,y=j*h/c.rows,q=point(x-c.pad,y-c.pad,p,c);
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
  return {profiles,normalize,isNeutral,point,makeGrid,area,warp,underpaint};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createYunhengMesh();else window.YunhengMesh=createYunhengMesh();
