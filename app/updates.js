'use strict';
let updateInfo,updateTask='',updateError='',checkedAt,updateTimer;

function startUpdates(info){
  updateInfo=info;
  updateBadge();
  clearInterval(updateTimer);
  const automatic=()=>{
    if(state.autoUpdates&&!updateTask&&!updateInfo.prepared)runUpdate('updateCheck',true);
  };
  automatic();
  updateTimer=setInterval(automatic,24*60*60*1000);
}
function updateBadge(){
  const u=updateInfo;
  $('updateBadge').textContent=u.prepared?'Ready':u.available?'v'+u.latest:updateError?'Retry':'';
  window.Edition?.badge();
  $('updates').classList.toggle('hasUpdate',u.available);
  $('updateStatus').textContent=$('updateBadge').textContent||'Check for releases & set automatic checks';
}
function showUpdates(){
  const u=updateInfo;
  const message=updateTask||updateError||(u.prepared?'Installer verified':u.available?'Pagewave v'+u.latest+' is available':
    u.latest?'You’re up to date':'Ready to check for updates');
  const detail=u.prepared?'Pagewave will save your place and close. Follow the Windows setup prompts, then open Pagewave from Start.':
    u.available?'Windows x64 · '+(u.bytes/1048576).toFixed(1)+' MB · Your library and settings stay on this PC.':
    checkedAt?'Last checked '+checkedAt.toLocaleString():'Check GitHub for the latest stable Windows release.';
  const action=u.prepared?'Open setup and close':u.available?'Download update':'Check now';
  modal('Updates','<div id="updatePanel">'+
    '<div class="updateStatus" role="status">'+icon(updateTask||updateError?'updates':u.available?'download':u.latest?'check':'updates')+
    '<div><small>Installed · Pagewave v'+esc(u.current)+'</small><h3>'+esc(message)+'</h3><p>'+esc(detail)+'</p></div></div>'+
    (u.available?'<details class="releaseText"><summary>What’s new in v'+esc(u.latest)+'</summary><div>'+esc(u.notes||'See the GitHub release for details.')+'</div></details>':'')+
    '<label class="autoCheck"><input type="checkbox" id="autoCheck" '+(state.autoUpdates?'checked':'')+'>Check at launch and every 24 hours</label>'+
    '<div class="actions"><button type="button" id="releasesPage">GitHub releases ↗</button>'+
    (u.available&&!u.prepared?'<button type="button" id="recheck">Check again</button>':'')+
    '<button type="button" class="primary" id="updateAction">'+(updateTask?'Please wait…':action)+'</button></div></div>');
  $('autoCheck').onchange=e=>{state.autoUpdates=e.target.checked;saved();};
  $('releasesPage').onclick=()=>call('updateNotes').catch(e=>toast(e.message));
  if($('recheck'))$('recheck').onclick=()=>runUpdate('updateCheck');
  $('updateAction').onclick=()=>runUpdate(u.prepared?'updateInstall':u.available?'updateDownload':'updateCheck');
  dialog.querySelectorAll('.actions button').forEach(el=>el.disabled=!!updateTask);
}
async function runUpdate(op,automatic=false){
  if(updateTask)return;
  if(op==='updateInstall'&&(scanning||busy||downloading.size)){
    updateError='Finish importing or downloading books first.';
    showUpdates();return;
  }
  updateTask=({updateCheck:'Checking GitHub…',updateDownload:'Downloading and verifying…',updateInstall:'Saving your place…'})[op];
  updateError='';
  if(dialog.open&&$('updatePanel'))showUpdates();
  try{
    updateInfo=await call(op);
    if(op==='updateCheck')checkedAt=new Date();
    if(automatic&&updateInfo.available&&!reading&&!dialog.open)
      toast('Pagewave v'+updateInfo.latest+' is available. Open Updates to download it.',7000);
  }catch(e){
    updateError=e.message;
    if(op==='updateCheck')updateInfo={current:updateInfo.current};
  }finally{
    updateTask='';
    updateBadge();
    if(dialog.open&&$('updatePanel'))showUpdates();
  }
}
