const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const P=require('../live-protocol.js');
const checkOutput=async function checkOutput(code,P,assert){
 let t=0,wall=1000,packet=null,draws=[],reports=[],configs=[],burst=0,mode='daily',active=false,loaded=false,modelLoads=0,queue=[];
 const make=()=>({style:{},width:0,height:0,getContext:()=>({setTransform(){},clearRect(){}})});const nodes={avatar:make(),fxBack:make(),fxFront:make(),cubismCanvas:make()};
 const doc={getElementById:id=>nodes[id],addEventListener(){}};
 const client={enabled:true,request:async(p,b)=>{if(p==='/api/state')return {packet};reports.push(b);return {};},sharedFiles:async()=>[{}]};
 const R={ready:true,getNeutral:()=>({}),setView(){},setPhysics(){},setQuality:q=>configs.push(q),render(c,w,h,s){draws.push(s.yaw);},resetPhysics(){}};
 const CB={get active(){return active;},get loaded(){return loaded;},visible:v=>{active=v&&loaded;},configure(){},load:async()=>{modelLoads++;active=loaded=true;},unload:()=>{active=loaded=false;},draw:()=>true,expression:async()=>{},pause(){}};
 const W={YunhengLiveProtocol:P,YunhengLiveClient:{create:()=>client},YunhengFace:{step:(a,b)=>b},YunhengFaceRenderer:{init(){},draw(){}},YunhengFX:{configure(){},setMode:v=>mode=v,burst:()=>burst++,tick(){},attached(){},pause(){}},YunhengCubism:CB,YunhengRig:R,addEventListener(){}};
 class AC{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}}
 const raf=f=>queue.push(f);
 new Function('window','document','innerWidth','innerHeight','devicePixelRatio','performance','Date','requestAnimationFrame','setTimeout','clearTimeout','AbortController',code)(W,doc,390,720,3,{now:()=>t},{now:()=>wall},raf,()=>1,()=>{},AC);
 async function step(ms){t+=ms;wall+=ms;const f=queue.shift();assert(typeof f==='function','animation scheduled');f(t);for(let i=0;i<12;i++)await Promise.resolve();}
 packet={receivedAt:wall,snapshot:P.snapshot({state:{yaw:.6},fx:{mode:'battle'},burst:wall,performance:'auto',source:'camera',tracking:true,sampleAt:wall-30})};
 await step(60);await step(60);assert(draws.at(-1)===.6&&mode==='battle'&&burst===1,'state and burst '+JSON.stringify({draws,mode,burst}));assert(nodes.avatar.width===390&&configs.at(-1)==='low','mobile quality');
 await step(60);assert(burst===1,'burst dedup');for(let i=0;i<9;i++)await step(60);assert(reports.some(r=>r.sampleMs!==null&&r.sampleMs>=30),'sample age report');
 packet={receivedAt:wall,snapshot:P.snapshot({engine:'cubism',shared:true,fx:{mode:'tech'}})};await step(60);await step(60);await step(60);assert(modelLoads===1&&active&&nodes.avatar.style.visibility==='hidden','shared Cubism output');
 packet={receivedAt:wall,snapshot:P.snapshot({engine:'cubism',shared:false})};await step(60);await step(60);assert(!active&&nodes.avatar.style.visibility==='visible','private model fallback');
 packet=null;await step(1600);await step(60);assert(draws.at(-1)===0&&mode==='daily','stale neutral');
};
test('phase 8 output integration: state, burst, quality, model switch and expiry',async()=>{await checkOutput(fs.readFileSync(path.join(__dirname,'../output.js'),'utf8'),P,assert.ok);});
