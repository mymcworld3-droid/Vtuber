const {test}=require('node:test');const assert=require('node:assert/strict');const {core:V,microphone}=require('../voice-rig.js');const LP=require('../live-protocol.js'),F=require('../face-rig.js');
function signal(name,rate,amp=.18){const fft=2048,samples=Float32Array.from({length:fft},(_,i)=>amp*Math.sin(i*.1)),spectrum=new Float32Array(fft/2),[a,b]=V.formants[name];for(let i=0;i<spectrum.length;i++){const hz=i*rate/fft;spectrum[i]=20*Math.log10(Math.max(1e-6,.6*Math.exp(-.5*((hz-a)/65)**2)+.5*Math.exp(-.5*((hz-b)/105)**2)));}return {samples,spectrum,rate,fft};}
test('phase 13 acoustic prototypes, gate, blend and OBS compatibility',()=>{
 for(const rate of [44100,48000])for(const name of V.names){const {samples,spectrum,fft}=signal(name,rate);const a=V.analyze(samples,spectrum,rate,fft);assert.equal(a.vowel,name);assert.ok(a.level>.5);assert.ok(Object.values(a.shape).every(x=>x>=0&&x<=1));assert.deepEqual(V.analyze(new Float32Array(fft),spectrum,rate,fft).shape,V.silent());}
 const target={jaw:.3,round:.1,wide:.5,blinkL:.6,yaw:.8,smile:.5},audio={shape:V.shapes.A};
 assert.deepEqual(V.mixFace(target,audio,0,true),target);
 const x=V.mixFace(target,audio,1,true);assert.equal(x.jaw,V.shapes.A.jaw);assert.equal(x.blinkL,.6);assert.equal(x.yaw,.8);
 assert.equal(V.mixFace(target,{shape:V.silent()},1,false).jaw,0);
 const snapshot=LP.snapshot({state:x,audio:[1,2,3]});assert.equal(snapshot.state.jaw,x.jaw);assert.equal(Object.keys(snapshot.state).length,18);assert.ok(!('audio'in snapshot));
 let y=F.zero();for(let i=0;i<30;i++)y=F.step(y,V.shapes.I,16.667,.65,1);assert.ok(Math.abs(y.wide-V.shapes.I.wide)<.001);
});
test('phase 13 natural blinking, bounded motion and camera priority',()=>{
 const m=V.createMotion(9);let peak=0,events=0,prev=0;
 for(let t=0;t<20000;t+=10){const s=m.step({},t,{speech:.8});peak=Math.max(peak,s.blinkL||0);if(s.blinkL>.5&&prev<=.5)events++;prev=s.blinkL;assert.ok(Math.abs(s.pitch||0)<=.026&&Math.abs(s.yaw||0)<=.017);}
 assert.ok(peak>.95&&events>=3&&events<=8);
 for(let t=20000;t<25000;t+=10){const s=m.step({blinkL:.4,blinkR:.1,yaw:.7,gazeXL:.2},t,{camera:true});assert.equal(s.blinkL,.4);assert.equal(s.blinkR,.1);assert.equal(s.yaw,.7);assert.equal(s.gazeXL,.2);}
 assert.deepEqual(m.step({jaw:.3},50000,{blink:false,micro:false}),{jaw:.3});m.reset();assert.equal(m.step({},0,{micro:false}).blinkL,0);
});
test('phase 13 microphone lifecycle and cancellation',async()=>{
 let stopped=0,closed=0,resolve,ended;
 const track={stop(){stopped++;},addEventListener(k,fn){ended=fn;}},stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 class Audio{constructor(){this.state='running';this.sampleRate=48000;}resume(){return Promise.resolve();}close(){closed++;return Promise.resolve();}createMediaStreamSource(){return {connect(){},disconnect(){}};}createAnalyser(){return {fftSize:2048,frequencyBinCount:1024,disconnect(){},getFloatTimeDomainData(a){a.fill(.18);},getFloatFrequencyData(a){a.set(signal('A',48000).spectrum);}};}}
 const env={AudioContext:Audio,navigator:{mediaDevices:{getUserMedia:()=>Promise.resolve(stream)}}},mic=microphone(V,env);
 assert.ok(await mic.start());assert.ok(mic.active);assert.equal(mic.read(100).vowel,'A');assert.equal(await mic.start(),false);ended();assert.ok(!mic.active);assert.equal(stopped,1);assert.equal(closed,1);
 env.navigator.mediaDevices.getUserMedia=()=>new Promise(r=>resolve=r);const task=mic.start();for(let i=0;i<12&&!resolve;i++)await Promise.resolve();assert.equal(typeof resolve,'function');mic.stop();resolve(stream);assert.equal(await task,false);assert.ok(!mic.active);assert.equal(stopped,2);assert.equal(closed,2);
 env.navigator.mediaDevices.getUserMedia=()=>Promise.reject(Error('denied'));await assert.rejects(mic.start(),/denied/);assert.ok(!mic.active&&!mic.pending);assert.equal(closed,3);
});
