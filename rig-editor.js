(()=>{'use strict';
 const E=YunhengRigEditor,M=YunhengMesh,R=YunhengRig,F=YunhengFaceRenderer,$=id=>document.getElementById(id),canvas=$('canvas'),ctx=canvas.getContext('2d'),input=document.createElement('canvas');input.width=E.W;input.height=E.H;const ic=input.getContext('2d',{willReadFrequently:true}),frame=ctx.createImageData(E.W,E.H),spring=E.spring();
 const display=document.createElement('canvas');display.width=E.W;display.height=E.H;const dc=display.getContext('2d');let focus=[0,0,E.W,E.H],pointIndex=0;
 let config=E.validate(E.defaults()),selected='head',mode='bone',source=null,palette=null,dirty=true,running=false,drag=null,last=0,lastPaint=0,grid=null;
 const status=s=>$('status').textContent=s,bone=()=>config.bones.find(b=>b.id===selected);
 function rebuild(){palette=null;dirty=true;const old=selected,ordered=E.order(config.bones),depth={};$('bones').replaceChildren(...ordered.map(b=>{depth[b.id]=b.parent?depth[b.parent]+1:0;return new Option('　'.repeat(Math.min(6,depth[b.id]))+b.id,b.id);}));selected=config.bones.some(b=>b.id===old)?old:'root';$('bones').value=selected;fields();}
 function fields(){const b=bone();$('parent').replaceChildren(new Option('無',''),...config.bones.filter(x=>x.id!==b.id).map(x=>new Option(x.id,x.id)));$('parent').value=b.parent||'';$('parent').disabled=b.id==='root';for(const [id,k] of [['bx','x'],['by','y'],['rx','rx'],['ry','ry'],['angle','angle'],['min','min'],['max','max']])$(id).value=b[k];$('physical').checked=b.physics.enabled;for(const k of ['stiffness','damping','gravity'])$(k).value=b.physics[k];$('physics').checked=config.physics;}
 function commit(next){try{config=E.validate(next);rebuild();status('已套用設定');return true;}catch(e){status(e.message);fields();return false;}}
 $('bones').onchange=()=>{selected=$('bones').value;fields();dirty=true;};
 $('apply').onclick=()=>{const c=E.copy(config),b=c.bones.find(b=>b.id===selected);for(const [id,k] of [['bx','x'],['by','y'],['rx','rx'],['ry','ry'],['angle','angle'],['min','min'],['max','max']])b[k]=Number($(id).value);b.parent=b.id==='root'?null:$('parent').value;b.physics={enabled:$('physical').checked,stiffness:Number($('stiffness').value),damping:Number($('damping').value),gravity:Number($('gravity').value)};commit(c);};
 $('add').onclick=()=>{const b=bone(),c=E.copy(config),id=$('newId').value.trim();c.bones.push({id,parent:b.id,x:Math.min(E.W,b.x+15),y:Math.min(E.H,b.y+15),rx:25,ry:25,group:$('newGroup').value,z:.5,angle:0,min:-35,max:35,physics:{enabled:false,stiffness:65,damping:12,gravity:0}});if(commit(c)){selected=id;rebuild();}};
 $('physics').onchange=()=>{config.physics=$('physics').checked;spring.reset();dirty=true;};
 $('publishRig').onclick=()=>{try{localStorage.setItem(E.storageKey,JSON.stringify(E.validate(config)));status('已套用：同來源直播控制台會讀取半身骨架');}catch(e){status('無法套用：'+e.message);}};
 $('zoom').onchange=()=>{focus=({all:[0,0,680,655],face:[175,150,340,327.5],eyes:[210,175,240,231.17647],mouth:[290,295,120,115.58824]})[$('zoom').value];dirty=true;};
 $('setWeight').onclick=()=>{const v=config.vertices[pointIndex],old=E.weights(config,pointIndex)[selected]||0,next=Math.max(0,Math.min(1,Number($('pointWeight').value)||0));E.paint(config,selected,...v,5,next-old);palette=null;dirty=true;status('已調整頂點 '+pointIndex+' 權重');};
 $('reset').onclick=()=>{config=E.validate(E.defaults());selected='head';spring.reset();rebuild();status('已重設半身骨架');};
 $('export').onclick=()=>{const blob=new Blob([JSON.stringify(E.validate(config),null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='yunheng-upper-rig.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
 $('import').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];if(f){try{if(f.size>2e6)throw Error('設定檔過大');commit(JSON.parse(await f.text()));}catch(e){status('匯入失敗：'+e.message);}}$('file').value='';};
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;for(const x of document.querySelectorAll('[data-mode]'))x.setAttribute('aria-pressed',String(x===b));dirty=true;});
 $('animate').onclick=()=>{running=!running;$('animate').setAttribute('aria-pressed',String(running));if(!running)spring.reset();dirty=true;};
 for(const id of ['show','yaw','pitch','roll','blinkL','blinkR','jaw','vowel'])$(id).oninput=()=>{dirty=true;};
 function coord(e){const r=canvas.getBoundingClientRect();return [focus[0]+(e.clientX-r.left)*focus[2]/r.width,focus[1]+(e.clientY-r.top)*focus[3]/r.height];}
 function nearest(list,p){let best=-1,d=Infinity;list.forEach((v,i)=>{const n=Math.hypot(v[0]-p[0],v[1]-p[1]);if(n<d){best=i;d=n;}});return best;}
 function mutate(p){if(!drag)return;const b=bone();
  if(mode==='bone'){b.x=Math.max(0,Math.min(E.W,p[0]));b.y=Math.max(0,Math.min(E.H,p[1]));palette=null;}
  if(mode==='fk'){const j=E.matrices(config).joints[b.id],a=Math.atan2(p[1]-j[1],p[0]-j[0]);const diff=Math.atan2(Math.sin(a-drag.startAngle),Math.cos(a-drag.startAngle))*180/Math.PI;b.angle=Math.max(b.min,Math.min(b.max,drag.angle+diff));}
  if(mode==='ik'){const error=E.ik(config,selected,p);status('IK 末端誤差 '+error.toFixed(1)+' px（受關節限制）');}
  if(mode==='weight'){const n=E.paint(config,selected,...p,Number($('radius').value),Number($('strength').value)*($('erase').checked?-1:1));palette=null;status('筆刷影響 '+n+' 個頂點');}
  if(mode==='mesh'){if(!E.moveVertex(config,drag.i,...p))status('已阻擋翻折或超出範圍');palette=null;}
  fields();dirty=true;
 }
 canvas.onpointerdown=e=>{if(!source)return;running=false;$('animate').setAttribute('aria-pressed','false');const p=coord(e);pointIndex=nearest(config.vertices,p);$('pointWeight').value=(E.weights(config,pointIndex)[selected]||0).toFixed(3);
  if(mode==='bone'){const i=nearest(config.bones.map(b=>[b.x,b.y]),p);if(i>=0){selected=config.bones[i].id;$('bones').value=selected;fields();}}
  const j=E.matrices(config).joints[selected];drag={i:nearest(config.vertices,p),angle:bone().angle,startAngle:Math.atan2(p[1]-j[1],p[0]-j[0])};canvas.setPointerCapture(e.pointerId);if(mode!=='fk')mutate(p);};
 canvas.onpointermove=e=>{if(drag)mutate(coord(e));};canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null;};
 function init(){if(source||!R.ready)return;source=R.getNeutral('portrait');const layers=R.getMaterialLayers('portrait'),pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;E.setMaterialField(M.materialField(pixels(layers.hairFront),pixels(layers.hairRearVisible),E.W,E.H,8,12));F.init('portrait',source);rebuild();status('已載入雲珩原畫・'+config.bones.length+' 根上半身骨骼');}
 document.addEventListener('yunheng-rig-ready',init);init();
 function draw(now){requestAnimationFrame(draw);if(!source||(!dirty&&!running)||now-lastPaint<40)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;lastPaint=now;dirty=false;const t=now/1000,state=YunhengFace.zero();
  for(const k of ['yaw','pitch','roll','blinkL','blinkR','jaw'])state[k]=Number($(k).value);
  const vowel=$('vowel').value;if(vowel)Object.assign(state,YunhengVoice.shapes[vowel]);
  if(running){state.yaw=.65*Math.sin(t*1.3);state.pitch=.25*Math.sin(t*1.7);state.roll=.22*Math.sin(t);state.blinkL=state.blinkR=Math.pow(Math.max(0,Math.cos(t*1.1)),70);state.jaw=.42+.35*Math.sin(t*5);}
  const dyn=running?spring.step(config,t,dt):{};if(!palette)palette=config.vertices.map((_,i)=>E.weights(config,i));
  grid=E.grid(config,state,dyn,palette);ic.clearRect(0,0,E.W,E.H);ic.drawImage(source,0,0);F.draw('portrait',ic,E.expression(state),{natural:true});M.warp(ic.getImageData(0,0,E.W,E.H).data,frame.data,E.W,E.H,grid);dc.putImageData(frame,0,0);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,E.W,E.H);ctx.save();ctx.scale(E.W/focus[2],E.H/focus[3]);ctx.translate(-focus[0],-focus[1]);ctx.drawImage(display,0,0);
  if(mode==='mesh'||mode==='weight'){ctx.strokeStyle='#85deea55';ctx.lineWidth=.7;ctx.beginPath();for(const t of grid.triangles){const [a,b,c]=t.map(i=>grid.vertices[i]);ctx.moveTo(a.X,a.Y);ctx.lineTo(b.X,b.Y);ctx.lineTo(c.X,c.Y);ctx.closePath();}ctx.stroke();if(mode==='weight')for(let i=0;i<palette.length;i++){const w=palette[i][selected]||0,p=config.vertices[i];if(w>.005){ctx.fillStyle='rgba(255,123,53,'+Math.min(.9,w+.12)+')';ctx.beginPath();ctx.arc(...p,3,0,Math.PI*2);ctx.fill();}}}
  if($('show').checked){const j=mode==='bone'?Object.fromEntries(config.bones.map(b=>[b.id,[b.x,b.y]])):grid.joints;for(const b of config.bones){const p=j[b.id];if(b.parent){ctx.strokeStyle=b.id===selected?'#ffe490':'#62e8d2';ctx.lineWidth=b.id===selected?2.5:1.2;ctx.beginPath();ctx.moveTo(...j[b.parent]);ctx.lineTo(...p);ctx.stroke();}ctx.fillStyle=b.id===selected?'#ffe490':'#bcecf0';ctx.beginPath();ctx.arc(...p,b.id===selected?5:2.6,0,Math.PI*2);ctx.fill();}const p=j[selected];ctx.fillStyle='#ffe490';ctx.font='12px system-ui';ctx.fillText(selected,p[0]+6,p[1]-6);}
  ctx.restore();
  if(grid.factor<.999&&!drag)status('姿勢已限幅：'+Math.round(grid.factor*100)+'%');
 }
 window.YunhengEditor={getConfig:()=>E.copy(config),get ready(){return !!source;},getGrid:()=>grid};rebuild();requestAnimationFrame(draw);
})();