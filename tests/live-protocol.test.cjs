const {test}=require('node:test');const assert=require('node:assert/strict');const P=require('../live-protocol.js');
const checks=function checks(P,assert){let n=0;const check=(x,m)=>{assert(x,m);n++;};let a=P.snapshot({state:{yaw:5,blinkL:-1,gazeXR:-3,jaw:NaN,foo:9},engine:'bad',fx:{mode:'bad',intensity:2},cubism:{zoom:8},sampleAt:-4});
 check(a.state.yaw===1&&a.state.blinkL===0&&a.state.gazeXR===-1&&a.state.jaw===0,'clamp');check(Object.keys(a.state).length===18&&!('foo'in a.state),'allowlist');check(a.engine==='yunheng'&&a.fx.mode==='daily'&&a.fx.intensity===1&&a.cubism.zoom===1.5&&a.sampleAt===0,'defaults');
 const r=P.relay();check(r.read(0)===null,'empty');check(r.publish({state:{yaw:.3}},100)===1,'seq');check(r.read(100).snapshot.state.yaw===.3,'publish');check(r.read(1600)===null,'expired');check(r.publish({state:{yaw:-.4}},1700)===2&&r.read(1710).snapshot.state.yaw===-.4,'latest only');
 r.report({fps:30,renderMs:4,syncMs:12,sampleMs:null,status:'OK'},1800);check(r.status(2000).fps===30&&r.status(2000).sampleMs===null,'stats');check(r.status(5800)===null,'stale stats');
 check(P.budget('auto',375).dpr===1&&P.budget('fast',1200).fps===60&&P.budget('low',1920).fps===30,'budget');
 check(P.keyAction({code:'Digit3'})==='battle'&&P.keyAction({code:'KeyB'})==='burst','keys');for(const e of [{repeat:true},{ctrlKey:true},{isComposing:true},{target:{isContentEditable:true}},{target:{closest:()=>true}}])check(P.keyAction({code:'KeyB',...e})===null,'ignore editing');
 return n;};
test('phase 8 state, stale expiry, budgets and keyboard guards',()=>assert.equal(checks(P,assert.ok),17));
