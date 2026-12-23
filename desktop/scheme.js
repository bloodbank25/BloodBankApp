// =====================================================================
//  عنوان داخلي خاص بالبرنامج (zlab://app/) بدل الاتصال عبر الشبكة:
//  الواجهة تتخاطب مع قاعدة البيانات داخل البرنامج نفسه مباشرة،
//  دون عنوان IP ودون منفذ ودون جدار حماية.
// =====================================================================
const SCHEME = 'zlab';
const APP_URL = `${SCHEME}://app/`;

/** يُستدعى قبل app.ready */
function register(protocol) {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
}

/** ربط العنوان الداخلي بالخادم المدمج (Electron حديث أو القديم الخاص بـ Windows 7) */
function attach(protocol, srv) {
  if (typeof protocol.handle === 'function') {
    protocol.handle(SCHEME, async req => {
      const u = new URL(req.url);
      const body = req.method === 'GET' || req.method === 'HEAD' ? null : Buffer.from(await req.arrayBuffer());
      const r = await srv.inject({ method: req.method, url: u.pathname + u.search, headers: Object.fromEntries(req.headers), body });
      const empty = r.status === 204 || r.status === 304;
      return new Response(empty ? null : r.body, { status: r.status, headers: r.headers });
    });
    return;
  }
  protocol.registerBufferProtocol(SCHEME, (req, cb) => {
    const u = new URL(req.url);
    const body = (req.uploadData || []).filter(d => d.bytes).map(d => d.bytes);
    srv.inject({ method: req.method, url: u.pathname + u.search, headers: req.headers, body: Buffer.concat(body) })
      .then(r => cb({ statusCode: r.status, headers: r.headers, mimeType: String(r.headers['Content-Type'] || 'application/octet-stream').split(';')[0], charset: 'utf-8', data: r.body }))
      .catch(e => cb({ statusCode: 500, mimeType: 'application/json', data: Buffer.from(JSON.stringify({ error: String(e && e.message) })) }));
  });
}

module.exports = { SCHEME, APP_URL, register, attach };
