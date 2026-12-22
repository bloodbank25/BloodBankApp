const E=process.env.ENG;const {SR,Bus,reverb,pingpong}=require(E+'/audio/dsp'),I=require(E+'/audio/instruments'),M=require(E+'/audio/mix');
const {S,ev,VO,DUR,BEAT}=require('./score.js'),path=require('path');
// أدوات مجسمة ترجع زوج قنوات
const am=Bus.prototype.addMono;Bus.prototype.addMono=function(b,t,g,p){const L=b.L||(Array.isArray(b)&&b[0].length?b[0]:null);return L?this.addStereo(L,b.R||b[1],t,g):am.call(this,b,t,g,p)};
const N=Math.ceil((DUR+.1)*SR),B=()=>new Bus(N),bar=4*BEAT;
const pad=B(),keys=B(),bs=B(),dr=B(),fx=B(),vo=B(),lead=B();
VO.forEach((t,i)=>{const w=M.loadAudio(path.join(__dirname,`../vo/${i+1}.wav`),{at:t,length:DUR+.1});w.mixInto(vo,1)});
// ---- الهارموني: مازورة = 2.4 ث
const ch={Cm:[48,55,60,63,67],Ab:[44,56,60,63,68],Fm:[41,53,60,65,68],G:[43,55,59,62,67],Eb:[51,58,63,67,70],Bb:[46,58,62,65,70],AbM:[44,56,63,67,72],EbG:[43,55,63,67,70],Bbs:[46,58,63,65,70]};
const prog=[];const put=(from,to,seq)=>{let i=0;for(let t=from;t<to-.01;t+=bar)prog.push([+t.toFixed(3),Math.min(bar,to-t),seq[i++%seq.length]])};
put(0,12,['Cm','Ab','Fm','G','Cm']);put(12,24,['Cm','Ab','Fm','G','G']);put(24,26.4,['Ab']);put(26.4,28.8,['Bbs']);
put(28.8,67.2,['Eb','Bb','Cm','AbM']);put(67.2,82.8,['AbM','Bb','EbG','Cm','AbM','Bbs','Eb']);put(82.8,94.8,['Eb','Bb','Cm','AbM','Bb']);
put(94.8,108,['Cm','AbM','Eb','Bb','AbM','Bbs']);put(108,DUR,['Eb','Bb','Cm','AbM','Bbs','Eb','Eb']);
const at=t=>{let c=prog[0];for(const p of prog)if(p[0]<=t+.001)c=p;return c};
const lvl=t=>t<12?.5:t<24?.6:t<27.6?.55:t<67.2?.62:t<82.8?.85:t<94.8?.65:t<108?.95:.95;
prog.forEach(([t,d,c],i)=>{const n=ch[c],g=lvl(t);n.slice(1).forEach((m,k)=>pad.addMono(I.strings(m,d+.35,{attack:t<12?.6:.3,release:.7,bright:t>94?1.1:.75,seed:i*7+k}),t,.085*g,(k-1.5)*.35));pad.addMono(I.padNote(n[2],d+.4,{cutoff:900+g*900,seed:i}),t,.1*g,0);
 if(t<24||(t>=67.2&&t<82.8)||t>=108)pad.addMono(I.strings(n[0]-(n[0]>47?12:0),d+.3,{attack:.25,bright:.6,seed:i+90}),t,.13*g,0)});
