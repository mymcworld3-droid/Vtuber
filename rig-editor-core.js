/* Upper-body rig editor: native-space FK, CCD IK, weights and mesh. */
const createRigEditor=function editorCore(M){
 const W=680,H=655,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
 const groups=['head','face','hair','body'],idOK=/^[A-Za-z][A-Za-z0-9_]{0,35}$/,ident=[1,0,0,1,0,0];
 const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 const pt=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]],tr=(x,y)=>[1,0,0,1,x,y];
 const rotation=(x,y,a,sx=1,sy=1)=>[Math.cos(a)*sx,Math.sin(a)*sx,-Math.sin(a)*sy,Math.cos(a)*sy,x,y];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const copy=o=>JSON.parse(JSON.stringify(o));
 const xs=[0,40,80,120,160,190,215,235,250,265,280,295,310,325,340,355,370,385,400,415,430,450,475,510,550,590,630,680];
 const ys=[0,40,80,120,160,190,205,220,235,250,265,280,295,310,325,340,355,370,385,400,420,445,470,500,540,580,620,655];
 const vertices=xs.flatMap(()=>[]);for(const y of ys)for(const x of xs)vertices.push([x,y]);
 const triangles=[];for(let y=0;y<ys.length-1;y++)for(let x=0;x<xs.length-1;x++){const a=y*xs.length+x,b=a+1,c=a+xs.length,d=c+1;triangles.push([a,b,d],[a,d,c]);}
 function bone(b){return {id:b.id,parent:b.parent,x:b.x,y:b.y,rx:Math.max(5,b.rx||20),ry:Math.max(5,b.ry||20),group:b.group,z:b.z||0,angle:0,min:-35,max:35,physics:{enabled:false,stiffness:65,damping:12,gravity:0}};}
 function defaults(){
  const bones=M.skeleton('portrait').map(bone);
  function add(id,parent,x,y,rx,ry){bones.push(bone({id,parent,x,y,rx,ry,group:'face',z:.5}));}
  for(const [s,x,y] of [['R',265,278],['L',378,237]]){
   add('lidUpper'+s,'eye'+s,x,y-8,28,9);add('lidLower'+s,'eye'+s,x,y+8,28,9);add('iris'+s,'eye'+s,x,y,12,13);
   add('browInner'+s,'brow'+s,x+8,y-27,15,9);add('browOuter'+s,'brow'+s,x-12,y-23,15,9);
  }
  add('lipUpper','mouth',349,340,23,8);add('lipLower','mouth',349,349,23,9);add('lipCornerL','mouth',368,344,12,10);add('lipCornerR','mouth',330,344,12,10);add('jaw','chin',357,385,35,25);
  return {version:1,view:'portrait',bones,vertices:vertices.map(v=>v.slice()),weights:{},physics:true};
 }
 function validate(raw){
  if(!raw||raw.version!==1||raw.view!=='portrait'||!Array.isArray(raw.bones)||raw.bones.length<1||raw.bones.length>96||!Array.isArray(raw.vertices)||raw.vertices.length!==vertices.length)throw Error('不相容的半身骨架格式');
  const ids=new Set(),out={version:1,view:'portrait',bones:[],vertices:[],weights:{},physics:raw.physics!==false};
  for(const b of raw.bones){
   if(!b||!idOK.test(b.id)||['constructor','prototype','toString','valueOf','hasOwnProperty'].includes(b.id)||ids.has(b.id)||!groups.includes(b.group)||!Number.isFinite(b.x)||!Number.isFinite(b.y)||b.x<0||b.x>W||b.y<0||b.y>H||!Number.isFinite(b.rx)||!Number.isFinite(b.ry)||b.rx<5||b.rx>300||b.ry<5||b.ry>300||!Number.isFinite(b.min)||!Number.isFinite(b.max)||b.min< -180||b.max>180||b.min>b.max||!Number.isFinite(b.angle)||b.angle<b.min||b.angle>b.max)throw Error('骨骼設定無效');
   if(b.parent!==null&&typeof b.parent!=='string')throw Error('父骨骼無效');
   ids.add(b.id);const p=b.physics||{};
   out.bones.push({id:b.id,parent:b.parent,x:b.x,y:b.y,rx:b.rx,ry:b.ry,group:b.group,z:clamp(num(b.z),0,2),angle:b.angle,min:b.min,max:b.max,physics:{enabled:p.enabled===true,stiffness:clamp(num(p.stiffness,65),1,160),damping:clamp(num(p.damping,12),1,40),gravity:clamp(num(p.gravity),-30,30)}});
  }
  if(!ids.has('root')||out.bones.find(b=>b.id==='root').parent!==null||out.bones.some(b=>b.id!=='root'&&!ids.has(b.parent)))throw Error('骨架必須以 root 為唯一根節點');
  order(out.bones);
  for(let i=0;i<vertices.length;i++){const v=raw.vertices[i],a=vertices[i];if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||Math.hypot(v[0]-a[0],v[1]-a[1])>45||v[0]<0||v[0]>W||v[1]<0||v[1]>H)throw Error('網格頂點無效');out.vertices.push(v.slice());}
  if(!triangles.every(t=>cross(...t.map(i=>out.vertices[i]))>1))throw Error('網格翻折');
  for(const [key,weights] of Object.entries(raw.weights||{})){
   if(!/^(0|[1-9]\d*)$/.test(key)||+key>=vertices.length||!weights||typeof weights!=='object'||Array.isArray(weights))throw Error('權重索引無效');
   let sum=0;const a={};for(const [id,v] of Object.entries(weights)){if(!ids.has(id)||!Number.isFinite(v)||v<0||v>1)throw Error('蒙皮權重無效');if(v>0){a[id]=v;sum+=v;}}
   if(Math.abs(sum-1)>1e-5)throw Error('蒙皮權重總和須為 1');out.weights[key]=a;
  }return out;
 }
 function order(bones){const map=new Map(bones.map(b=>[b.id,b])),seen=new Set(),active=new Set(),out=[];function visit(b){if(seen.has(b.id))return;if(active.has(b.id))throw Error('骨骼循環');active.add(b.id);if(b.parent!==null){if(!map.has(b.parent))throw Error('缺少父骨骼');visit(map.get(b.parent));}active.delete(b.id);seen.add(b.id);out.push(b);}for(const b of bones)visit(b);return out;}
 let materialField=null;
 function setMaterialField(field){materialField=typeof field==='function'?field:null;}
 function autoWeights(c,i){const [x,y]=c.vertices[i],smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);},neck=1-smooth((y-325)/115),headMask=neck*(1-smooth((Math.abs(x-350)-215)/100)),m=materialField?materialField(x,y):{front:0,rear:0},hair=clamp(m.front+m.rear,0,1),a={root:.12+(1-headMask)*.35};
  for(const b of c.bones){if(b.id==='root')continue;let v=Math.exp(-2*((x-b.x)/b.rx)**2-2*((y-b.y)/b.ry)**2);
   if(b.id==='head')v+=headMask*.9;
   if(b.id==='neck')v+=.65*Math.exp(-(((y-415)/47)**2)-((x-365)/105)**2);
   if(b.id==='torso')v+=.7*(1-neck)*Math.exp(-(((x-350)/240)**2));
   if(b.group==='face')v*=1.65*(1-.94*hair);
   if(b.group==='hair')v*=.65+hair*2;
   if(b.group==='body'&&b.id!=='torso')v*=1-neck;
   if(v>.0005)a[b.id]=v;
  }
  const q=Object.entries(a),sum=q.reduce((s,v)=>s+v[1],0);return Object.fromEntries(q.map(([k,v])=>[k,v/sum]));}
 const weights=(c,i)=>c.weights[i]||autoWeights(c,i);
 function paint(c,id,x,y,radius,strength){if(!c.bones.some(b=>b.id===id))return 0;let n=0;radius=clamp(num(radius,35),5,150);strength=clamp(num(strength),-1,1);
  for(let i=0;i<c.vertices.length;i++){const v=c.vertices[i],d=Math.hypot(v[0]-x,v[1]-y);if(d>=radius)continue;const w={...weights(c,i)},old=w[id]||0,next=clamp(old+strength*(1-d/radius),0,1);if(Math.abs(next-old)<1e-7)continue;const rest=1-old;for(const k of Object.keys(w))if(k!==id)w[k]=rest>1e-8?w[k]*(1-next)/rest:0;if(rest<=1e-8&&next<1){const other=c.bones.find(b=>b.id!==id);if(!other)continue;w[other.id]=1-next;}w[id]=next;const sum=Object.values(w).reduce((a,b)=>a+b,0);c.weights[i]=Object.fromEntries(Object.entries(w).filter(([,v])=>v>1e-9).map(([k,v])=>[k,v/sum]));n++;}return n;}
 const storageKey='yunheng.upper.rig.v1';
 function expression(state={}){const out={...state};for(const side of ['L','R']){const b=clamp(num(state['blink'+side]),0,1);out['blink'+side]=b;for(const axis of ['X','Y'])out['gaze'+axis+side]=clamp(num(state['gaze'+axis+side]),-1,1)*(1-b)**2;}out.jaw=clamp(num(state.jaw),0,1);out.round=clamp(num(state.round),0,1);out.wide=clamp(num(state.wide),0,1)*(1-out.round*.65);return out;}
 function matrices(c,state={},dynamic={}){const world={},skin={},joints={},angles={};const map=new Map(c.bones.map(b=>[b.id,b])),ordered=order(c.bones);for(const b of ordered){
  const parent=map.get(b.parent),x=b.x-(parent?.x||0),y=b.y-(parent?.y||0);let dx=0,dy=0,drive=0,sx=1,sy=1;
  const v=k=>clamp(num(state[k]),-1,1);
  if(b.id==='torso'){dx=1.2*v('yaw');dy=-.65*num(dynamic.breath);drive=1.25*v('roll');sy=1+.004*num(dynamic.breath);}if(b.id==='neck'){dx=3*v('yaw');dy=2*v('pitch');drive=2*v('roll');}if(b.id==='head'){dx=15*v('yaw');dy=11*v('pitch');drive=8.75*v('roll');sx=1-.035*v('yaw')**2;}if(b.id==='sleeveL'||b.id==='sleeveR'){const side=b.id.endsWith('L')?-1:1;dy=side*1.3*v('roll')-.9*num(dynamic.breath);drive=side*.7*v('pitch');}
  if(b.group==='face'){dx=b.z*5*v('yaw');dy=b.z*4*v('pitch');if(b.id.startsWith('lidUpper'))dy+=v('blink'+b.id.at(-1))*4.5;if(b.id.startsWith('lidLower'))dy-=v('blink'+b.id.at(-1))*2.5;if(b.id.startsWith('iris')){dx+=v('gazeX'+b.id.at(-1))*2;dy+=v('gazeY'+b.id.at(-1))*2;}if(b.id==='jaw'||b.id==='lipLower')dy+=v('jaw')*2;if(b.id==='chin'){dy+=2.4*v('jaw');sy=1+.025*v('jaw');}if(b.id==='cheekL'||b.id==='cheekR'){const side=b.id.at(-1),smile=Math.max(v('smile'),v('smile'+side));dx+=(side==='L'?1:-1)*(1.5*smile+.7*v('jaw'));dy-=2.8*smile+.5*v('blink'+side);sx=1+.018*smile;}if(b.id==='nose'){sx=1+.032*v('jaw')+.018*v('smile');dy-=.45*v('smile');}if(b.id==='lipUpper')dy-=.55*v('jaw');if(b.id.startsWith('lipCorner')){dx+=(b.id.endsWith('L')?1:-1)*(v('wide')*2-v('round')*2);dy-=v('smile')*1.5;}if(b.id.startsWith('brow'))dy-=v('brow'+b.id.at(-1))*2;}
  const angle=clamp(b.angle+drive+num(dynamic[b.id]),b.min,b.max);angles[b.id]=angle;
  const m=mul(parent?world[parent.id]:ident,rotation(x+dx,y+dy,angle*Math.PI/180,sx,sy));world[b.id]=m;skin[b.id]=mul(m,tr(-b.x,-b.y));joints[b.id]=pt(m,0,0);
 }
 // Local paired joint constraints; propagate corrections through descendants.
 function shift(id,dx,dy){for(const b of ordered){let p=b;while(p&&p.id!==id)p=map.get(p.parent);if(!p)continue;for(const m of [world[b.id],skin[b.id]]){m[4]+=dx;m[5]+=dy;}joints[b.id][0]+=dx;joints[b.id][1]+=dy;}}
 function pair(a,b,parent,min,max){if(!joints[a]||!joints[b]||!world[parent]||map.get(a).parent!==parent||map.get(b).parent!==parent)return;const m=world[parent],n=Math.hypot(m[2],m[3])||1,ux=m[2]/n,uy=m[3]/n,g=(joints[b][0]-joints[a][0])*ux+(joints[b][1]-joints[a][1])*uy,d=clamp(g,min,max)-g;if(Math.abs(d)>1e-9){shift(a,-d*ux/2,-d*uy/2);shift(b,d*ux/2,d*uy/2);}}
 for(const side of ['L','R'])pair('lidUpper'+side,'lidLower'+side,'eye'+side,1,Math.max(1,16-15*clamp(num(state['blink'+side]),0,1)));
 pair('lipUpper','lipLower','mouth',1,9+9*clamp(num(state.jaw),0,1));
 return {world,skin,joints,angles};}
 function ik(c,id,target,steps=14){const map=new Map(c.bones.map(b=>[b.id,b])),end=map.get(id);if(!end||!target.every(Number.isFinite))return Infinity;const chain=[];let p=map.get(end.parent);while(p&&p.id!=='root'&&p.id!=='torso'&&chain.length<4){chain.push(p);p=map.get(p.parent);}for(let k=0;k<steps;k++){for(const b of chain){const j=matrices(c).joints,a=j[b.id],e=j[id];const diff=Math.atan2(target[1]-a[1],target[0]-a[0])-Math.atan2(e[1]-a[1],e[0]-a[0]);const d=Math.atan2(Math.sin(diff),Math.cos(diff))*180/Math.PI;b.angle=clamp(b.angle+d,b.min,b.max);}const e=matrices(c).joints[id];if(Math.hypot(e[0]-target[0],e[1]-target[1])<.5)break;}const e=matrices(c).joints[id];return Math.hypot(e[0]-target[0],e[1]-target[1]);}
 function moveVertex(c,i,x,y){const a=vertices[i];if(!a||!Number.isFinite(x)||!Number.isFinite(y)||Math.hypot(x-a[0],y-a[1])>45||x<0||x>W||y<0||y>H)return false;const old=c.vertices[i];c.vertices[i]=[x,y];if(!triangles.filter(t=>t.includes(i)).every(t=>cross(...t.map(j=>c.vertices[j]))>1)){c.vertices[i]=old;return false;}return true;}
 function grid(c,state={},dynamic={},palette=null){const m=matrices(c,state,dynamic),deformed=c.vertices.map(([x,y],i)=>{let X=0,Y=0;for(const [id,w] of Object.entries(palette?.[i]||weights(c,i))){const p=pt(m.skin[id]||ident,x,y);X+=w*p[0];Y+=w*p[1];}return [X,Y];});let factor=1;
  for(let k=0;k<18;k++){const v=c.vertices.map(([x,y],i)=>({x:vertices[i][0],y:vertices[i][1],X:x+(deformed[i][0]-x)*factor,Y:y+(deformed[i][1]-y)*factor}));if(triangles.every(t=>M.area(...t.map(i=>v[i]))>1))return {vertices:v,triangles,factor,joints:m.joints};factor*=.7;}
  return {vertices:c.vertices.map(([X,Y],i)=>({x:vertices[i][0],y:vertices[i][1],X,Y})),triangles,factor:0,joints:m.joints};
 }
 function spring(){const pos={},vel={};return {step(c,t,dt){dt=clamp(num(dt),0,.05);for(const b of c.bones){if(!c.physics||!b.physics.enabled){pos[b.id]=vel[b.id]=0;continue;}const p=b.physics,target=Math.sin(t*2+b.x*.01)*3+p.gravity;let x=pos[b.id]||0,v=vel[b.id]||0;v+=(p.stiffness*(target-x)-p.damping*v)*dt;x+=v*dt;pos[b.id]=clamp(x,-25,25);vel[b.id]=clamp(v,-180,180);}return {...pos};},reset(){for(const k of Object.keys(pos))delete pos[k];for(const k of Object.keys(vel))delete vel[k];}};}
 return {W,H,defaults,validate,copy,order,weights,paint,matrices,ik,moveVertex,grid,spring,vertices,triangles,storageKey,expression,setMaterialField};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createRigEditor(require('./head-mesh.js'));else window.YunhengRigEditor=createRigEditor(window.YunhengMesh);
