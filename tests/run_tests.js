let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const path = require('path');
const { spawn } = require('child_process');
const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const PORT = 8123, BASE = `http://localhost:${PORT}`;
const results = [];
const rec = (name, ok, detail='') => { results.push({name, ok, detail}); console.log(`${ok?'PASS':'FAIL'}  ${name}${detail?'  — '+detail:''}`); };
const isExternal = u => !u.startsWith(BASE);

(async () => {
  const srv = spawn('python3', ['-m','http.server',PORT,'--directory',ROOT],{stdio:'ignore'});
  await new Promise(r=>setTimeout(r,1000));
  const browser = await chromium.launch();
  const watch = (page, bag) => {
    page.on('pageerror', e => bag.errors.push('pageerror: '+e.message));
    page.on('console', m => { if (m.type()==='error' && !/net::ERR|Failed to load resource/.test(m.text())) bag.errors.push('console: '+m.text()); });
    page.on('response', r => { if (!isExternal(r.url()) && r.status()>=400) bag.missing.push(r.status()+' '+r.url().replace(BASE,'')); });
  };

  // ---- index.html (PIN gate)
  {
    const ctx = await browser.newContext({viewport:{width:1280,height:800}});
    const page = await ctx.newPage(); const bag={errors:[],missing:[]}; watch(page,bag);
    await page.goto(BASE+'/index.html'); await page.waitForTimeout(500);
    rec('index: no JS errors', bag.errors.length===0, bag.errors.join(' | '));
    rec('index: no missing local assets', bag.missing.length===0, [...new Set(bag.missing)].join(', '));
    const bg = await page.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage);
    rec('index: background image resolves', !bg.includes('/Book_bg.jpg') || bg.includes('/images/Book_bg.jpg'), bg.slice(0,80));
    // wrong pin
    for (const d of '9999') await page.click(`.key[data-val="${d}"]`);
    await page.waitForTimeout(400);
    const err = await page.locator('#pinHint').innerText();
    rec('index: wrong PIN shows error', /wrong/i.test(err), err);
    await page.waitForTimeout(1500);
    // keyboard entry correct pin
    await page.keyboard.type('1710');
    await Promise.race([page.waitForURL('**/HBD.html',{timeout:4000}).catch(()=>{}), page.waitForTimeout(4000)]);
    rec('index: correct PIN navigates to HBD.html', page.url().endsWith('HBD.html'), page.url());
    // brute-force resistance: many wrong attempts quickly
    const p2 = await ctx.newPage(); await p2.goto(BASE+'/index.html');
    let attempts=0, locked=false;
    for (let i=0;i<8;i++){ await p2.keyboard.type('0000'); await p2.waitForTimeout(300); attempts++;
      const t=await p2.locator('#pinHint').innerText(); if(/wait|locked|too many/i.test(t)){locked=true;break;}
      await p2.waitForTimeout(1300); }
    rec('index: lockout after repeated wrong PINs', locked, `${attempts} attempts`);
    // source exposure
    const src = await (await ctx.request.get(BASE+'/index.html')).text();
    rec('index: PIN not stored in plaintext in source', !/1710/.test(src));
    // direct access bypass
    const p3 = await (await browser.newContext()).newPage(); await p3.goto(BASE+'/Book.html'); await p3.waitForTimeout(800);
    rec('Book.html: direct access without PIN is blocked', !p3.url().endsWith('Book.html'), p3.url());
    const p4 = await (await browser.newContext()).newPage(); await p4.goto(BASE+'/HBD.html'); await p4.waitForTimeout(800);
    rec('HBD.html: direct access without PIN is blocked', !p4.url().endsWith('HBD.html'), p4.url());
    await ctx.close();
  }

  // ---- unlocked session helper: go through the gate for real
  async function unlockedContext(opts={}) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage(); await page.goto(BASE+'/index.html');
    await page.keyboard.type('1710'); await page.waitForURL('**/HBD.html',{timeout:5000}).catch(()=>{});
    return {ctx};
  }

  // ---- HBD.html
  {
    const {ctx} = await unlockedContext({viewport:{width:1280,height:800}});
    const page = await ctx.newPage(); const bag={errors:[],missing:[]}; watch(page,bag);
    await page.goto(BASE+'/HBD.html'); await page.waitForTimeout(800);
    rec('HBD: loads when unlocked', page.url().endsWith('HBD.html'), page.url());
    rec('HBD: no JS errors', bag.errors.length===0, bag.errors.join(' | '));
    rec('HBD: no missing local assets', bag.missing.length===0, [...new Set(bag.missing)].join(', '));
    const imgs = await page.$$eval('img',els=>els.filter(i=>i.complete&&i.naturalWidth===0&&!i.src.startsWith('http')||(i.complete&&i.naturalWidth===0)).map(i=>i.src.slice(0,60)));
    rec('HBD: all images render', imgs.length===0, imgs.join(', '));
    const btn = await page.$('#btn__letter'); rec('HBD: letter button exists', !!btn);
    if (btn) { await btn.click(); await page.waitForTimeout(800); rec('HBD: button opens Book.html', page.url().endsWith('Book.html'), page.url()); }
    await ctx.close();
  }

  // ---- Book.html desktop
  {
    const {ctx} = await unlockedContext({viewport:{width:1280,height:800}});
    const page = await ctx.newPage(); const bag={errors:[],missing:[]}; watch(page,bag);
    await page.goto(BASE+'/Book.html'); await page.waitForTimeout(1200);
    rec('Book: loads when unlocked', page.url().endsWith('Book.html'), page.url());
    rec('Book: no JS errors', bag.errors.length===0, bag.errors.join(' | '));
    rec('Book: no missing local assets', bag.missing.length===0, [...new Set(bag.missing)].join(', '));
    const pages = await page.evaluate(()=>$('.flipbook').turn('pages'));
    rec('Book: turn.js initialised with even page count', pages>0 && pages%2===0, 'pages='+pages);
    const broken = await page.$$eval('img',els=>els.filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')));
    rec('Book: all images load', broken.length===0, broken.join(', '));
    await page.evaluate(()=>$('.flipbook').turn('next')); await page.waitForTimeout(900);
    const p1 = await page.evaluate(()=>$('.flipbook').turn('page'));
    rec('Book: next page flips', p1>1, 'page='+p1);
    await page.evaluate(()=>$('.flipbook').turn('page',$('.flipbook').turn('pages'))); await page.waitForTimeout(1500);
    rec('Book: can reach last page (confetti path)', (await page.evaluate(()=>$('.flipbook').turn('page')))===pages);
    await page.click('#musicPill'); await page.waitForTimeout(400);
    const pl = await page.evaluate(()=>({paused:document.getElementById('bgMusic').paused, label:document.getElementById('musicLabel').textContent}));
    rec('Book: music pill plays audio and state matches', pl.paused===false && /playing/i.test(pl.label), JSON.stringify(pl));
    await page.click('#musicPill'); await page.waitForTimeout(200);
    const pl2 = await page.evaluate(()=>({paused:document.getElementById('bgMusic').paused, label:document.getElementById('musicLabel').textContent}));
    rec('Book: music pill pauses', pl2.paused===true && /play our song/i.test(pl2.label), JSON.stringify(pl2));
    const vis = await page.evaluate(()=>{const a=document.getElementById('atmosphere');const r=a.getBoundingClientRect();
      const el=document.elementFromPoint(5,5); return getComputedStyle(a).zIndex;});
    rec('Book: floating hearts layer not hidden behind background', Number(vis)>=1, 'z-index='+vis);
    // text overflow check on text pages
    const overflow = await page.$$eval('.text-margin',els=>els.map((e,i)=>({i,o:e.scrollHeight>e.clientHeight+1})).filter(x=>x.o).map(x=>x.i));
    rec('Book: no text page overflows its box', overflow.length===0, 'pages: '+overflow.join(','));
    await ctx.close();
  }

  // ---- Book.html mobile
  {
    const {ctx} = await unlockedContext({viewport:{width:390,height:780}, isMobile:true, hasTouch:true});
    const page = await ctx.newPage(); await page.goto(BASE+'/Book.html'); await page.waitForTimeout(1200);
    const r = await page.evaluate(()=>{const f=document.querySelector('.flipbook').getBoundingClientRect(); return {l:f.left,r:f.right,w:innerWidth};});
    rec('Book (mobile): book fits within the screen width', r.l>=-1 && r.r<=r.w+1, JSON.stringify(r));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({viewport:{width:390,height:780}, isMobile:true, hasTouch:true});
    const page = await ctx.newPage(); await page.goto(BASE+'/index.html'); await page.waitForTimeout(600);
    const r = await page.evaluate(()=>{const c=document.querySelector('.pin-card-container').getBoundingClientRect(); return {t:c.top,b:c.bottom,l:c.left,r:c.right,w:innerWidth,h:innerHeight};});
    rec('index (mobile): PIN card fits within the screen', r.t>=-1 && r.b<=r.h+1 && r.l>=-1 && r.r<=r.w+1, JSON.stringify(r));
    await ctx.close();
  }


  // ---- extra: navigation, confetti, mobile flipping, wrong-state handling
  {
    const {ctx} = await unlockedContext({viewport:{width:1280,height:800}});
    const page = await ctx.newPage(); await page.goto(BASE+'/Book.html'); await page.waitForTimeout(1000);
    await page.evaluate(()=>{ window.__confetti=0; const o=window.fireConfetti; window.fireConfetti=function(){window.__confetti++;}; });
    rec('Book: navigation buttons are removed', await page.locator('#prevBtn, #nextBtn').count()===0);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900);
    rec('Book: right arrow key advances', (await page.evaluate(()=>$('.flipbook').turn('page')))>1);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(900);
    rec('Book: left arrow key goes back', (await page.evaluate(()=>$('.flipbook').turn('page')))===1);
    for (let i=0;i<12;i++){ await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); }
    const pg = await page.evaluate(()=>$('.flipbook').turn('page'));
    rec('Book: reaches the back cover with arrow keys', pg===16, 'page='+pg);
    rec('Book: confetti fires at the end', (await page.evaluate(()=>window.__confetti))>=1, 'count='+await page.evaluate(()=>window.__confetti));
    await page.screenshot({path:path.join(__dirname,'shot_desktop_end.png')});
    await page.evaluate(()=>$('.flipbook').turn('page',1)); await page.waitForTimeout(800);
    await page.screenshot({path:path.join(__dirname,'shot_desktop_cover.png')});
    await page.evaluate(()=>$('.flipbook').turn('page',4)); await page.waitForTimeout(1200);
    await page.screenshot({path:path.join(__dirname,'shot_desktop_spread.png')});
    await ctx.close();
  }
  {
    const {ctx} = await unlockedContext({viewport:{width:390,height:780}, isMobile:true, hasTouch:true});
    const page = await ctx.newPage(); const bag={errors:[],missing:[]}; watch(page,bag);
    await page.goto(BASE+'/Book.html'); await page.waitForTimeout(1200);
    rec('Book (mobile): no JS errors', bag.errors.length===0, bag.errors.join(' | '));
    const disp = await page.evaluate(()=>$('.flipbook').turn('display'));
    rec('Book (mobile): uses single-page display', disp==='single', disp);
    await page.screenshot({path:path.join(__dirname,'shot_mobile_cover.png')});
    let ok=true, seen=[];
    for (let i=0;i<7;i++){ await page.keyboard.press('ArrowRight'); await page.waitForTimeout(800); }
    const pg = await page.evaluate(()=>$('.flipbook').turn('page'));
    rec('Book (mobile): arrow key flips pages', pg>=5, 'page='+pg);
    await page.screenshot({path:path.join(__dirname,'shot_mobile_page.png')});
    const r = await page.evaluate(()=>{const f=document.querySelector('#bookScaler').getBoundingClientRect(); return {l:f.left,r:f.right,t:f.top,b:f.bottom,w:innerWidth,h:innerHeight};});
    rec('Book (mobile): stage inside viewport', r.l>=0&&r.r<=r.w&&r.t>=0&&r.b<=r.h, JSON.stringify(r));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({viewport:{width:390,height:780}, isMobile:true, hasTouch:true});
    const page = await ctx.newPage(); await page.goto(BASE+'/index.html'); await page.waitForTimeout(600);
    await page.screenshot({path:path.join(__dirname,'shot_mobile_pin.png')});
    await ctx.close();
    const c2 = await browser.newContext({viewport:{width:1280,height:800}});
    const p2 = await c2.newPage(); await p2.goto(BASE+'/index.html'); await p2.waitForTimeout(600);
    await p2.screenshot({path:path.join(__dirname,'shot_desktop_pin.png')});
    // typing during the error state must not corrupt the next attempt
    await p2.keyboard.type('1111'); await p2.waitForTimeout(500);
    await p2.keyboard.type('55'); // ignored while error is showing
    await p2.waitForTimeout(1300);
    const filled = await p2.$$eval('.pin-dot.filled',e=>e.length);
    rec('index: keys pressed during the error state are ignored', filled===0, 'filled='+filled);
    await c2.close();
  }

  await browser.close(); srv.kill();
  const f = results.filter(r=>!r.ok).length;
  console.log(`\n${results.length-f}/${results.length} passed, ${f} failed`);
  process.exit(0);
})();
