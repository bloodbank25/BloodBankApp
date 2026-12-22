// أدوات: عناصر، عناوين متحركة، كاميرا، تضمين شاشات البرنامج الحقيقية
const $s=document.getElementById('stage'),tl=gsap.timeline({paused:true}),TICK=[];gsap.defaults({overwrite:false});
const onT=f=>TICK.push(f);
const el=(p,cls='',css='',h='')=>{const d=document.createElement('div');d.className=cls;d.style.cssText=css;if(h)d.innerHTML=h;p.appendChild(d);return d};
const svg=(p,w,h,inner,css='')=>{const d=el(p,'abs',css+`;width:${w}px;height:${h}px`);d.innerHTML=`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible;display:block">${inner}</svg>`;return d};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,prog=(t,a,d)=>clamp((t-a)/d);
const hash=i=>{const x=Math.sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
const eo=gsap.parseEase('expo.out'),eio=gsap.parseEase('power3.inOut');
function scene(id,t0,t1,css=''){const d=el($s,'scene',css);d.id=id;onT(t=>{d.style.visibility=t>=t0&&t<t1?'visible':'hidden';d.style.display=t>=t0-.001&&t<t1?'block':'none'});d.style.display='block';return d}
// عنوان تصعد كلماته من خلف قناع
function hl(p,text,css,t0,{stag=.07,dur=.75,out=null,y=115}={}){const d=el(p,'hl',css,text.split(' ').map(w=>`<span class="w"><i>${w}</i></span>`).join('<span class="sp"></span>'));const i=d.querySelectorAll('i');
 tl.fromTo(i,{yPercent:y},{yPercent:0,duration:dur,ease:'expo.out',stagger:stag},t0);
 if(out!=null)tl.to(i,{yPercent:-120,duration:.4,ease:'power3.in',stagger:.03},out);return d}
const inn=(e,t,f={},o={})=>tl.fromTo(e,{autoAlpha:0,...f},{autoAlpha:1,x:0,y:0,scale:1,rotation:0,duration:.6,ease:'expo.out',...o},t);
const out=(e,t,o={})=>tl.to(e,{autoAlpha:0,duration:.35,ease:'power2.in',...o},t);
// كاميرا: نقطة نظر (px,py) + تكبير لوغاريتمي + ميل ثلاثي الأبعاد
function camera(p,{w,h,cx=960,cy=540,init}){const c=el(p,'cam',`width:${w}px;height:${h}px`);const o={px:w/2,py:h/2,ls:0,rx:0,ry:0,rz:0,...init};
 onT(()=>{c.style.transform=`translate(${cx}px,${cy}px) perspective(2600px) rotateX(${o.rx}deg) rotateY(${o.ry}deg) rotateZ(${o.rz}deg) scale(${2**o.ls}) translate(${-o.px}px,${-o.py}px)`});
 return{c,o,to:(t,d,v,ease='power3.inOut')=>tl.to(o,{...v,duration:d,ease},t)}}
const FILES={};const load=async n=>FILES[n]=await(await fetch('assets/cap/'+n+'.html')).text();
let APPCSS='';
function shadow(p,html,extra='',css='',cls='bodyroot'){const d=el(p,'',css);const r=d.attachShadow({mode:'open'});r.innerHTML=`<style>${APPCSS}\n*{animation:none!important;transition:none!important}${extra}</style><div class="${cls}" dir="rtl">${html}</div>`;d.r=r;d.q=s=>r.querySelector(s);d.qa=s=>[...r.querySelectorAll(s)];return d}
const app=(p,n,css='')=>shadow(p,FILES[n],'.shell{width:1360px;height:850px;overflow:hidden}.bodyroot{width:1360px;height:850px;overflow:hidden}input::-webkit-calendar-picker-indicator{opacity:.6}',`width:1360px;height:850px;${css}`);
const SHEET='.bodyroot{background:transparent;width:100%;height:100%}.p-page{padding:34px 34px}.p-page .reg-table td,.p-page .reg-table th{height:27px;font-size:10.5px}';
// موضع عنصر داخل حاوية بلا تحويلات (وقت الإعداد)
const box=(e,ref)=>{const a=e.getBoundingClientRect(),b=ref.getBoundingClientRect();const k=ref.offsetWidth?b.width/ref.offsetWidth:1;return{x:(a.left-b.left)/k,y:(a.top-b.top)/k,w:a.width/k,h:a.height/k,cx:(a.left-b.left+a.width/2)/k,cy:(a.top-b.top+a.height/2)/k}};
const PEN='<svg viewBox="0 0 60 420" width="60" height="420" style="overflow:visible"><path d="M0 0 L9 -34 L-9 -34Z" fill="#c9ced4" transform="translate(0,0)"/><path d="M-9 -34 L9 -34 L13 -70 L-13 -70Z" fill="#11304f"/><rect x="-13" y="-330" width="26" height="262" rx="5" fill="#1d4f86"/><rect x="-13" y="-330" width="8" height="262" fill="#3c74b3"/><rect x="-14" y="-196" width="28" height="9" fill="#d9b25a"/><rect x="-12" y="-352" width="24" height="24" rx="6" fill="#11304f"/><rect x="11" y="-322" width="6" height="92" rx="3" fill="#d9b25a"/></svg>';
