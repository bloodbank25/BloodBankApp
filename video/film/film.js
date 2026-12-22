const {S,ev,v}=SC;
const HANDCSS='.p-head,.p-foot,.p-signs{visibility:hidden}.p-title{font-family:"IBM Plex Sans Arabic";font-size:21px;color:#26231d}.p-sub{color:#23408f;font:400 20px Ruqaa}.reg-table th{background:none!important;color:#26231d!important;border-color:#6b6557!important;font-weight:600}.reg-table td{border-color:#8a8476!important;font-family:Ruqaa!important;color:#23408f!important;font-weight:400!important;text-decoration:none!important;font-size:16px!important;padding:0 2px!important;overflow:visible}.reg-table td:first-child{font-family:"IBM Plex Sans Arabic"!important;color:#26231d!important;font-size:10px!important}.reg-table td.name{font-size:18px!important}.reg-table td span{display:inline-block}';
let WID=null;
function register(p,hand,css=''){
 const d=shadow(p,FILES['print-blood'],SHEET+(hand?HANDCSS:'.p-page .reg-table td{font-size:11.5px}.p-page .reg-table td.abn{color:#b42c2c;text-decoration:none}'),`position:absolute;left:0;top:0;width:1123px;height:794px;background:${hand?'var(--paper)':'#fff'};${css}`);
 const tb=d.q('table');
 if(!WID){WID=[...d.qa('tbody tr')[0].children].map(c=>c.getBoundingClientRect().width/ (d.getBoundingClientRect().width/1123));WID[1]=Math.max(WID[1],112)}
 tb.style.tableLayout='fixed';tb.insertAdjacentHTML('afterbegin','<colgroup>'+WID.map(w=>`<col style="width:${w}px">`).join('')+'</colgroup>');
 d.rows=d.qa('tbody tr');
 d.rows.forEach((r,i)=>[...r.children].forEach((c,j)=>{let x=c.textContent.trim();if(x=='…')x=j==13?'12.6':j==16?'A':j==17?'Positive':'';
  if(hand){x=x.replace('Positive','\u200e+ve').replace('Negative','\u200e-ve').replace('Non-reactive','N.R').replace(' سنة','');const h=hash(i*31+j);c.innerHTML=x?`<span style="transform:translate(${(h-.5)*4}px,${(hash(i*7+j*3)-.5)*4}px) rotate(${(h-.5)*(j?7:0)}deg)">${x}</span>`:''}
  else c.innerHTML=x?`<span>${x}</span>`:''}));
 d.hero=d.rows.find(r=>r.textContent.includes('مريم'));
 if(hand)d.q('.p-sub').textContent='الثلاثاء 22 / 12 / 2026';
 return d}
const HERO=[['مريم سعد ياسين',430],['34 سنة',170],['أنثى',140],['2147',170],['Hb 9.8',220],['ESR 22',190],['د. رنا يحيى',240]];
function strip(p,kind,css){return el(p,'strip '+kind,css,HERO.map(([x,w],i)=>`<div style="flex:0 0 ${w}px" class="${i==4?'lo':''}"><span${/[A-Z]/.test(x)?' dir="ltr"':''}>${x}</span></div>`).join(''))}
const ICON={off:'<path d="M12 60a70 70 0 0 1 24-15M108 60a70 70 0 0 0-46-19M30 78a44 44 0 0 1 20-11M90 78a44 44 0 0 0-18-10M60 98h.1M14 14l92 92" />'};

function s1(){const s=scene('s1',0,S.s2,'background:#2b211a');
 el(s,'abs','inset:0;background:radial-gradient(1200px 800px at 60% 35%,#6d5138,#2b211a 75%)');
 // أكوام الدفاتر
 const cols=['#23463d','#5a2430','#26365c','#6b4a22','#3b3b40'],lab=['سجل نماذج الدم','سجل الإدرار','سجل الملاريا','فيروسات الحوامل','السجل اليومي','سجل الغربلة'];
 const back=el(s,'abs','inset:0');
 ev.books.forEach((t,i)=>{const side=i%2,n=i>>1,x=(side?90:1290)+(hash(i)-.5)*46,y=1000-n*95;const b=el(back,'abs',`left:${x}px;top:${y-84}px;width:540px;height:98px;border-radius:8px 3px 3px 8px;background:linear-gradient(180deg,${cols[i%5]},${cols[i%5]} 78%,#e9dfc8 79%,#cfc3a6);box-shadow:0 14px 26px rgba(0,0,0,.45);color:#f0e3c0;font:600 32px/74px 'IBM Plex Sans Arabic';text-align:center`,lab[i%6]);
  tl.fromTo(b,{y:-1100,rotation:(hash(i+9)-.5)*24,autoAlpha:0},{y:0,rotation:(hash(i+3)-.5)*2.4,autoAlpha:1,duration:.42,ease:'power3.in'},t-.42)});
 const cam=camera(s,{w:1123,h:794,init:{ls:2.7,rz:-2}});
 const wrap=el(cam.c,'sheetshadow','position:absolute;width:1123px;height:794px');
 const reg=register(wrap,true);const cells=[...reg.hero.children];
 el(wrap,'grain');
 const pos=i=>box(cells[i],wrap);const B=[1,13].map(pos);
 // إخفاء بقية الخلايا حتى وقتها
 reg.rows.forEach((r,i)=>[...r.children].forEach((c,j)=>{const sp=c.firstChild;if(!sp||j==0)return;
  if(r===reg.hero&&(j==1||j==13)){const [t,d]=ev.ink[j==1?0:1];tl.fromTo(sp,{clipPath:j==1?'inset(-30% 0% -30% 100%)':'inset(-30% 100% -30% 0%)'},{clipPath:'inset(-30% -5% -30% -5%)',duration:d,ease:'none'},t)}
  else tl.fromTo(sp,{opacity:0},{opacity:1,duration:.01},ev.rows+i*.09+(j/22)*.35)}));
 const pen=el(wrap,'abs','left:0;top:0;width:0;height:0',PEN);const ps=pen.firstChild;ps.style.cssText='position:absolute;left:-30px;top:-420px;overflow:visible';ps.setAttribute('viewBox','-30 -420 60 420');
 onT(t=>{if(t>S.s2)return;let x,y,a=1;const [n,h]=B;const w=(b,dir,p)=>[b.cx+dir*(b.w*.42)*(1-2*p),b.cy+3+Math.sin(p*46)*2.6];
  if(t<2.25){const p=prog(t,.35,1.9);[x,y]=w(n,1,p);if(t<.35){y-=(.35-t)*60}}
  else if(t<3.1){const p=eio(prog(t,2.25,.85));const a0=w(n,1,1),a1=w(h,-1,0);x=lerp(a0[0],a1[0],p);y=lerp(a0[1],a1[1],p)-Math.sin(p*Math.PI)*16}
  else{const p=prog(t,3.1,1);[x,y]=w(h,-1,p);x+=0;if(t>4.15){const q=eio(prog(t,4.15,.7));x+=q*90;y-=q*160;a=1-q}}
  pen.style.transform=`translate(${x}px,${y}px) rotate(28deg) scale(.3)`;pen.style.opacity=a});
 Object.assign(cam.o,{px:B[0].cx-20,py:B[0].cy-8});
 cam.to(2.2,1.0,{px:B[1].cx,py:B[1].cy-6,ls:3.4,rz:1.2});cam.to(3.3,2.4,{ls:3.55},'none');
 cam.to(ev.rows-.15,1.3,{px:561,py:400,ls:.62,rz:0});cam.to(7.0,1.5,{ls:-.12,py:300,rx:26});
 // دائرة حول الرقم
 const c=box(cells[13],wrap);const ring=svg(wrap,60,40,'<path d="M8 22C6 8 26 3 40 7c16 4 16 22 2 27-14 5-32 2-35-10" fill="none" stroke="#c8372d" stroke-width="1.5" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/>',`left:${c.cx-30}px;top:${c.cy-20}px`);
 tl.fromTo(ring.querySelector('path'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.6,ease:'power2.inOut'},4.5);onT(t=>ring.style.opacity=t>4.5?1:0);
 // السطر المختار
 const hb=box(reg.hero,wrap);const dim=el(wrap,'abs',`inset:0;background:rgba(24,17,12,.72);clip-path:polygon(0 0,100% 0,100% ${hb.y}px,0 ${hb.y}px,0 ${hb.y+hb.h}px,100% ${hb.y+hb.h}px,100% 100%,0 100%)`);inn(dim,ev.row,{},{duration:.4});
 const dark=el(back,'abs','inset:0;background:#1a130e');tl.fromTo(dark,{opacity:0},{opacity:.75,duration:.5},ev.row);
 cam.to(ev.row,2.3,{px:561,py:hb.cy,ls:.74,rx:0},'power4.inOut');
 hl(s,'كل سطر مسؤولية','left:0;right:0;text-align:center;top:70px;font-size:104px;color:#f6ecd6',7.7,{out:9.4});
}

