// نسخ واجهة النظام (../web) إلى مجلد التطبيق (www)
import { cpSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', '..', 'web');
const dest = join(here, '..', 'www');
if (!existsSync(join(src, 'index.html'))) { console.error('web/index.html not found'); process.exit(1); }
rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true, filter: p => !p.endsWith('sw.js') });
console.log('Copied web app to', dest);
