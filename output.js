/* Clean alpha output; independently renders the newest controller state. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),P=window.YunhengLiveProtocol,client=window.YunhengLiveClient.create(),F=window.YunhengFace,FR=window.YunhengFaceRenderer,FX=window.YunhengFX,CB=window.YunhengCubism,R=window.YunhengRig;
 const canvas=$('avatar'),ctx=canvas.getContext('2d',{alpha:true}),back=$('fxBack'),front=$('fxFront'),cubism=$('cubismCanvas');
 let packet=null,frame=P.snapshot(),lastPoll=0,lastDraw=-Infinity,lastStatus=0,lastReport=0,lastBurst=0,clockStart=performance.now(),count=0,fps=0,avg=0,syncMs=0,slow=false,lastConfig='',lastExpression=null,loading=null,loadFailure='',attempted=false,closed=false,pollBusy=false,reportBusy=false;
 let current=P.zero(),lastFrame=0,appliedRig=0,rigLoading=false,rigError='',rigRetry=0;R.setUpperConfig?.(null);
 function syncRig(s){if(!R.setUpperConfig)return;if(!s.rigId){if(appliedRig){R.setUpperConfig(null);appliedRig=0;}rigError='';return;}if(s.rigId===appliedRig||rigLoading||performance.now()<rigRetry)return;rigLoading=true;const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),5000);client.request('/api/rig',undefined,ac.signal).then(r=>{if(r.id===s.rigId&&r.config&&frame.rigId===r.id){R.setUpperConfig(r.config);appliedRig=r.id;rigError='';}}).catch(e=>{rigError='骨架同步失敗：'+e.message;rigRetry=performance.now()+2000;}).finally(()=>{clearTimeout(timer);rigLoading=false;});}
 function init(){for(const v of ['portrait','full']){const source=R.getNeutral(v);if(source)FR.init(v,source);}}
 document.addEventListener('yunheng-rig-ready',init);if(R.ready)init();
 function configure(s,b){
  const key=JSON.stringify([s.view,s.quality,b.quality,s.fx,s.physics,s.cubism]);
  if(key!==lastConfig){lastConfig=key;R.setView(s.view);R.setPhysics(s.physics);FX.configure({enabled:s.fx.enabled,intensity:s.fx.intensity,quality:b.quality==='low'?'low':s.fx.quality,reduced:s.fx.reduced});FX.setMode(s.fx.mode);CB.configure({...s.cubism,quality:b.quality==='low'?'low':s.quality});R.setQuality(b.quality==='low'?'low':s.quality);}
 }
 function ensureModel(s){
  const wanted=s.engine==='cubism'&&s.shared;
  if(!wanted){if(loading){loading.abort();loading=null;CB.unload();}if(CB.active)CB.visible(false);attempted=false;loadFailure='';return;}
  if(CB.loaded){if(!CB.active&&!attempted){attempted=true;loadFailure='';CB.visible(true);}return;}
  if(attempted||loading)return;
  attempted=true;const ac=new AbortController();loading=ac;loadFailure='';
  client.sharedFiles(ac.signal).then(files=>{if(ac.signal.aborted)throw Error('已取消');return CB.load(files,cubism,msg=>{if(!ac.signal.aborted)loadFailure=msg;});}).then(()=>{if(!ac.signal.aborted){loadFailure='';lastExpression=null;}}).catch(e=>{if(!ac.signal.aborted)loadFailure='Cubism：'+e.message;}).finally(()=>{if(loading===ac)loading=null;});
 }
 async function poll(){
  if(closed||pollBusy||!client.enabled)return;pollBusy=true;const began=performance.now(),ac=new AbortController(),timer=setTimeout(()=>ac.abort(),800);
  try{const r=await client.request('/api/state',undefined,ac.signal);packet=r.packet;syncMs=performance.now()-began;}catch(e){/* expiry is handled by draw */}finally{clearTimeout(timer);pollBusy=false;}
 }
 function report(s,now,activeEngine){
  if(now-lastReport<500||reportBusy||!client.enabled)return;lastReport=now;reportBusy=true;
  const age=s.source==='camera'&&s.tracking&&s.sampleAt?Math.max(0,Date.now()-s.sampleAt):null;
  const status=!P.fresh(packet,Date.now())?'等待控制台／訊號逾時':s.engine==='cubism'&&!s.shared?'本機匯入模型無法跨 OBS；請用共用模型':loading?'載入共用模型中':loadFailure||rigError||(s.rigId!==appliedRig?'同步骨架中':'同步中');
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),1000);client.request('/api/stats',P.stats({fps,renderMs:avg,syncMs,sampleMs:age,engine:activeEngine,status}),ac.signal).catch(()=>{}).finally(()=>{clearTimeout(timer);reportBusy=false;});
 }
 function draw(now){
  const s=P.fresh(packet,Date.now())?packet.snapshot:P.snapshot({...frame,state:P.zero(),source:'idle',tracking:false,sampleAt:0,burst:0,expression:'',physics:{...frame.physics,enabled:false},fx:{...frame.fx,mode:'daily'}});
  const w=innerWidth,h=innerHeight,b=P.budget(s.performance,w,slow);
  if(now-lastPoll>=1000/b.sync){lastPoll=now;poll();}
  if(now-lastDraw<1000/b.fps-1){requestAnimationFrame(draw);return;}
  const dt=lastFrame?Math.min(100,now-lastFrame):16.7;lastFrame=now;lastDraw=now;frame=s;
  const started=performance.now();configure(s,b);syncRig(s);ensureModel(s);
  if(P.fresh(packet,Date.now()))current=s.state;else current=F.step(current,s.state,dt,.8,1);
  if(s.burst>lastBurst){lastBurst=s.burst;if(Date.now()-s.burst<1450&&s.fx.mode==='battle')FX.burst(now);}
  if(CB.active&&s.expression!==lastExpression){lastExpression=s.expression;CB.expression(s.expression).catch(e=>{loadFailure='表情載入失敗：'+e.message;});}
  const d=Math.min(devicePixelRatio||1,b.dpr),W=Math.max(1,Math.round(w*d)),H=Math.max(1,Math.round(h*d));
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  FX.tick(now,w,h,CB.active?'full':s.view,back,front,d);
  const cb=CB.active&&CB.draw(now,w,h,current,d);canvas.style.visibility=cb?'hidden':'visible';
  if(!cb&&!CB.active&&s.engine==='cubism'&&s.shared&&CB.loaded&&attempted&&!loadFailure)loadFailure='Cubism 渲染中斷，已回退雲珩；切換引擎後重試';
  if(!cb)R.render(ctx,w,h,current,(v,c)=>FR.draw(v,c,current),(c,v,source,t)=>FX.attached(c,v,source,t));
  const elapsed=performance.now()-started;avg=avg?avg*.9+elapsed*.1:elapsed;
  if(avg>26)slow=true;else if(avg<12)slow=false;
  count++;if(now-clockStart>=500){fps=count*1000/(now-clockStart);clockStart=now;count=0;}
  report(s,now,cb?'cubism':'yunheng');requestAnimationFrame(draw);
 }
 window.addEventListener('pagehide',()=>{closed=true;loading?.abort();CB.unload();});document.addEventListener('visibilitychange',()=>{if(document.hidden){FX.pause();CB.pause();R.resetPhysics();}});
 requestAnimationFrame(draw);
})();