function s2(){const s=scene('s2',S.s2,S.s3,'background:var(--paper)');el(s,'grain');
 const lines=el(s,'abs','inset:0;background:repeating-linear-gradient(180deg,transparent 0 106px,#b9ae97 106px 108px)');
 // أ: الرقم الملتبس
 const a=el(s,'abs','inset:0');const num=el(a,'abs',"left:120px;top:190px;width:900px;height:640px;font:700 560px/640px Ruqaa;color:var(--ink);text-align:center;direction:ltr",'9.8');
 const al=el(a,'abs',"left:120px;top:190px;width:900px;height:640px;font:700 560px/640px Ruqaa;color:var(--ink);text-align:center;direction:ltr;filter:blur(8px)",'4.8');
 onT(t=>{const d=t-ev.q1,on=Math.max(0,Math.min(1,Math.min((d-.35)/.08,(.85-d)/.08)),Math.min(1,Math.min((d-1.2)/.08,(1.65-d)/.08)));al.style.opacity=on;num.style.opacity=1-on});
 tl.fromTo(num,{filter:'blur(0px)',scale:1.25},{filter:'blur(9px)',scale:1,duration:2,ease:'power2.out'},S.s2);
 hl(a,'9.8 أم 4.8؟','right:120px;top:330px;font-size:150px;color:var(--txt)',ev.q1);hl(a,'خط يحتمل أكثر من قراءة','right:126px;top:590px;font-size:50px;font-weight:600;color:#6d6048',ev.q1+.3);
 tl.to(a,{x:1920,duration:.5,ease:'power4.in'},ev.q2-.5);
 // ب: تقليب الصفحات
 const b=el(s,'abs','inset:0');inn(b,ev.q2-.1,{x:-1500},{duration:.55});
 const bk=el(b,'abs','left:150px;top:170px;width:860px;height:740px;perspective:2600px');
 el(bk,'abs','inset:-14px;background:#5a2430;border-radius:10px;box-shadow:0 40px 80px rgba(40,25,10,.4)');
 const pg=i=>`<div style="position:absolute;inset:0;background:${i%2?'#efe6d2':'#f6efdf'} repeating-linear-gradient(180deg,transparent 0 45px,#a79c84 45px 47px);border:1px solid #cdbf9f"></div>`+[...Array(14)].map((_,k)=>`<div style="position:absolute;right:${30+hash(i+k)*12}px;top:${8+k*47}px;font:400 32px/40px Ruqaa;color:#23408f;white-space:nowrap">${['نور سعد','ياسر نبيل','رغد خالد','كرم فارس','هبة ماهر','سيف غانم'][Math.floor(hash(i*5+k)*6)]}<span style="margin-right:${70+hash(k)*30}px">${20+Math.floor(hash(i+k*3)*50)}</span><span style="margin-right:120px;direction:ltr;unicode-bidi:isolate">${(9+hash(i*3+k)*7).toFixed(1)}</span></div>`).join('');
 el(bk,'abs','inset:0',pg(40));
 for(let i=11;i>=0;i--){const q=el(bk,'abs','inset:0;transform-origin:100% 50%;backface-visibility:hidden',pg(i));tl.fromTo(q,{rotationY:0},{rotationY:-178,duration:.62,ease:'power2.inOut'},ev.q2+.15+i*.2)}
 const mg=svg(b,260,340,'<circle cx="120" cy="120" r="104" fill="rgba(127,224,201,.18)" stroke="#0a2f3c" stroke-width="18"/><path d="M194 196l62 82" stroke="#0a2f3c" stroke-width="34" stroke-linecap="round"/>','left:300px;top:240px');
 onT(t=>{const p=t-ev.q2;mg.style.transform=`translate(${Math.sin(p*2.1)*230+130}px,${Math.sin(p*3.3)*190+110}px)`});
 hl(b,'أين النتيجة؟','right:120px;top:400px;font-size:112px;color:var(--txt)',ev.q2+.1);hl(b,'صفحة بعد صفحة','right:126px;top:600px;font-size:50px;font-weight:600;color:#6d6048',ev.q2+.5);
 tl.to(b,{y:-1080,duration:.45,ease:'power4.in'},ev.q3-.42);
 // ج: العد باليد
 const c=el(s,'abs','inset:0');inn(c,ev.q3-.05,{y:900},{duration:.5});let p='';const T=[];for(let r=0;r<6;r++)for(let g=0;g<6;g++){const x=70+g*150,y=60+r*140;for(let k=0;k<5;k++)p+=k<4?`<path d="M${x+k*26+hash(r*9+g+k)*6} ${y} l${(hash(g*3+k+r)-.5)*8} 92" pathLength="1"/>`:`<path d="M${x-16} ${y+78} L${x+100} ${y+14}" pathLength="1"/>`}
 const tv=svg(c,1000,900,`<g fill="none" stroke="#23408f" stroke-width="8" stroke-linecap="round" stroke-dasharray="1">${p}</g>`,'left:70px;top:110px');tl.fromTo(tv.querySelectorAll('path'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.12,ease:'none',stagger:.0098},ev.q3+.1);
 hl(c,'1، 2، 3 ...','right:120px;top:350px;font-size:150px;color:var(--txt)',ev.q3+.05);hl(c,'إحصاء الشهر يعد باليد','right:126px;top:590px;font-size:50px;font-weight:600;color:#6d6048',ev.q3+.4);
 tl.to(c,{autoAlpha:0,scale:.92,duration:.3},ev.q4-.3);
 // د: نسخة واحدة تتلف
 const d=el(s,'abs','inset:0;background:#241a13');inn(d,ev.q4-.15,{},{duration:.3});
 const cam=camera(d,{w:1123,h:794,cx:520,init:{ls:-.34,rz:-4,py:400}});const w=el(cam.c,'sheetshadow','position:absolute;width:1123px;height:794px');const reg=register(w,true);el(w,'grain');
 const sp=(cx,cy,r,k)=>{let d='';for(let i=0;i<=40;i++){const g=i/40*Math.PI*2,q=r*(1+.07*Math.sin(g*3+k)+.05*Math.sin(g*7+k*2)+.025*Math.sin(g*13));d+=(i?'L':'M')+(cx+q*Math.cos(g)).toFixed(1)+' '+(cy+q*Math.sin(g)).toFixed(1)}return `<path d="${d}Z" fill="#8a5a24" fill-opacity=".5" stroke="#4e2c0c" stroke-opacity=".75" stroke-width="7" stroke-linejoin="round"/>`};
 const st=svg(w,700,620,sp(330,310,250,1)+sp(330,310,212,2.2)+sp(610,130,38,3)+sp(655,215,17,1)+sp(90,560,30,2)+sp(36,500,12,4),'left:230px;top:90px;transform-origin:330px 310px;mix-blend-mode:multiply');
 tl.fromTo(st,{scale:0},{scale:1.08,duration:1.9,ease:'power2.out'},ev.fall-1.1);
 tl.fromTo(reg.q('tbody'),{filter:'blur(0px)',opacity:1},{filter:'blur(5px)',opacity:.35,duration:1.2},ev.fall-.7);
 cam.to(ev.q4,2.4,{rz:-1,ls:-.27},'none');cam.to(ev.gone-.15,1.3,{py:-900,rz:26,ls:-.4},'power2.in');
 hl(d,'نسخة واحدة','right:100px;top:380px;font-size:118px;color:#f6ecd6',ev.q4,{out:ev.gone+.25});hl(d,'لا بديل عنها إن تلفت','right:116px;top:600px;font-size:50px;font-weight:600;color:#c9b48d',ev.fall-.1,{out:ev.gone+.25});
}

