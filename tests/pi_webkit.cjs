// Optional browser test against the loopback fixtures in pi_test.py.
const {webkit, devices} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage(devices['iPhone 13']);
    page.on('pageerror',error=>console.error(error.message));
    page.setDefaultTimeout(8000);
    const origin = 'http://127.0.0.1:' + Number(process.env.TEST_PORT);
    await page.goto(origin);
    assert.ok(await page.locator('header .brand img').evaluate(img=>img.complete&&img.naturalWidth===256));
    const touch=await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
    assert.equal(touch,'/companion.png');
    assert.equal(await page.evaluate(async url=>{
      const icon=new Image();
      icon.src=url;
      await icon.decode();
      return icon.naturalWidth;
    },touch),256);
    if(process.env.PAGEWAVE_SHOTS)await page.screenshot({path:process.env.PAGEWAVE_SHOTS+'/iphone-fox.png'});
    await page.fill('#user', 'reader');
    await page.fill('#pass', 'fixture');
    assert.equal(await page.isChecked('#rememberDevice'),false);
    await page.check('#absLogin input[required][type=checkbox]');
    await page.check('#rememberDevice');
    const [login] = await Promise.all([
      page.waitForResponse(r => r.url() === origin + '/login'),
      page.click('#absLogin button')
    ]);
    const sent = await login.request().headerValue('origin');
    console.log('WebKit login status', login.status(), 'origin', sent);
    assert.equal(sent, origin);
    assert.equal(login.status(), 200);
    const [session] = await page.context().cookies(origin);
    const flags=(await login.headerValue('set-cookie')).split(';').slice(1).map(s=>s.trim());
    // Check the response directly. WebKit's cookie inspector can omit SameSite.
    assert(flags.includes('SameSite=Strict') && session.httpOnly);
    assert.equal(await page.evaluate(()=>document.cookie),'');
    assert(Math.abs(session.expires-Date.now()/1000-30*86400)<60);
    await page.waitForSelector('#homeRows');
    await page.locator('#homeRows').getByText('The Glasshouse',{exact:true}).first().waitFor();
    const cleanGroup=[];
    await page.locator('.msCleanup strong').waitFor();
    await page.route('**/missing',route=>{
      const msg=route.request().postDataJSON();
      cleanGroup.push(msg);
      const rows=[{title:'First',ticket:'a'.repeat(32),size:1048576},{title:'Second',ticket:'b'.repeat(32),size:2097152},
        {title:'Still seeding',detail:'Keep'}];
      return route.fulfill({json:{state:'cleanup',batchTicket:'d'.repeat(32),hours:24,
        rows:msg.action==='approveCleanupBatch'?[]:rows}});
    },{times:3});
    await page.locator('.msCleanup button').first().tap();
    await page.getByText('Review all 2 · 3 MiB').tap();
    assert(!await page.getByText('Still seeding').count());
    await page.getByText('Keep all files').tap();
    await page.getByText('Review all 2 · 3 MiB').tap();
    assert.deepEqual(cleanGroup.map(m=>m.action),['cleanupList','cleanupList']);
    await page.getByText('Remove all 2').tap();
    await page.getByText('No download folders to review.').waitFor();
    assert.deepEqual(cleanGroup[2],{action:'approveCleanupBatch',ticket:'d'.repeat(32)});
    await page.locator('.msDialog .rqHead button').tap();
    console.log('PASS cleanup notification, group review, cancellation, protected items and one approval');
    assert(await page.locator('#tabHome').getAttribute('aria-current')==='page');
    if(process.env.PAGEWAVE_BENCH){
      const result=await page.evaluate(()=>{
        const original=books,sample=books[0];
        books=Array.from({length:340},(_,i)=>({...sample,id:String(i),title:'Volume '+i,author:'Author '+i,
          narrator:'Voice '+i,series:'',cover:false,pos:0,done:i%2===0,played:i%2===0?i+1:0,finishedAt:0}));
        const time=fn=>{const t=performance.now();fn();void document.body.offsetHeight;return performance.now()-t;};
        const median=fn=>Array.from({length:5},()=>time(fn)).sort((a,b)=>a-b)[2];
        const picks=median(()=>Pocket.recommendations(books));
        const home=median(()=>{greet();list();});
        const hiddenCards=$('shelf').childElementCount;
        $('tabLibrary').click();
        const search=median(()=>{
          for(const q of ['','v','vol','volume 1']){
            $('findBook').value=q;$('findBook').dispatchEvent(new Event('input'));
          }
        });
        const hits=$('shelf').childElementCount;
        books=original;$('findBook').value='';$('tabHome').click();
        return {picks,home,hiddenCards,search,hits};
      });
      assert.equal(result.hits,111);
      console.log('340 books, median ms and card counts',JSON.stringify(result));
      assert.equal(result.hiddenCards,0);
    }
    await page.evaluate(async()=>{
      const id=books[0].id;
      const res=await request('/journey',JSON.stringify({action:'ratings',rows:[[id,0,0,'']]}));
      const [value,revision]=(await res.json()).rows[0];
      await request('/journey',JSON.stringify({action:'ratings',rows:[[id,19,value,revision]]}));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pagewave.rating.'+books[0].id))?.score===4.75);
    console.log('PASS browser pulls a Pi rating before statistics are enabled');
    await page.locator('.homeShortcuts').getByText('Statistics').click();
    await page.locator('.pocketStats').getByText('Enable shared statistics').click();
    await page.locator('.pocketStats').getByText('Pause on all devices').waitFor();
    if(process.env.PAGEWAVE_SHOTS)await page.screenshot({path:process.env.PAGEWAVE_SHOTS+'/iphone-journey.png'});
    await page.locator('.pocketStats').getByText('Done').click();
    await page.evaluate(()=>{
      const sample=books[0];
      const demo=(id,title,extras)=>({...sample,id,title,series:'',volume:null,author:'Ada Harper',
        duration:36000,played:0,pos:0,done:false,finishedAt:0,cover:false,...extras});
      books=[
        demo('1','The Glasshouse',{pos:16200000,played:Date.now()}),
        demo('2','North Harbour',{author:'R. West',series:'Harbour',volume:1}),
        demo('3','Crossing',{author:'R. West',series:'Harbour',volume:4,done:true,played:10}),
        demo('4','The Fifth Tide',{author:'R. West',series:'Harbour',volume:5}),
        demo('5','Maps of Winter',{series:'Winter',volume:1}),
        demo('6','Amber Coast',{author:'E. Dean',series:'Amber',volume:2,pos:3600000,played:20}),
        demo('7','Amber Spring',{series:'Amber',volume:3}),
        demo('8','Among the Pines',{author:'S. Kay'}),
        demo('9','A Quiet Town',{author:'P. Dale',series:'Town',volume:1,done:true,played:5}),
        demo('10','The Tram at Midnight',{author:'P. Dale',series:'Town',volume:2})
      ];
      greet();list();
    });
    assert((await page.locator('#handoff').innerText()).includes('45%'));
    assert.deepEqual(await page.locator('.bookRail[aria-label="Up next in your series"] b').allTextContents(),['The Fifth Tide','The Tram at Midnight']);
    assert.equal(await page.locator('.bookRail[aria-label="Picked for you"] b').first().innerText(),'Maps of Winter');
    assert(!(await page.locator('#homeRows').innerText()).includes('Amber Spring'));
    if(process.env.PAGEWAVE_SHOTS)await page.screenshot({path:process.env.PAGEWAVE_SHOTS+'/iphone-home.png'});
    await page.click('#tabLibrary');
    await page.waitForSelector('#findBook');
    await page.click('#tabHome');
    await page.waitForSelector('#homeRows');
    console.log('PASS Home resume progress, author picks, next volume and return navigation');
    await page.reload();
    await page.click('#tabLibrary');
    await page.waitForSelector('#findBook');
    console.log('WebKit sign-in, catalogue and session reload passed');
    const press = name => page.getByRole('button',{name,exact:true}).click();
    const capture = async name => {
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.PAGEWAVE_SHOTS)await page.screenshot({path:process.env.PAGEWAVE_SHOTS+'/'+name+'.png'});
    };
    assert.equal(await page.evaluate(()=>nextVolume({series:'DCC',volume:4},
      [1,8,3,5].map(volume=>({series:'DCC',volume}))).volume),5);
    await page.locator('.editFinish').click();
    const date=page.locator('.finishEditor input');
    assert.equal(await date.inputValue(),'2024-02-29');
    await date.fill('2024-03-01');
    await capture('iphone-finish-date');
    await press('Save date');
    await page.getByText('Finished · 2024-03-01').waitFor();
    await page.reload();
    await page.click('#tabLibrary');
    await page.getByText('Finished · 2024-03-01').waitFor();
    console.log('PASS Companion calendar edit and reload');
    const requests=[];
    let allowanceReads=0;
    page.on('request',r=>{
      if(r.url()!==origin+'/missing')return;
      const op=r.postDataJSON().action;
      if(op==='allowance')allowanceReads++;
      else if(op!=='cleanupStatus')requests.push(op);
    });
    const shortcut=page.locator('#tabFind');
    await capture('iphone-entry');
    const viewport=page.viewportSize();
    await page.setViewportSize({width:320,height:568});
    await capture('iphone-small-library');
    assert(await shortcut.evaluate(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth&&
      b.offsetWidth>=44));
    await page.setViewportSize(viewport);
    await page.fill('#findBook','Glass');
    await shortcut.tap();
    const field=page.getByRole('searchbox',{name:'Title, author or series'});
    await page.getByText('16 of 24 downloads left',{exact:true}).waitFor();
    const countdown=page.locator('.rqQuota [role=timer]');
    const firstTick=await countdown.innerText();
    await page.waitForFunction(old=>document.querySelector('.rqQuota [role=timer]').textContent!==old,firstTick);
    assert.equal(allowanceReads,1);
    assert(await page.locator('.rqBudget').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await field.fill('Amber');
    await page.route('**/missing',route=>route.fulfill({json:{state:'busy'}}),{times:1});
    await field.press('ArrowLeft');
    assert.equal(await field.evaluate(el=>el.selectionStart),4);
    await press('Search');
    await page.getByText('Find recordings',{exact:true}).waitFor();
    assert.deepEqual(requests.slice(0,2),['catalogue','catalogue']);
    assert(!requests.includes('gaps')&&!requests.includes('activity'));
    await press('Close');
    assert.equal(await page.inputValue('#findBook'),'Glass');
    await shortcut.tap();
    assert.equal(await field.inputValue(),'Amber');
    assert(await page.locator('.rqEdition').isVisible());
    assert.equal(requests.length,2);
    assert.equal(await page.locator('.rqRecent button').count(),1);
    const filters=page.locator('.rqFilters summary');
    await filters.click();
    await page.getByLabel('Narrator',{exact:true}).fill('moss');
    await page.getByLabel('Catalogue runtime (hours:minutes)').fill('10:30');
    await capture('iphone-search-filters');
    await press('Apply filters');
    assert.equal(await page.locator('.rqEdition').count(),1);
    await filters.click();
    await page.getByLabel('Catalogue runtime (hours:minutes)').fill('10:31');
    await press('Apply filters');
    assert.equal(await page.locator('.rqEdition').count(),0);
    await filters.click();await press('Reset filters');
    assert.equal(await page.locator('.rqEdition').count(),1);
    assert.equal(requests.length,2);
    await page.route('**/missing',route=>route.fulfill({json:{state:'searchHealth',manager:'online',
      latency:42,vpn:'healthy',vpnDetail:'UK#12 · Monitoring',vpnHistory:'Switched from UK#7',rows:[{kind:'Recordings',stage:'timeout',seconds:90,age:95}]}}),{times:1});
    await press('Search health');
    await page.getByText(/VPN healthy/).waitFor();
    await page.getByText('UK#12 · Monitoring',{exact:true}).waitFor();
    await page.getByText('Switched from UK#7',{exact:true}).waitFor();
    await page.getByText('16 of 24 downloads left',{exact:true}).waitFor();
    await page.route('**/missing',route=>route.fulfill({json:{state:'reliability',
      checks:[{name:'Storage',text:'21 GiB free'}],issues:[{name:'Coast',text:'Check parts'}],
      history:[{title:'Harbour',reference:'fixture',events:[{at:1700000000,message:'Awaiting verification'}]}],
      pending:[{query:'Studio',state:'expired',book:{},ticket:'a'.repeat(32)}]}}),{times:1});
    await page.getByText('Last search incomplete',{exact:true}).waitFor();
    await page.locator('.rqSearchLog summary').tap();
    await capture('iphone-search-health');
    await press('System health');
    await page.getByText('Library review needed').waitFor();
    await page.locator('.rqNav button').first().tap();
    await page.locator('.rqReceipt summary').tap();
    await page.getByText('Reference fixture').waitFor();
    await page.locator('.rqNav button').nth(2).tap();
    await page.getByText('21 GiB free').waitFor();
    const cleanupCalls=[];
    await page.route('**/missing',route=>{
      const msg=route.request().postDataJSON();
      cleanupCalls.push(msg);
      return route.fulfill({json:{state:'cleanup',hours:msg.book??24,busy:false,
        rows:msg.action==='approveCleanup'?[]:[{title:'Verified fixture',detail:'Stopped',ticket:'a'.repeat(32),size:1048576}]}});
    },{times:4});
    await press('Cleanup');
    await page.locator('.rqDelay select').selectOption('72');
    await press('Review');
    await press('Keep files');
    await press('Review');
    assert.deepEqual(cleanupCalls.map(m=>m.action),['cleanupList','cleanupHours','cleanupList']);
    assert.equal(cleanupCalls[1].book,72);
    await press('Remove duplicate');
    await page.getByText('No download folders to review.').waitFor();
    assert.equal(cleanupCalls[3].action,'approveCleanup');
    assert.equal(cleanupCalls[3].ticket,'a'.repeat(32));
    await page.locator('.rqNav button').nth(1).tap();
    await page.getByText('Studio',{exact:true}).waitFor();
    await press('Close');
    await shortcut.tap();
    await page.route('**/missing',route=>route.fulfill({json:{state:'catalogue',ticket:'in-memory-only',
      rows:Array.from({length:20},(_,i)=>({title:'Edition '+i,choice:'private-choice-'+i}))}}),{times:1});
    await field.fill('Ocean');
    await press('Search');
    await page.getByText('Edition 19',{exact:true}).waitFor();
    const sheet=page.locator('.msDialog .rqBody');
    await sheet.evaluate(el=>el.scrollTop=800);
    await page.waitForFunction(()=>document.querySelector('.msDialog .rqBody').scrollTop===800);
    await press('Close');
    await shortcut.tap();
    assert.equal(await sheet.evaluate(el=>el.scrollTop),800);
    assert.deepEqual(requests.slice(2),['searchHealth','reliability','cleanupList','cleanupHours','cleanupList','approveCleanup','catalogue']);
    assert(!await page.evaluate(()=>JSON.stringify(localStorage).includes('private-choice-')));
    await page.evaluate(()=>CompanionShelf.screen('library',false));
    assert(await shortcut.isHidden()&&await page.locator('#missingBooks').isHidden());
    assert(await page.locator('.msDialog').isHidden());
    await page.reload();
    await shortcut.waitFor();
    console.log('PASS direct search, keyboard editing, preserved filter, permission change and narrow library');
    await press('Missing books');
    await page.getByText('A Green Door',{exact:false}).first().waitFor();
    await capture('iphone-gaps');
    const discoveryCalls=await page.evaluate(async()=>{
      const calls=window.discoveryCalls=[];
      const item={title:'A Green Door',series:'Coast',author:'Iris',volume:'1',ticket:'sample',exact:false};
      const rows=[{title:item.title,volume:'1',status:'owned'},{title:'Moss',volume:'2',status:'missing'},
        {title:'Light',volume:'3',status:'upcoming',date:'2030-02-01'}];
      async function api({action}){
        calls.push(action);
        if(action==='seriesApply'){item.linked=true;return {state:'seriesLinked'};}
        return {state:'seriesView',item,rows};
      }
      await SeriesPicker.tagExact([item],api);
      SeriesPicker.discovery(document.querySelector('.msDialog'),api,[item],()=>{},()=>{});
      return calls;
    });
    assert.deepEqual(discoveryCalls,[]);
    await press('View series');
    await page.getByText('1 owned · 1 missing · 1 upcoming').waitFor();
    await press('Review match');
    assert.deepEqual(await page.evaluate(()=>window.discoveryCalls),['seriesView']);
    await press('Save series');
    await page.getByText('Monitor series',{exact:true}).waitFor();
    await capture('iphone-discovery');
    assert.deepEqual(await page.evaluate(()=>window.discoveryCalls),['seriesView','seriesApply','seriesView']);
    await press('Close');
    await press('Search series');
    await page.locator('.seriesVolume summary').click();
    await page.locator('.seriesOption').click();
    await page.locator('.seriesFoot .rqGo').click();
    await page.getByText('Approve 1 download',{exact:true}).waitFor();
    assert(!requests.includes('approve'));
    await press('Close');
    await press('Search');
    await press('Review');
    await page.getByText('Approve download',{exact:true}).waitFor();
    await press('Close');
    await press('Upcoming 1');
    await page.getByText('The Orchard',{exact:false}).first().waitFor();
    await press('Find a book');
    assert.equal(await field.inputValue(),'');
    assert.equal(await page.locator('.rqEdition').count(),0);
    await press('Amber');
    await page.getByText('Find recordings',{exact:true}).waitFor();
    assert.deepEqual(await page.locator('.rqRecent button').allTextContents(),['Amber','Ocean']);
    await page.waitForFunction(()=>document.querySelector('.rqEdition img')?.naturalWidth>0);
    const edition=await page.locator('.rqEdition').innerText();
    assert(edition.includes('Amber Coast · Book 2.5'));
    assert(edition.includes('4.7')&&edition.includes('Fantasy')&&edition.includes('A novel'));
    await capture('iphone-standalone');
    await press('Check I Am Going To Read');
    await page.getByText('An Amber Window <sample>',{exact:true}).waitFor();
    assert.equal(await page.locator('.rqBody sample,.rqBody [data-release],.rqBody a').count(),0);
    assert.equal(await page.locator('.rqQuota:visible').count(),0);
    await capture('iphone-search-only');
    await press('Send title to live search');
    await page.getByText('Live listings · No matches',{exact:true}).waitFor();
    await press('Back to results');
    await page.getByText('Find recordings',{exact:true}).waitFor();
    await press('Close');
    await press('‹ Library');
    const beforeRestore=requests.length;
    await shortcut.tap();
    await page.locator('.rqEdition').waitFor();
    assert.equal(requests.length,beforeRestore);
    const report={stage:'sources',seconds:9,sources:[{name:'Test source',status:'waiting',attempt:2,ms:1150}]};
    await page.route('**/missing',route=>route.fulfill({json:{state:'searching',ticket:'wait',...report,
      rows:[{title:'Partial preview',source:'Test source'}]}}),{times:1});
    await press('Find recordings');
    await page.getByText('Partial preview',{exact:true}).waitFor();
    assert(await page.getByText(/Waiting for reply/).isVisible());
    await capture('iphone-search-progress');
    await page.route('**/missing',route=>route.fulfill({json:{state:'ready',ticket:'wait',rows:[],partial:true,...report}}),{times:1});
    await press('Run in background');
    await page.locator('.rqRack button').filter({hasText:'Results ready'}).click();
    assert(await page.getByText('Retry failed sources',{exact:true}).isVisible());
    await press('Check I Am Going To Read');
    await page.getByText('Shared shelf · 1 possible match',{exact:true}).waitFor();
    await press('Back to results');
    await press('Back to books');
    await press('Find recordings');
    await press('Review');
    await press('Close');
    const beforeReview=requests.length;
    await shortcut.tap();
    assert(await page.getByText('Back to books',{exact:true}).isVisible());
    assert(!await page.getByText('Approve download',{exact:true}).isVisible());
    assert.equal(requests.length,beforeReview);
    assert((await page.locator('.rqStrong').innerText()).includes('85/100 · Title and author match'));
    await filters.click();
    await page.getByLabel('Recording format',{exact:true}).selectOption('MP3');
    await press('Apply filters');
    assert.equal(await page.locator('.rqStrong').count(),0);
    await press('Close');await shortcut.tap();
    assert.equal(await page.locator('.rqStrong').count(),0);
    await filters.click();
    await page.getByLabel('Recording format',{exact:true}).selectOption('M4B');
    await page.getByLabel('Strong matches only').check();
    await press('Apply filters');
    assert.equal(await page.locator('.rqStrong').count(),1);
    await filters.click();await press('Reset filters');
    assert.equal(requests.length,beforeReview);
    console.log('PASS edit and reset edition and recording filters, no new requests');
    await press('Review');
    assert((await page.locator('.rqEdition').innerText()).includes('Amber Coast · Book 2.5'));
    await press('Approve download');
    await press('Review import');
    await page.getByText(/Checking track 126 of 308.*About 3 min left/).waitFor();
    await capture('iphone-verification');
    await press('Run in background');
    await press('Review import');
    const approve = page.getByRole('button',{name:'Approve import'});
    await approve.waitFor();
    assert(await approve.isDisabled());
    assert(await page.getByText(/Previous checks reused/).isVisible());
    await capture('iphone-review');
    await page.check('.rqWarning input');
    await approve.click();
    await page.getByText('Imported. Refresh your library after Audiobookshelf scans.').waitFor();
    await press('‹ Library');
    await page.waitForSelector('#findBook');
    await shortcut.tap();
    assert(await page.getByText('Find recordings',{exact:true}).isDisabled());
    await press('Clear history');
    assert.equal(await field.inputValue(),'');
    assert.equal(await page.locator('.rqEdition,.rqRecent').count(),0);
    await page.reload();
    await shortcut.tap();
    assert.equal(await page.locator('.rqRecent').count(),0);
    console.log('PASS recent searches, reopen without requests, stale choices, approvals and clearing history');
    await press('Close');
    let checks=0;
    const expiry=route=>route.fulfill({json:{state:'allowance',rows:[{source:'Test',status:'limited',
      hours:24,limit:24,left:checks++?1:0,nextIn:checks===1?2:3600}]}});
    await page.route('**/missing',expiry);
    await shortcut.tap();
    await page.getByText('0 of 24 downloads left',{exact:true}).waitFor();
    await page.getByText('1 of 24 downloads left',{exact:true}).waitFor();
    assert.equal(checks,2);
    await page.unroute('**/missing',expiry);
    console.log('PASS countdown refreshes a full allowance from the server without approval');
    await press('Close');
    let restored=false;
    const heldCalls=[];
    const heldFixture=async route=>{
      const p=route.request().postDataJSON();
      const r={title:'Saved edition',source:'Demo',sourceId:4,size:200000000,choice:'d'.repeat(32)};
      if(p.action==='allowance')return route.fulfill({json:{state:'allowance',saved:[{...r,ticket:'a'.repeat(32)}],
        rows:[{source:'Demo',sourceId:4,availability:restored?'ready':'paused',cooldown:250,reason:'Search request failed',
               status:'limited',hours:24,limit:24,left:15,nextIn:9500}]}});
      if(p.action==='cleanupStatus')return route.continue();
      heldCalls.push(p.action);
      if(p.action==='resumeRecording')return route.fulfill({json:{state:'ready',bookInfo:{title:'Fixture',author:'Writer'},ticket:'c'.repeat(32),rows:[r]}});
      if(p.action==='saveRecording'){restored=true;return route.fulfill({json:{state:'saved'}});}
      return route.abort();
    };
    await page.route('**/missing',heldFixture);
    await shortcut.tap();
    await page.getByText('15 of 24 downloads left').waitFor();
    await page.getByText('Search request failed').waitFor();
    assert.equal(await page.locator('.rqQuota [role=timer]').count(),2);
    await press('Saved recordings (1)');
    await press('Open recording');
    await press('Review');
    const locked=page.getByRole('button',{name:'Approve download',exact:true});
    assert(await locked.isDisabled());
    assert(await page.locator('.rqQuota').evaluate(el=>el.scrollHeight<=el.clientHeight));
    await capture('iphone-cooldown');
    await press('Save for later');
    await page.waitForFunction(()=>!document.querySelector('[data-release=approve]').disabled);
    assert.deepEqual(heldCalls,['resumeRecording','saveRecording']);
    await press('Close');
    await page.unroute('**/missing',heldFixture);
    await shortcut.tap();
    console.log('PASS separate cooldown and slot clocks, gated saved edition, confirmed recovery without submission');
    const batch=[];
    const seriesFixture=async route=>{
      const p=route.request().postDataJSON();
      if(p.action==='allowance')return route.continue();
      batch.push(p);
      const reply=json=>route.fulfill({json});
      const book=(volume,title,choice,extras)=>({series:'Amber Coast',volume,title,author:'Della Grove',choice,...extras});
      if(p.action==='catalogue')return reply({state:'catalogue',ticket:'cat',rows:[
        book('1','A Quiet Harbour','a'),book('1','A Quiet Harbour','b',{narrator:'Jo Lane'}),
        book('2','An Amber Window','c'),book('3','The Winter Crossing','d'),
        book('4','Not released','x',{status:'upcoming'}),book('5','Already owned','',{status:'listed'}),
        book('4','Wrong series','y',{series:'Amber Sea'})]});
      if(p.action==='recordings')return reply({state:'ready',ticket:p.choice,rows:[
        {title:'Unabridged · M4B',size:524288000,choice:'r'+p.choice,source:'Demo',confident:true}]});
      if(p.action==='approveSingle'&&p.ticket==='b')return reply({state:'sending'});
      if(p.action==='singleStatus')return reply({state:'queued'});
      return route.abort();
    };
    await page.route('**/missing',seriesFixture);
    await field.fill('Harbour');
    await press('Search');
    await page.locator('.msDialog .msGroup button').first().click();
    await page.getByText(/4 of 4 editions matched/).waitFor();
    assert.equal(batch[1].query,'Amber Coast');
    assert.deepEqual(batch.slice(2).map(p=>p.choice),['a','b','c','d']);
    const volumes=page.locator('.seriesVolume');
    const batchLength=batch.length;
    await volumes.first().locator('summary').click();
    await volumes.first().locator('.seriesOption').click();
    await filters.click();
    await page.getByLabel('Recording format',{exact:true}).selectOption('MP3');
    await press('Apply filters');
    assert.equal(await page.locator('.seriesOption').count(),0);
    assert(await page.locator('.seriesFoot .rqGo').isDisabled());
    await filters.click();await press('Reset filters');
    assert.equal(batch.length,batchLength);
    assert.equal(await page.locator('.seriesOption[aria-pressed=true]').count(),0);
    for(let i=0;i<4;i++){
      await volumes.nth(i).locator('summary').click();
      await volumes.nth(i).locator('.seriesOption').click();
      await volumes.nth(i).locator('summary').click();
    }
    assert.equal(await page.locator('.seriesOption[aria-pressed=true]').count(),3);
    await capture('iphone-series');
    await page.setViewportSize({width:320,height:568});
    assert(await page.locator('.seriesFoot .rqGo').evaluate(b=>b.offsetHeight>=44&&b.closest('dialog').scrollWidth<=b.closest('dialog').clientWidth));
    await page.locator('.seriesFoot .rqGo').click();
    await press('Edit');
    await page.setViewportSize(viewport);
    await page.locator('.seriesFoot .rqGo').click();
    assert(!batch.some(p=>p.action.startsWith('approve')));
    await capture('iphone-series-review');
    await press('Approve 3 downloads');
    await page.getByText('1 of 3 queued. 1 not sent.').waitFor();
    assert.deepEqual(batch.filter(p=>p.action==='approveSingle').map(p=>[p.ticket,p.choice]),[['b','rb'],['c','rc']]);
    await page.unroute('**/missing',seriesFixture);
    await press('View Activity');
    await page.getByText('No active transfers or imports.').waitFor();
    console.log('PASS series filtering, one choice per volume, manual approval and stop on lost reply');
    await page.reload();
    await page.click('#tabLibrary');
    await page.waitForSelector('#findBook');
    // A short silent WAV drives real WebKit ended events, including the track boundary.
    const order=[];
    await page.route('**/book/ga*',route=>{
      const id=route.request().url().split('/').pop();
      order.push(id);
      return route.fulfill({json:{tracks:id==='ga3'?[60]:id==='ga1'?[.5,.5]:[.5],chapters:[{title:'Start',at:0}],done:false,pos:0}});
    });
    await page.route('**/position/ga*',async route=>{
      const done=route.request().postData().split(',')[2]==='1';
      if(done)order.push('finish');
      await route.fulfill({json:{done,pos:done?1000:0}});
    });
    await page.evaluate(()=>{
      books=[1,2].map(n=>({...books[0],title:'Morning Star ('+n+' of 2)',id:'ga'+n,
          series:'Red Rising (GraphicAudio)',duration:n===1?1:.5,speed:1,done:false,pos:0}));
      audio.muted=true;list();
    });
    await page.getByRole('button',{name:/^Morning Star \(1 of 2\)/}).click();
    await page.waitForFunction(()=>selected?.id==='ga2'&&selected.done).catch(async e=>{
      console.log(order,await page.evaluate(()=>[selected?.id,audio.currentTime,audio.error?.message,audio.error?.code,audio.networkState,audio.readyState,audio.paused,document.querySelector('#notice')?.textContent]));
      throw e;
    });
    assert.deepEqual(order,['ga1','finish','ga2','finish']);
    const playerSize=page.viewportSize();
    for(const [width,height] of [[320,568],[375,667],[390,844],[844,390]]){
      await page.setViewportSize({width,height});
      const state=await page.evaluate(()=>{
        const size=id=>{
          const element=$(id),box=element.getBoundingClientRect();
          const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
          return [box.width,box.height,element.contains(hit)];
        };
        const message=$('notice').getBoundingClientRect(),play=$('play').getBoundingClientRect();
        if(message.height>0&&message.top<play.bottom&&message.bottom>play.top)
          throw new Error('Player alert covers the transport');
        return {width:document.documentElement.scrollWidth,
          controls:['play','skip','rewind','next','prev','parts','speedChoice','back'].map(size)};
      });
      assert(state.width<=width);
      for(const [i,[w,h,reachable]] of state.controls.entries()){
        const min=i===0?72:i<3?60:44;
        assert(w>=min&&h>=min&&reachable,JSON.stringify({i,w,h,reachable,width}));
      }
    }
    await page.setViewportSize(playerSize);
    await page.locator('#speedChoice').selectOption('1.75');
    assert.deepEqual(await page.evaluate(()=>[audio.playbackRate,$('speedText').textContent]),[1.75,'1.75×']);
    await page.evaluate(()=>notice(''));
    await capture('iphone-player');
    await page.click('#myRating');
    const rateAt=async(n,fraction)=>{
      const rect=await page.locator('.wholeStars button').nth(n-1).boundingBox();
      await page.mouse.click(rect.x+rect.width*fraction,rect.y+20);
    };
    await rateAt(5,.12);
    await page.click('#saveStars');
    assert.equal(await page.textContent('#myRating'),'★ 4.25');
    await page.click('#myRating');
    assert.equal(await page.textContent('#ratingValue'),'4.25 / 6');
    await rateAt(6,.9);
    assert.equal(await page.textContent('#ratingValue'),'6 · Exceptional');
    await rateAt(6,.4);
    assert.equal(await page.textContent('#ratingValue'),'5.5 / 6');
    await rateAt(6,.65);
    assert.equal(await page.textContent('#ratingValue'),'5.75 / 6');
    await page.click('#cancelStars');
    assert.equal(await page.textContent('#myRating'),'★ 4.25');
    await page.click('#myRating');
    await page.click('#clearStars');
    await page.click('#saveStars');
    assert.equal(await page.textContent('#myRating'),'☆ Rate');
    console.log('PASS Companion local quarter stars, exceptional, cancel and clear');
    console.log('PASS Companion touch targets, narrow view, landscape and direct speed selection');
    console.log('PASS WebKit multi-track GraphicAudio continuation after confirmed save');
    await page.click('#back');
    await page.evaluate(()=>{
      books=[{...books[0],id:'ga3',title:'The Glasshouse',duration:60,series:'',speed:1,done:false,pos:0}];
      list();
    });
    await page.click('#shelf button');
    await page.waitForFunction(()=>selected?.id==='ga3'&&!audio.paused&&audio.currentTime>.1);
    await page.waitForFunction(()=>document.documentElement.dataset.fox==='listening');
    assert.equal(await page.locator('.now .foxBar').count(),5);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForFunction(()=>document.querySelector('.now .foxBar').getAnimations().length===1);
    const track=await page.evaluate(()=>audio.currentSrc);
    await page.click('#back');
    await page.waitForSelector('#mini');
    await page.waitForFunction(()=>!audio.paused&&document.body.dataset.screen==='library'&&audio.currentTime>.45);
    await capture('iphone-mini');
    await page.click('#tabHome');
    await page.waitForSelector('#handoff');
    assert.equal(await page.locator('#handoff b').innerText(),'The Glasshouse');
    await page.click('#tabActivity');
    await page.waitForSelector('.msShelf');
    assert(await page.evaluate(()=>!audio.paused&&document.body.dataset.screen==='missing'));
    await page.click('#miniPlay');
    await page.waitForFunction(()=>audio.paused&&document.documentElement.dataset.fox==='sleeping');
    await page.click('#miniPlay');
    await page.waitForFunction(()=>!audio.paused);
    await page.click('#miniOpen');
    await page.waitForSelector('#playing');
    assert.equal(await page.evaluate(()=>audio.currentSrc),track);
    await page.evaluate(()=>{audio.pause();audio.loop=false;});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.now .foxDream')).opacity==='1');
    await capture('iphone-fox-sleep');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>!document.querySelector('.now .foxArt').getAnimations({subtree:true}).length);
    const swipe=async(selector,x,y)=>page.locator(selector).evaluate((el,[dx,dy])=>{
      const event=(type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:55,
        isPrimary:true,pointerType:'touch',clientX:140+x,clientY:130+y}));
      event('pointerdown',0,0);event('pointerup',dx,dy);
    },[x,y]);
    await page.emulateMedia({reducedMotion:'reduce'});
    // The multitrack playback fixture uses fake IDs. Send its journal
    // requests to the corresponding real alias on the isolated Pi server.
    const realId=await page.evaluate(async()=>(await (await request('/books/owner')).json())[0].id);
    const mapping=async route=>{
      const body=route.request().postDataJSON();
      if(body.action!=='journal')return route.continue();
      body.books=body.books.map(([,rev])=>[realId,rev]);
      return route.continue({postData:JSON.stringify(body)});
    };
    await page.route('**/journey',mapping);
    await page.click('#myMarks');
    const journalPress=name=>page.locator('#journalSheet').getByRole('button',{name,exact:true}).click();
    await journalPress('Add bookmark');
    await page.fill('#journalSheet input','Keep this thought');
    await journalPress('Save bookmark');
    const synced=()=>page.waitForFunction(()=>!JSON.parse(localStorage.getItem('pagewave.journal.'+selected.id))?.pending?.length);
    await synced();
    await journalPress('Edit');
    await page.fill('#journalSheet input','Revised thought');
    await journalPress('Save bookmark');await synced();
    await journalPress('Mark as DNF');await synced();
    assert(await page.evaluate(()=>selected.dnf));
    await journalPress('Undo DNF');await synced();
    await journalPress('Delete');await journalPress('Delete everywhere');await synced();
    assert(await page.evaluate(()=>!selected.dnf&&!selected.marks.length));
    await journalPress('Done');await page.unroute('**/journey',mapping);
    console.log('PASS Companion add, edit, delete, DNF and undo with Pi receipts');
    const before=await page.evaluate(()=>audio.currentTime);
    await swipe('.jacket',24,0);
    await swipe('.jacket',85,85);
    assert.equal(await page.evaluate(()=>audio.currentTime),before);
    await swipe('.jacket',94,4);
    await page.waitForFunction(t=>Math.abs(audio.currentTime-t-15)<.2,before);
    await swipe('.jacket',-90,0);
    await page.waitForFunction(t=>Math.abs(audio.currentTime-t)<.2,before);
    await swipe('.jacket',0,100);
    await page.waitForSelector('#mini');
    assert.equal(await page.evaluate(()=>document.body.dataset.screen),'missing');
    await swipe('#miniOpen',0,-75);
    await page.waitForSelector('#playing');
    assert.deepEqual(await page.evaluate(()=>[matchMedia('(prefers-reduced-motion: reduce)').matches,
      document.querySelector('.player').getAnimations().map(a=>[a.playState,a.currentTime,a.effect.getTiming().duration]),audio.paused]),[true,[],true]);
    assert.equal(await page.evaluate(()=>audio.currentSrc),track);
    await page.setViewportSize({width:844,height:390});
    await capture('iphone-landscape');
    await page.setViewportSize(viewport);
    if(await page.locator('#fullView').isVisible()){
      await page.click('#fullView');
      await page.waitForFunction(()=>document.fullscreenElement);
      await page.click('#fullView');
      await page.waitForFunction(()=>!document.fullscreenElement);
    }
    console.log('PASS precise swipes, direction thresholds, Activity return, track continuity and reduced motion');
    await page.click('#back');
    await page.click('#miniClose');
    await page.waitForFunction(()=>!selected&&!audio.getAttribute('src')&&$('mini').hidden);
    console.log('PASS mini-player minimise, activity, pause, resume, expand and stop');
    const reopened=await browser.newPage({...devices['iPhone 13'],storageState:{cookies:[session],origins:[]}});
    reopened.setDefaultTimeout(8000);
    await reopened.goto(origin);
    await reopened.waitForSelector('#homeRows');
    await reopened.click('#leave');
    await reopened.waitForSelector('#absLogin');
    assert.equal((await reopened.context().cookies(origin)).length,0);
    await page.reload();
    await page.waitForSelector('#absLogin');
    assert.equal(await page.isChecked('#rememberDevice'),false);
    console.log('PASS WebKit reopen, sign-out and invalidation of the previous cookie');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
