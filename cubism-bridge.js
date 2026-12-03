/* Phase 7: Cubism 3/4 integration via official Core and pinned Pixi adapter. */
const createCubismBridge=function coreFactory(){
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:0));
 const signed=v=>clamp(v,-1,1),unit=v=>clamp(v,0,1);
 const ids={yaw:'ParamAngleX',pitch:'ParamAngleY',roll:'ParamAngleZ',eyeL:'ParamEyeLOpen',eyeR:'ParamEyeROpen',gazeX:'ParamEyeBallX',gazeY:'ParamEyeBallY',browL:'ParamBrowLY',browR:'ParamBrowRY',browFormL:'ParamBrowLForm',browFormR:'ParamBrowRForm',jaw:'ParamMouthOpenY',mouth:'ParamMouthForm',body:'ParamBodyAngleX',breath:'ParamBreath'};
 function relative(path){if(typeof path!=='string'||!path||path.length>512||/[\\%:?#\u0000-\u001f]/.test(path)||path.startsWith('/')||path.split('/').some(x=>!x||x==='.'||x==='..'||x==='__proto__'||x==='constructor'||x==='prototype'))throw Error('不安全或不支援的相對路徑：'+String(path));return path;}
 function references(json){
  const r=json?.FileReferences;if(json?.Version!==3||!r||typeof r.Moc!=='string'||!Array.isArray(r.Textures)||!r.Textures.length||r.Textures.length>32)throw Error('不是有效的 Cubism model3.json');
  const out=new Set(),add=(p,ext)=>{p=relative(p);if(!ext.test(p))throw Error('不支援的資源類型：'+p);out.add(p);};
  add(r.Moc,/\.moc3$/i);for(const p of r.Textures)add(p,/\.png$/i);
  for(const [k,ext] of Object.entries({Physics:/\.physics3\.json$/i,Pose:/\.pose3\.json$/i,DisplayInfo:/\.cdi3\.json$/i,UserData:/\.userdata3\.json$/i}))if(r[k]!==undefined)add(r[k],ext);
  if(r.Expressions!==undefined&&!Array.isArray(r.Expressions))throw Error('Expressions 格式錯誤');
  for(const e of r.Expressions||[]){if(!e||typeof e.Name!=='string'||!e.Name)throw Error('表情名稱缺失');add(e.File,/\.exp3\.json$/i);}
  if(r.Motions!==undefined&&(!r.Motions||typeof r.Motions!=='object'||Array.isArray(r.Motions)))throw Error('Motions 格式錯誤');
  for(const group of Object.values(r.Motions||{})){if(!Array.isArray(group))throw Error('動作群組格式錯誤');for(const m of group){add(m?.File,/\.motion3\.json$/i);if(m.Sound!==undefined)add(m.Sound,/\.(wav|mp3|ogg|m4a)$/i);}}
  if(out.size>250)throw Error('模型資源數量超過上限');return [...out];
 }
 async function packageFiles(files){
  const list=Array.from(files||[]);if(!list.length||list.length>500)throw Error('請選擇一個模型資料夾（最多 500 個檔案）');
  const map=new Map();for(const f of list){const p=relative(f.webkitRelativePath||f.name);if(map.has(p))throw Error('重複路徑：'+p);map.set(p,f);}
  const models=[...map.keys()].filter(x=>x.endsWith('.model3.json'));if(models.length!==1)throw Error('資料夾必須恰有一個 .model3.json');
  const name=models[0],file=map.get(name);if(file.size>2*1024*1024)throw Error('模型設定檔過大');
  const json=JSON.parse(await file.text()),refs=references(json),prefix=name.slice(0,name.lastIndexOf('/')+1),selected=new Map();let size=0;
  for(const ref of refs){const f=map.get(prefix+ref);if(!f)throw Error('缺少模型資源：'+ref);size+=f.size;if(f.size>64*1024*1024||size>180*1024*1024)throw Error('模型資源超過大小限制');selected.set(ref,f);}
  return {json,name,files:selected};
 }
 function ranges(core){
  const p=core.getModel().parameters, map=new Map();
  for(let i=0;i<p.count;i++){const min=p.minimumValues[i],max=p.maximumValues[i],def=p.defaultValues[i];if([min,max,def].every(Number.isFinite)&&max>=min)map.set(String(p.ids[i]),{i,min,max,def:clamp(def,min,max)});}
  return map;
 }
 function targets(s={},o={},time=0){
  const sx=o.flipX?-1:1,sy=o.flipY?-1:1, sr=o.flipRoll?-1:1;
  return {yaw:signed(s.yaw)*sx,pitch:-signed(s.pitch)*sy,roll:-signed(s.roll)*sr,eyeL:1-unit(s.blinkL),eyeR:1-unit(s.blinkR),
   gazeX:-signed((signed(s.gazeXL)+signed(s.gazeXR))/2)*sx,gazeY:-signed((signed(s.gazeYL)+signed(s.gazeYR))/2)*sy,
   browL:signed(s.browL),browR:signed(s.browR),browFormL:signed(s.browL),browFormR:signed(s.browR),jaw:unit(s.jaw),mouth:signed(unit(s.smile)+.35*unit(s.wide)-unit(s.frown)-.6*unit(s.round)),body:.35*signed(s.yaw)*sx,breath:o.breath===false?0:.5+.5*Math.sin(time*2*Math.PI/4.2)};
 }
 function mappedValue(r,k,v){if(k==='eyeL'||k==='eyeR')return v<1?r.min+(r.def-r.min)*v:r.def;
  if(k==='jaw'||k==='breath')return r.min+(r.max-r.min)*unit(v);
  return v<0?r.def+(r.def-r.min)*v:r.def+(r.max-r.def)*v;}
 function apply(core,map,state,o={},time=0){
  const t=targets(state,o,time),weight=unit(o.weight??1);let applied=0;
  for(const [k,id] of Object.entries(ids)){const r=map.get(id);if(!r)continue;const target=mappedValue(r,k,t[k]),current=core.getParameterValueByIndex(r.i);core.setParameterValueByIndex(r.i,clamp((Number.isFinite(current)?current:r.def)*(1-weight)+target*weight,r.min,r.max));applied++;}
  return applied;
 }
 function attach(model,read){
  const internal=model.internalModel,core=internal.coreModel,map=ranges(core),natural=internal.updateNaturalMovements,physics=internal.physics;
  // v0.4.0 calls this method AFTER expression/idle/focus and BEFORE physics/pose.
  // This makes tracking available to the actual model's physics input parameters.
  if(typeof natural!=='function')throw Error('不相容的 Cubism Web runtime');
  internal.updateNaturalMovements=function(dt,now){const f=read();if(f.options.breath!==false)natural.call(this,dt,now);apply(core,map,f.state,f.options,now/1000);};
  if(physics&&typeof physics.evaluate==='function'){const evaluate=physics.evaluate;physics.evaluate=function(...args){if(read().options.physics!==false)return evaluate.apply(this,args);};}
  return {mapped:Object.values(ids).filter(id=>map.has(id)),missing:Object.values(ids).filter(id=>!map.has(id)),physics:!!physics};
 }
 return {relative,references,packageFiles,ranges,targets,apply,attach,ids};
};
const createCubismRuntime=function runtimeFactory(C,env){
 const {window:W,document:D,URL:U,performance:clock}=env;
 const options={weight:1,physics:true,breath:true,flipX:false,flipY:false,flipRoll:false,quality:'auto',zoom:1};
 let state={},status=()=>{},active=false,model=null,app=null,canvas=null,resources=[],generation=0,loading=false,last=null,lastW=0,lastH=0,lastD=0,baseW=1,baseH=1,info=null,scriptPromise=null,contextHandler=null;
 const links={pixi:'https://cdn.jsdelivr.net/npm/pixi.js@6.5.10/dist/browser/pixi.min.js',core:'vendor/live2dcubismcore.min.js',wrapper:'https://cdn.jsdelivr.net/npm/pixi-live2d-display@0.4.0/dist/cubism4.min.js'};
 function script(url,valid,label){if(valid())return Promise.resolve();return new Promise((resolve,reject)=>{const el=D.createElement('script');el.src=url;el.async=true;let done=false;const finish=(err)=>{if(done)return;done=true;W.clearTimeout(timer);if(err){el.remove();reject(Error(label+'：'+err));}else resolve();};const timer=W.setTimeout(()=>finish('載入逾時'),20000);el.onload=()=>finish(valid()?null:'API 不相容');el.onerror=()=>finish('無法載入 '+url);D.head.appendChild(el);});}
 async function ensure(){
  if(!scriptPromise)scriptPromise=(async()=>{await script(links.core,()=>!!W.Live2DCubismCore,'請先安裝官方 Cubism Core');await script(links.pixi,()=>W.PIXI?.VERSION==='6.5.10','PixiJS');await script(links.wrapper,()=>!!W.PIXI?.live2d?.Cubism4ModelSettings&&!!W.PIXI?.live2d?.Live2DFactory,'Cubism 3/4 轉接器');return W.PIXI;})().catch(e=>{scriptPromise=null;throw e;});
  return scriptPromise;
 }
 function configure(o){Object.assign(options,o);}
 function visible(on){const next=!!on&&!!model;if(next!==active)last=null;active=next;if(canvas)canvas.style.visibility=active?'visible':'hidden';return active;}
 function releaseModel(m){if(!m)return;try{if(m.parent)m.parent.removeChild(m);if(m.internalModel)m.destroy({children:true,texture:true,baseTexture:true});else{m.autoUpdate=false;for(const t of m.textures||[])t.destroy(true);}}catch(e){console.warn('Cubism cleanup',e);}}
 function unload(){generation++;loading=false;visible(false);releaseModel(model);model=null;for(const u of resources)U.revokeObjectURL(u);resources=[];info=null;if(app){try{app.destroy(false,{children:true,texture:true,baseTexture:true});}catch(e){console.warn(e);}app=null;}if(canvas&&contextHandler)canvas.removeEventListener('webglcontextlost',contextHandler);contextHandler=null;lastW=lastH=lastD=0;}
 async function load(files,target,onStatus=()=>{}){
  if(loading)throw Error('已有模型正在載入，請先取消');status=onStatus;const token=++generation;loading=true;let pending=null,urls=[],createdApp=null;
  try{
   status('檢查模型設定及資源…');const pack=await C.packageFiles(files);if(token!==generation)throw Error('已取消載入');
   status('載入官方 Core 與 Web 轉接器…');const PIXI=await ensure();if(token!==generation)throw Error('已取消載入');
   const lookup=new Map();for(const [ref,file] of pack.files){const u=U.createObjectURL(file);urls.push(u);lookup.set(ref,u);}
   const settings=new PIXI.live2d.Cubism4ModelSettings({...pack.json,url:'local.model3.json'});
   settings.resolveURL=ref=>{const u=lookup.get(ref);if(!u)throw Error('未授權的模型資源：'+ref);return u;};
   pending=new PIXI.live2d.Live2DModel({autoUpdate:false,autoInteract:false,motionPreload:'NONE'});
   const warnings=[];for(const event of ['physicsLoadError','poseLoadError'])pending.on(event,e=>warnings.push(event+': '+String(e)));
   await PIXI.live2d.Live2DFactory.setupLive2DModel(pending,settings,{autoUpdate:false,autoInteract:false,motionPreload:'NONE'});
   if(token!==generation)throw Error('已取消載入');
   const descriptor=C.attach(pending,()=>({state,options})),bw=pending.width,bh=pending.height;
   if(!Number.isFinite(bw+bh)||bw<=0||bh<=0)throw Error('模型尺寸無效');
   if(pack.json.FileReferences.Physics&&!descriptor.physics)warnings.push('模型物理檔未成功啟用');
   // Keep prior model until new model is successfully parsed.
   if(!app){createdApp=new PIXI.Application({view:target,width:1,height:1,backgroundAlpha:0,autoStart:false,sharedTicker:false,antialias:true,resolution:1,autoDensity:false});createdApp.stop();}
   if(token!==generation)throw Error('已取消載入');
   const nextApp=app||createdApp;nextApp.stage.addChild(pending);releaseModel(model);for(const u of resources)U.revokeObjectURL(u);
   app=nextApp;createdApp=null;model=pending;pending=null;resources=urls;urls=[];canvas=target;baseW=bw;baseH=bh;lastW=lastH=lastD=0;
   if(!contextHandler){contextHandler=e=>{e.preventDefault();visible(false);status('WebGL 中斷，已切回雲珩；請卸載並重新載入模型。');};canvas.addEventListener('webglcontextlost',contextHandler);}
   info={name:pack.name,expressions:(pack.json.FileReferences.Expressions||[]).map(x=>x.Name),...descriptor,warnings};
   visible(true);return info;
  }finally{releaseModel(pending);for(const u of urls)U.revokeObjectURL(u);if(createdApp)createdApp.destroy(false);if(token===generation)loading=false;}
 }
 function draw(now,w,h,s,dpr=1){
  if(!active||!app||!model)return false;state=s||{};if(w<=0||h<=0)return true;
  const d=Math.min(dpr||1,options.quality==='low'||w<540?1:options.quality==='high'?2:1.5),dt=last===null||now-last>250?0:Math.max(0,Math.min(now-last,66));
  if(last!==null&&now>=last&&now-last<=250&&dt<1000/(options.quality==='low'?30:60)-1&&w===lastW&&h===lastH&&d===lastD)return true;last=now;
  try{if(w!==lastW||h!==lastH||d!==lastD){app.renderer.resolution=d;app.renderer.resize(w,h);lastW=w;lastH=h;lastD=d;}
   const q=Math.min(w*.93/baseW,h*.94/baseH)*Math.max(.5,Math.min(2,options.zoom||1));model.anchor.set(.5,.5);model.scale.set(q);model.position.set(w/2,h/2);model.update(dt);app.render();return true;
  }catch(e){visible(false);status('Cubism 渲染失敗，已切回雲珩：'+e.message);return false;}
 }
 async function expression(name){if(!model)return false;const manager=model.internalModel.motionManager.expressionManager;if(name===''){manager?.stopAllExpressions();manager?.resetExpression();return true;}if(!info.expressions.includes(name))return false;return await model.expression(name);}
 return {configure,load,draw,expression,visible,unload,pause:()=>{last=null;},get active(){return active;},get loaded(){return !!model;},get loading(){return loading;},get info(){return info;}};
};
if(typeof module!=='undefined'&&module.exports)module.exports={core:createCubismBridge(),runtime:createCubismRuntime};else window.YunhengCubism=createCubismRuntime(createCubismBridge(),{window,document,URL,performance});