function s3(){const s=scene('s3',S.s3,S.s4+.4,'z-index:6;background:#06222c');
 el(s,'abs','inset:0;background:radial-gradient(1100px 620px at 50% 50%,#12465a,#06222c 80%)');
 const grid=svg(s,1920,1080,[...Array(17)].map((_,i)=>`<path d="M1920 ${i*68}H0" pathLength="1"/>`).join('')+[...Array(13)].map((_,i)=>`<path d="M${i*160} 0V1080" pathLength="1"/>`).join(''),'left:0;top:0');grid.querySelectorAll('path').forEach((p,i)=>{p.setAttribute('stroke','#2f7f92');p.setAttribute('stroke-width','2');p.setAttribute('stroke-dasharray','1');tl.fromTo(p,{strokeDashoffset:1,opacity:.55},{strokeDashoffset:0,duration:.9,ease:'expo.out'},ev.morph+Math.abs((i%17)-8)*.03)});
 const h=el(s,'abs','left:180px;top:480px;width:1560px;height:120px');
 const dg=strip(h,'dig','left:0;top:0'),ik=strip(h,'ink','left:0;top:0');
 tl.fromTo(h,{y:-120,scale:.72,rotation:3},{y:0,scale:1,rotation:0,duration:3.4,ease:'power3.out'},S.s3);
 const bar=el(h,'abs','top:-60px;width:10px;height:240px;background:var(--mint);box-shadow:0 0 60px 16px rgba(127,224,201,.6)');
 onT(t=>{const p=eio(prog(t,ev.morph,.9));ik.style.clipPath=`inset(0 ${p*100}% 0 0)`;bar.style.left=(1560*(1-p)-5)+'px';bar.style.opacity=t>ev.morph&&p<1?1:0});
 hl(s,'السجل ذاته','left:0;right:0;text-align:center;top:200px;font-size:140px;color:#f3ecdc',v(3,1.34),{out:ev.open-.1});
 hl(s,'بأداة أحدث','left:0;right:0;text-align:center;top:690px;font-size:140px;color:var(--mint)',ev.morph+.1,{out:ev.open-.1});
 const fl=el(s,'abs','left:180px;top:480px;width:1560px;height:120px;background:#dfe9ec;border-radius:14px');tl.fromTo(fl,{opacity:0},{opacity:1,duration:.12},ev.open).to(fl,{left:0,top:0,width:1920,height:1080,borderRadius:0,duration:.5,ease:'expo.inOut'},ev.open+.02);tl.to(s,{opacity:0,duration:.35,ease:'power1.in'},ev.open+.45);
}

// لوح العناوين الثابت لمشاهد البرنامج (4 إلى 7)
function slab(){const s=scene('slab',S.s4-.2,S.s8,'z-index:5');const b=el(s,'slab');tl.fromTo(b,{x:560},{x:0,duration:.8,ease:'expo.out'},S.s4-.1);
 const D=[[S.s4,S.s5,'التسجيل',['بداية','مكتملة','البيانات'],[['بيانات المراجع',ev.type[0]],['الفحوص المطلوبة',ev.tests],['اسم الطبيب إلزامي',ev.doc]]],
 [S.s5,S.s6,'النتيجة',['تنبيه','ومسؤولية','موثقة'],[['القيم خارج الحد الطبيعي',ev.abn],['اسم الفاحص لكل فحص',ev.exam],['اسم من صادق عليها',ev.stamp]]],
 [S.s6,S.s7,'البحث',['الإجابة','في','لحظتها'],[['بالاسم أو رقم الأسرة',ev.qtype[0]+.4],['النتيجة أمامك فورا',ev.found]]],
 [S.s7,S.s8,'الإحصاء',['استمارة','الشهر','جاهزة'],[['تحتسب من السجلات نفسها',ev.plus],['بالرموز الرسمية',ev.codes],['دون جمع يدوي',ev.total]]]];
 D.forEach(([a,z,k,h,pts],i)=>{const o=z-.35;const last=i==3;
  const tag=el(b,'abs',"right:60px;top:120px;font:600 34px 'IBM Plex Sans Arabic';color:var(--mint)",k);inn(tag,a+.3,{x:40});if(!last)out(tag,o);
  h.forEach((w,j)=>hl(b,w,`right:58px;top:${172+j*104}px;font-size:80px;color:#fff`,a+.35+j*.1,{out:last?null:o}));
  pts.forEach(([x,t],j)=>{const p=el(b,'pt',`top:${560+j*76}px`,x);inn(p,t,{x:50},{duration:.5});if(!last)out(p,o)})});
 const rail=el(b,'rail');const N=5;for(let i=0;i<N;i++){el(rail,'abs',`right:${i*25}%;top:-8px;width:20px;height:20px;margin-right:-10px;border-radius:5px;background:#2a5563`);const on=el(rail,'abs',`right:${i*25}%;top:-8px;width:20px;height:20px;margin-right:-10px;border-radius:5px;background:var(--mint)`);tl.fromTo(on,{scale:0},{scale:1,duration:.4,ease:'back.out(3)'},[S.s4+.6,S.s5+.2,S.s6+.2,S.s7+.2,S.s8-.5][i])}
 const fill=el(rail,'abs','right:0;top:0;height:4px;width:0;background:var(--mint)');[S.s5,S.s6,S.s7,S.s8-.7].forEach((t,i)=>tl.to(fill,{width:(i+1)*25+'%',duration:.6,ease:'power3.inOut'},t-.1));
}
const cursor=p=>{const c=svg(p,40,52,'<path d="M4 2l30 27-13 1 8 17-7 3-8-17-10 9z" fill="#0d2a34" stroke="#fff" stroke-width="2.5"/>','left:0;top:0;z-index:9');return c};

function s4(){const s=scene('s4',S.s4-.2,S.s5);const w=el(s,'view');
 const cam=camera(w,{w:1360,h:850,cx:690,init:{ls:-.6,px:680,py:425,rx:34,rz:-6}});
 const f=el(cam.c,'sheetshadow','position:absolute;width:1360px;height:850px;border-radius:16px;overflow:hidden');
 const A=app(f,'visit-new','position:absolute;left:0;top:0');
 const g=n=>A.q(`input[name=${n}]`);const nm=g('patientName'),ag=g('age'),fn=g('familyNo'),dc=g('doctor');
 const pos=e=>box(e,f);const pn=pos(nm),pd=pos(dc),pa=pos(ag);
 const cbc=A.qa('button,label').filter(e=>/^CBC/.test(e.textContent.trim()));const tile=cbc[cbc.length-1],pt=pos(tile);
 const seg=A.qa('.seg label').find(e=>e.textContent.includes('أنثى'));
 const typ=(e,x,t,d)=>onT(q=>{const n=Math.round(prog(q,t,d)*x.length);e.value=x.slice(0,n);const on=q>t-.25&&q<t+d+.15;e.style.boxShadow=on?'0 0 0 3px #7fe0c9':'';e.style.borderColor=on?'#0b6e8a':''});
 typ(nm,'مريم سعد ياسين',...ev.type);typ(ag,'34',33.55,.25);typ(fn,'2147',34.0,.4);typ(dc,'د. رنا يحيى',ev.doc+.2,.5);
 A.qa('.hint,.prev-hint').forEach(e=>e.style.display='none');[...A.qa('a,button')].filter(e=>/تعبئة بياناته/.test(e.textContent)).forEach(e=>{(e.closest('div')||e).style.visibility='hidden'});
 const T5=['b.sugar','cbc','hb','esr','blood group'];const five=A.qa('label.chip').filter(e=>{const n=e.querySelector('.chip-name');return n&&T5.includes(n.textContent.trim().toLowerCase())});const cnt=A.qa('span').find(e=>/^1 فحص$/.test(e.textContent.trim()));
 five.forEach((b,i)=>onT(q=>{const on=q>=ev.tests+i*.12;b.classList.toggle('on',on);b.style.transform=on&&q<ev.tests+i*.12+.2?'scale(.94)':''}));if(cnt)onT(q=>cnt.textContent=five.filter((_,i)=>q>=ev.tests+i*.12).length+' فحص');
 cbc.filter(b=>b!==tile).forEach(b=>{const sel=[...b.classList].filter(c=>/sel|active|on/.test(c));b._bg=getComputedStyle(b).backgroundColor;onT(q=>{const on=q>=ev.tests;b.style.background=on?'':'#fff';b.style.color=on?'':'#11252e';b.style.transform=q>=ev.tests&&q<ev.tests+.25?'scale(.94)':'';if(b===tile)b.style.boxShadow=on?'0 0 0 4px rgba(127,224,201,.9)':''})});
 const cu=cursor(f);tl.set(cu,{x:300,y:760},0);tl.to(cu,{x:pn.cx-40,y:pn.cy+4,duration:.9,ease:'power3.inOut'},30.95).to(cu,{x:pt.cx,y:pt.cy+6,duration:.8,ease:'power3.inOut'},34.4).to(cu,{x:pd.cx-20,y:pd.cy+6,duration:.8,ease:'power3.inOut'},36.7).to(cu,{x:pd.cx-190,y:pd.cy+130,duration:.5,ease:'power2.inOut'},ev.doc-.2);
 cam.to(S.s4-.15,1.5,{ls:.0,rx:0,rz:0,px:700,py:425},'expo.out');cam.to(31.5,.9,{ls:.8,px:pn.cx-40,py:pn.cy+60});cam.to(32.6,1.7,{px:pn.cx-130},'none');
 cam.to(34.35,.9,{ls:.7,px:pt.cx-250,py:pt.cy-150});cam.to(36.6,.95,{ls:1.12,px:pd.cx-20,py:pd.cy+20});cam.to(37.7,1.7,{ls:1.2},'none');
 const must=el(f,'key',`left:${pd.x-6}px;top:${pd.y+pd.h+12}px;background:#c8372d;color:#fff;font-size:16px;padding:5px 14px;border-radius:8px`,'حقل إلزامي');inn(must,ev.doc-.15,{y:-12,scale:.7},{ease:'back.out(2.4)',duration:.4});tl.to(must,{backgroundColor:'#17784f',duration:.15},ev.doc+.75);onT(q=>must.textContent=q>ev.doc+.75?'اكتمل التسجيل ✓':'حقل إلزامي');
}

