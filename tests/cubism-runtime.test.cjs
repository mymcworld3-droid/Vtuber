const {test}=require('node:test');const assert=require('node:assert/strict');const B=require('../cubism-bridge.js');
const lifecycle=async function lifecycle(B,assert){
 let n=0;const check=(v,m)=>{assert(v,m);n++;};
 let id=0,revoked=[],destroyed=0,apps=0,draws=0,physics=0,fail=false,delay=null,wait=null,lastModel=null,contextListener=null;
 const U={createObjectURL:()=>`blob:local/${++id}`,revokeObjectURL:x=>revoked.push(x)};
 const files=[{name:'a.model3.json',webkitRelativePath:'m/a.model3.json',size:50,text:async()=>JSON.stringify({Version:3,FileReferences:{Moc:'a.moc3',Textures:['a.png'],Physics:'a.physics3.json',Expressions:[{Name:'happy',File:'happy.exp3.json'}]}})},...['a.moc3','a.png','a.physics3.json','happy.exp3.json'].map(name=>({name,webkitRelativePath:'m/'+name,size:50}))];
 const core={getModel:()=>({parameters:{count:1,ids:['ParamAngleX'],minimumValues:[-30],maximumValues:[30],defaultValues:[0]}}),getParameterValueByIndex:()=>0,setParameterValueByIndex:(i,v)=>{core.value=v;}};
 class Model{constructor(){this.width=400;this.height=800;this.anchor={set(){}};this.scale={set(){}};this.position={set(){}};this.textures=[];lastModel=this;}on(){}update(dt){this.internalModel.updateNaturalMovements(dt,1000);this.internalModel.physics.evaluate();}destroy(){destroyed++;}expression(n){this.exp=n;return Promise.resolve(true);}}
 class App{constructor(){apps++;this.stage={addChild:m=>{m.parent=this.stage;},removeChild:m=>{m.parent=null;}};this.renderer={resize(){}};}stop(){}render(){draws++;}destroy(){apps--;}}
 const W={Live2DCubismCore:{},PIXI:{VERSION:'6.5.10',Application:App,live2d:{Cubism4ModelSettings:class{constructor(j){this.j=j;}},Live2DModel:Model,Live2DFactory:{async setupLive2DModel(m,s){for(const ref of B.core.references(s.j))check(s.resolveURL(ref).startsWith('blob:'),'local only');let rejected=false;try{s.resolveURL('https://evil.test/a');}catch(e){rejected=true;}check(rejected,'no remote fetch');m.internalModel={coreModel:core,updateNaturalMovements(){},physics:{evaluate(){physics++;}},motionManager:{expressionManager:{stopAllExpressions(){},resetExpression(){}}}};if(delay){wait=delay;await wait;}if(fail)throw Error('bad moc');}}}}};
 const c={style:{},addEventListener:(k,fn)=>{contextListener=fn;},removeEventListener(){contextListener=null;}};
 const rt=B.runtime(B.core,{window:W,document:{},URL:U,performance:{now:()=>0}});
 check(!rt.active&&!rt.loaded,'default engine untouched');
 const info=await rt.load(files,c);check(rt.active&&info.physics&&info.expressions[0]==='happy','load model');check(info.mapped.length===1&&info.missing.length>0,'missing mapping');
 check(rt.draw(100,400,600,{yaw:1},3)&&core.value===30&&draws===1&&physics===1,'render and tracking');
 rt.configure({physics:false,quality:'low'});rt.draw(150,400,600,{yaw:-1},3);check(core.value===-30&&physics===1,'physics disabled');check(await rt.expression('happy')&&lastModel.exp==='happy','native expression');check(!await rt.expression('bad'),'unknown expression');
 rt.visible(false);check(!rt.draw(200,400,600,{},1)&&rt.loaded,'switch without destruction');rt.visible(true);
 fail=true;try{await rt.load(files,c);}catch(e){}check(rt.active&&rt.loaded&&destroyed===1&&revoked.length===4,'failed replacement retains model');fail=false;
 await rt.load(files,c);check(rt.active&&destroyed===2&&revoked.length===8&&apps===1,'successful replacement cleanup');
 contextListener({preventDefault(){}});check(!rt.active&&rt.loaded,'context loss fallback');rt.unload();check(!rt.loaded&&apps===0&&revoked.length===12&&destroyed===3&&!contextListener,'unload cleanup');
 let release;delay=new Promise(r=>release=r);const task=rt.load(files,c);for(let i=0;i<40&&!wait;i++)await Promise.resolve();check(!!wait,'pending load');rt.unload();release();try{await task;}catch(e){}check(!rt.loaded&&!rt.loading&&revoked.length===16&&destroyed===4,'cancel pending model');return n;
};
test('phase 7 mock WebGL runtime lifecycle, replacement and cleanup',async()=>{assert.equal(await lifecycle(B,assert.ok),34);});
