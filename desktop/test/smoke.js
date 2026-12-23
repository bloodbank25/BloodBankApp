// =====================================================================
//  اختبار البرنامج المثبّت فعلياً (بيانات وهمية): إعداد، تسجيل، نتائج، مصادقة،
//  PDF، نسخة احتياطية، إغلاق ثم فتح من جديد والتأكد من بقاء البيانات.
//  التشغيل: node test/smoke.js <مسار ZawraaLab.exe> <مجلد الصور> <مجلد البيانات المتوقع>
// =====================================================================
const { _electron } = require('playwright-core');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const [exe, outDir, dataDir] = process.argv.slice(2);
const args = process.argv.slice(5);
const PASS = process.env.SMOKE_KEY || 'Smoke-only-' + Math.random().toString(36).slice(2, 10);
const REOPEN_ONLY = process.env.SMOKE_REOPEN === '1'; // التحقق فقط من بقاء بيانات سابقة (بعد التحديث أو النقل)
fs.mkdirSync(outDir, { recursive: true });
const env = { ...process.env, ZLAB_TEST_PDF: path.resolve(outDir, 'result.pdf') };
delete env.NODE_OPTIONS;

async function open() {
  const t = Date.now();
  const app = await _electron.launch({ executablePath: exe, args, env, timeout: 60000 });
  app.process().stderr.on('data', d => process.env.VERBOSE && process.stderr.write(d));
  const w = await app.firstWindow();
  w.setDefaultTimeout(20000);
  const errors = [];
  w.on('pageerror', e => errors.push(e.stack || e.message));
  await w.waitForSelector('#auth-form', { timeout: 60000 });
  console.log(`opened in ${Date.now() - t} ms:`, w.url());
  return { app, w, errors };
}
const login = async w => { await w.fill('[name=username]', 'smoke'); await w.fill('[name=password]', PASS); await w.click('#auth-form [type=submit]'); };

(async () => {
  let { app, w, errors } = await open();
  const shot = n => w.screenshot({ path: path.join(outDir, n + '.png') });
  try {
    if (!REOPEN_ONLY) {
    assert.equal(new URL(w.url()).protocol, 'zlab:', 'يجب أن يعمل البرنامج دون عنوان شبكة');
    await shot('1-first-run');
    await w.fill('[name=fullName]', 'مستخدم الاختبار'); await w.fill('[name=username]', 'smoke'); await w.fill('[name=password]', PASS); await w.fill('[name=password2]', PASS);
    await w.click('#auth-form [type=submit]');
    await w.waitForSelector('.big-code'); await w.click('.modal-foot .btn-primary');
    await w.waitForSelector('.shell');
    const info = await w.evaluate(() => window.zlabDesktop.info());
    console.log('info', info);
    assert.equal(path.resolve(info.dataDir).toLowerCase(), path.resolve(dataDir).toLowerCase(), 'مكان البيانات');
    assert.equal(info.network, false);
    if (process.platform === 'win32') {
      const pids = execFileSync('powershell', ['-NoProfile', '-Command', "$p=(Get-Process ZawraaLab).Id; @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $p -contains $_.OwningProcess -and $_.LocalAddress -ne '127.0.0.1' }).Count"]).toString().trim();
      assert.equal(pids, '0', 'البرنامج يفتح منفذاً على الشبكة');
    }
    await w.waitForTimeout(800);
    await w.keyboard.press('F2');
    await w.waitForSelector('[name=patientName]');
    await w.fill('[name=patientName]', 'مراجع تجريبي واحد'); await w.fill('[name=age]', '30'); await w.click('label:has([name=sex][value=F])'); await w.fill('[name=doctor]', 'د. تجربة');
    for (const t of ['bsug', 'cbc']) await w.click(`label:has(input[value=${t}])`);
    await w.keyboard.press('F9');
    await w.waitForSelector('[name="r.bsug"]');
    await w.fill('[name="r.bsug"]', '95'); await w.fill('[name="r.cbc.hb"]', '13,5'); await w.fill('[name="r.cbc.wbc"]', '7');
    await w.click('[data-mode=verify]');
    await w.waitForSelector('.modal .btn-primary, [name=verifier]');
    if (!(await w.$('[name=verifier]'))) { await w.click('.modal-foot .btn-primary'); await w.waitForSelector('[name=verifier]'); }
    await w.click('.modal-foot .btn-success');
    await w.waitForSelector('#unverify-btn');
    await shot('2-verified');
    await w.click('#pdf-btn');
    await w.waitForFunction(() => /حُفظ الملف/.test(document.body.innerText));
    assert(fs.statSync(env.ZLAB_TEST_PDF).size > 5000, 'ملف PDF');
    for (const r of ['dashboard', 'visits', 'registers', 'report-daily', 'report-monthly', 'settings?tab=catalog', 'users', 'audit']) {
      await w.evaluate(h => { location.hash = '#/' + h; }, r);
      await w.waitForTimeout(700);
      assert(!(await w.evaluate(() => document.querySelector('#content').innerText)).includes('حدث خطأ'), r);
    }
    await w.evaluate(() => { location.hash = '#/settings?tab=backup'; });
    await w.waitForSelector('#now'); await w.click('#now');
    await w.waitForFunction(() => /سليمة/.test(document.querySelector('#content').innerText));
    await shot('3-backup');
    assert(fs.readdirSync(path.join(dataDir, 'backups')).some(f => f.endsWith('.db')), 'النسخة الاحتياطية');
    assert.deepEqual(errors, []);
    await app.close();
    ({ app, w, errors } = await open());
    }
    await login(w);
    await w.waitForSelector('.shell');
    await w.evaluate(() => { location.hash = '#/visits'; });
    await w.waitForFunction(() => document.body.innerText.includes('مراجع تجريبي واحد'));
    assert.equal(path.resolve((await w.evaluate(() => window.zlabDesktop.info())).dataDir).toLowerCase(), path.resolve(dataDir).toLowerCase(), 'مكان البيانات');
    await shot('4-reopened');
    assert.deepEqual(errors, []);
    await app.close();
    console.log('SMOKE OK');
    process.exit(0);
  } catch (e) {
    console.error('SMOKE FAILED:', e);
    await w.screenshot({ path: path.join(outDir, 'failed.png') }).catch(() => {});
    process.exit(1);
  }
})();