function s5(){const s=scene('s5',S.s5,S.s6);const w=el(s,'view');
 const m=FILES.results,i=m.indexOf('<div class="res-multi abn" data-test="cbc"');const tmp=document.createElement('div');tmp.innerHTML=m;const card=tmp.querySelector('[data-test=cbc]').outerHTML;
 const cd=el(w,'abs sheetshadow','left:60px;top:56px;width:1260px;height:570px;border-radius:26px;background:#fdf6f5;overflow:hidden');
 const C=shadow(cd,card,'.bodyroot{background:none}.res-multi{background:none!important;border:0;padding:14px 18px!important}.res-exam{display:none}.res-fields{grid-template-columns:repeat(5,1fr)!important;gap:8px 12px!important}',`position:absolute;left:0;top:0;width:720px;transform:scale(1.75);transform-origin:0 0`);
 tl.fromTo(cd,{x:-1300,y:200,rotation:-5},{x:0,y:200,rotation:0,duration:.8,ease:'expo.out'},S.s5+.05).to(cd,{y:0,duration:.7,ease:'expo.inOut'},ev.gauge-.6);
 const F=C.qa('.res-fields .field');F.forEach((f,k)=>{const inp=f.querySelector('input'),val=inp.getAttribute('value')||'',cls=[...f.classList].find(c=>/^fld-[hl]$/.test(c));if(cls)f.classList.remove(cls);const t=ev.cbc[Math.min(k,ev.cbc.length-1)];
  onT(q=>{inp.value=q>=t?val:'';if(cls)f.classList.toggle(cls,q>=ev.abn);f.style.transform=q>=t&&q<t+.14?'translateY(-4px)':cls&&q>=ev.abn?`scale(${1+.09*Math.max(0,1-(q-ev.abn)/.45)})`:'';if(cls)inp.style.background=q>=ev.abn?(cls=='fld-l'?'#e7f3fb':'#fdeaea'):''})});
 C.qa('.flag-slot').forEach(e=>onT(q=>e.style.visibility=q>=ev.abn?'visible':'hidden'));
 // مقياس الخضاب
 const g=el(w,'abs sheetshadow','left:60px;top:650px;width:1260px;height:370px;border-radius:26px;background:#fff');tl.fromTo(g,{y:460},{y:0,duration:.7,ease:'expo.out'},ev.gauge-.35);
 const X=x=>80+(x-8)/(18-8)*1100; // 8..18 g/dL
 const gv=svg(g,1260,370,`<rect x="80" y="190" width="1100" height="34" rx="6" fill="#e3ebee"/><rect id="nb" x="${X(12)}" y="190" width="${X(15.5)-X(12)}" height="34" rx="6" fill="#4fc58f"/>${[8,10,12,14,16,18].map(x=>`<path d="M${X(x)} 232v14" stroke="#677c86" stroke-width="3"/><text x="${X(x)}" y="284" text-anchor="middle" font-family="IBM Plex Sans Arabic" font-size="28" fill="#677c86">${x}</text>`).join('')}<g id="mk"><path d="M0 184l-22-34h44z" fill="#c8372d"/><rect x="-5" y="180" width="10" height="54" fill="#c8372d"/></g>`,'left:0;top:0');
 const mk=gv.querySelector('#mk');const gt=q=>13.7+(9.8-13.7)*eo(prog(q,ev.gauge,1.1));onT(q=>{mk.setAttribute('transform',`translate(${X(gt(q))},0)`);lbl.innerHTML=`<span dir="ltr" style="font-weight:700">${gt(q).toFixed(1)}</span>`;lbl.style.left=(X(gt(q))-90)+'px'});
 tl.fromTo(gv.querySelector('#nb'),{attr:{width:0}},{attr:{width:X(15.5)-X(12)},duration:.6,ease:'expo.out'},ev.gauge-.1);
 const lbl=el(g,'abs',"top:62px;width:180px;text-align:center;font:700 70px/80px 'IBM Plex Sans Arabic';color:#c8372d");
 el(g,'abs',"right:80px;top:28px;font:600 34px 'IBM Plex Sans Arabic';color:#0d2a34",'خضاب الدم <span dir="ltr">Hb</span>');
 const nb=el(g,'abs',`left:${X(12)}px;top:300px;width:${X(15.5)-X(12)}px;text-align:center;font:600 28px 'IBM Plex Sans Arabic';color:#17784f`,'الحد الطبيعي');inn(nb,ev.gauge+.2);
 const low=el(g,'key','left:400px;top:74px;background:#c8372d;color:#fff','منخفض ↓');inn(low,ev.gauge+.75,{scale:0},{ease:'back.out(2.5)',duration:.4});
 // الفاحص والمصادق
 const e=el(w,'abs',"left:60px;top:650px;width:1260px;height:370px");
 const ex=el(e,'abs sheetshadow','right:0;top:0;width:610px;height:370px;border-radius:26px;background:var(--teal);color:#fff');tl.fromTo(ex,{y:470},{y:0,duration:.6,ease:'expo.out'},ev.exam-.4);
 el(ex,'abs',"right:44px;top:40px;font:500 34px 'IBM Plex Sans Arabic';color:#bfe6ec",'الفاحص');hl(ex,'زينب فاضل','right:42px;top:110px;font-size:76px',ev.exam+.05);
 const sg=svg(ex,520,90,'<path d="M510 50C470 10 450 80 420 44s-30-30-50 10-40-40-64-2-36 20-60-6-40 40-70 10-60 10-80-4" fill="none" stroke="#7fe0c9" stroke-width="6" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/>','right:44px;top:245px');tl.fromTo(sg.querySelector('path'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.9,ease:'power1.inOut'},ev.exam+.35);
 const vf=el(e,'abs sheetshadow','left:0;top:0;width:610px;height:370px;border-radius:26px;background:#fff;overflow:hidden');tl.fromTo(vf,{y:470},{y:0,duration:.6,ease:'expo.out'},ev.stamp-.75);
 el(vf,'abs',"right:44px;top:40px;font:500 34px 'IBM Plex Sans Arabic';color:#677c86",'المصادق');el(vf,'abs',"right:42px;top:110px;font:800 66px/1.5 Alex;color:#0d2a34;white-space:nowrap",'حيدر ناظم');
 const sp=el(vf,'abs',"left:44px;bottom:30px;font:800 50px/1.4 Alex;color:#17784f;border:8px solid #17784f;border-radius:16px;padding:4px 30px 10px;transform-origin:50% 50%",'مصادق ✓');tl.fromTo(sp,{scale:3.2,rotation:-24,autoAlpha:0},{scale:1,rotation:-7,autoAlpha:1,duration:.22,ease:'power4.in'},ev.stamp-.22);
 out(g,ev.stamp-.35);tl.fromTo(w,{scale:1},{scale:1.035,duration:2.2,ease:'none'},ev.stamp+.3);
 tl.fromTo(w,{y:0},{keyframes:{y:[0,9,-5,2,0]},duration:.3},ev.stamp);
}

