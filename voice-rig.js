/* Phase 13: local acoustic viseme estimates and procedural expression motion. */
const createYunhengVoice=function voiceFactory(){
 const clamp=(v,a=0,b=1)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;
 const names=['A','I','U','E','O'];
 // Broad acoustic prototypes in Hz. These are approximate and speaker dependent.
 const formants={A:[800,1350],I:[300,2450],U:[350,850],E:[480,2050],O:[530,1050]};
 const shapes={A:{jaw:.94,round:.04,wide:.30},I:{jaw:.22,round:.01,wide:.96},U:{jaw:.28,round:.98,wide:0},E:{jaw:.48,round:.04,wide:.78},O:{jaw:.72,round:.78,wide:.02}};
 const silent=()=>({jaw:0,round:0,wide:0});
 function analyze(samples,spectrum,rate,fft,threshold=.025){
  let sum=0;for(let i=0;i<samples.length;i++){const v=Number.isFinite(samples[i])?samples[i]:0;sum+=v*v;}
  const rms=Math.sqrt(sum/Math.max(1,samples.length)),level=clamp((rms-threshold)/.115);
  if(level<=0||!Number.isFinite(rate)||rate<=0||!fft)return {rms,level:0,vowel:'—',shape:silent()};
  // Gaussian weighting around two candidate formants; normalize each local band.
  const bin=rate/fft,energies=new Float64Array(spectrum.length);let peak=0,total=0,high=0;
  for(let i=Math.ceil(180/bin);i<Math.min(spectrum.length,Math.ceil(4000/bin));i++){
   const db=spectrum[i],v=Number.isFinite(db)?Math.pow(10,Math.max(-110,Math.min(0,db))/20):0;
   energies[i]=v;peak=Math.max(peak,v);total+=v;if(i*bin>3000)high+=v;
  }
  if(peak<.0001||!total)return {rms,level:0,vowel:'—',shape:silent()};
  function band(hz,width){let value=0,weight=0;for(let i=Math.max(1,Math.floor((hz-2*width)/bin));i<Math.min(energies.length,Math.ceil((hz+2*width)/bin));i++){const w=Math.exp(-.5*((i*bin-hz)/width)**2);value+=energies[i]*w;weight+=w;}return value/Math.max(.001,weight);}
  const scored=names.map(k=>{const [f1,f2]=formants[k];return [k,Math.sqrt(band(f1,100)*band(f2,180))/peak];}).sort((a,b)=>b[1]-a[1]);
  const confidence=scored[0][1];
  if(confidence<.025||high/total>.72)return {rms,level,vowel:'—',shape:{jaw:level*.28,round:0,wide:0}};
  // Smooth coarticulation: use the two strongest candidates, not a hard switch.
  const [a,b]=scored,w=clamp((a[1]-b[1])/Math.max(.001,a[1])*2.4,.55,1),shape={};
  for(const k of Object.keys(shapes.A))shape[k]=(w*shapes[a[0]][k]+(1-w)*shapes[b[0]][k])*level;
  return {rms,level,vowel:a[0],shape};
 }
 function mixFace(target,audio,weight,camera){
  const out={...target};weight=clamp(weight);
  for(const k of ['jaw','round','wide'])out[k]=clamp((camera?target[k]||0:0)*(1-weight)+(audio?.shape?.[k]||0)*weight);
  return out;
 }
 function createMotion(seed=173){
  let last=null,next=0,start=-Infinity,phase=0,level=0,random=seed>>>0;
  const rand=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296;};
  function reset(){last=null;next=0;start=-Infinity;phase=level=0;}
  function step(target,now,{camera=false,blink=true,micro=true,speech=0}={}){
   if(!Number.isFinite(now))return {...target};
   const dt=last===null||now<last||now-last>500?0:Math.min(100,now-last);
   if(!dt){next=now+1800+rand()*1800;start=-Infinity;}
   last=now;phase+=dt/1000;level+=(clamp(speech)-level)*(1-Math.exp(-dt/130));
   if(now>=next){start=now;next=now+2400+rand()*3200;}
   const age=now-start,close=age>=0&&age<180?Math.sin(Math.PI*age/180)**2:0,out={...target};
   if(blink&&!camera){out.blinkL=Math.max(out.blinkL||0,close);out.blinkR=Math.max(out.blinkR||0,close);}
   if(micro){
    const amount=camera?.28:1;
    for(const [k,n] of [['browL',0],['browR',.65]])out[k]=clamp((out[k]||0)+amount*(.024*Math.sin(phase*2.1+n)+level*.065),-1,1);
    if(!camera){out.yaw=clamp((out.yaw||0)+.016*Math.sin(phase*1.2),-1,1);out.pitch=clamp((out.pitch||0)+level*.025*Math.sin(phase*5),-1,1);
     for(const k of ['gazeXL','gazeXR'])out[k]=clamp((out[k]||0)+.027*Math.sin(phase*1.8),-1,1);}
   }return out;
  }return {step,reset};
 }
 return {names,formants,shapes,analyze,mixFace,createMotion,silent};
};
const createYunhengMicrophone=function microphoneFactory(core,env){
 let stream=null,context=null,source=null,analyser=null,samples=null,spectrum=null,token=0,pending=false,last=-Infinity,result={rms:0,level:0,vowel:'—',shape:core.silent()};
 function stop(){token++;pending=false;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;try{source?.disconnect();analyser?.disconnect();}catch{}if(context)Promise.resolve(context.close()).catch(()=>{});context=source=analyser=samples=spectrum=null;last=-Infinity;result={rms:0,level:0,vowel:'—',shape:core.silent()};}
 async function start(){
  if(pending||stream)return false;const id=++token;pending=true;let s=null,c=null;
  try{const Audio=env.AudioContext||env.webkitAudioContext;if(!Audio||!env.navigator?.mediaDevices?.getUserMedia)throw Error('需 HTTPS 或 localhost 與 Web Audio 支援');
   // Resume on user gesture before waiting for permission (WebKit).
   c=new Audio();context=c;
   let timer;try{await Promise.race([c.resume(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('音訊引擎啟動逾時，請確認瀏覽器音訊權限與裝置')),6000);})]);}finally{clearTimeout(timer);}if(id!==token)return false;
   const media=env.navigator.mediaDevices,supported=media.getSupportedConstraints?.()||{},audio={};for(const [key,value] of Object.entries({echoCancellation:true,noiseSuppression:true,autoGainControl:false}))if(supported[key])audio[key]=value;
   try{s=await media.getUserMedia({audio:Object.keys(audio).length?audio:true,video:false});}catch(error){if(id!==token)return false;if(!Object.keys(audio).length||!['OverconstrainedError','ConstraintNotSatisfiedError','TypeError'].includes(error.name))throw error;s=await media.getUserMedia({audio:true,video:false});}
   if(id!==token){s.getTracks().forEach(t=>t.stop());return false;}
   stream=s;source=c.createMediaStreamSource(s);analyser=c.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.15;source.connect(analyser);
   samples=new Float32Array(analyser.fftSize);spectrum=new Float32Array(analyser.frequencyBinCount);
   for(const t of s.getAudioTracks())t.addEventListener('ended',()=>{if(id===token)stop();});
   return true;
  }catch(e){if(id===token)stop();if(id!==token&&s&&s!==stream)s.getTracks().forEach(t=>t.stop());throw e;}
  finally{if(id===token)pending=false;}
 }
 function read(now,threshold=.025){
  if(!analyser||!stream||context.state!=='running')return {rms:0,level:0,vowel:'—',shape:core.silent()};
  if(now-last<33&&now>=last)return result;last=now;
  analyser.getFloatTimeDomainData(samples);analyser.getFloatFrequencyData(spectrum);result=core.analyze(samples,spectrum,context.sampleRate,analyser.fftSize,threshold);return result;
 }
 return {start,stop,read,get active(){return !!stream;},get pending(){return pending;}};
};
if(typeof module!=='undefined'&&module.exports)module.exports={core:createYunhengVoice(),microphone:createYunhengMicrophone};else{window.YunhengVoice=createYunhengVoice();window.YunhengMicrophone=createYunhengMicrophone(window.YunhengVoice,window);}
