// الخط الزمني الواحد للصورة والصوت
(function(){
const RATE=1.2,BEAT=.6;
const S={s1:0,s2:12,s3:24,s4:30,s5:39.6,s6:51.6,s7:57.6,s8:67.2,s9:82.8,s10:94.8,s11:108,end:123.6};
const VO=[.9,12.3,24.6,30.3,39.9,51.8,57.9,67.5,83.1,95.1,108.6];
const v=(line,raw)=>VO[line-1]+raw/RATE;            // زمن كلمة داخل السطر
const books=[];for(let i=0;i<16;i++)books.push(+(7.2+i*.15).toFixed(3));
const cbc=[];for(let i=0;i<14;i++)cbc.push(+(40.5+i*.15).toFixed(3));
const ev={ink:[[.35,1.9],[3.1,1.0]],rows:5.9,books,row:9.6,
 q1:v(2,.44),q2:v(2,3.3),q3:v(2,7.3),q4:v(2,9.95),fall:v(2,11.6),gone:v(2,12.73),
 morph:27.6,open:29.4,type:[32.0,1.4],tests:35.2,doc:v(4,9.0),cbc,abn:43.2,gauge:44.1,exam:v(5,7.6),stamp:v(5,11.14),
 qtype:[52.8,.9],found:54.0,plus:v(7,1.95),pull:v(7,5.55),codes:v(7,6.82),total:v(7,8.8),
 press:71.0,scan:[71.4,2.0],cols:v(8,8.32),order:v(8,10.13),clear:v(8,11.87),fan:78.6,
 t1:83.1,t2:v(9,2.8),t3:v(9,6.5),t4:v(9,9.84),p1:95.1,p2:v(10,3.36),p3:v(10,6.34),line:v(10,9.27),many:v(10,13.56),
 close:108.0,ask:v(11,3.03),repl:v(11,6.8),sign:v(11,9.58)+2.0};
const X={RATE,BEAT,S,VO,v,ev,DUR:123.6};
if(typeof module!=='undefined')module.exports=X;else globalThis.SC=X;})();