function s6(){const s=scene('s6',S.s6,S.s7);const w=el(s,'view');
 const A0=camera(w,{w:1360,h:850,cx:690,init:{ls:.05,px:560,py:560}});const f=el(A0.c,'sheetshadow','position:absolute;width:1360px;height:850px;border-radius:16px;overflow:hidden');
 const A=app(f,'visits');const q=A.q('#q'),rows=A.qa('tbody tr');const hero=rows.find(r=>r.textContent.includes('مريم'));
 const b=box(q,f),h=box(hero,f),r0=box(rows[0],f);
 const T=ev.qtype,X='مريم سعد';onT(t=>{q.value=X.slice(0,Math.round(prog(t,...T)*X.length));q.style.boxShadow=t>T[0]-.3?'0 0 0 3px #7fe0c9':''});
 rows.forEach((r,i)=>{if(r===hero)tl.to(r,{y:r0.y-h.y,duration:.6,ease:'expo.inOut'},ev.found-.35).to(r.children,{backgroundColor:'#d8f5ec',duration:.2},ev.found+.1);else tl.to(r,{opacity:0,x:(i%2?-1:1)*240,duration:.35,ease:'power3.in'},ev.found-.55+i*.018).to(r.children,{borderColor:'rgba(0,0,0,0)',duration:.2},ev.found-.3)});
 onT(t=>{hero.style.position='relative';hero.style.zIndex=3});
 tl.fromTo(A0.o,{ry:-28,ls:-.5},{ry:0,ls:.12,duration:.9,ease:'expo.out'},S.s6);A0.to(ev.qtype[0]-.45,.8,{ls:.85,px:b.cx+10,py:b.cy+70});A0.to(ev.found-.4,.9,{ls:.42,px:590,py:r0.cy+90},'expo.inOut');
 A0.to(ev.found+.6,3,{ls:.5},'none');
 const c=el(w,'abs sheetshadow','left:90px;top:660px;width:1200px;height:300px;border-radius:26px;background:#fff');tl.fromTo(c,{y:470},{y:0,duration:.7,ease:'expo.out'},ev.found+.7);
 el(c,'abs',"right:48px;top:36px;font:800 60px/1.5 Alex;color:#0d2a34",'مريم سعد ياسين');el(c,'abs',"right:50px;top:134px;font:500 32px 'IBM Plex Sans Arabic';color:#677c86",'34 سنة، أسرة 2147، د. رنا يحيى');
 [['Hb','9.8','#c8372d'],['ESR','22','#c8372d'],['B.Sugar','96','#17784f']].forEach(([k,x,cl],i)=>{const d=el(c,'abs',`left:${50+i*180}px;top:50px;width:160px;text-align:center;direction:ltr;font:600 28px 'IBM Plex Sans Arabic';color:#677c86`,`${k}<div style="font:800 66px/1.4 Alex;color:${cl}">${x}</div>`);inn(d,ev.found+1+i*.1,{y:40})});
 const vb=el(c,'key','right:48px;top:204px;background:#e5f5ec;color:#17784f','نتيجة مصادق عليها ✓');inn(vb,ev.found+1.3,{x:40});
}

function s7(){const s=scene('s7',S.s7,S.s8);const w=el(s,'view');
 const cam=camera(w,{w:794,h:1123,cx:690,init:{ls:1.6,px:400,py:300}});const f=el(cam.c,'sheetshadow','position:absolute;width:794px;height:1123px;background:#fff');
 const A=shadow(f,FILES['print-stat'],'.bodyroot{background:none}.p-page{padding:30px 34px}','position:absolute;inset:0');
 const trs=A.qa('.sf-table tbody tr, tbody tr');const hb=trs.find(r=>{const n=r.querySelector('.c-name');return n&&n.textContent.trim()=='HB'});const hc=hb.querySelector('.c-n');const bx=box(hc,f),br=box(hb,f);
 cam.o.px=br.cx-10;cam.o.py=br.cy-6;cam.o.ls=2.0;
 const nums=A.qa('td.c-n').filter(c=>/\d/.test(c.textContent)&&c!==hc);nums.forEach((c,i)=>{const n=+c.textContent.replace(/,/g,'');const y=box(c,f).cy,t=ev.pull+.15+y/1123*1.1;onT(q=>{c.textContent=q<t?'':String(Math.round(n*eo(prog(q,t,.8))));c.style.background=q>t&&q<t+.35?'#cdf3e8':''})});
 onT(q=>{hc.textContent=q<ev.plus?'199':'200';const p=prog(q,ev.plus,.6);hc.style.background=q>=ev.plus?`rgba(127,224,201,${1-p*.6})`:'';hc.style.fontWeight=700});
 const chip=strip(w,'dig','left:-90px;top:195px');chip.style.transformOrigin='50% 50%';
 tl.fromTo(chip,{x:-1600,scale:.8},{x:0,scale:.7,duration:.7,ease:'expo.out'},S.s7+.05).to(chip,{x:-90,y:290,scale:.05,duration:.5,ease:'power3.in'},ev.plus-.5).set(chip,{autoAlpha:0},ev.plus);
 const plus=el(w,'abs',"left:420px;top:175px;width:340px;text-align:center;font:800 150px/1.3 Alex;color:var(--teal);direction:ltr",'+1');tl.fromTo(plus,{y:120,autoAlpha:0,scale:.4},{y:0,autoAlpha:1,scale:1,duration:.4,ease:'back.out(2)'},ev.plus).to(plus,{y:-80,autoAlpha:0,duration:.35},ev.pull-.35);
 onT(q=>{});cam.to(S.s7,3.5,{ls:2.1},'none');cam.to(ev.pull-.2,1.2,{ls:.72,px:397,py:322},'expo.inOut');cam.to(ev.pull+1,ev.total-ev.pull-1.6,{ls:.74,py:345},'none');cam.to(ev.total-.55,.9,{ls:-.1,px:113,py:561},'expo.inOut');cam.to(ev.total+.4,1.6,{ls:-.07},'none');
 const cc=A.qa('td.c-code');onT(q=>{const p=prog(q,ev.codes,.9);cc.forEach((c,i)=>{const y=c._y??(c._y=box(c,f).cy/1123);const on=p>0&&p<1&&Math.abs(p*1.3-.1-y)<.16;c.style.background=q>ev.codes+y*.8&&q<ev.total?'#ffe6a8':'';c.style.color=q>ev.codes+y*.8&&q<ev.total?'#7a4a00':''})});
 const tot=el(w,'abs sheetshadow','left:40px;top:770px;width:470px;height:250px;border-radius:26px;background:var(--teal);color:#fff;text-align:center');inn(tot,ev.total-.1,{y:300},{duration:.6});el(tot,'abs',"left:0;right:0;top:30px;font:500 32px 'IBM Plex Sans Arabic';color:#cfe6ec",'مجموع فحوص الشهر');const tn=el(tot,'abs','left:0;right:0;top:82px;font:800 96px/1.4 Alex');onT(q=>tn.textContent=Math.round(1498*eo(prog(q,ev.total,1))).toLocaleString('en-US'));
}

