const {test}=require('node:test');const assert=require('node:assert/strict');const {core}=require('../cubism-bridge.js');
const checks=async function checks(C,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;};
 const json={Version:3,FileReferences:{Moc:'a.moc3',Textures:['tex/0.png'],Physics:'a.physics3.json',Expressions:[{Name:'happy',File:'happy.exp3.json'}],Motions:{Idle:[{File:'idle.motion3.json'}]}}};
 check(C.references(json).length===5,'references');
 for(const p of ['../x.png','/x.png','https://x.png','a\\x.png','x%2f.png','x.png?foo','constructor/x.png']){let ok=false;try{C.relative(p);}catch(e){ok=true;}check(ok,'unsafe path rejected');}
 const files=[{name:'a.model3.json',webkitRelativePath:'root/a.model3.json',size:100,text:async()=>JSON.stringify(json)},...C.references(json).map(p=>({name:p.split('/').pop(),webkitRelativePath:'root/'+p,size:100}))];
 const pack=await C.packageFiles(files);check(pack.files.size===5,'local directory');let fail=false;try{await C.packageFiles(files.slice(0,-1));}catch(e){fail=true;}check(fail,'missing asset');
 fail=false;try{await C.packageFiles([...files,{...files[0],webkitRelativePath:'root/b.model3.json'}]);}catch(e){fail=true;}check(fail,'ambiguous manifest');
 const ids=Object.values(C.ids),p={count:ids.length,ids,minimumValues:ids.map(id=>id.includes('Open')||id==='ParamBreath'?0:-1),maximumValues:ids.map(()=>1),defaultValues:ids.map(id=>/^ParamEye[LR]Open$/.test(id)?1:0)},values=p.defaultValues.slice();
 const core={getModel:()=>({parameters:p}),getParameterValueByIndex:i=>values[i],setParameterValueByIndex:(i,v)=>values[i]=v};const map=C.ranges(core);
 for(const x of [-2,-1,0,1,2,NaN]){C.apply(core,map,{yaw:x,pitch:x,roll:x,jaw:x,blinkL:x,blinkR:x,gazeXL:x,gazeXR:x,browL:x,browR:x,smile:x,round:x},{},1);check(values.every((v,i)=>Number.isFinite(v)&&v>=p.minimumValues[i]&&v<=p.maximumValues[i]),'clamped');}
 C.apply(core,map,{blinkL:1,blinkR:0,yaw:1,pitch:.5},{},0);check(values[ids.indexOf(C.ids.eyeL)]===0&&values[ids.indexOf(C.ids.eyeR)]===1,'independent blink');check(values[0]===1&&values[1]===-.5,'axis mapping');
 C.apply(core,map,{yaw:1},{flipX:true},0);check(values[0]===-1,'axis inversion');
 C.apply(core,map,{yaw:1},{weight:.5},0);check(values[0]===0,'weighted mapping');
 let calls=0,frame={state:{yaw:1},options:{physics:true,breath:false}};
 const m={internalModel:{coreModel:core,updateNaturalMovements(){throw Error('breath disabled');},physics:{evaluate(){calls++;check(values[0]===1,'tracking before physics');}}}};
 const info=C.attach(m,()=>frame);check(info.mapped.length===ids.length&&info.physics,'mapping discovery');
 m.internalModel.updateNaturalMovements(16,100);m.internalModel.physics.evaluate(core,.016);frame.options.physics=false;m.internalModel.physics.evaluate(core,.016);check(calls===1,'physics switch');
 const partial={...core,getModel:()=>({parameters:{count:1,ids:[ids[0]],minimumValues:[-30],maximumValues:[30],defaultValues:[0]}})};check(C.apply(partial,C.ranges(partial),{yaw:1},{},0)===1,'skip missing parameters');check(values[0]===30,'actual model range');
 return n;
};
test('phase 7 local model validation, parameter ranges and physics order',async()=>{assert.equal(await checks(core,assert.ok),26);});
