/* Phase 5: fixed-step bounded spring physics. */
const createYunhengPhysics=function factory(){
 const clamp=(v,a,b)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):0;
 const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
 const win=(x,a,b,c,d)=>smooth((x-a)/(b-a))*(1-smooth((x-c)/(d-c)));
 const config={hair:[95,13,10,.27],strandL:[65,9,9,.36],strandR:[72,10,9,.34],earring:[46,7,15,.42],sleeveL:[82,15,9,.20],sleeveR:[85,15,9,.20],tailL:[36,8,14,.38],tailR:[40,9,14,.38],body:[72,16,8,.12]};
 const channels=Object.keys(config),zero=()=>Object.fromEntries(channels.map(k=>[k,0]));
 function create(){let x=zero(),v=zero(),drive=zero(),acc=0,last=null,prev={},phase=0;
  function reset(){x=zero();v=zero();drive=zero();acc=0;last=null;prev={};phase=0;}
  function update(now,pose={},o={}){
   if(o.enabled===false||!Number.isFinite(now)){reset();return {...zero(),breath:0};}
   const amount=clamp(o.amount??1,0,1.5),wind=clamp(o.wind??.15,0,1),p=Object.fromEntries(['yaw','pitch','roll'].map(k=>[k,clamp(pose[k],-1,1)]));
   function output(){return {...Object.fromEntries(channels.map(k=>[k,clamp(x[k]*amount,-config[k][3],config[k][3])])),breath:o.breath===false?0:Math.sin(phase*2*Math.PI/4.2)*amount};}
   if(last===null||now-last>250||now<last){reset();last=now;prev=p;return output();}
   const dt=Math.min(.08,(now-last)/1000);last=now;if(dt<=0)return output();
   const vel=k=>clamp((p[k]-prev[k])/dt,-5,5),turn=clamp(-.15*vel('yaw')-.11*vel('roll')-.10*p.roll,-1,1),lift=-.12*vel('pitch');prev=p;
   const target={hair:turn*.8+lift*.15,strandL:turn+lift*.26,strandR:turn-lift*.24,earring:turn*1.1+p.roll*.16,sleeveL:turn*.42+lift*.3,sleeveR:turn*.42-lift*.3,tailL:turn*.62+lift*.32,tailR:turn*.62-lift*.32,body:turn*.3+lift*.35};
   for(const k of channels)drive[k]+=(target[k]-drive[k])*(1-Math.exp(-dt*14));
   const h=1/120;acc+=dt;let n=0;
   while(acc+1e-10>=h&&n++<10){phase+=h;for(let i=0;i<channels.length;i++){const k=channels[i],[stiff,damp,g,lim]=config[k],eq=clamp(drive[k]+wind*.1*Math.sin(phase*(.7+i*.07)+i*1.29),-lim,lim);v[k]+=h*(stiff*(eq-x[k])-damp*v[k]-g*Math.sin(x[k]));x[k]+=h*v[k];if(Math.abs(x[k])>lim){x[k]=Math.sign(x[k])*lim;if(v[k]*x[k]>0)v[k]=0;}}acc-=h;}
   return output();
  }return {update,reset};
 }
 function offset(view,group,x,y,s){
  let dx=0,dy=0;const add=(w,a,b=0)=>{dx+=w*a;dy+=w*b;};const h=s.hair||0,l=s.strandL||0,r=s.strandR||0,e=s.earring||0,b=s.breath||0,body=s.body||0;
  if(group==='head'){
   if(view==='portrait'){
    add(win(x,90,145,555,615)*(1-smooth((y-85)/110)),h*18,h*4);
    add(win(x,90,125,185,228)*win(y,90,160,285,346),l*20,l*3);
    add(win(x,430,500,562,620)*win(y,70,130,235,280),r*19,r*3);
    add(win(x,455,476,504,525)*smooth((y-300)/125),e*15,-Math.abs(e)*2);
   }else{
    add(win(x,85,95,148,160)*(1-smooth((y-10)/19)),h*3,h*.7);
    add(win(x,87,92,101,108)*win(y,8,17,36,43),l*3.5,l*.5);
    add(win(x,134,142,151,158)*win(y,8,17,36,43),r*3.5,r*.5);
    add(win(x,128,133,143,149)*smooth((y-47)/19),e*3,-Math.abs(e)*.4);
   }
  }else if(view==='portrait'){
   const root=smooth((y-455)/55);add(root*(1-smooth((x-145)/155)),(s.sleeveL||0)*16,(s.sleeveL||0)*2);
   add(root*smooth((x-480)/155),(s.sleeveR||0)*16,(s.sleeveR||0)*2);
   add(root*win(x,150,230,510,620),body*10,-b*1.5);
  }else{
   const shoulder=win(y,75,100,139,166);add(shoulder*win(x,23,43,76,100),(s.sleeveL||0)*5);add(shoulder*win(x,140,161,190,207),(s.sleeveR||0)*5);
   const hem=win(y,162,265,405,439);add(hem*(1-smooth((x-35)/35)),(s.tailL||0)*8,-Math.abs(s.tailL||0)*1.2);
   add(hem*smooth((x-170)/35),(s.tailR||0)*8,-Math.abs(s.tailR||0)*1.2);
   add(win(y,78,95,129,147)*win(x,76,98,142,159),body*2,-b*.6);
  }
  const lim=view==='portrait'?8:3.1;return [clamp(dx,-lim,lim),clamp(dy,-lim*.45,lim*.45)];
 }
 function signature(s,g){return (g==='head'?['hair','strandL','strandR','earring']:['sleeveL','sleeveR','tailL','tailR','body','breath']).map(k=>Math.round((s[k]||0)*40)).join(',');}
 function active(s,g){return signature(s,g).split(',').some(v=>v!=='0');}
 return {create,offset,signature,active,config,channels,zero};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createYunhengPhysics();else window.YunhengPhysics=createYunhengPhysics();