// ---- بيانو متقطع في البداية، ونبض توتر في المشهد 2
function prg(t,a,d){return Math.max(0,Math.min(1,(t-a)/d))}
for(let t=0;t<12;t+=BEAT){const n=ch[at(t)[2]],k=Math.round(t/BEAT);keys.addMono(I.epiano(n[[1,2,3,4][k%4]]+(k%8>3?12:0),1.1),t,k%4==0?.2:.12,(k%2-.5)*.5)}
for(let t=12;t<S.s3-1;t+=BEAT/2){const n=ch[at(t)[2]],k=Math.round((t-12)/(BEAT/2));lead.addMono(I.pizz(n[1+[0,2,1,3][k%4]],{seed:k}),t,.16+.1*prg(t,12,11),(k%2-.5)*.6);if(k%2==0)dr.addMono(I.woodTick(k%4?1.2:.9),t,.16,.2)}
function prg(t,a,d){return Math.max(0,Math.min(1,(t-a)/d))}
[12,14.4,16.8,19.2,21.6].forEach(t=>dr.addMono(I.timpani(36),t,.34));
// ---- الإيقاع
const sec=[[28.8,67.2,1],[72,78.6,.75],[82.8,94.8,1],[97.2,106.8,1.25],[109.2,118.8,.9]];
const kicks=[];sec.forEach(([a,z,g],si)=>{for(let t=a;t<z-.01;t+=BEAT/2){const k=Math.round((t-a)/(BEAT/2)),n=ch[at(t)[2]];
  if(k%4==0||(k%16==10&&g>=1)){kicks.push(t);dr.addMono(I.kick({punch:.7,tail:.26}),t,.46*g)}
  if(k%8==4){const c=I.clap({decay:.12,seed:k});c.L?dr.addStereo(c.L,c.R,t,.17*g):Array.isArray(c)?dr.addStereo(c[0],c[1],t,.17*g):dr.addMono(c,t,.17*g)}
  if(k%2==1)dr.addMono(I.shaker(.8,k),t,.12*g,.3);
  if([0,3,6].includes(k%8))bs.addMono(I.bass(n[0]-(n[0]>50?12:0),BEAT*(k%8==6?.8:1.2),{bright:.6,seed:k}),t,.3*g);
  const arp=[1,3,2,4,3,4,2,3][k%8];keys.addMono(I.marimba(n[arp]+12,{decay:.34,seed:k}),t,(k%4==0?.17:.11)*g,((k%4)-1.5)*.3);
 }});
