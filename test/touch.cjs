// Optional Android Chrome emulation. Exercise only this checkout, without
// a server, network traffic, persistent browser profile or a deployed site.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const { chromium, devices }=require('playwright');

const root=path.resolve(__dirname,'..','public');
const origin='https://prismat.test/';
const key='prismat.table.1';
async function open(browser,width,height,mobile=true) {
  const page=await browser.newPage({
    ...(mobile ? devices['Pixel 5'] : {}),
    viewport:{width,height}, deviceScaleFactor:1
  });
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    const file=path.basename(url.pathname)||'index.html';
    if(url.origin+'/'!==origin || !/^[a-z]+\.(js|css|html|svg)$/.test(file)) return route.abort();
    return route.fulfill({path:path.join(root,file)});
  });
  await page.goto(origin);
  page.setDefaultTimeout(3000);
  assert.deepEqual(errors,[]);
  await page.locator('#play svg.play').waitFor();
  return {page,errors};
}

async function checkControls(page,width,height) {
  const rects=await page.locator('header button, #tools button, #controls button').evaluateAll(nodes=>
    nodes.filter(n=>n.offsetWidth).map(n=>{
      const {x,y,width,height}=n.getBoundingClientRect();
      return {name:n.id||n.dataset.tool,x,y,width,height,
        accessible:n.contains(document.elementFromPoint(x+width/2,y+height/2))};
    }));
  for (const r of rects) {
    assert.ok(r.x>=0 && r.y>=0 && r.x+r.width<=width+0.5 && r.y+r.height<=height+0.5,JSON.stringify(r));
    assert.ok(r.accessible,'Overlapping control '+r.name+' at '+width+'×'+height);
  }
  assert.equal(rects.filter(r=>['select','triangle','crystal','cube','mirror','track','light'].includes(r.name)).length,7);
}
async function drag(cdp,x,y,dx,dy) {
  const touch=async (type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[{x,y}]);
  for(let i=1;i<=5;i++) await touch('touchMove',[{x:x+i*dx/5,y:y+i*dy/5}]);
  await touch('touchEnd',[]);
}
async function run(browser) {
  for (const [w,h] of [[1440,900],[1280,720],[1080,768],[868,670],[844,390],[568,320],[412,915],[390,844],[360,670],[320,568]]) {
    const {page,errors}=await open(browser,w,h,w<=844);
    await checkControls(page,w,h);
    if(process.env.TEST_FRAMES) {
      await fs.mkdir(process.env.TEST_FRAMES,{recursive:true});
      await page.screenshot({path:path.join(process.env.TEST_FRAMES,w+'.png')});
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Control bounds and hit targets passed at 10 viewport sizes.');
  const {page,errors}=await open(browser,390,844);
  const cdp=await page.context().newCDPSession(page);
  const events=[];
  page.on('console',message=>{
    if(message.text().startsWith('Input:')) events.push(message.text());
  });
  await page.evaluate(()=>{
    for (const type of ['pointerdown','pointerup','click']) {
      document.addEventListener(type,event=>{
        const target=event.target.closest('button') || event.target;
        console.log('Input:',type,target.id || target.dataset.tool || target.tagName);
      },true);
    }
  });
  const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const tap=selector=>page.locator(selector).tap();
  const tool=kind=>tap('[data-tool="'+kind+'"]');
  const menu=name=>page.locator('#popup').getByRole('button',{name,exact:true}).tap();
  const close=async ()=>{
    await tap('#close');
    if(await page.locator('#inspector').isVisible()) {
      console.error('Recent input',events.slice(-10),errors);
      console.error('Editor after close',await page.locator('#inspector').innerText());
      throw new Error('Inspector still open');
    }
  };
  await tap('#play');
  await page.waitForTimeout(300);
  await tap('#play');
  assert.notEqual((await saved()).tracks[0].phase,0);
  await tap('#scenes');
  await menu('Empty Track');
  assert.deepEqual((await saved()).items,[]);
  await tool('triangle');
  await page.touchscreen.tap(195,375);
  assert.equal((await saved()).items[0].kind,'triangle');
  await tap('#copy');
  assert.equal((await saved()).items.length,2);
  await tap('#delete');
  assert.equal((await saved()).items.length,1);
  await tap('#undo');
  assert.equal((await saved()).items.length,2);
  await tap('#redo');
  assert.equal((await saved()).items.length,1);

  await tool('light');
  await page.touchscreen.tap(200,655);
  const light=async ()=>(await saved()).items.find(o=>o.kind==='light');
  assert.equal((await light()).mount,1);
  await tap('button[aria-label="Cyan"]');
  assert.equal((await light()).color,'#23eaff');
  await tap('[data-property="power"]');
  assert.notEqual((await light()).power,1);
  await tap('[data-property="spread"]');
  assert.ok((await light()).spread>3);
  await page.locator('.segments').getByText('Free').tap();
  assert.equal((await light()).mount,null);
  await page.locator('.segments').getByText('Track 1').tap();
  assert.equal((await light()).mount,1);
  await close();

  await tool('track');
  await menu('Add track');
  assert.equal((await saved()).tracks.length,2);
  await page.locator('.segments').getByText('Clockwise').tap();
  assert.equal((await saved()).tracks[1].speed,1);
  await close();
  await tool('mirror');
  await page.touchscreen.tap(110,260);
  await close();
  const crystal=await page.locator('[data-tool="crystal"]').boundingBox();
  await drag(cdp,crystal.x+crystal.width/2,crystal.y+24,15,-375);
  assert.equal((await saved()).items.at(-1).kind,'crystal');
  assert.equal((await saved()).items.at(-1).rotation,0);
  await close();
  await tap('#plus');
  assert.equal(await page.locator('#zoom').innerText(),'120%');
  await tap('#zoom');
  await tap('#focus');
  assert.ok(await page.locator('header').isHidden());
  await tap('#focus');
  await page.reload();
  await page.locator('#play svg.play').waitFor();
  assert.equal(await page.locator('#sceneName').innerText(),'Empty Track');
  await tap('#more');
  await menu('Help');
  assert.equal(await page.locator('#objects button').count(),6);
  await tap('#dismiss');
  await tap('#scenes');
  await menu('Spectrum Loop');
  const oldX=(await saved()).items[1].x;
  await drag(cdp,195,375,0,50);
  assert.ok((await saved()).items[1].x<oldX-50);
  await close();
  assert.deepEqual(errors,[]);
  console.log('Touch placement, editing, mount, playback, history, zoom, focus and reload passed.');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try { await run(browser); } finally { await browser.close(); }
})().catch(err=>{ console.error(err); process.exitCode=1; });