function s8(){const s=scene('s8',S.s8,S.s9,'background:#e9e0cd');el(s,'grain');
 el(s,'abs','inset:0;background:radial-gradient(1300px 900px at 50% 45%,rgba(255,255,255,.65),transparent)');
 const cam=camera(s,{w:1123,h:794,init:{ls:-.2,rx:40,rz:-14,py:560}});const w=el(cam.c,'sheetshadow','position:absolute;width:1123px;height:794px');
 const pr=register(w,false),hd=register(w,true);const gr=el(w,'grain');
 const bar=el(w,'abs','top:-30px;width:8px;height:854px;background:var(--mint);box-shadow:0 0 50px 18px rgba(20,161,132,.45)');
 onT(q=>{const p=gsap.parseEase('power1.inOut')(prog(q,...ev.scan));hd.style.clipPath=gr.style.clipPath=`inset(0 ${p*100}% 0 0)`;bar.style.left=(1123*(1-p)-4)+'px';bar.style.opacity=p>0&&p<1?1:0});
 cam.to(S.s8,1.6,{rx:0,rz:0,ls:.08,py:322},'expo.out');cam.to(S.s8+1.7,2,{ls:.11},'none');
 const t1=hl(s,'والورق باق','left:0;right:0;text-align:center;top:26px;font-size:84px;color:var(--txt)',S.s8+.25,{out:ev.press-.35});
 // زر الطباعة
 const bt=el(s,'abs',"left:760px;top:900px;width:400px;height:112px;border-radius:26px;background:var(--teal);color:#fff;font:700 52px/108px Alex;text-align:center;box-shadow:0 16px 40px rgba(6,50,64,.35)",'طباعة');inn(bt,ev.press-1.1,{y:200});tl.to(bt,{scale:.92,duration:.1},ev.press).to(bt,{scale:1,duration:.2},ev.press+.1).to(bt,{y:260,autoAlpha:0,duration:.4,ease:'power3.in'},ev.press+.55);
 const cu=cursor(s);cu.style.zIndex=9;tl.set(cu,{scale:1.9,transformOrigin:'0 0',x:1500,y:1120},0).to(cu,{x:985,y:965,duration:.7,ease:'power3.out'},ev.press-.8).to(cu,{y:1200,duration:.4,ease:'power2.in'},ev.press+.5);
 // الأعمدة نفسها / الترتيب نفسه
 const th=pr.qa('thead th');th.forEach(c=>{const x=box(c,w).cx/1123;const t=ev.cols+(1-x)*.7;onT(q=>{c.style.background=q>=t&&q<ev.order+.1?'#7fe0c9':''})});
 pr.rows.forEach((r,i)=>onT(q=>{r.children[0].style.background=q>=ev.order+i*.045&&q<ev.clear?'#7fe0c9':'';}));
 hl(s,'الأعمدة نفسها','left:0;right:0;text-align:center;top:26px;font-size:84px;color:var(--teal)',ev.cols,{out:ev.order-.3});hl(s,'الترتيب نفسه','left:0;right:0;text-align:center;top:26px;font-size:84px;color:var(--teal)',ev.order,{out:ev.clear-.35});
 const hb=box(pr.hero,w);cam.to(ev.scan[0]+2.1,.8,{ls:.08,py:322},'power2.inOut');
 cam.to(ev.clear-.35,.9,{ls:1.5,px:805,py:hb.cy-10});onT(q=>{[...pr.hero.children].forEach(c=>c.style.background=q>=ev.clear+.1?'#dff7f0':'')});
 cam.to(ev.fan-.45,.7,{ls:-.95,px:561,py:397},'expo.inOut');
 // السجلات الثمانية
 const L=[['daily','السجل اليومي'],['blood2','الدم (2)'],['urine','الإدرار'],['stool','الخروج'],['malaria','الملاريا'],['prenatal','فيروسات الحوامل'],['newborn','حديثو الولادة'],['stat','الاستمارة الشهرية']];
 const fw=el(s,'abs','inset:0;transform-origin:50% 55%');tl.fromTo(fw,{scale:1},{scale:1.045,duration:S.s9-ev.fan,ease:'none'},ev.fan);
 L.forEach(([k,n],i)=>{const cx=[1630,1183,737,290][i%4],cy=i<4?330:800;const d=el(fw,'abs sheetshadow',`left:${cx-203}px;top:${cy-150}px;width:406px;height:300px;overflow:hidden;background:#fff`);const st=k=='stat';shadow(d,FILES['print-'+k],SHEET+(st?'.p-page{padding:20px 30px}':''),`position:absolute;left:0;top:0;width:${st?794:1123}px;height:830px;transform:scale(${st?.5113:.3615});transform-origin:0 0`);d.firstChild.style.left='0';
  tl.fromTo(d,{x:960-cx,y:540-cy,scale:.9,rotation:(hash(i)-.5)*30,autoAlpha:0},{x:0,y:0,scale:1,rotation:0,autoAlpha:1,duration:.75,ease:'expo.out'},ev.fan+i*.06);
  const lb=el(fw,'abs',`left:${cx-203}px;top:${cy+158}px;width:406px;text-align:center;font:700 34px/1.5 Alex;color:var(--txt)`,n);inn(lb,ev.fan+.35+i*.06,{y:20})});
 tl.to(w,{autoAlpha:0,duration:.35},ev.fan+.35);
 hl(s,'سجلاتكم كما تعرفونها، مطبوعة بوضوح','left:0;right:0;text-align:center;top:26px;font-size:66px;color:var(--teal)',ev.fan+.2);
}

function s9(){const s=scene('s9',S.s9-.45,S.s10,'background:#0a2f3c');onT(t=>{s.style.clipPath=t<S.s9+.1?`inset(${(1-eio(prog(t,S.s9-.45,.5)))*100}% 0 0 0)`:''});
 const T=[ev.t1,ev.t2,ev.t3,ev.t4],N=['دون إنترنت','نسخة كل يوم','حساب لكل موظف','سجل لكل حركة'],C=['#0b6e8a','#f2b441','#7fe0c9','#f3ecdc'],TX=['#fff','#2b1c00','#06303a','#0d2a34'];
 const cards=N.map((n,i)=>{const d=el(s,'abs',`background:${C[i]};color:${TX[i]};border-radius:34px;overflow:hidden`);const t=el(d,'abs',"right:48px;bottom:30px;font:800 62px/1.5 Alex;white-space:nowrap",n);d.nw=t.offsetWidth/62;d.art=el(d,'abs','left:0;top:0;width:900px;height:760px;transform-origin:50% 0');return d});
 // تخطيط: البطاقة النشطة تتوسع
 const G=24,M=50,W=1920-2*M-3*G,H=980;const w0=t=>{const a=T.map((x,i)=>{const on=t>=x-.35?1:0;return x});const e=i=>eio(prog(t,T[i]-.4,.6));const big=[1-e(1),e(1)*(1-e(2)),e(2)*(1-e(3)),e(3)*(1-eio(prog(t,S.s10-1.5,.7)))];return big};
 onT(t=>{if(t<S.s9-.5||t>S.s10)return;const b=w0(t),tot=b.reduce((a,x)=>a+x,0);const end=eio(prog(t,S.s10-1.5,.7));let x=1920-M;cards.forEach((d,i)=>{const appear=eo(prog(t,S.s9-.35+i*.08,.7));const small=300;const big=W-3*small;const w=lerp(small+(big-small)*b[i],W/4,end);x-=w;d.style.left=x+'px';d.style.top=M+(1-appear)*1080+'px';d.style.width=w+'px';d.style.height=H+'px';x-=G;const k=lerp(.36,1,(w-300)/(big-300));d.art.style.transform=`translateX(${(w-900)/2}px) translateY(${lerp(250,70,clamp((w-300)/(big-300)))}px) scale(${Math.max(.34,k)})`;const tx=d.firstChild;const R=lerp(26,56,clamp((w-300)/(big-300)));d.nw=d.nw||tx.scrollWidth/62*1;tx.style.fontSize=Math.min(84,(w-2*R)/d.nw)+'px';tx.style.right=lerp(26,56,clamp((w-300)/(big-300)))+'px'})});
 // 1 حاسوب وسلك مقطوع
 svg(cards[0].art,900,760,`<g fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"><rect x="210" y="250" width="480" height="310" rx="22"/><path d="M130 640h640M390 560v80M510 560v80"/><g id="wf"><path d="M310 130a200 200 0 0 1 280 0"/><path d="M360 180a130 130 0 0 1 180 0"/><path d="M450 222h.1" stroke-width="30"/></g><path id="cut" d="M330 60L570 250" stroke="#f2b441" stroke-width="20" pathLength="1" stroke-dasharray="1"/><path id="ok" d="M360 410l64 62 130-134" stroke="#7fe0c9" stroke-width="30" pathLength="1" stroke-dasharray="1"/></g>`,'left:0;top:0');
 tl.fromTo(cards[0].querySelector('#cut'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.35,ease:'power3.out'},ev.t1+1.0).to(cards[0].querySelector('#wf'),{opacity:.3,duration:.2},ev.t1+1.1).fromTo(cards[0].querySelector('#ok'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.45,ease:'power3.out'},ev.t1+1.35);
 // 2 أيام وأقراص
 let g='';const D=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];for(let i=0;i<14;i++){const x=790-(i%7)*112,y=150+Math.floor(i/7)*270;g+=`<g class="d"><rect x="${x-48}" y="${y}" width="96" height="190" rx="16" fill="#fff"/><rect x="${x-48}" y="${y}" width="96" height="46" rx="16" fill="#2b1c00"/><text x="${x}" y="${y+32}" text-anchor="middle" font-family="IBM Plex Sans Arabic" font-weight="600" font-size="22" fill="#fff">${D[i%7]}</text><path class="k" d="M${x-24} ${y+120}l18 20 34-42" fill="none" stroke="#17784f" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/></g>`}
 svg(cards[1].art,900,760,g,'left:0;top:0');tl.fromTo(cards[1].querySelectorAll('.k'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.22,stagger:.15,ease:'power2.out'},ev.t2+.35);
 // 3 حسابات وصلاحيات
 const R=[['مدير النظام',4],['مسؤول المختبر',3],['فني مختبر',2],['مشاهد',1]];R.forEach(([r,n],i)=>{const d=el(cards[2].art,'abs',`left:60px;top:${90+i*156}px;width:780px;height:132px;border-radius:22px;background:#06303a;color:#fff`);d.innerHTML=`<svg width="90" height="90" viewBox="0 0 24 24" style="position:absolute;right:26px;top:21px" fill="none" stroke="#7fe0c9" stroke-width="2"><circle cx="12" cy="8" r="4.4"/><path d="M3.5 22a8.5 8.5 0 0 1 17 0"/></svg><div style="position:absolute;right:142px;top:36px;font:600 42px/60px 'IBM Plex Sans Arabic'">${r}</div>`;for(let k=0;k<4;k++){const b=el(d,'abs',`left:${40+k*62}px;top:42px;width:48px;height:48px;border-radius:12px;background:#174a56`);if(k<n){const o=el(b,'abs','inset:0;border-radius:12px;background:#7fe0c9');tl.fromTo(o,{scale:0},{scale:1,duration:.3,ease:'back.out(2.5)'},ev.t3+.35+i*.12+k*.07)}}tl.fromTo(d,{opacity:.4},{opacity:1,duration:.3},ev.t3-.1+i*.09).fromTo(d,{x:0},{keyframes:{x:[0,-26,0]},duration:.4,ease:'power2.out'},ev.t3-.1+i*.09)});
 // 4 سجل النشاط
 const A=[['زينب فاضل','إضافة مراجع','08:52'],['زينب فاضل','إدخال نتائج','09:10'],['حيدر ناظم','مصادقة','09:42'],['ليث سعدون','إدخال نتائج','09:48'],['مسؤول المختبر','طباعة السجل','10:05'],['هدى جمال','إضافة شريحة','10:12']];
 A.forEach((r,i)=>{const d=el(cards[3].art,'abs',`left:40px;top:${60+i*112}px;width:820px;height:96px;border-radius:18px;background:#fff;font:600 34px/96px 'IBM Plex Sans Arabic';color:#0d2a34`,`<span style="position:absolute;right:30px">${r[0]}</span><span style="position:absolute;right:330px;color:#0b6e8a">${r[1]}</span><span style="position:absolute;left:30px;color:#677c86" dir="ltr">${r[2]}</span>`);tl.fromTo(d,{opacity:.45},{opacity:1,duration:.3},ev.t4-.1+i*.16).fromTo(d,{x:0},{keyframes:{x:[0,-26,0]},duration:.4,ease:'power2.out'},ev.t4-.1+i*.16)});
}

