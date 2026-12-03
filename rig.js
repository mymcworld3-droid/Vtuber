/* Phase 5: shared deformation and secondary motion. */
(() => {
  'use strict';
  const data = window.YUNHENG_RIG_DATA;
  const atlas = new Image();
  const views = data.views;
  let view = 'portrait', ready = false, failed = false, selected = '', guides = false, showBones=false;
  const edits = { portrait: {}, full: {} };
  const neutral = {}, surfaces = {}, materialLayers={}, mesh = window.YunhengMesh, face=window.YunhengFace;let qualityMode='auto', revision=0;const physics=window.YunhengPhysics,sim=physics.create();let physicsOptions={enabled:true,amount:1,wind:.15,breath:true};
  const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const getEdit = id => edits[view][id] || { x: 0, y: 0, visible: true };
  const setEdit = (id, value) => { edits[view][id] = { ...getEdit(id), ...value };revision++; };
  const partName = id => ({torso:'身體底層',face:'臉與頸部',hair_front:'頭髮',hair_ornament:'髮飾',earring:'耳飾',eye_screen_left:'畫面左眼',eye_screen_right:'畫面右眼',brow_screen_left:'畫面左眉',brow_screen_right:'畫面右眉',mouth:'嘴部',sleeve_screen_left:'左袖',sleeve_screen_right:'右袖',arm_screen_left:'左臂',arm_screen_right:'右臂',belt:'腰帶',coat_tail_screen_left:'左側袍襬',coat_tail_screen_right:'右側袍襬',boot_screen_left:'左靴',boot_screen_right:'右靴',trousers:'長褲'})[id] || id;
  function drawPart(ctx, p, edit={x:0,y:0,visible:true}) {
    if (!edit.visible) return;
    ctx.drawImage(atlas, ...p.rect, p.x+edit.x, p.y+edit.y, p.w,p.h);
  }
  function partition(source,labels,choose){
    const w=source.width,h=source.height,src=source.getContext('2d').getImageData(0,0,w,h).data;
    const result={},pixels={};for(const name of labels)pixels[name]=new Uint8ClampedArray(src.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(src[i+3])pixels[choose(x,y,src,i)].set(src.subarray(i,i+4),i);}
    for(const name of labels){const c=makeCanvas(w,h),ctx=c.getContext('2d'),im=ctx.createImageData(w,h);im.data.set(pixels[name]);ctx.putImageData(im,0,0);result[name]=c;}
    return result;
  }
  function buildMaterials(name,rig,head,body){
    const portrait=name==='portrait';
    const hair=partition(head,['faceAndAccessories','hairFront','hairRearVisible'],(x,y,p,i)=>{
      // Silver-violet hair, excluding the purple iris and gold accessories.
      const R=p[i],G=p[i+1],B=p[i+2],hairColor=B>=R-3&&B>G+5&&R>65;
      const region=portrait?(y<210||(x<220&&y<335)||(x>426&&y<348)||(x>=220&&x<=355&&y<270)):(y<29||x<108&&y<45||x>134&&y<45);
      if(!region||!hairColor)return 'faceAndAccessories';
      return portrait?(x<175||x>507||y<75?'hairRearVisible':'hairFront'):(x<104||x>139||y<10?'hairRearVisible':'hairFront');
    });
    const clothing=partition(body,['garmentCore','garmentLeft','garmentRight','garmentHemLeft','garmentHemRight'],(x,y)=>{
      if(!portrait&&y>163&&x<70)return 'garmentHemLeft';
      if(!portrait&&y>163&&x>160)return 'garmentHemRight';
      if(x<(portrait?205:91))return 'garmentLeft';if(x>(portrait?505:149))return 'garmentRight';return 'garmentCore';
    });
    return {...hair,...clothing};
  }
  atlas.onload = () => {
    try {
      for (const [name, rig] of Object.entries(views)) {
        const canvas = document.createElement('canvas'); canvas.width=rig.width; canvas.height=rig.height;
        const ctx=canvas.getContext('2d');
        for(const p of rig.layers){if(p.rect[0]+p.rect[2]>atlas.width||p.rect[1]+p.rect[3]>atlas.height)throw Error('atlas bounds');drawPart(ctx,p);}
        neutral[name]=canvas;
        const profile=mesh.profiles[name], pad=profile.pad;
        const hh=Math.max(...rig.layers.filter(p=>p.group==='head').map(p=>p.y+p.h))+2*pad;
        const head=makeCanvas(rig.width+2*pad,hh), output=makeCanvas(head.width,head.height), under=makeCanvas(rig.width,rig.height);
        const b=makeCanvas(rig.width,rig.height), h=makeCanvas(rig.width,rig.height);
        const bc=b.getContext('2d'),hc=h.getContext('2d');
        for(const p of rig.layers)drawPart(p.group==='head'?hc:bc,p);
        materialLayers[name]=buildMaterials(name,rig,h,b);
        const layers=materialLayers[name],pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        const materialDepth=mesh.materialField(pixels(layers.hairFront),pixels(layers.hairRearVisible),rig.width,rig.height,name==='full'?2:8,name==='full'?3:12);
        if(name==='portrait'&&window.YunhengRigEditor){window.YunhengRigEditor.setMaterialField(materialDepth);if(upper)upperPalette=upper.vertices.map((_,i)=>window.YunhengRigEditor.weights(upper,i));}
        const uc=under.getContext('2d'),image=uc.createImageData(rig.width,rig.height);
        image.data.set(mesh.underpaint(bc.getImageData(0,0,b.width,b.height).data,hc.getImageData(0,0,h.width,h.height).data,b.width,b.height,profile));
        uc.putImageData(image,0,0);
        const headCtx=head.getContext('2d',{willReadFrequently:true}),outCtx=output.getContext('2d');
        surfaces[name]={profile:{...profile,materialDepth},head,headCtx,output,outCtx,under,frame:outCtx.createImageData(output.width,output.height),variants:{},cache:null,avg:0,slow:false,lastPerf:0,bodyCache:null,bodyVariants:{},bodySource:b,headSource:h,faceSurface:makeCanvas(rig.width,rig.height),faceKey:null};
      }
      ready=true; document.dispatchEvent(new Event('yunheng-rig-ready'));
    } catch(error) { failed=true; document.dispatchEvent(new Event('yunheng-rig-error')); }
  };
  atlas.onerror = () => { failed=true; document.dispatchEvent(new Event('yunheng-rig-error')); };
  atlas.src=data.atlas;
  function outline(ctx,p,e,scale) {
    ctx.save();ctx.strokeStyle='#70e9ff';ctx.lineWidth=1/scale;ctx.setLineDash([4/scale,3/scale]);ctx.strokeRect(p.x+e.x,p.y+e.y,p.w,p.h);ctx.setLineDash([]);ctx.fillStyle='#ffe6a0';ctx.beginPath();ctx.arc(p.pivot[0]+e.x,p.pivot[1]+e.y,3/scale,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function drawBody(ctx,rig,s,motion,drawGroup,pristine,now){
    if(!pristine||!physics.active(motion,'body')){if(pristine)ctx.drawImage(s.bodySource,0,0);else drawGroup('body');s.bodyCache=null;return;}
    const q=qualityMode==='high'?1:qualityMode==='low'||s.slow?.5:.75,pad=12,key=physics.signature(motion,'body'),old=s.bodyCache;
    const interval=qualityMode==='low'||s.slow?85:55;
    if(!old||old.q!==q||old.revision!==revision||(old.key!==key&&now-old.at>=interval)){
      let v=s.bodyVariants[q];
      if(!v){const w=Math.ceil((rig.width+2*pad)*q),h=Math.ceil((rig.height+2*pad)*q),input=makeCanvas(w,h),output=makeCanvas(w,h),ic=input.getContext('2d',{willReadFrequently:true}),oc=output.getContext('2d');ic.scale(q,q);ic.translate(pad,pad);ic.drawImage(s.bodySource,0,0);v=s.bodyVariants[q]={input,output,oc,pixels:ic.getImageData(0,0,w,h).data,frame:oc.createImageData(w,h)};}
      const cp=face.scaledProfile({...s.profile,view:null,materialDepth:null,pad,cols:16,rows:20},q);
      const offset=mesh.bodyOffset(view,motion);cp.extraOffset=(x,y)=>offset(x/q,y/q).map(n=>n*q);
      const grid=mesh.makeGrid(v.input.width,v.input.height,{yaw:0,pitch:0,roll:0},cp);
      mesh.warp(v.pixels,v.frame.data,v.input.width,v.input.height,grid);v.oc.putImageData(v.frame,0,0);
      s.bodyCache={q,revision,key,at:now,output:v.output};
    }
    const c=s.bodyCache;ctx.drawImage(c.output,-pad,-pad,c.output.width/c.q,c.output.height/c.q);
  }
  let upper=null,upperPalette=null,upperCache=null,upperSpring=null,upperLast=0,upperGrid=null;
  function setUpperConfig(raw){const E=window.YunhengRigEditor;if(!E)return false;const next=raw===false?null:E.validate(raw||E.defaults());upper=next;upperPalette=upper?upper.vertices.map((_,i)=>E.weights(upper,i)):null;upperCache=null;upperGrid=null;upperSpring=E.spring();upperLast=0;revision++;return true;}
  function renderUpper(ctx,scale,state,motion,now,attached){
    const E=window.YunhengRigEditor,s=surfaces.portrait,F=window.YunhengFaceRenderer;
    const q=qualityMode==='high'?1:qualityMode==='low'||s.slow?.5:.75;
    const channels={hairRoot:'hair',hairL1:'strandL',hairL2:'strandL',hairR1:'strandR',hairR2:'strandR',earring1:'earring',earring2:'earring',sleeveL:'sleeveL',armL:'sleeveL',sleeveR:'sleeveR',armR:'sleeveR',tailL1:'tailL',tailL2:'tailL',tailR1:'tailR',tailR2:'tailR'};
    const dynamic=physicsOptions.enabled?upperSpring.step(upper,now/1000,upperLast?Math.min(.05,(now-upperLast)/1000):0):{};upperLast=now;dynamic.breath=upper.physics&&physicsOptions.enabled?motion.breath||0:0;
    if(physicsOptions.enabled&&upper.physics)for(const [id,k] of Object.entries(channels))dynamic[id]=(dynamic[id]||0)+(motion[k]||0)*(id.endsWith('2')?8:5);
    const clean=E.expression(state),key=face.signature(clean,revision+'|'+q+'|'+JSON.stringify(Object.entries(dynamic).map(([k,v])=>[k,Math.round(v*5)])));
    if(!upperCache||upperCache.revision!==revision||upperCache.q!==q||(upperCache.key!==key&&now-upperCache.at>=(q===.5?48:32))){
      const began=performance.now(),W=Math.ceil(E.W*q),H=Math.ceil(E.H*q);
      let v=upperCache?.q===q?upperCache:null;
      if(!v){const input=makeCanvas(W,H),output=makeCanvas(W,H),native=makeCanvas(E.W,E.H);v={input,output,native,ic:input.getContext('2d',{willReadFrequently:true}),oc:output.getContext('2d'),nc:native.getContext('2d'),q};v.frame=v.oc.createImageData(W,H);}
      v.nc.clearRect(0,0,E.W,E.H);v.nc.drawImage(neutral.portrait,0,0);F.draw('portrait',v.nc,clean,{natural:true});v.ic.clearRect(0,0,W,H);v.ic.drawImage(v.native,0,0,W,H);
      upperGrid=E.grid(upper,clean,dynamic,upperPalette);const sx=W/E.W,sy=H/E.H,g={triangles:upperGrid.triangles,vertices:upperGrid.vertices.map(p=>({x:p.x*sx,y:p.y*sy,X:p.X*sx,Y:p.Y*sy}))};
      mesh.warp(v.ic.getImageData(0,0,W,H).data,v.frame.data,W,H,g);v.oc.putImageData(v.frame,0,0);
      const elapsed=performance.now()-began;s.avg=s.avg?s.avg*.85+elapsed*.15:elapsed;if(qualityMode==='auto'){if(s.avg>25)s.slow=true;else if(s.avg<10)s.slow=false;}
      upperCache={...v,key,revision,at:now};
    }
    ctx.drawImage(upperCache.output,0,0,E.W,E.H);
    if(attached)attached(ctx,'portrait',s.bodySource,now);
    if(showBones&&upperGrid){ctx.save();ctx.lineWidth=1.3/scale;ctx.strokeStyle='#55f1df';ctx.fillStyle='#fff2a8';const j=upperGrid.joints;for(const b of upper.bones){if(b.parent){ctx.beginPath();ctx.moveTo(...j[b.parent]);ctx.lineTo(...j[b.id]);ctx.stroke();}ctx.beginPath();ctx.arc(...j[b.id],2/scale,0,Math.PI*2);ctx.fill();}ctx.restore();}
    const status=document.getElementById('meshLimit');if(status)status.textContent='半身 '+upper.bones.length+' 骨 · '+Math.round(upperGrid.factor*100)+'%';
    const perf=document.getElementById('meshPerf');if(perf&&now-s.lastPerf>500){perf.textContent='骨骼蒙皮 '+Math.round(q*100)+'% · '+s.avg.toFixed(1)+' ms';s.lastPerf=now;}
  }
  function render(ctx,w,h,state,overlay,attached) {
    if(!ready)return false;
    const rig=views[view], full=view==='full';
    const scale=full?Math.min((w-24)/rig.width,(h-20)/rig.height):Math.min(w/580,h/620)*1.02;
    if(scale<=0)return true;
    const now=performance.now(),s=surfaces[view];
    const pristine=rig.layers.every(p=>{const e=getEdit(p.id);return e.visible&&e.x===0&&e.y===0;});
    const motion=sim.update(now,state,{...physicsOptions,enabled:physicsOptions.enabled&&!guides&&pristine});
    ctx.save();
    ctx.translate(w/2,h*(full?.5:.51)+motion.breath*1.5*scale+motion.body*(full?2:5)*scale);
    ctx.scale(scale,scale);ctx.translate(full?-rig.width/2:-345,full?-rig.height/2:-328);
    if(!full&&upper&&pristine&&!guides){renderUpper(ctx,scale,state,motion,now,attached);ctx.restore();return true;}
    const drawGroup=group=>{for(const p of rig.layers.filter(p=>p.group===group))drawPart(ctx,p,getEdit(p.id));};
    drawBody(ctx,rig,s,motion,drawGroup,pristine,now);
    if(attached&&pristine&&!guides)attached(ctx,view,s.bodySource,now);
    const {profile,head,under}=s;
    const pose=mesh.normalize(state), headMotion=physics.active(motion,'head'), stationary=(mesh.isNeutral(pose)&&!headMotion)||guides;
    if(!mesh.isNeutral(pose)&&!guides&&pristine)ctx.drawImage(under,0,0);
    if(guides){const p=rig.layers.find(p=>p.id===selected&&p.group==='body');if(p)outline(ctx,p,getEdit(p.id),scale);}
    // At rest draw the native layers directly, preserving exact original pixels.
    // At nonzero pose composite head and expressions into one padded texture.
    const canOverlay=overlay&&!guides&&['face','eye_screen_left','eye_screen_right','brow_screen_left','brow_screen_right','mouth','hair_front'].every(id=>{const e=getEdit(id);return e.visible&&e.x===0&&e.y===0;});
    // Composite registered artwork at its native integer pixel coordinates first.
    // Sampling atlas rectangles separately at fractional screen scale exposes
    // their artificial cut boundaries (especially the mouth rectangle).
    function composedHead(){
      if(!canOverlay||!face.keys.some(k=>Math.abs(state[k]||0)>=.005))return s.headSource;
      const key=face.keys.map(k=>Math.round((state[k]||0)*100)).join(',');
      if(s.faceKey!==key){const x=s.faceSurface.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,s.faceSurface.width,s.faceSurface.height);x.drawImage(s.headSource,0,0);overlay(view,x);s.faceKey=key;}
      return s.faceSurface;
    }
    if(stationary){
      if(pristine&&!guides)ctx.drawImage(composedHead(),0,0);else{drawGroup('head');if(canOverlay)overlay(view,ctx);}
    }else{
      const q=full?1:face.quality(qualityMode,s.slow),key=face.signature(state,revision+'|'+q+'|'+Boolean(canOverlay)+'|'+physics.signature(motion,'head'));
      const interval=qualityMode==='low'||s.slow?48:32;
      // Cache static/quantized frames. Cap expensive resampling to 30Hz,
      // but never reuse an older alignment or quality selection.
      if(!s.cache||s.cache.revision!==revision||s.cache.q!==q||(s.cache.key!==key&&now-s.cache.at>=interval)){
        const began=performance.now();
        let v=s.variants[q];
        if(!v){const w=Math.ceil(head.width*q),h=Math.ceil(head.height*q),input=makeCanvas(w,h),output=makeCanvas(w,h),ic=input.getContext('2d',{willReadFrequently:true}),oc=output.getContext('2d');v=s.variants[q]={input,output,ic,oc,frame:oc.createImageData(w,h),profile:face.scaledProfile({...profile,cols:full?22:30,rows:full?18:26},q)};}
        const {input,output,ic,oc,frame,profile:cp}=v;
        ic.setTransform(1,0,0,1,0,0);ic.clearRect(0,0,input.width,input.height);
        ic.save();ic.scale(q,q);ic.translate(profile.pad,profile.pad);
        if(pristine)ic.drawImage(composedHead(),0,0);else{for(const p of rig.layers.filter(p=>p.group==='head'))drawPart(ic,p,getEdit(p.id));if(canOverlay)overlay(view,ic);}ic.restore();
        const grid=mesh.makeGrid(input.width,input.height,pose,{...cp,boneMotion:headMotion?motion:null});
        mesh.warp(ic.getImageData(0,0,input.width,input.height).data,frame.data,input.width,input.height,grid);
        oc.putImageData(frame,0,0);
        const elapsed=performance.now()-began;s.avg=s.avg?s.avg*.85+elapsed*.15:elapsed;
        if(qualityMode==='auto'){if(s.avg>25)s.slow=true;else if(s.avg<10)s.slow=false;}
        s.cache={output,key,at:now,q,revision,limited:grid.factor<.999};
      }
      const c=s.cache;ctx.drawImage(c.output,-profile.pad,-profile.pad,c.output.width/c.q,c.output.height/c.q);
      if(document.getElementById('meshLimit'))document.getElementById('meshLimit').textContent=c.limited?'極端姿勢已自動限幅':'網格正常';
      if(now-s.lastPerf>500){const p=document.getElementById('meshPerf');if(p)p.textContent='網格 '+Math.round(c.q*100)+'% · '+s.avg.toFixed(1)+' ms/更新（不含追蹤）';s.lastPerf=now;}

    }
    if(stationary){s.cache=null;const p=document.getElementById('meshPerf');if(p)p.textContent='中立姿勢：略過頭部網格取樣';}
    if(stationary&&document.getElementById('meshLimit'))document.getElementById('meshLimit').textContent=guides?'對位模式：固定中立姿勢':'中立姿勢';
    if(guides){const p=rig.layers.find(p=>p.id===selected&&p.group==='head');if(p)outline(ctx,p,getEdit(p.id),scale);}
    if(showBones){
      const bones=mesh.skeleton(view),j=mesh.boneMatrices(view,pose,motion).joints;
      ctx.save();ctx.lineWidth=1.5/scale;ctx.strokeStyle='#55f1df';ctx.fillStyle='#fff2a8';ctx.globalAlpha=.88;
      for(const b of bones){if(!b.parent)continue;const a=j[b.parent],d=j[b.id];ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...d);ctx.stroke();}
      for(const b of bones){ctx.beginPath();ctx.arc(...j[b.id],2.7/scale,0,Math.PI*2);ctx.fill();}
      ctx.restore();
    }
    ctx.restore();return true;
  }
  const api={render,views,setUpperConfig,getUpperConfig:()=>upper?window.YunhengRigEditor.copy(upper):null,getUpperGrid:()=>upperGrid,get ready(){return ready;},get failed(){return failed;},get view(){return view;},getNeutral:name=>neutral[name],setShowBones:on=>{showBones=!!on;},getSkeleton:name=>mesh.skeleton(name),getBonePose:(name,pose,motion)=>mesh.boneMatrices(name,pose,motion).joints,getPoseLandmarks:(name,pose)=>{const c=surfaces[name]?.profile;if(!c)return {};return Object.fromEntries(mesh.regions[name].map(([k,x,y])=>[k,mesh.point(x,y,mesh.normalize(pose),c)]));},getMaterialLayers:name=>materialLayers[name]||{},getMaterialInfo:name=>Object.fromEntries(Object.entries(materialLayers[name]||{}).map(([k,c])=>[k,{center:[c.width/2,c.height/2],rotation:0,drawSize:[c.width,c.height],textureSize:[c.width,c.height],kind:'visible source partition'}])),getEdit,setEdit,setView:name=>{if(views[name]&&view!==name){view=name;sim.reset();revision++;}},setGuides:value=>{guides=!!value;sim.reset();revision++;},setSelected:id=>{selected=id;},setPhysics:o=>{physicsOptions={...physicsOptions,...o};sim.reset();revision++;},resetPhysics:()=>{sim.reset();revision++;},setQuality:value=>{if(['auto','high','low'].includes(value)){qualityMode=value;revision++;for(const s of Object.values(surfaces)){s.avg=0;s.slow=false;s.cache=null;}}},reset:()=>{edits[view]={};revision++;},exportConfig:()=>({version:2,offsets:JSON.parse(JSON.stringify(edits))})};
  window.YunhengRig=api;
  document.addEventListener('DOMContentLoaded',()=>{
    const $=id=>document.getElementById(id),select=$('rigView'),part=$('rigPart'),x=$('rigX'),y=$('rigY'),visible=$('rigVisible'),status=$('rigStatus');
    if(!select||!part||!x||!y||!visible||!status)return; // clean OBS output has no editor
    function refresh(){const rig=views[view];const previous=part.value;part.replaceChildren(...rig.layers.map(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=partName(p.id);return o;}));if(rig.layers.some(p=>p.id===previous))part.value=previous;read();status.textContent=failed?'圖層載入失敗；使用舊版肖像。':ready?`${rig.layers.length} 個已對位圖層 · ${rig.width} × ${rig.height}`:'正在載入圖層素材…';}
    function read(){selected=part.value;const e=getEdit(selected);x.value=e.x;y.value=e.y;visible.checked=e.visible;$('rigXY').textContent=`X ${e.x} / Y ${e.y}`;}
    function write(){setEdit(part.value,{x:Number(x.value),y:Number(y.value),visible:visible.checked});read();}
    select.onchange=()=>{api.setView(select.value);refresh();};part.onchange=read;x.oninput=y.oninput=visible.onchange=write;
    $('rigGuides').onchange=e=>api.setGuides(e.target.checked);if($('showBones'))$('showBones').onchange=e=>api.setShowBones(e.target.checked);
    $('rigReset').onclick=()=>{api.reset();refresh();};
    $('rigExport').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(api.exportConfig(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='yunheng-alignment.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
    $('rigImport').onchange=async e=>{try{const file=e.target.files?.[0];if(!file)return;if(file.size>100000)throw Error('檔案過大');const obj=JSON.parse(await file.text());if(obj.version!==2||!obj.offsets||typeof obj.offsets!=='object')throw Error('版本不符');const next={};for(const name of Object.keys(views)){next[name]={};for(const p of views[name].layers){const q=obj.offsets[name]?.[p.id];if(q===undefined)continue;if(!q||!Number.isFinite(q.x)||!Number.isFinite(q.y)||Math.abs(q.x)>30||Math.abs(q.y)>30||typeof q.visible!=='boolean')throw Error('座標超出範圍');next[name][p.id]={x:q.x,y:q.y,visible:q.visible};}}for(const name of Object.keys(views))edits[name]=next[name];revision++;refresh();status.textContent+=' · 已匯入校正';}catch(error){status.textContent='無法匯入：'+error.message;}finally{e.target.value='';}};
    document.addEventListener('yunheng-rig-ready',refresh);document.addEventListener('yunheng-rig-error',refresh);refresh();
  });
})();
