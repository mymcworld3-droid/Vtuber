/* Phase 8: loopback OBS transport. No webcam images or model uploads. */
(function(){
 const P=window.YunhengLiveProtocol;
 function create(token=location.hash.slice(1)){
  const enabled=/^[a-f0-9]{48}$/.test(token)&&location.protocol==='http:'&&['127.0.0.1','localhost'].includes(location.hostname);
  async function request(path,body,signal){
   if(!enabled)throw Error('請用本機直播伺服器提供的連結');
   const response=await fetch(path,{method:body===undefined?'GET':'POST',headers:{'X-Studio-Token':token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',signal});
   if(!response.ok)throw Error('同步伺服器 HTTP '+response.status);return response.json();
  }
  async function sharedFiles(signal){
   const catalog=await request('/api/model',undefined,signal);if(!catalog)throw Error('未以 --model 指定直播共用模型');
   const out=[];for(let i=0;i<catalog.files.length;i++){
    const {ref,size}=catalog.files[i],r=await fetch('/api/model/'+i,{headers:{'X-Studio-Token':token},cache:'no-store',credentials:'omit',signal});
    if(!r.ok)throw Error('模型資源載入失敗：'+ref);const blob=await r.blob();if(blob.size!==size)throw Error('模型檔案大小已變更：'+ref);
    const f=new File([blob],ref.split('/').pop(),{type:blob.type});Object.defineProperty(f,'webkitRelativePath',{value:'shared/'+ref});out.push(f);
   }return out;
  }
  return {enabled,request,sharedFiles,outputUrl:enabled?location.origin+'/output.html#'+token:''};
 }
 window.YunhengLiveClient={create};
})();