function s10(){const s=scene('s10',S.s10,S.s11,'background:#06222c');
 const P=(t0,t1,bg,fg)=>{const d=el(s,'abs',`inset:0;background:${bg};color:${fg}`);onT(t=>{const p=eio(prog(t,t0-.35,.55));d.style.clipPath=t0==ev.p1?'none':`inset(0 0 0 ${100-p*100}%)`;d.style.display=t>=t0-.36&&t<t1+.3?'block':'none'});return d};
 const a=P(ev.p1,ev.p2,'#0b6e8a','#fff'),b=P(ev.p2,ev.p3,'#f3ecdc','#0d2a34'),c=P(ev.p3,ev.line,'#7fe0c9','#06303a'),d=P(ev.line,S.s11,'#06222c','#fff');
 // وقت
 const ck=svg(a,760,760,`<circle cx="380" cy="380" r="330" fill="none" stroke="#fff" stroke-width="22"/><path id="arc" d="M380 380" fill="#7fe0c9" opacity=".9"/>${[...Array(12)].map((_,i)=>`<path d="M380 84v40" stroke="#fff" stroke-width="12" transform="rotate(${i*30} 380 380)"/>`).join('')}<path id="hh" d="M380 400V200" stroke="#fff" stroke-width="24" stroke-linecap="round"/><path id="mh" d="M380 410V130" stroke="#f2b441" stroke-width="14" stroke-linecap="round"/><circle cx="380" cy="380" r="22" fill="#f2b441"/>`,'left:110px;top:160px');
 onT(t=>{const p=eio(prog(t,S.s10-.1,2.7));const an=-p*300;ck.querySelector('#mh').setAttribute('transform',`rotate(${an*2} 380 380)`);ck.querySelector('#hh').setAttribute('transform',`rotate(${an} 380 380)`);const r=300,q=Math.abs(an)*Math.PI/180;ck.querySelector('#arc').setAttribute('d',q<.01?'M380 380':`M380 380V${380-r}A${r} ${r} 0 ${q>Math.PI?1:0} 0 ${380-r*Math.sin(q)} ${380-r*Math.cos(q)}Z`)});
 tl.fromTo(ck,{scale:.7},{scale:1,duration:.9,ease:'expo.out'},S.s10);
 const big=(p,x,y,t,sz=150)=>hl(p,x,`right:120px;top:${y}px;font-size:${sz}px`,t);
 [[a,'#7fe0c9',ev.p1],[b,'#0b6e8a',ev.p2],[c,'#0b4a5c',ev.p3]].forEach(([p,cl,t],i)=>{const l=el(p,'abs',`right:124px;top:190px;font:700 46px/1.5 Alex;color:${cl};white-space:nowrap`,'الأتمتة الرقمية');if(!i)inn(l,t+.1,{x:60})});
 big(a,'وقت',300,ev.p1,220);big(a,'يعود إلى المراجع',620,ev.p1+.8,88);
 // دقة
 const cr=svg(b,760,760,'<g fill="none" stroke="#0b6e8a" stroke-width="16"><circle cx="380" cy="380" r="320" stroke-dasharray="60 34"/><circle cx="380" cy="380" r="200"/><path d="M380 0v170M380 590v170M0 380h170M590 380h170" stroke-width="20"/></g><circle id="dot" cx="380" cy="380" r="58" fill="#c8372d"/>','left:110px;top:160px');
 onT(t=>{const p=prog(t,ev.p2-.2,1.5);const k=(1-eo(p));cr.querySelector('#dot').setAttribute('transform',`translate(${Math.sin(p*9)*300*k},${Math.cos(p*7)*260*k})`);cr.querySelector('g').setAttribute('transform',`rotate(${k*90} 380 380)`)});
 big(b,'دقة',300,ev.p2,220);big(b,'يطمئن إليها الطبيب',620,ev.p2+.6,88);
 // أرقام
 const H=[.32,.45,.4,.58,.66,.8,1];const br=svg(c,800,760,H.map((h,i)=>`<rect class="b" x="${20+i*110}" y="${720-h*660}" width="82" height="${h*660}" rx="10" fill="${i==6?'#fff':'#06303a'}"/>`).join('')+'<path d="M0 734H800" stroke="#06303a" stroke-width="10"/>','left:110px;top:150px');
 tl.fromTo(br.querySelectorAll('.b'),{scaleY:0,transformOrigin:'50% 100%'},{scaleY:1,duration:.7,ease:'expo.out',stagger:.09},ev.p3-.1);
 big(c,'أرقام',300,ev.p3,220);big(c,'يبنى عليها القرار',620,ev.p3+.7,88);
 // سطر واحد يتفرع
 const st=strip(d,'dig','left:180px;top:120px');tl.fromTo(st,{scaleX:.02,autoAlpha:0},{scaleX:1,autoAlpha:1,duration:.9,ease:'expo.out'},ev.line+.1);
 const O=[['تقرير المراجع','#0b6e8a'],['السجل المطبوع','#f3ecdc'],['التقرير اليومي','#f2b441'],['الاستمارة الشهرية','#7fe0c9'],['البحث الفوري','#fff']];
 const ln=svg(d,1920,1080,O.map((_,i)=>{const x=1730-i*385;return`<path d="M960 244C960 480 ${x} 400 ${x} 668" fill="none" stroke="#7fe0c9" stroke-width="7" pathLength="1" stroke-dasharray="1"/>`}).join(''),'left:0;top:0');tl.fromTo(ln.querySelectorAll('path'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.7,ease:'power3.inOut',stagger:.05},ev.many-.6);
 O.forEach(([n,c],i)=>{const x=1730-i*385;const q=el(d,'abs',`left:${x-170}px;top:668px;width:340px;height:150px;border-radius:24px;background:${c};color:${['#fff','#0d2a34','#2b1c00','#06303a','#0d2a34'][i]};font:700 33px/144px Alex;text-align:center;white-space:nowrap`,n);tl.fromTo(q,{scale:0,autoAlpha:0},{scale:1,autoAlpha:1,duration:.5,ease:'back.out(1.7)'},ev.many-.15+i*.07)});
 hl(d,'مواكبة الحداثة','left:0;right:0;text-align:center;top:400px;font-size:150px;color:#fff',ev.line+.1,{out:v(10,11.75)});hl(d,'تبدأ من سطر واحد','left:0;right:0;text-align:center;top:650px;font-size:92px;color:var(--mint)',v(10,10.7),{out:v(10,11.75)});
 hl(d,'يكتب مرة','left:0;right:0;text-align:center;top:430px;font-size:170px;color:#fff',v(10,11.9)+.1,{out:ev.many-.72});
 hl(d,'ويفيد مرات','left:0;right:0;text-align:center;top:866px;font-size:100px;color:var(--mint)',ev.many-.1);
}

