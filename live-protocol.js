/* Phase 8: bounded state protocol and render budgets. */
const createStudioProtocol=function coreFactory(){
 const keys=['yaw','pitch','roll','blinkL','blinkR','jaw','smile','gazeXL','gazeYL','gazeXR','gazeYR','browL','browR','round','wide','frown','smileL','smileR'],signed=new Set(['yaw','pitch','roll','gazeXL','gazeYL','gazeXR','gazeYR','browL','browR']);
 const clamp=(v,min,max,d=0)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
 const pick=(v,a,d)=>a.includes(v)?v:d, bool=(v,d=true)=>typeof v==='boolean'?v:d;
 const quality=v=>pick(v,['auto','low','high'],'auto');
 const zero=()=>Object.fromEntries(keys.map(k=>[k,0]));
 function state(s){return Object.fromEntries(keys.map(k=>[k,clamp(s?.[k],signed.has(k)?-1:0,1)]));}
 function snapshot(x={}){
  const f=x.fx||{},p=x.physics||{},c=x.cubism||{};
  return {rigId:Math.floor(clamp(x.rigId,0,Number.MAX_SAFE_INTEGER)),state:state(x.state),engine:pick(x.engine,['yunheng','cubism'],'yunheng'),shared:!!x.shared,view:pick(x.view,['portrait','full'],'portrait'),quality:quality(x.quality),performance:pick(x.performance,['auto','low','fast'],'auto'),
   sampleAt:clamp(x.sampleAt,0,Number.MAX_SAFE_INTEGER),tracking:!!x.tracking,source:pick(x.source,['camera','demo','idle'],'idle'),burst:clamp(x.burst,0,Number.MAX_SAFE_INTEGER),expression:typeof x.expression==='string'?x.expression.slice(0,120):'',
   fx:{mode:pick(f.mode,['daily','tech','battle'],'daily'),enabled:bool(f.enabled),intensity:clamp(f.intensity,0,1,.85),quality:quality(f.quality),reduced:bool(f.reduced,false)},
   physics:{enabled:bool(p.enabled),breath:bool(p.breath),amount:clamp(p.amount,0,1.5,1),wind:clamp(p.wind,0,1,.15)},
   cubism:{weight:clamp(c.weight,0,1,1),zoom:clamp(c.zoom,.5,1.5,1),physics:bool(c.physics),breath:bool(c.breath),flipX:!!c.flipX,flipY:!!c.flipY,flipRoll:!!c.flipRoll}};
 }
 function stats(x={}){return {fps:clamp(x.fps,0,240),renderMs:clamp(x.renderMs,0,10000),syncMs:clamp(x.syncMs,0,10000),sampleMs:x.sampleMs==null?null:clamp(x.sampleMs,0,10000),engine:pick(x.engine,['yunheng','cubism'],'yunheng'),status:typeof x.status==='string'?x.status.slice(0,200):''};}
 function budget(mode,w,slow=false){if(mode==='low'||mode==='auto'&&(w<600||slow))return {fps:30,detect:20,dpr:1,quality:'low',sync:20};if(mode==='fast')return {fps:60,detect:30,dpr:1.5,quality:'auto',sync:30};return {fps:45,detect:28,dpr:1.5,quality:'auto',sync:25};}
 function fresh(packet,now){return !!packet&&Number.isFinite(packet.receivedAt)&&now-packet.receivedAt>=-100&&now-packet.receivedAt<1500;}
 function keyAction(e){if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.isComposing||e.target?.isContentEditable||e.target?.closest?.('input,select,textarea,button,a,[contenteditable]'))return null;return ({Digit1:'daily',Digit2:'tech',Digit3:'battle',Digit4:'auto',Digit5:'smile',Digit6:'surprise',Digit7:'wink',Digit8:'angry',Digit9:'neutral',KeyB:'burst'})[e.code]||null;}
 function relay(){let packet=null,report=null,seq=0;
  return {publish(x,now){packet={seq:++seq,receivedAt:now,snapshot:snapshot(x)};return packet.seq;},read(now){return fresh(packet,now)?packet:null;},report(x,now){report={at:now,...stats(x)};},status(now){return report&&now-report.at<4000?report:null;}};
 }
 return {keys,zero,state,snapshot,stats,budget,fresh,keyAction,relay};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createStudioProtocol();else window.YunhengLiveProtocol=createStudioProtocol();
