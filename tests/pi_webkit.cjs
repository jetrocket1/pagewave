// Optional browser test against the loopback fixtures in pi_test.py.
const {webkit, devices} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage(devices['iPhone 13']);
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
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
