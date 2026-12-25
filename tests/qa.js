const { chromium } = require('/tmp/rf-qa/node_modules/playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.HOME + '/workspace/reportforge-ai';
const SHOTS = ROOT + '/qa';
const BASE = process.env.QA_BASE || null; // set to live URL for live QA
const results = [];
const check = (name, ok, extra='') => { results.push([name, !!ok]); console.log((ok?'PASS':'FAIL'), name, extra); };
const TYPES = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json','.xml':'application/xml','.txt':'text/plain'};

const MOCK = {
  ok:true, topic:'বাংলাদেশে সৌরবিদ্যুৎ', focus:'', lang:'bn', depth:'standard',
  model:'google/gemma-4-26b-a4b-it', generatedAt:new Date().toISOString(),
  report:{
    title:'বাংলাদেশে সৌরবিদ্যুৎ: সম্ভাবনা ও চ্যালেঞ্জ',
    summary:'বাংলাদেশে ক্রমবর্ধমান জ্বালানি চাহিদা মেটাতে সৌরবিদ্যুৎ একটি সম্ভাবনাময় ও টেকসই বিকল্প। নেট মিটারিং, সোলার হোম সিস্টেম ও ভাসমান সৌর প্রকল্পের মাধ্যমে এর ব্যবহার ধীরে ধীরে বাড়ছে, তবে ভূমির স্বল্পতা ও প্রাথমিক খরচ এখনো বড় বাধা।',
    keyFindings:['নেট মিটারিংয়ের মাধ্যমে ছাদের সোলার প্যানেল থেকে অতিরিক্ত বিদ্যুৎ গ্রিডে বিক্রি করা যায়।','গ্রামীণ এলাকায় সোলার হোম সিস্টেম লক্ষ লক্ষ পরিবারকে বিদ্যুৎ দিয়েছে।','ভাসমান সৌর প্রকল্প ভূমির স্বল্পতার সমস্যার একটি কার্যকর সমাধান হতে পারে।','ব্যাটারি সংরক্ষণের খরচ কমলে সৌরবিদ্যুৎ আরও প্রতিযোগিতামূলক হবে।','সরকার নবায়নযোগ্য জ্বালানির অংশ বাড়ানোর লক্ষ্য নির্ধারণ করেছে।'],
    details:['সৌর প্যানেল সূর্যের আলোকে সরাসরি বিদ্যুতে রূপান্তর করে। ইনভার্টার সেই বিদ্যুৎকে বাড়ির ব্যবহারের উপযোগী করে তোলে, আর অতিরিক্ত বিদ্যুৎ ব্যাটারিতে জমা রাখা বা গ্রিডে পাঠানো যায়।','বাংলাদেশে বছরে গড়ে প্রচুর রোদ পাওয়া যায়, যা সৌরবিদ্যুতের জন্য অনুকূল। শহরে ছাদভিত্তিক ও গ্রামে হোম সিস্টেম সবচেয়ে বেশি দেখা যায়।','খরচের দিক থেকে প্যানেলের দাম গত দশকে অনেক কমেছে। তবে আমদানি নির্ভরতা ও মান নিয়ন্ত্রণ এখনো চ্যালেঞ্জ।'],
    pros:['জ্বালানি খরচ প্রায় শূন্য, রক্ষণাবেক্ষণ কম','পরিবেশবান্ধব, কার্বন নিঃসরণ নেই','লোডশেডিংয়ের সময় ব্যাকআপ হিসেবে কাজ করে','দীর্ঘমেয়াদে বিদ্যুৎ বিল সাশ্রয় হয়'],
    cons:['প্রাথমিক বিনিয়োগ তুলনামূলক বেশি','মেঘলা দিনে উৎপাদন কমে যায়','ব্যাটারি বদলাতে হয় কয়েক বছর পরপর','ভালো মানের প্যানেল পাওয়া সবসময় সহজ নয়'],
    risks:['নিম্নমানের প্যানেল কিনলে উৎপাদন ও আয়ু দুটোই কমতে পারে।','নীতিমালা বদলালে নেট মিটারিংয়ের সুবিধা পরিবর্তিত হতে পারে।','ঝড় ও অতিবৃষ্টিতে প্যানেলের ক্ষতির ঝুঁকি থাকে।'],
    recommendations:['কেনার আগে অন্তত তিনটি প্রতিষ্ঠান থেকে দাম ও ওয়ারেন্টি যাচাই করুন।','ছাদের রোদ পাওয়ার পরিমাণ মেপে সিস্টেমের আকার ঠিক করুন।','নেট মিটারিংয়ের আবেদন প্রক্রিয়া আগে জেনে নিন।'],
    nextSteps:['আপনার মাসিক বিদ্যুৎ ব্যবহার হিসাব করুন','ছাদের মাপ ও ছায়ার অবস্থা দেখুন','তিনটি কোটেশন সংগ্রহ করুন','ওয়ারেন্টি ও সার্ভিসের শর্ত লিখিতভাবে নিন'],
    finalSummary:'সঠিক পরিকল্পনা ও মানসম্মত সরঞ্জাম বেছে নিলে সৌরবিদ্যুৎ বাংলাদেশের পরিবার ও ব্যবসার জন্য লাভজনক ও টেকসই সমাধান হতে পারে।',
    keywords:['সৌরবিদ্যুৎ','নবায়নযোগ্য জ্বালানি','নেট মিটারিং','বাংলাদেশ']
  }
};

(async () => {
  let server = null, base = BASE;
  if (!base) {
    server = http.createServer((req,res)=>{
      const p = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(ROOT, (p==='/'||p==='') ? 'index.html' : p);
      fs.readFile(f,(e,d)=>{ if(e){res.statusCode=404;res.end('nf');}
        else { res.setHeader('content-type', TYPES[path.extname(f)]||'text/plain'); res.end(d);} });
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    base = `http://127.0.0.1:${server.address().port}/`;
  }
  console.log('BASE', base);
  const browser = await chromium.launch({
    executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome',
    args:['--no-sandbox']});
  const proxyOpt = (()=>{ try{ const u=new URL(process.env.https_proxy); return {proxy:{server:u.protocol+'//'+u.host, username:decodeURIComponent(u.username), password:decodeURIComponent(u.password)}}; }catch{ return {}; } })();
  const ctx = await browser.newContext({viewport:{width:1440,height:900}, acceptDownloads:true, ...proxyOpt});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'], {origin: new URL(base).origin});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e=>errors.push(String(e)));
  page.on('console', m=>{ if(m.type()==='error' && !/ERR_TUNNEL|ERR_FAILED|503/.test(m.text())) errors.push(m.text()); });

  if (!BASE) {
    await page.route('**/api/report', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      if ((body.topic||'').includes('FAILTEST')) {
        return route.fulfill({status:503, contentType:'application/json',
          body: JSON.stringify({error:"Today's free AI quota is used up. It resets at 00:00 UTC — please come back after that."})});
      }
      await new Promise(r=>setTimeout(r,900));
      return route.fulfill({status:200, contentType:'application/json', body: JSON.stringify(MOCK)});
    });
  }

  await page.goto(base, {waitUntil:'networkidle'});
  check('home loads, h1 visible', await page.locator('h1').isVisible());
  check('no horizontal scroll desktop', await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  await page.screenshot({path:SHOTS+'/desktop-home.png'});

  // empty topic error
  await page.click('#generateBtn');
  await page.waitForTimeout(300);
  check('empty topic shows error', await page.locator('#errorBox').isVisible());

  // generate (mock locally, real AI live)
  await page.fill('#topic', BASE ? 'Solar power in Bangladesh' : 'বাংলাদেশে সৌরবিদ্যুৎ');
  await page.click('#generateBtn');
  await page.waitForSelector('#reportSection:not([hidden])', {timeout: 90000});
  await page.waitForTimeout(700);
  const cardText = await page.locator('#reportCard').innerText();
  check('report rendered with sections', cardText.length > 800, 'chars='+cardText.length);
  check('report meta shows words', (await page.locator('#reportMeta').innerText()).includes('words'));
  await page.screenshot({path:SHOTS+'/desktop-report.png'});
  await page.screenshot({path:SHOTS+'/desktop-full.png', fullPage:true});

  // downloads
  const dl = async (sel, name) => {
    const [download] = await Promise.all([page.waitForEvent('download',{timeout:60000}), page.click(sel)]);
    const p = SHOTS + '/' + name;
    await download.saveAs(p);
    const size = fs.statSync(p).size;
    const head = fs.readFileSync(p).subarray(0,5).toString('latin1');
    check(name+' download', size > 500, 'bytes='+size+' head='+JSON.stringify(head));
    return p;
  };
  await dl('#dlPdf', 'sample-report.pdf');
  await dl('#dlXlsx', 'sample-report.xlsx');
  await dl('#dlMd', 'sample-report.md');
  await dl('#dlHtml', 'sample-report.html');

  // copy
  await page.click('#copyBtn');
  await page.waitForTimeout(400);
  const clip = await page.evaluate(()=>navigator.clipboard.readText()).catch(()=> '');
  check('copy to clipboard', clip.length > 500, 'chars='+clip.length);

  // history saved + reload persists
  check('history visible', await page.locator('#historySection').isVisible());
  await page.reload({waitUntil:'networkidle'});
  check('history persists after reload', await page.locator('.hist-card').count() >= 1);
  await page.locator('.hist-card').first().click();
  await page.waitForTimeout(500);
  check('history card reopens report', await page.locator('#reportSection').isVisible());

  // error path (mock only)
  if (!BASE) {
    await page.fill('#topic', 'FAILTEST quota');
    await page.click('#generateBtn');
    await page.waitForTimeout(1200);
    const err = await page.locator('#errorText').innerText();
    check('quota error shown with retry', err.includes('quota') && await page.locator('#retryBtn').isVisible(), err.slice(0,60));
    await page.screenshot({path:SHOTS+'/desktop-error.png'});
  }

  // mobile 390
  const mctx = await browser.newContext({viewport:{width:390,height:844}, acceptDownloads:true, isMobile:true, hasTouch:true, ...proxyOpt});
  const mp = await mctx.newPage();
  const merrors = [];
  mp.on('pageerror', e=>merrors.push(String(e)));
  if (!BASE) {
    await mp.route('**/api/report', async (route) => {
      await new Promise(r=>setTimeout(r,600));
      return route.fulfill({status:200, contentType:'application/json', body: JSON.stringify(MOCK)});
    });
  }
  await mp.goto(base, {waitUntil:'networkidle'});
  check('mobile no horizontal scroll', await mp.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),
    await mp.evaluate(()=>document.documentElement.scrollWidth+' vs '+innerWidth));
  await mp.screenshot({path:SHOTS+'/mobile-home.png'});
  await mp.fill('#topic', BASE ? 'AI agents for small business' : 'বাংলাদেশে সৌরবিদ্যুৎ');
  await mp.tap('#generateBtn');
  await mp.waitForSelector('#reportSection:not([hidden])', {timeout: 90000});
  await mp.waitForTimeout(700);
  check('mobile report renders', (await mp.locator('#reportCard').innerText()).length > 800);
  check('mobile report no h-scroll', await mp.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  await mp.screenshot({path:SHOTS+'/mobile-report.png'});
  await mp.screenshot({path:SHOTS+'/mobile-full.png', fullPage:true});

  check('no page errors desktop', errors.length===0, errors.join(' | ').slice(0,300));
  check('no page errors mobile', merrors.length===0, merrors.join(' | ').slice(0,300));

  await browser.close();
  if (server) server.close();
  const failed = results.filter(r=>!r[1]);
  console.log(`\n${results.length-failed.length}/${results.length} passed`);
  if (failed.length) { console.log('FAILED:', failed.map(f=>f[0]).join(', ')); process.exit(1); }
})().catch(e=>{ console.error('QA CRASH', e); process.exit(2); });
