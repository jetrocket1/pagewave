const {webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
(async()=>{
 const https=require('node:https'),fs=require('node:fs');
 const browser=await webkit.launch();
 const proxy=https.createServer({key:fs.readFileSync(process.argv[4]),cert:fs.readFileSync(process.argv[5])},(req,res)=>{
   const headers={...req.headers,host:'listen.example.org'};
   if(headers.origin==='https://127.0.0.1:'+proxy.address().port)headers.origin='https://listen.example.org';
   const backend=http.request({host:'127.0.0.1',port:process.argv[3],path:req.url,method:req.method,headers},upstream=>{
     res.writeHead(upstream.statusCode,upstream.headers);upstream.pipe(res);
   });
   req.pipe(backend);
 });
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
 try{
  for(const guest of [false,true]){
   const page=await browser.newPage(guest?{...devices['iPhone 13'],ignoreHTTPSErrors:true}:{viewport:{width:1160,height:760}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(6500);
   await page.goto(guest?'https://127.0.0.1:'+proxy.address().port+'/#invite='+process.env.FIXTURE_INVITE:'http://127.0.0.1:'+process.argv[2]+'/');
   const click=label=>page.getByRole('button',{name:label,exact:true}).first().click();
   try{
    await page.fill('#user',guest?'bob':'host');await page.fill('#pass','fixture');
    if(!guest)await page.locator('label.consent input').first().check();
    await click('Sign in');await click(guest?'Friends':'Manage friends');
    assert(!page.url().includes('invite='));
    if(guest){
      await click('Devices');
      await page.fill('[placeholder="Your password"]','fixture');
      await click('Get pairing code');
      await page.getByText(/^[0-9]{4} [0-9]{4}$/).waitFor();
    }else{
      page.once('dialog',dialog=>dialog.accept());
      await page.fill('[placeholder="New username"]','fixtureguest');
      await click('Create account & invite');
      await page.getByText('Username · fixtureguest').waitFor();
      assert.equal(await page.locator('[aria-label="Generated password"]').getAttribute('type'),'password');
      await click('Done');await page.getByText('fixtureguest · invited').waitFor();
    }
    await click('Requests');
    if(guest){
      await page.fill('[placeholder="Title or author"]','Sunrise');await click('Search catalogue');
      await click('Sunrise · Nia');await click('Send request');
      await page.getByText('Request sent to your host.').waitFor();
    }
    for(const label of ['Shelves','Activity','Clubs','Challenge']){
      await click(label);
      assert(await page.locator('.circle').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    }
    await click('Close');assert.deepEqual(errors,[]);
    console.log('PASS WebKit '+(guest?'friend':'owner')+' navigation and privacy');
   }catch(e){console.log(errors,(await page.locator('body').innerText()).slice(0,450));throw e;}
  }
 }finally{await browser.close();proxy.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