// ---- لحن رئيسي في الذروتين
const mel=[[72,0,75,3],[74,4,70,2],[70,8,67,3],[67,12,63,3]];
const tune=(t0,notes,g)=>notes.forEach(([m,b,l])=>{lead.addMono(I.strings(m,l*BEAT+.1,{attack:.1,release:.4,bright:1.1,seed:m+b}),t0+b*BEAT,.15*g,-.1);lead.addMono(I.epiano(m,l*BEAT+.4),t0+b*BEAT,.15*g,.15)});
tune(72,[[75,0,1.5],[74,1.5,.5],[70,2,2],[67,4,1.5],[70,5.5,.5],[72,6,2]],1);
tune(97.2,[[72,0,1.5],[75,1.5,.5],[79,2,2],[75,4,1.5],[74,5.5,.5],[70,6,2],[74,8,1.5],[77,9.5,.5],[74,10,2],[75,12,1.5],[72,13.5,.5],[75,14,2],[77,16,2],[74,18,2]],1);
tune(108,[[79,0,2],[75,2,2],[74,4,1.5],[70,5.5,.5],[74,6,2],[75,8,2],[72,10,2],[72,12,2],[75,14,2],[74,16,2],[70,18,2],[75,20,5]],.9);
M.sidechain([pad,bs],kicks,{depth:.28,release:.12,n:N});
// ---- المؤثرات
const F=(b,t,g=1,p=0)=>fx.addMono(b,t,g,p),sw=(t,d=.5,g=.32,up=1,p=0)=>F(I.noiseSweep(d,up?300:3800,up?3800:260,{q:.9,pink:true}),t-d*.55,g,p);
F(I.scribble(1.9),ev.ink[0][0],.5,.15);F(I.scribble(1.0,5),ev.ink[1][0],.5,-.1);F(I.scribble(.55,8),4.5,.35);for(let i=0;i<13;i++)F(I.scribble(.16,20+i),ev.rows+i*.09,.13,hs(i)-.5);
function hs(i){const x=Math.sin(i*91.7)*4375.5;return x-Math.floor(x)}
ev.books.forEach((t,i)=>F(I.thud(70+i*2,.11,i+1),t,.42,i%2?-.5:.5));sw(ev.row+.6,1.2,.22);
sw(ev.q2-.3);for(let i=0;i<12;i++)F(I.paperFwip(.85+hs(i)*.4,i+30),ev.q2+.3+i*.2,.36,(hs(i+4)-.5)*.6);sw(ev.q3-.25);for(let i=0;i<20;i++)F(I.scribble(.07,60+i),ev.q3+.1+i*.09,.26,-.4);
F(I.subBoom(1.6,70,34),ev.fall,.34);sw(ev.gone+.2,.9,.4,0);
F(I.noiseSweep(3.0,180,6500,{q:.8,pink:true,shape:x=>x*x}),ev.morph-3,.3);F(I.subBoom(2.4),ev.morph,.55);[75,82,87].forEach((m,i)=>F(I.bell(440*2**((m-69)/12),1.1),ev.morph+i*.07,.11,(i-1)*.4));sw(ev.open+.15,.6,.36);
const tk=(t,g=.16,p=0,h=2000)=>F(I.pop(h),t,g,p);
const type=(t,d,n)=>{for(let i=0;i<n;i++)tk(t+d*i/n,.13,-.2,1500+hs(i+t)*900)};
type(...ev.type,14);type(33.55,.25,2);type(34,.4,4);type(ev.doc+.45,.7,10);tk(ev.tests,.4,0,1100);F(I.ting(84),ev.doc-.1,.2);F(I.ting(91),ev.doc+1.2,.26);
[S.s5,S.s6,S.s7].forEach(t=>sw(t+.12,.6,.3));ev.cbc.forEach((t,i)=>tk(t,.22,(i%5-2)*-.2,1300+i*70));
[0,.12].forEach(d=>F(I.bell(988,.3),ev.abn+d,.13));sw(ev.gauge,.5,.18);F(I.thud(120,.1),ev.gauge+.85,.35);sw(ev.exam-.2,.4,.2);F(I.scribble(.9,77),ev.exam+.35,.32,-.1);F(I.thud(62,.2,3),ev.stamp,.95);F(I.woodTick(.7),ev.stamp,.5);
type(...ev.qtype,8);sw(ev.found-.1,.5,.34);F(I.ting(88),ev.found+.1,.3);sw(ev.found+.85,.4,.2);
F(I.ting(86),ev.plus,.34);sw(ev.pull+.4,1.0,.3,0);for(let i=0;i<22;i++)tk(ev.pull+.2+i*.06,.1,hs(i)-.5,1600+i*40);for(let i=0;i<10;i++)tk(ev.codes+i*.09,.13,.4,2400);F(I.thud(90,.16),ev.total+.1,.45);
// الطابعة
tk(ev.press,.6,0,900);F(I.thud(140,.06),ev.press,.4);{const[a,d]=ev.scan;for(let i=0;i<26;i++)F(I.noiseSweep(.055,1500+500*(i%2),1900,{q:2.5,seed:i+90}),a+i*d/26,.2,.6-1.2*i/26);F(I.noiseSweep(d+.2,500,1600,{q:1,pink:true}),a,.2);F(I.ting(91),a+d,.3)}
for(let i=0;i<12;i++)tk(ev.cols+i*.058,.16,.6-i*.1,1500+i*110);for(let i=0;i<13;i++)tk(ev.order+i*.045,.15,.5,2600-i*90);sw(ev.clear,.8,.26);sw(ev.fan-.1,.6,.34,0);for(let i=0;i<8;i++)F(I.paperFwip(.9+hs(i)*.4,i+70),ev.fan+.05+i*.06,.34,(1.5-i%4)*.4);
F(I.thud(80,.15),S.s9+.05,.4);[ev.t2,ev.t3,ev.t4].forEach(t=>sw(t-.12,.5,.32));F(I.noiseSweep(.25,900,3500,{q:1.2}),ev.t1+1,.3);F(I.ting(88),ev.t1+1.45,.28);for(let i=0;i<14;i++)tk(ev.t2+.4+i*.15,.24,.5-(i%7)*.16,1500+(i%7)*90);
for(let i=0;i<4;i++)F(I.paperFwip(1.1,i+50),ev.t3-.15+i*.09,.26,-.3);for(let i=0;i<6;i++)tk(ev.t4+i*.16,.3,-.4,1200+i*80);
F(I.noiseSweep(1.4,200,5000,{pink:true,shape:x=>x*x}),S.s10-1.4,.26);F(I.subBoom(2),S.s10,.4);[ev.p2,ev.p3,ev.line].forEach(t=>{sw(t-.05,.5,.34);F(I.thud(75,.16),t,.42)});for(let i=0;i<7;i++)F(I.marimba(63+[0,2,4,7,9,12,16][i]),ev.p3-.05+i*.09,.22,-.3);
for(let i=0;i<5;i++)F(I.ting(82+[0,2,5,7,10][i]),ev.many-.1+i*.07,.17,.6-i*.3);
sw(ev.close+.9,.7,.24,0);F(I.thud(58,.25),ev.close+1.15,.75);sw(ev.close+2.1,.6,.28);sw(ev.repl-.2,.7,.34);F(I.subBoom(2.2),ev.repl,.42);F(I.scribble(.8,93),ev.repl+1.4,.2);[75,79,82,87].forEach((m,i)=>F(I.bell(440*2**((m-69)/12),1.6),ev.sign+i*.08,.12,(i-1.5)*.3));F(I.subBoom(2.4),ev.sign,.34);
// ---- المكساج
const wet=B();[[pad,.5],[keys,.4],[lead,.6],[fx,.22],[dr,.12]].forEach(([b,g])=>b.mixInto(wet,g));const rv=reverb(wet,{room:.86,damp:.3});const dly=pingpong(keys,BEAT*.75,.3,3000);
M.duck([pad,keys,lead,bs,rv,dly],vo,{depth:.7,attack:.03,release:.35,threshold:.05});M.duck([dr,fx],vo,{depth:.45,attack:.03,release:.25,threshold:.05});
const vw=reverb(vo,{room:.7,damp:.5,hp:300});
const stems={vo,vw,pad,keys,lead,bs,dr,fx,rv,dly};const G={vo:1.25,vw:.10,pad:2.3,keys:1.05,lead:1.9,bs:.6,dr:.45,fx:.62,rv:1.5,dly:.3};
const rms=(b,g)=>{let s=0;for(let i=0;i<b.n;i+=7)s+=b.L[i]**2;return(20*Math.log10(Math.sqrt(s*7/b.n)*g+1e-9)).toFixed(1)};console.log(Object.entries(stems).map(([k,b])=>k+' '+rms(b,G[k])).join(' | '));
const mu=M.mixdown(Object.fromEntries(Object.entries(stems).filter(([k])=>k!='vo'&&k!='vw')),G);console.log('music LUFS',M.lufs(mu).toFixed(1),'voice',(M.lufs(vo)+20*Math.log10(G.vo)).toFixed(1));
{const W=Math.round(.05*SR);let a=[0,0,0,0];for(let i=0;i+W<N;i+=W){let v=0,m=0;for(let k=0;k<W;k+=5){v+=(vo.L[i+k]*G.vo)**2;m+=mu.L[i+k]**2}const on=v*5/W>1e-3?0:v*5/W<1e-6?2:-1;if(on>=0){a[on]+=on?m*5/W:v/m;a[on+1]++;if(!on)a.r=(a.r||0)+m*5/W}}console.log('music under voice',(10*Math.log10(a.r/a[1])).toFixed(1),'music in gaps',(10*Math.log10(a[2]/a[3])).toFixed(1),'dB rms')}
const out=M.mixdown(stems,G);M.highpass(out,24);M.fadeOut(out,DUR-1.1,DUR);console.log(M.master(out,.9,.84,{lufs:-14.5}));M.writeWav('out/audio.wav',out);