function s11(){const s=scene('s11',S.s11,999,'background:var(--paper)');el(s,'grain');
 // الدفتر يغلق
 const bk=el(s,'abs','left:560px;top:150px;width:800px;height:600px;perspective:2600px');const in1=el(bk,'abs sheetshadow','inset:0;background:#f6efdf repeating-linear-gradient(180deg,transparent 0 45px,#a79c84 45px 47px);border:10px solid #5a2430;border-radius:8px');
 const cv=el(bk,'abs','inset:0;background:#5a2430;border-radius:8px;transform-origin:100% 50%;transform-style:preserve-3d;color:#f0e3c0;text-align:center;box-shadow:0 30px 60px rgba(40,20,10,.35)',"<div style=\"backface-visibility:hidden;transform:translateZ(1px);position:absolute;inset:34px;border:4px solid #c9a65a;border-radius:6px\"></div><div style=\"backface-visibility:hidden;transform:translateZ(1px);position:absolute;left:0;right:0;top:220px;font:700 60px/1.5 'IBM Plex Sans Arabic'\">السجلات اليدوية</div>");
 tl.fromTo(cv,{rotationY:-172},{rotationY:0,duration:1.1,ease:'power3.inOut'},ev.close+.1);tl.to(bk,{x:-520,y:120,scale:.62,rotation:-6,duration:.9,ease:'power3.inOut'},ev.close+1.6);
 // يحل محله البرنامج
 const lp=el(s,'abs','left:760px;top:130px;width:1000px;height:720px');const sc=el(lp,'abs sheetshadow','left:60px;top:0;width:880px;height:560px;border-radius:22px;background:#0d2a34');const vw=el(sc,'abs','left:16px;top:16px;width:848px;height:528px;overflow:hidden;border-radius:10px');app(vw,'dashboard','transform:scale(.6236);transform-origin:0 0;position:absolute;left:0;top:0');el(lp,'abs','left:0;top:562px;width:1000px;height:34px;border-radius:6px 6px 30px 30px;background:#b9c5ca');
 tl.fromTo(lp,{x:1300},{x:0,duration:1,ease:'expo.out'},ev.close+1.9);
 tl.fromTo(sc,{scale:1},{scale:1.03,duration:3,ease:'none'},ev.close+2.7);
 hl(s,'من دفتر إلى برنامج','left:0;right:0;text-align:center;top:868px;font-size:92px;color:var(--txt)',ev.close+2.1,{out:ev.repl-.55});
 tl.to([bk,lp],{y:'-=1100',duration:.7,ease:'power3.in'},ev.repl-.65);
 // سطر القرار
 const f=el(s,'abs','inset:0');inn(f,ev.repl-.1,{},{duration:.2});
 const lg=el(f,'abs','left:885px;top:84px;width:150px;height:150px','<svg viewBox="0 0 64 64" width="150" height="150"><circle cx="32" cy="32" r="30" fill="#0b6e8a"/><path d="M26 14h12M28 14v12L18.5 43.5A4 4 0 0 0 22 49.5h20a4 4 0 0 0 3.5-6L36 26V14" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21.5 40h21" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M22 43.5h20l2.4 4.2a1.5 1.5 0 0 1-1.3 1.8H21a1.5 1.5 0 0 1-1.3-1.8z" fill="#7fe0c9"/></svg>');inn(lg,ev.repl,{scale:0,rotation:-90},{ease:'back.out(1.6)',duration:.7});
 hl(f,'برنامج مختبر مركز صحي الزوراء','left:0;right:0;text-align:center;top:256px;font-size:88px;color:var(--txt)',ev.repl+.15);
 const sb=el(f,'abs',"left:0;right:0;top:402px;text-align:center;font:500 38px 'IBM Plex Sans Arabic';color:#5b5444",'وزارة الصحة، دائرة صحة نينوى، قطاع الأيمن');inn(sb,ev.repl+.5,{y:20});
 const dc=el(f,'abs sheetshadow','left:310px;top:530px;width:1300px;height:300px;background:#fff;border-radius:10px');inn(dc,ev.repl+.7,{y:500},{duration:.9});
 el(dc,'abs',"right:56px;top:40px;font:700 48px/1.5 Alex;color:var(--txt)",'اعتماد البرنامج رسميا في المختبر');el(dc,'abs',"right:56px;top:178px;font:600 38px 'IBM Plex Sans Arabic';color:#5b5444",'توقيع المدير العام');
 const l=svg(dc,860,10,'<path d="M860 5H0" stroke="#0b6e8a" stroke-width="5" pathLength="1" stroke-dasharray="1"/>','left:56px;top:226px');tl.fromTo(l.querySelector('path'),{strokeDashoffset:1},{strokeDashoffset:0,duration:.9,ease:'power2.inOut'},ev.repl+1.4);
 const pen=el(f,'abs','left:0;top:0;width:0;height:0',PEN);const ps=pen.firstChild;ps.style.cssText='position:absolute;left:-30px;top:-420px;overflow:visible';ps.setAttribute('viewBox','-30 -420 60 420');
 onT(t=>{const p=eo(prog(t,ev.sign-1.6,1.6));pen.style.transform=`translate(${lerp(300,770,p)}px,${lerp(-200,742,p)+Math.sin(t*2.4)*7*p}px) rotate(${lerp(-60,-32,p)+Math.sin(t*1.7)*1.2}deg) scale(.95)`});
 hl(f,'السطر الأول بانتظار قراركم','left:0;right:0;text-align:center;top:872px;font-size:76px;color:var(--teal)',ev.sign-.7);
 const n=el(s,'abs',"left:0;right:0;bottom:20px;text-align:center;font:500 29px 'IBM Plex Sans Arabic';color:#857b66",'الأسماء والأرقام المعروضة توضيحية وليست لمراجعين حقيقيين');inn(n,ev.sign,{});
 const bl=el(s,'abs','inset:0;background:#000');tl.fromTo(bl,{opacity:0},{opacity:1,duration:.7},S.end-.75);
}

(async()=>{APPCSS=await(await fetch('assets/app-scoped.css')).text();
 await Promise.all(['dashboard','visit-new','results','visits','print-blood','print-daily','print-blood2','print-urine','print-stool','print-malaria','print-prenatal','print-newborn','print-stat'].map(load));
 await Promise.all(["400 20px Ruqaa","700 20px Ruqaa","800 20px Alex","700 20px Alex","600 20px Alex",...[400,500,600,700].map(w=>w+" 20px 'IBM Plex Sans Arabic'")].map(f=>document.fonts.load(f,'سجل A1')));
 for(const f of [s1,s2,s3,s4,s5,s6,s7,s8,s9,s10,s11,slab]){try{f()}catch(e){console.error(f.name,e.stack)}}
 tl.set({}, {}, S.end+1);
 window.renderAt=t=>{tl.time(t,false);for(const f of TICK)f(t)};
 await document.fonts.ready;renderAt(0);window.READY=true})();
