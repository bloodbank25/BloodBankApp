// node render.js stills 1 2 3 | sheet a b n | video [fps]
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path'),{spawn,execSync}=require('child_process');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml'};
const srv=http.createServer((q,r)=>{const f=path.join(__dirname,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(__dirname)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
const open=async(b,port,dsf=1)=>{const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:dsf});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()=='error'&&console.log('C',m.text()));await p.goto(`http://127.0.0.1:${port}/index.html`);await p.waitForFunction('window.READY',null,{timeout:60000});return p};
srv.listen(0,'127.0.0.1',async()=>{const port=srv.address().port,[mode,...a]=process.argv.slice(2);const b=await chromium.launch();fs.mkdirSync('out',{recursive:true});
 if(mode=='stills'||mode=='sheet'){const p=await open(b,port);let ts=a.map(Number);if(mode=='sheet'){const[x,y,n]=ts;ts=[...Array(n)].map((_,i)=>x+(y-x)*i/(n-1))}fs.rmSync('out/st',{recursive:true,force:true});fs.mkdirSync('out/st');
  for(const[i,t]of ts.entries()){await p.evaluate(t=>renderAt(t),t);await p.screenshot({path:`out/st/${String(i).padStart(3,'0')}_${t.toFixed(2)}.png`})}
  execSync(`montage out/st/*.png -resize 960x -tile ${ts.length>12?4:3}x -geometry +6+6 -background '#222' -fill white -label '%t' out/sheet.jpg`);}
 else{const fps=+(a[0]||30),D=123.6,N=Math.round(D*fps),W=+(a[1]||4),per=Math.ceil(N/W);const t0=Date.now();let done=0;
  await Promise.all([...Array(W)].map(async(_,w)=>{const bb=w?await chromium.launch():b;const p=await open(bb,port);const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',fps,'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-vf','scale=out_color_matrix=bt709:out_range=tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`out/p${w}.mp4`],{stdio:['pipe','inherit','inherit']});
   for(let f=w*per;f<Math.min(N,(w+1)*per);f++){await p.evaluate(t=>renderAt(t),f/fps);const j=await p.screenshot({type:'jpeg',quality:96});if(!ff.stdin.write(j))await new Promise(r=>ff.stdin.once('drain',r));if(++done%300==0)console.log(done,'/',N,((Date.now()-t0)/1000|0)+'s')}
   ff.stdin.end();await new Promise(r=>ff.on('close',r));if(w)await bb.close()}));
  fs.writeFileSync('out/list.txt',[...Array(W)].map((_,w)=>`file p${w}.mp4`).join('\n'));execSync('ffmpeg -y -v error -f concat -i out/list.txt -c copy out/video.mp4');console.log('VIDEO DONE',((Date.now()-t0)/1000|0)+'s')}
 await b.close();srv.close();process.exit(0)});
