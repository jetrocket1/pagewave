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
    await page.fill('#user', 'reader');
    await page.fill('#pass', 'fixture');
    await page.check('#absLogin input[type=checkbox]');
    const [login] = await Promise.all([
      page.waitForResponse(r => r.url() === origin + '/login'),
      page.click('#absLogin button')
    ]);
    const sent = await login.request().headerValue('origin');
    console.log('WebKit login status', login.status(), 'origin', sent);
    assert.equal(sent, origin);
    assert.equal(login.status(), 200);
    await page.getByText('The Glasshouse', {exact:true}).first().waitFor({state:'visible'});
    await page.reload();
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
    await page.getByText('Finished · 2024-03-01').waitFor();
    console.log('PASS Companion calendar edit and reload');
    const requests=[];
    page.on('request',r=>{if(r.url()===origin+'/missing')requests.push(r.postDataJSON().action);});
    const shortcut=page.locator('.msActions').getByRole('button',{name:'Find a book'});
    await capture('iphone-entry');
    const viewport=page.viewportSize();
    await page.setViewportSize({width:320,height:568});
    await capture('iphone-small-library');
    assert(await shortcut.evaluate(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth&&
      b.offsetWidth===document.getElementById('filter').offsetWidth));
    await page.setViewportSize(viewport);
    await page.fill('#findBook','Glass');
    await shortcut.tap();
    const field=page.getByRole('searchbox',{name:'Title, author or series'});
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
    await page.evaluate(()=>CompanionShelf.screen('library',false));
    assert(await shortcut.isHidden()&&await page.locator('#missingBooks').isHidden());
    assert(await page.locator('.msDialog').isHidden());
    await page.reload();
    await shortcut.waitFor();
    console.log('PASS direct search, keyboard editing, preserved filter, permission change and narrow library');
    await press('Missing books');
    await page.getByText('A Green Door',{exact:false}).first().waitFor();
    await capture('iphone-gaps');
    await press('Search');
    await press('Review');
    await page.getByText('Approve download',{exact:true}).waitFor();
    await press('Close');
    await press('Upcoming 1');
    await page.getByText('The Orchard',{exact:false}).first().waitFor();
    await press('Find a book');
    await page.fill('.rqSearch input','Amber');
    await press('Search');
    await page.getByText('Find recordings',{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('.rqEdition img')?.naturalWidth>0);
    const edition=await page.locator('.rqEdition').innerText();
    assert(edition.includes('Amber Coast · Book 2.5'));
    assert(edition.includes('4.7')&&edition.includes('Fantasy')&&edition.includes('A novel'));
    await capture('iphone-standalone');
    await press('Close');
    await press('‹ Library');
    await shortcut.tap();
    await page.fill('.rqSearch input','Amber');
    await press('Search');
    await press('Find recordings');
    await press('Review');
    assert((await page.locator('.rqEdition').innerText()).includes('Amber Coast · Book 2.5'));
    await press('Approve download');
    await press('Review import');
    const approve = page.getByRole('button',{name:'Approve import'});
    await approve.waitFor();
    assert(await approve.isDisabled());
    await capture('iphone-review');
    await page.check('.rqWarning input');
    await approve.click();
    await page.getByText('Imported. Refresh your library after Audiobookshelf scans.').waitFor();
    await press('‹ Library');
    await page.waitForSelector('#findBook');
    console.log('PASS mobile series, upcoming, standalone, download approval, warning and manual import');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
