import http from 'node:http';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
const setup=Buffer.from('inert Pagewave test installer');
const digest='sha256:'+createHash('sha256').update(setup).digest('hex');
const mp3=fs.readFileSync('build/fixtures/Kingfisher.mp3');
const long=Buffer.concat(Array(17).fill(mp3));
const m4b=fs.readFileSync('build/fixtures/Glasshouse #1.m4b');
let counts={};
const migration=process.argv.includes('--abs');
let position=null;
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost');
  const path=u.pathname;
  const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  const error=code=>{res.statusCode=code;res.end();};
  const auth=req.headers.authorization||'';
  const mode=req.headers['x-test-scenario'];
  if(path==='/search.json'){
    counts.search=(counts.search||0)+1;
    if(auth||req.headers.cookie||!req.headers['user-agent'].startsWith('Pagewave/'))return error(401);
    if(u.searchParams.get('title')==='No results'&&!u.searchParams.has('author'))return send({docs:[]});
    if(u.searchParams.get('title')==='Slow search')return setTimeout(()=>send({docs:[{title:'Old result',cover_i:99}]}),4500);
    if(u.searchParams.get('title')!=='Glass & Snow' || u.searchParams.get('author')!=='A + B')return error(400);
    return send({docs:[{key:'/works/OL123W',title:'Glass & Snow',author_name:['A + B'],cover_i:42},
      {title:'<i>Other edition</i>',author_name:['Other'],cover_i:45}]});
  }
  if(path==='/works/OL123W.json')return send({covers:[42,-1,43,44,42]});
  if(path.startsWith('/b/id/')){
    if(auth||u.searchParams.get('default')!=='false')return error(400);
    if(path.includes('43-'))return res.end('invalid picture');
    if(path.endsWith('-L.jpg'))return error(404);
    res.setHeader('Content-Type','image/jpeg');
    return res.end(fs.readFileSync('build/fixtures/Sunset.jpg'));
  }
  if(path.startsWith('/releases/')&&auth)return error(401);
  if(path==='/releases/latest'){
    if(mode==='limited')return error(429);
    const version=mode==='same'?fs.readFileSync('AssemblyInfo.cs','utf8').match(/InformationalVersion\("([\d.]+)"/)[1]:mode==='older'?'3.1.0':'99.0.0';
    const asset={id:1,name:'Pagewave-'+version+'-Setup-x64.exe',size:setup.length,state:'uploaded',digest:mode==='missing'?null:digest};
    return send({tag_name:'v'+version,body:'A new reader. <i>literal text</i>',draft:mode==='draft',prerelease:mode==='preview',
      assets:mode==='duplicate'?[asset,{...asset,id:2}]:[asset]});
  }
  if(path==='/releases/assets/1'){
    if(mode==='wrong')return res.end(Buffer.alloc(setup.length));
    res.writeHead(302,{Location:mode==='redirect'?'https://example.invalid/untrusted':'http://127.0.0.1:'+server.address().port+'/setup'});
    return res.end();
  }
  if(path==='/setup'){
    if(auth)return error(401);
    return res.end(setup);
  }
  if(path==='/abs/login'&&req.headers['x-return-tokens']==='true')
    return send({user:{id:'reader',accessToken:migration?'test':'old.eyJleHAiOjF9.test',refreshToken:'renew'}});
  if(path==='/abs/auth/refresh'&&req.headers['x-refresh-token']==='renew')
    return send({user:{id:'reader',accessToken:'test',refreshToken:'renewed'}});
  if(path==='/jelly/Users/AuthenticateByName'&&req.method==='POST'&&auth.includes('Pagewave'))
    return send({AccessToken:'jellytest',User:{Id:'example'}});
  const good=path.startsWith('/jelly/')?auth.includes('Token="jellytest"'):auth==='Bearer test';
  if(!good)return error(401);
  counts[path]=(counts[path]||0)+1;
  if(path==='/abs/api/me')return send({id:'reader',mediaProgress:position?[position]:[]});
  if(path==='/abs/api/me/progress/book'){
    if(req.method==='GET')return position?send(position):error(404);
    if(req.method!=='PATCH')return error(405);
    let text='';req.on('data',chunk=>text+=chunk);req.on('end',()=>{
      const p=JSON.parse(text);
      if('finishedAt' in p){
        if(!position?.isFinished||Object.keys(p).length!==1||!Number.isSafeInteger(p.finishedAt))return error(400);
        position.finishedAt=p.finishedAt;position.lastUpdate=Math.max(position.lastUpdate+1,Date.now());res.end();return;
      }
      if('ebookProgress' in p){
        if(!position||Object.keys(p).length!==1||!(p.ebookProgress>=0&&p.ebookProgress<=1))return error(400);
        position.ebookProgress=p.ebookProgress;position.lastUpdate=Date.now();res.end();return;
      }
      if(p.duration!==42||Math.abs(p.currentTime/42-p.progress)>.0001)return error(400);
      position={...position,...p,libraryItemId:'book',lastUpdate:Date.now()};
      res.end();
    });return;
  }
  if(path==='/abs/api/libraries')return send({libraries:[{id:'lib',name:'Local test',mediaType:'book'}]});
  if(path==='/abs/api/libraries/lib/stats'){
    if(migration&&counts[path]===2)return error(403);
    return send({totalItems:25,totalSize:23400000000});
  }
  if(path==='/drive/about'&&u.searchParams.get('fields')==='storageQuota')
    return send({storageQuota:{usageInDrive:'5000000000',usage:'8000000000',limit:'15000000000'}});
  if(path==='/jelly/Items'&&u.searchParams.get('Ids')==='item'&&u.searchParams.get('Fields')==='MediaSources')
    return send({Items:[{Id:'item',MediaSources:[{Size:600000000}]}]});
  if(path==='/abs/api/libraries/lib/items'){
    const results=[{id:'book',updatedAt:123,media:{duration:42,metadata:{title:'ABS demo',authorName:'A. Writer'}}}];
    if(migration&&position?.currentTime===22)results.push({id:'new',media:{duration:42,metadata:{title:'New book'}}});
    return send({total:results.length,results});
  }
  if(path==='/abs/api/items/book/cover'||path==='/abs/api/items/new/cover'){
    if(u.searchParams.get('format')!=='jpeg'||u.searchParams.get('width')!=='800')return error(400);
    const revised=position?.currentTime===22;
    const tag=revised?'"revised"':'"original"';
    if(req.headers['if-none-match']===tag)return error(304);
    res.setHeader('ETag',tag);
    res.setHeader('Content-Type','image/jpeg');
    const data=fs.readFileSync('build/fixtures/Sunset.jpg');
    // Different JPEG comment, same fixture dimensions.
    return res.end(revised?Buffer.concat([data.subarray(0,2),Buffer.from([255,254,0,3,65]),data.subarray(2)]):data);
  }
  if(path==='/abs/api/items/corrupt/cover')return res.end('invalid JPEG');
  if(path==='/abs/api/items/new')return send({media:{audioFiles:[{index:1,ino:'550',duration:42,metadata:{filename:'new.m4b'}}]}});
  if(path==='/abs/api/items/book/file/456')return res.end(fs.readFileSync('build/fixtures/read.epub'));
  if(path==='/abs/api/items/book')return send({media:{ebookFile:{ino:'456',ebookFormat:'epub'},metadata:{narrators:['Wren Scott','C. Banks'],series:[{name:'The Demo Series',sequence:'2.5'}],genres:['Mystery','Novel']},audioFiles:[{index:1,ino:'123',duration:42,metadata:{filename:'book.m4b'}}],chapters:[{title:'Beginning',start:0},{title:'After',start:12}]}});
  if(path==='/jelly/UserViews')return send({TotalRecordCount:1,Items:[{Type:'CollectionFolder',IsFolder:true,Id:'books',Name:'Books'}]});
  if(path==='/jelly/Items')return send({TotalRecordCount:1,Items:[{Type:'AudioBook',Id:'item',Name:'Jelly demo',RunTimeTicks:200000000,Container:'mp3'}]});
  if(path==='/drive/files')return send({files:[{id:'myid',name:'Drive demo.mp3',mimeType:'audio/mpeg'}]});
  let file;
  if(path==='/jelly/Audio/item/stream'&&u.searchParams.get('static')==='true'||path==='/jelly/Items/item/Download')file=mp3;
  else if(path==='/drive/files/myid'&&u.searchParams.get('alt')==='media')file=long;
  else if(['/abs/api/items/book/file/123','/abs/api/items/book/file/123/download'].includes(path))file=m4b;
  if(!file)return error(404);
  const range=req.headers.range;
  res.setHeader('Content-Type',file===m4b?'audio/mp4':'audio/mpeg');
  if(range){
    const [start,end]=range.slice(6).split('-').map(Number);
    const last=range.endsWith('-')?file.length-1:Math.min(end,file.length-1);
    if(start>last)return error(416);
    res.statusCode=206;
    res.setHeader('Content-Range','bytes '+start+'-'+last+'/'+file.length);
    res.setHeader('Accept-Ranges','bytes');
    res.end(file.subarray(start,last+1));
  }else res.end(file);
});
server.listen(0,'127.0.0.1',()=>{
  const app=spawn('build/preview/Pagewave.exe',migration?['abs']:[],{windowsHide:true,env:{...process.env,TEST_PORT:String(server.address().port)}});
  // The Windows UI suite captures screenshots at several sizes and exercises real-time playback.
  const timeout=setTimeout(()=>{app.kill();console.log('Timed out');},240000);
  app.on('exit',code=>{
    clearTimeout(timeout);
    console.log(counts);
    console.log(fs.readFileSync('build/preview/results.txt','utf8').trim().split('\n').slice(-12).join('\n'));
    if(code!==0&&fs.existsSync('build/preview/failure.txt'))console.log(fs.readFileSync('build/preview/failure.txt','utf8'));
    process.exit(code===0&&(migration?!(counts['/abs/api/me/progress/book']>=4):counts.search!==3)?1:code??1);
  });
});
