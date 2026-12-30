const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('BROWSER LOG:', msg.text()));
  page.on('pageerror', err => console.log('BROWSER ERROR:', err.toString()));
  
  await page.goto('http://localhost:5173');
  
  // Wait for login to complete or do a mock login if needed.
  // Wait, if it requires login, we can't test without credentials!
  
  await new Promise(r => setTimeout(r, 5000));
  await browser.close();
})();
