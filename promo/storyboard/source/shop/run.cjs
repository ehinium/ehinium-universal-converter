// Captures the real extension on the sample shop: EXT=<unpacked release> node run.cjs en1|en2|en3|fa  (creates cap/, needed by ../fr/film.cjs)
const {chromium}=require('D:/Projects/ehinium-universal-converter/node_modules/playwright'),http=require('http'),fs=require('fs'),os=require('os'),path=require('path')
const pages=require('./pages.cjs'),ext=path.resolve(process.env.EXT||__dirname+'/../ext'),out=__dirname+'/cap/'
fs.mkdirSync(out,{recursive:true})
const only=process.argv[2]||'en';const port={en1:8131,en2:8132,en3:8133,fa:8134,seq:8135}[only]
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(pages[u]){r.setHeader('content-type','text/html;charset=utf-8');return r.end(pages[u])}const f=path.join(__dirname,path.basename(u));if(fs.existsSync(f)&&/\.(jpg|woff2)$/.test(f))return r.end(fs.readFileSync(f));r.statusCode=404;r.end()}).listen(port,'127.0.0.1')
;(async()=>{
 const prof=fs.mkdtempSync(path.join(os.tmpdir(),'euc-'))
 const c=await chromium.launchPersistentContext(prof,{channel:'chromium',headless:true,deviceScaleFactor:6,viewport:{width:1280,height:720},colorScheme:'light',permissions:['clipboard-read','clipboard-write'],args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--host-resolver-rules=MAP *.example 127.0.0.1',...(only==='fa'?['--lang=fa']:[])]})
 const sw=c.serviceWorkers()[0]||await c.waitForEvent('serviceworker'),id=sw.url().split('/')[2]
 const set=s=>sw.evaluate(async s=>{const k='euc-settings',v=(await chrome.storage.sync.get(k))[k]||{};await chrome.storage.sync.set({[k]:{...v,...s}})},s)
 const W=ms=>new Promise(r=>setTimeout(r,ms));await W(1200)
 const open=async(u,host='objects.example')=>{const p=await c.newPage();await p.goto(`http://${host}:${port}${u}`);await W(1500);console.log(u,await p.$$eval('[data-euc-badge-host]',e=>e.map(x=>x.dataset.eucBadgeValue)));return p}
 const snap=(p,n)=>p.screenshot({path:out+n+'.jpg',type:'jpeg',quality:95})
 const popup=async(url,scheme='light')=>{const p=await c.newPage();await p.setViewportSize({width:360,height:458});await p.emulateMedia({colorScheme:scheme})
  await p.addInitScript(url=>{const q=chrome.tabs.query.bind(chrome.tabs);chrome.tabs.query=async()=>(await q({})).slice(-2,-1).map(t=>({...t,active:true,url}))},url)
  await p.goto(`chrome-extension://${id}/index.html`);await W(900);return p}
 try{
 if(only==='en1'){
  await set({unitSystem:'imperial',targetCurrency:'USD',favoriteCurrencies:['EUR','GBP','JPY'],enabled:false})
  let p=await open('/product');await snap(p,'product-raw');await set({enabled:true});await W(1500);await snap(p,'product-usd')
  let o=await popup('http://objects.example/');await snap(o,'pop-main')
  await o.getByText('United States Dollar').click();await W(400);await snap(o,'pop-list');await o.keyboard.type('eur');await W(400);await snap(o,'pop-search');await o.keyboard.press('Enter');await W(1200);await o.close()
  await snap(p,'product-eur')
  const b=p.locator('[data-euc-badge-host]').first();await b.hover();await W(500);await snap(p,'tooltip');await b.click();await W(150);await snap(p,'copied');await p.mouse.move(5,5);await p.close()
  p=await open('/market');await snap(p,'market-eur');await p.evaluate(()=>{const s=[...document.querySelectorAll('.g p span:last-child')].find(e=>/CHF/.test(e.textContent)),t=[...s.childNodes].find(n=>n.nodeType===3),g=document.createRange();g.selectNodeContents(t);getSelection().removeAllRanges();getSelection().addRange(g)});await snap(p,'select')
  // right-click conversion through the extension's own handler
  await p.bringToFront();await sw.evaluate(async()=>{const[t]=await chrome.tabs.query({active:true,lastFocusedWindow:true});chrome.contextMenus.onClicked.dispatch({menuItemId:'ehinium-convert-selection',selectionText:'CHF 139.00',editable:false,pageUrl:t.url},t)}).catch(e=>console.log('ctx',e.message));await W(900);await snap(p,'toast');await p.close()
  await set({targetCurrency:'USD'});p=await open('/market');await snap(p,'market-usd');await p.close()
  await set({enabled:false});p=await open('/market');await snap(p,'market-raw');await p.close();
  p=await open('/specs');await snap(p,'specs-raw');await set({enabled:true});await W(1200);await snap(p,'specs');await p.close()
 }else if(only==='en2'){let p,o
  await set({unitSystem:'imperial',targetCurrency:'EUR',favoriteCurrencies:['EUR','GBP','JPY']});p=await open('/toronto','toronto.example');await snap(p,'toronto-us')
  o=await popup('http://toronto.example/');await o.getByText('Automatic').click();await W(400);await o.keyboard.type('cad');await W(400);await snap(o,'pop-site-cad');await o.keyboard.press('Enter');await W(900);await snap(o,'pop-site-set');await p.bringToFront();await W(500);await snap(p,'toronto-cad');await o.bringToFront()
  await o.getByRole('switch').first().click();await W(700);await snap(o,'pop-site-off');await p.bringToFront();await W(500);await snap(p,'toronto-off');await o.bringToFront();await o.getByRole('switch').first().click();await W(500)
  const inp=o.getByPlaceholder(/100 EUR/);await inp.fill('75 GBP');await W(1200);await snap(o,'pop-manual');await o.getByRole('button',{name:/copy/i}).first().click().catch(e=>console.log('nocopy'));await W(200);await snap(o,'pop-manual-copied');await o.close();await p.close()
  const s=await c.newPage();await s.setViewportSize({width:1100,height:760});await s.goto(`chrome-extension://${id}/settings.html`);await W(900)
  for(const x of ['general','currencies','units','rules','appearance']){const ok=await s.evaluate(x=>{const e=[...document.querySelectorAll('section[id],[id]')].find(e=>e.id.includes(x)||(x==='rules'&&/website/.test(e.id)));e?.scrollIntoView({block:'start'});scrollBy(0,-90);return e?.id},x);await W(300);console.log(x,ok);await snap(s,'set-'+x)}
  await s.close()
 }else if(only==='en3'){let p,o
  await set({unitSystem:'imperial',targetCurrency:'EUR'})
  for(const [n,v] of [['compact',{badgeStyle:'compact'}],['minimal',{badgeStyle:'minimal'}],['short',{badgeStyle:'default',numberFormat:'short',targetCurrency:'JPY'}],['whole',{numberFormat:'whole',targetCurrency:'USD'}]]){await set(v);p=await open('/product');await snap(p,'product-'+n);await p.close()}
  await set({numberFormat:'exact',targetCurrency:'EUR'});p=await open('/dark');await snap(p,'dark');o=await popup('http://objects.example/','dark');await snap(o,'pop-dark');await o.close();await p.close()
 }else if(only==='seq'){let p,o,T=async(o,k,n)=>{for(let i=0;i<k.length;i++){await o.keyboard.type(k[i]);await W(260);await snap(o,n+(i+1))}}
  await set({unitSystem:'imperial',targetCurrency:'USD',favoriteCurrencies:['EUR','GBP','JPY']});p=await open('/product');
  o=await popup('http://objects.example/');await snap(o,'q-main');await o.getByText('United States Dollar').click();await W(400);await snap(o,'q-list');await T(o,'eur','q-eur');await o.close();await p.close()
  await set({targetCurrency:'EUR'});p=await open('/toronto','toronto.example');o=await popup('http://toronto.example/');await snap(o,'t-main');await o.getByRole('switch').first().click();await W(500);await snap(o,'t-off');await o.getByRole('switch').first().click();await W(500)
  await o.getByText('Automatic').click();await W(400);await snap(o,'t-list');await T(o,'cad','t-cad');await o.keyboard.press('Enter');await W(700);await o.mouse.click(5,440);await W(300);await snap(o,'t-set')
  const inp=o.getByPlaceholder(/100 EUR/);await inp.click();await W(200);await snap(o,'v-0');await T(o,'75 GBP','v-');await W(900);await snap(o,'v-6');await o.getByRole('button',{name:/copy/i}).first().click();await W(200);await snap(o,'v-copied');await o.close();await p.close()
  const s=await c.newPage();await s.setViewportSize({width:1100,height:760});await s.goto(`chrome-extension://${id}/settings.html`);await W(900)
  const go=id=>s.evaluate(id=>{document.getElementById(id).scrollIntoView({block:'start'});scrollBy(0,-90)},id),seg=async(t,n,f)=>{await s.getByText(t,{exact:true}).nth(n).click();await W(450);await snap(s,f)}
  await go('currencies');await W(300);await snap(s,'f-exact');await seg('Rounded',0,'f-rounded');await seg('Short',0,'f-short');await seg('Exact',0,'f-exact')
  await go('general');await W(300);await snap(s,'c-both');await s.locator('#general').getByText('Currencies',{exact:true}).click();await W(400);await snap(s,'c-cur');await s.locator('#general').getByText('Units',{exact:true}).click();await W(400);await snap(s,'c-unit');await s.locator('#general').getByText('Both',{exact:true}).click();await W(400);await snap(s,'c-both')
  await go('website-rules');const ta=s.locator('#website-rules textarea');await ta.nth(0).fill('news.example\nbank.example');await ta.nth(1).fill('objects.example\ntoronto.example');await s.mouse.click(5,400);await W(500);await snap(s,'r-rules');await s.close()
 }else{
  await set({unitSystem:'metric',targetCurrency:'IRT'});let p=await open('/fa');await W(2500);await snap(p,'fa');let o=await popup('http://objects.example/');await snap(o,'pop-fa');await o.close()
 }}finally{await c.close();srv.close();fs.rmSync(prof,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exit(1)})
