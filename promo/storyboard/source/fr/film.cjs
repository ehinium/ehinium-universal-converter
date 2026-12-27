// SCALE=2 renders 3840x2160 into film4k/
// node film.cjs still 0.3 1.2 ...   |   node film.cjs clip <from> <to> [workers]   -> 60 fps frames
const {chromium}=require('D:/Projects/ehinium-universal-converter/node_modules/playwright'),fs=require('fs'),http=require('http'),path=require('path')
const root=__dirname,shop=path.resolve(process.env.SHOP||root+'/../shop'),mt={'.html':'text/html;charset=utf-8','.js':'text/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'}
const srv=http.createServer((q,r)=>{let u=decodeURI(q.url.split('?')[0]),f=u.startsWith('/shop/')?path.join(shop,u.slice(5)):path.join(root,u);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',mt[path.extname(f)]||'application/octet-stream');r.setHeader('cache-control','max-age=999');r.end(fs.readFileSync(f))}).listen(20000+process.pid%20000,'127.0.0.1')
const [mode,...a]=process.argv.slice(2),FPS=60,SCALE=+process.env.SCALE||1,DIR=SCALE>1?'/film4k':'/film'
let list=mode==='still'?a.map(t=>[+t,`${root}/st/${(+t).toFixed(2).padStart(5,'0')}.jpg`]):Array.from({length:Math.round((a[1]-a[0])*FPS)},(_,i)=>{const n=Math.round(a[0]*FPS)+i;return[n/FPS,`${root}${DIR}/${String(n).padStart(5,'0')}.jpg`]})
fs.mkdirSync(root+(mode==='still'?'/st':DIR),{recursive:true});if(mode==='still')for(const f of fs.readdirSync(root+'/st'))fs.unlinkSync(root+'/st/'+f)
const N=Math.min(list.length,+(mode==='still'?3:a[2]||4)),t0=Date.now(),P=()=>srv.address().port
;(async()=>{const b=await chromium.launch({args:['--use-angle=d3d11','--disable-checker-imaging','--force-color-profile=srgb']}),v='window.codes='+fs.readFileSync(root+'/codes.json','utf8')+';window.boxes='+fs.readFileSync(root+'/boxes.json','utf8')
const size=Math.ceil(list.length/N);await Promise.all(Array.from({length:N},async(_,w)=>{const p=await b.newPage({deviceScaleFactor:SCALE,viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>/missing/.test(m.text())&&console.log(m.text()));p.on('response',r=>r.status()>=400&&!/favicon/.test(r.url())&&console.log(r.status(),r.url()))
await p.addInitScript(v);await p.goto(`http://127.0.0.1:${P()}/film.html`);await p.waitForFunction('window.ok',null,{timeout:90000});for(const[t,f]of list.slice(w*size,(w+1)*size)){await p.evaluate(t=>draw(t),t);await p.screenshot({path:f,type:'jpeg',quality:+process.env.Q||96})}await p.close()}))
console.log(list.length,'frames',((Date.now()-t0)/1000).toFixed(1)+'s');await b.close();srv.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)})
