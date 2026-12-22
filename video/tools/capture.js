const { chromium } = require('playwright');const fs=require('fs');const C=__dirname+'/../cap/';const B='http://127.0.0.1:8095/';const hero=fs.readFileSync(__dirname+'/hero.txt','utf8');
(async()=>{const b=await chromium.launch();const x=await b.newContext({viewport:{width:1360,height:850},locale:'en-GB'});const p=await x.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(()=>{window.print=()=>{window.__printed=document.getElementById('print-root').innerHTML;window.__pstyle=document.getElementById('page-style').textContent}});
await p.goto(B);await p.waitForSelector('#auth-form');await p.fill('input[name=username]','demo');await p.fill('input[name=password]','demo-Only-9');await p.click('#auth-submit');await p.waitForSelector('.kpis .kpi');await p.waitForTimeout(2500);
const snap=async(n)=>{await p.screenshot({path:C+n+'.png'});const h=await p.evaluate(()=>{document.querySelectorAll('#app input,#app select,#app textarea').forEach(e=>{if(e.type=='checkbox'||e.type=='radio'){e.checked?e.setAttribute('checked',''):e.removeAttribute('checked')}else if(e.tagName=='SELECT'){[...e.options].forEach(o=>o.selected?o.setAttribute('selected',''):o.removeAttribute('selected'))}else e.setAttribute('value',e.value)});return document.querySelector('#app').innerHTML});fs.writeFileSync(C+n+'.html',h)};
const go=async(h,s,w=900)=>{await p.goto(B+'#/'+h);await p.waitForSelector(s);await p.waitForTimeout(w)};
await go('dashboard','.kpis .kpi');await snap('dashboard');
await go('visit/new','#vf');await snap('visit-new-empty');
await p.fill('input[name=patientName]','مريم سعد ياسين');await p.fill('input[name=age]','34');await p.click('.seg label:has-text("أنثى")');await p.fill('input[name=familyNo]','2147').catch(()=>{});await p.fill('input[name=doctor]','د. رنا يحيى');await p.click('button[data-pkg="12"]');await p.waitForTimeout(300);await snap('visit-new');
await go('visit/'+hero,'#rf').catch(async()=>{await go('visits?date=2026-12-22','table')});await snap('results');console.log(p.url());
await go('visits','table');await snap('visits');
for(const t of['daily','blood','blood2','urine','stool','malaria','prenatal','newborn']){await go('registers?type='+t,'.reg-preview',700);if(t=='blood')await snap('registers');await p.click('#print');await p.waitForTimeout(500);const h=await p.evaluate(()=>window.__printed);fs.writeFileSync(C+'print-'+t+'.html',h||'');console.log(t,(h||'').length)}
await go('report-monthly','.sf-card');await snap('monthly');await p.click('#print');await p.waitForTimeout(500);fs.writeFileSync(C+'print-stat.html',await p.evaluate(()=>window.__printed));
await go('report-monthly?tab=analysis','svg');await snap('analysis');
await go('report-daily','.kpi');await snap('daily');
await go('users','#content table, #content .card');await snap('users');await go('audit','#content');await snap('audit');
await b.close()})();
