'use strict';
const providers={drive:'Google Drive',abs:'Audiobookshelf',jelly:'Jellyfin'};
const mediaRoot='https://stream.pagewave.invalid/';
let accounts=[],source=null,trail=[],entries=[],selection=new Set(),busy=false,session=0;
const downloading=new Set();
const actionBtn=(action,text,symbol,id='')=>'<button type="button" data-do="'+action+'" data-id="'+esc(id)+'">'+(symbol?icon(symbol):'')+esc(text)+'</button>';
function panel(title,html){
  dialog.innerHTML='<div class="services">'+dialogHeader(title)+html+'<div id="notice" role="status"></div></div>';
  if(!dialog.open)dialog.showModal();
}
function notice(message){
  if(dialog.open&&$('notice'))$('notice').textContent=message;
  else toast(message,7000);
}
function dashboardReport({host,abs,companion,wizarrd}){
  const services=[
    ['Audiobookshelf',13378,abs,'Library and listening progress'],
    ['Pagewave Companion',46328,companion,'iPhone web player'],
    ['Wizarrd',8790,wizarrd,'Series and author monitoring']
  ];
  const labels={ready:'Ready',setup:'Setup needed',protected:'Sign-in enabled',open:'Sign-in disabled',offline:'Unreachable',unknown:'Unexpected reply'};
  const rows=services.map(([name,port,status,role])=>{
    const ok=status==='ready'||status==='protected'||status.startsWith('v');
    return '<div class="serviceLine"><div><strong>'+name+'</strong><small>'+role+'</small></div>'+
      '<span class="serviceResult" data-ready="'+ok+'">'+esc(labels[status]||status)+'</span>'+
      '<small class="serviceAddress">http://'+esc(host)+':'+port+'</small></div>';
  }).join('');
  const help=[];
  if(services.some(([, ,s])=>s==='offline'||s==='unknown'))help.push('Check your Wi-Fi and the listed ports. Companion and Wizarrd are optional.');
  if(wizarrd==='open')help.push('Set an administrator password in Wizarrd before connecting a library.');
  if(wizarrd==='protected')help.push('Sign in to Wizarrd in your browser to check the library link and monitoring settings.');
  return rows+'<p class="hint">'+help.join(' ')+'</p>';
}
async function serverDashboard(){
  const ticket=++session;
  panel('Server dashboard','<button class="back" data-do="connections">'+icon('prev')+'All connections</button>'+
    '<div id="serviceReport" aria-live="polite">Checking your home server…</div>'+
    '<div class="serviceFooter"><small id="checkedAt">Read-only check</small><button type="button" data-do="serverDashboard" disabled>Check again</button></div>');
  const report=$('serviceReport');
  const current=()=>ticket===session&&dialog.open&&report===$('serviceReport');
  try{
    const result=await call('serverDashboard');
    if(!current())return;
    report.innerHTML=dashboardReport(result);
    if(ownerActive()&&state.absSync?.account)Edition.health(report,current);
    $('checkedAt').textContent='Checked at '+new Date().toLocaleTimeString();
  }catch(e){if(current())report.textContent=e.message;}
  if(current())dialog.querySelector('[data-do=serverDashboard]').disabled=false;
}
async function connections(){
  const n=++session;
  accounts=await call('summary');
  if(n!==session)return;
  panel('Connections',Object.entries(providers).map(([kind,title])=>{
    const account=accounts.find(a=>a.kind===kind);
    if(account?.friends)return '<div class="account">'+icon('shelf')+'<div><strong>Pagewave Server</strong><small>'+esc(account.server)+'</small></div>'+actionBtn('friends','Sign in',null)+actionBtn('forget','Disconnect',null,'abs')+'</div>';
    const browse=state.absSync&&(state.absSync.only||kind==='abs')?'':actionBtn('browse','Browse',null,kind);
    return '<div class="account">'+icon(kind==='drive'?'cloud':kind==='abs'?'shelf':'phones')+'<div><strong>'+title+'</strong><small>'+esc(account?.server||'Not connected')+'</small></div>'+
      (account?browse+actionBtn('forget','Disconnect',null,kind):actionBtn('configure','Connect','plus',kind))+'</div>';
  }).join('')+AbsShelf.controls()+'<p class="hint">Only Audiobookshelf syncs progress with a server. Other connections keep your place on this PC.</p>');
  dialog.querySelector('.services').insertAdjacentHTML('beforeend',actionBtn('storage','View storage','storage')+actionBtn('friends','Pagewave Server','shelf')+
    (accounts.some(a=>a.dashboard)?actionBtn('serverDashboard','Server dashboard','cloud'):''));
  AbsShelf.bind();
}
function configure(kind){
  const drive=kind==='drive',jelly=kind==='jelly';
  panel(providers[kind],'<button class="back" data-do="connections">'+icon('prev')+'All connections</button>'+
    (drive?'<p>Choose your Google Cloud <b>Desktop app</b> OAuth client JSON with the Drive API enabled. Your browser will open for sign-in.</p><details><summary>How do I get the JSON file?</summary><ol><li>Open the Google Cloud console and create or select a project.</li><li>Enable the Google Drive API. In Google Auth Platform, configure your audience and add your email as a test user if needed.</li><li>Under Clients, create a Desktop app client and download the JSON file.</li></ol></details><p class="hint">Pagewave requests read-only access to Google Drive to browse and play your files. Keep your client JSON private.</p><button class="primary" data-do="google">'+icon('file')+'Choose client JSON</button>':
    '<form id="auth" autocomplete="off"><label class="field">Server address<input required name="server" type="url" placeholder="https://'+(jelly?'jellyfin':'books')+'.example.com"></label>'+
    field(jelly?'Username':'Username (leave blank to use an API token)','user','',jelly)+
    '<label class="field">'+(jelly?'Password':'Password or API token')+'<input type="password" name="pass" autocomplete="off"></label>'+
    '<label class="warning" hidden><input name="insecure" type="checkbox" value="yes">I trust this network. HTTP sends credentials without encryption.</label>'+
    '<button class="primary">Connect</button></form>')+
    '<p class="hint">Access tokens are encrypted for your Windows account.</p>');
  if(!drive){
    const form=$('auth');
    form.server.oninput=()=>{
      form.querySelector('.warning').hidden=!/^http:\/\//i.test(form.server.value);
      form.insecure.checked=false;
    };
    form.onsubmit=e=>{e.preventDefault();connect(kind,Object.fromEntries(new FormData(form)));};
  }
}
async function connect(kind,fields,file){
  if(busy)return;
  busy=true;
  const n=++session;
  notice(kind==='drive'?'Finish signing in with Google in your browser…':'Connecting…');
  try{
    accounts=await call('connect',{kind,...fields},file);
    if(n===session&&dialog.open){
      if(fields?.friends==='yes')await AbsShelf.joinFriends(accounts.find(a=>a.friends));
      else if(state.absSync?.only||kind==='abs'&&state.absSync)await connections();
      else await browse(kind);
    }
    else toast(providers[kind]+' connected.');
  }catch(err){if(n===session)notice(err.message);}
  finally{busy=false;}
}
$('google').onchange=()=>{
  const file=$('google').files[0];
  $('google').value='';
  if(file)connect('drive',{},file);
};
function ext(value){
  const suffix=String(value||'').split('.').pop().toLowerCase();
  return /^(m4a|m4b|mp3|mp4|wav|flac|opus|ogg|oga|aac)$/.test(suffix)?suffix:'';
}
function unpack(a,data,folder,next){
  let rows=[],more='';
  if(a.kind==='drive'){
    for(const f of data.files||[]){
      const dir=f.mimeType==='application/vnd.google-apps.folder';
      if(dir||ext(f.name))rows.push({id:f.id,title:f.name,dir,ext:ext(f.name)});
    }
    more=data.nextPageToken||'';
  }else if(a.kind==='abs'){
    if(!folder)rows=(data.libraries||[]).filter(x=>!x.mediaType||x.mediaType==='book').map(x=>({id:x.id,title:x.name,dir:true}));
    else{
      rows=(data.results||[]).map(x=>({id:x.id,title:x.media?.metadata?.title||x.name||'Untitled',author:x.media?.metadata?.authorName}));
      if((Number(next)+1)*100<data.total)more=String(Number(next)+1);
    }
  }else{
    const items=data.Items||[];
    for(const f of items){
      if(f.IsFolder)rows.push({id:f.Id,title:f.Name,dir:true});
      else if(['Audio','AudioBook'].includes(f.Type)||f.MediaType==='Audio'){
        const extension=ext(f.Container)||ext(f.MediaSources?.[0]?.Container)||ext(f.Path);
        if(!extension&&f.Container)continue;
        rows.push({id:f.Id,title:f.Name,series:f.SeriesName,volume:f.SeriesName?f.IndexNumber:null,author:f.AlbumArtist||f.Artists?.join(', '),seconds:f.RunTimeTicks/1e7,ext:extension||'mp3',
          chapters:(f.Chapters||[]).map(c=>({title:c.Name,start:c.StartPositionTicks/1e7}))});
      }
    }
    if(items.length&&Number(next)+items.length<data.TotalRecordCount)more=String(Number(next)+items.length);
  }
  return {rows,more};
}
async function browse(kind,more=''){
  const n=++session;
  if(kind){
    source=accounts.find(a=>a.kind===kind);
    trail=[{id:'',title:providers[kind]}];
  }
  const node=trail.at(-1);
  if(!more){entries=[];selection.clear();}
  panel(providers[source.kind],'<button data-do="up" class="back">'+icon('prev')+esc(trail.at(-2)?.title||'Connections')+'</button><h3>'+esc(node.title)+'</h3><div id="remoteList"></div><div class="remoteActions" hidden></div>');
  if(source.kind==='abs'&&!node.id&&!state.absSync){
    $('remoteList').insertAdjacentHTML('beforebegin',AbsShelf.controls());
    AbsShelf.bind();
  }
  notice('Loading…');
  try{
    const data=await call('browse',{kind:source.kind,folder:node.id,next:more});
    if(n!==session||!$('remoteList'))return;
    const result=unpack(source,data,node.id,more);
    entries.push(...result.rows);
    $('remoteList').innerHTML=entries.map((r,index)=>'<div class="remoteRow">'+(r.dir?icon('folder'):
      '<input aria-label="Select '+esc(r.title)+'" type="checkbox" value="'+index+'" '+(selection.has(index)?'checked':'')+'>')+
      '<button data-do="'+(r.dir?'enter':'stream')+'" data-id="'+index+'"><span>'+esc(r.title)+'</span><small>'+esc(r.author||r.ext?.toUpperCase()||'')+'</small></button>'+
      (r.dir?'':actionBtn('get','Download','download',index))+'</div>').join('')+
      (result.more?actionBtn('moreRemote','Load more',null,result.more):'');
    $('remoteList').onchange=e=>{
      if(e.target.checked)selection.add(+e.target.value);
      else selection.delete(+e.target.value);
      showSelection();
    };
    showSelection();
    notice(entries.length?'Select a title to stream it, or tick several tracks to combine them in the order shown.':'No supported audio or folders here.');
  }catch(err){if(n===session)notice(err.message);}
}
function showSelection(){
  const bar=dialog.querySelector('.remoteActions');
  bar.hidden=!selection.size;
  bar.innerHTML='<small>'+selection.size+' selected</small>'+actionBtn('streamMany','Stream','play')+actionBtn('getMany','Download','download');
}
function media(a,id,ino,format,name,seconds,chapters=[]){
  if(!ext(format))throw new Error('This format is not supported.');
  return {src:mediaRoot+a.key+'/'+id+'/'+(ino||'file')+'/'+format,ext:'.'+format,name,title:name,seconds:Number(seconds)||0,chapters};
}
async function getTracks(a,row){
  if(a.kind!=='abs')return [media(a,row.id,null,row.ext,row.title,row.seconds,row.chapters)];
  const info=await call('item',{kind:a.kind,item:row.id});
  const m=info.media||{};
  row.epub=AbsShelf.primaryEpub(m);
  const series=m.metadata?.series?.[0];
  if(series?.name){row.series=series.name;row.volume=series.sequence;}
  row.author=m.metadata?.authors?.map(a=>a.name).join(', ')||row.author;
  if(typeof m.metadata?.description==='string')row.synopsis=Edition.plain(m.metadata.description);
  if(typeof m.metadata?.genres?.[0]==='string')row.genre=m.metadata.genres[0];
  const cast=m.metadata?.narrators;
  row.narrator=(Array.isArray(cast)?cast.map(n=>typeof n==='string'?n:n?.name).filter(Boolean).join(', '):'')||m.metadata?.narratorName;
  const files=(m.audioFiles?.length?m.audioFiles:m.tracks||[]).filter(t=>!t.exclude).sort((x,y)=>x.index-y.index);
  if(!files.length)throw new Error('This item has no playable audio files.');
  let offset=0;
  return files.map((f,i)=>{
    const name=f.metadata?.filename||f.title||f.filename||'Part '+(i+1);
    const chapters=(m.chapters||[]).filter(c=>c.start>=offset&&c.start<offset+f.duration).map(c=>({title:c.title,start:c.start-offset}));
    const format=ext(name)||ext(f.metadata?.ext)||ext(f.format)||ext(f.codec);
    const result=media(a,row.id,f.ino,format,name,f.duration,chapters);
    offset+=f.duration;
    return result;
  });
}
function probe(track){
  return new Promise((resolve,reject)=>{
    const sample=new Audio();
    const timer=setTimeout(()=>end(false),35000);
    function end(ok){
      clearTimeout(timer);
      sample.onloadedmetadata=sample.onerror=null;
      if(ok&&Number.isFinite(sample.duration)&&sample.duration>0){track.seconds=sample.duration;resolve();}
      else reject(new Error('Could not read audio timing. Try downloading this title instead.'));
      sample.removeAttribute('src');sample.load();
    }
    sample.preload='metadata';
    sample.onloadedmetadata=()=>end(true);
    sample.onerror=()=>end(false);
    sample.src=track.src;
  });
}
async function offline(b) {
  if(b.offline||downloading.has(b.id))return;
  downloading.add(b.id);
  try{
    const tracks=[];
    let art;
    for(const t of b.tracks){
      toast('Downloading '+b.title+' · '+(tracks.length+1)+' of '+b.tracks.length,0);
      const local=await call('download',{src:t.src});
      art=art||local.cover;
      tracks.push({...local,name:t.name,title:local.title||t.title,remoteSrc:t.src,chapters:local.chapters.length?local.chapters:t.chapters});
    }
    b.tracks=tracks;if(!b.absArt)b.cover=art||b.cover;b.offline=true;
      if(!b.narratorEdited&&!b.narrator)b.narrator=tracks.find(t=>t.narrator)?.narrator||'';
    Library.detectSeries(b);
    b.duration=tracks.reduce((n,t)=>n+t.seconds,0);
    b.pos=Math.min(b.pos,b.duration);
    if(current()===b){
      const play=isPlaying(b);
      remember();resetAudio();queue=Library.chapters(b);
      if(play)start(b,b.pos);
    }
    toast(b.title+' is available offline.');
  }finally{downloading.delete(b.id);}
}
async function addRemote(rows,download){
  if(state.absSync&&(source.kind==='abs'||state.absSync.only))return notice('Use Connections → Sync now to refresh Audiobookshelf, then open or download books from the library.');
  if(busy)return;
  busy=true;
  const account=source,parent=trail.at(-1),s=shelf();
  try{
    const tracks=[];
    for(const r of rows){
      notice('Opening '+r.title+'…');
      tracks.push(...await getTracks(account,r));
    }
    const key=tracks.map(t=>t.src).join('|');
    let b=state.books.find(x=>x.remote===key);
    if(!b){
      b={id:uid(),series:rows[0].series,volume:rows[0].volume,title:rows.length===1?rows[0].title.replace(/\.(mp3|m4b|m4a|aac|mp4|wav|flac|ogg|opus|oga)$/i,''):parent.id?parent.title:rows[0].title,
        remote:key,synopsis:rows[0].synopsis,author:rows[0].author||'',genre:rows[0].genre||'',narrator:rows[0].narrator||'',tracks,shelves:s&&!s.rule?[s.id]:[],added:Date.now(),pos:0,played:0,done:false,fav:false};
      Library.detectSeries(b);
    }
    b.provider=account.kind;
    if(download){
      dialog.close();
      await offline(b);
    }else if(!b.offline){
      for(const t of b.tracks)if(!t.seconds)await probe(t);
      b.duration=b.tracks.reduce((n,t)=>n+t.seconds,0);
    }
    if(!book(b.id))state.books.unshift(b);
    if(account.kind==='abs')AbsShelf.importedCover(b);
    if(s&&!s.rule&&!b.shelves.includes(s.id))b.shelves.push(s.id);
    dialog.close();saved();navigate(s?.id||'all');
    if(!download)start(b);
    else updatePlayer();
  }catch(err){notice(err.message);}
  finally{busy=false;}
}
function connectionAction(action,el,b){
  const id=el.dataset.id;
  switch(action){
    case 'friends':{
      const account=accounts.find(a=>a.kind==='abs');
      const locked=account&&!account.friends||state.absSync&&!state.absSync.friends;
      panel('Pagewave Server','<button class="back" data-do="connections">'+icon('prev')+'All connections</button>'+
        (account?.dashboard?'<p>Manage invitations, clubs and requests on your home network.</p>'+actionBtn('friendsManage','Manage on Companion','cloud'):'')+
        (locked?'<p>Your Audiobookshelf connection is active. Pagewave uses one synced server at a time. You can still open a friend’s library in your browser.</p>':
        '<p>Accept your invitation first. Sign in to stream your shared library and sync progress, ratings and bookmarks over HTTPS.</p>')+
        '<form id="friendsForm"><label class="field">Server domain<input id="friendsDomain" required value="'+esc(account?.friends?account.server:'')+'" placeholder="listen.example.org" autocomplete="off"></label>'+
        (locked?'':'<label class="field">Username<input name="user" required autocomplete="username"></label><label class="field">Password<input type="password" name="pass" required autocomplete="current-password"></label><button class="primary">Connect to Pagewave Server</button>')+
        '</form>'+actionBtn('friendsOpen','Open Friends in browser','shelf'));
      $('friendsForm').onsubmit=e=>{
        e.preventDefault();if(locked||busy)return;
        const form=e.currentTarget,fields=Object.fromEntries(new FormData(form));
        form.elements.pass.value='';
        connect('abs',{...fields,friends:'yes',server:$('friendsDomain').value});
      };
      break;
    }
    case 'friendsManage':case 'friendsOpen':{
      const host=action==='friendsManage'?'':$('friendsDomain').value.trim().toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
      if(!host&&action==='friendsOpen'){notice('Enter the host domain.');break;}
      call('friends',{host}).catch(e=>notice(e.message));break;
    }
    case 'serverDashboard':serverDashboard();break;
    case 'connections':connections().catch(e=>toast(e.message));break;
    case 'configure':configure(id);break;
    case 'google':$('google').click();break;
    case 'forget':
      modal('Disconnect '+providers[id]+'?','<p>This removes the saved sign-in from this PC. Downloaded books remain playable.</p>','Disconnect',()=>{
        call('disconnect',{kind:id}).then(()=>{if(id==='abs')AbsShelf.leaveFriends();return connections();}).catch(err=>toast(err.message));
      });break;
    case 'browse':browse(id);break;
    case 'up':if(trail.length>1){trail.pop();browse();}else connections();break;
    case 'enter':trail.push(entries[Number(id)]);browse();break;
    case 'moreRemote':browse(null,id);break;
    case 'stream':case 'get':addRemote([entries[+id]],action==='get');break;
    case 'streamMany':case 'getMany':addRemote(entries.filter((r,i)=>selection.has(i)),action==='getMany');break;
    case 'offline':
      dialog.close();
      offline(b).then(()=>{saved();render();updatePlayer();}).catch(e=>toast(e.message,8000));break;
    default:return false;
  }
  return true;
}
