import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const peduli = (await readFile('docs/home-peduli.js','utf8')).replace(/\r\n/g,'\n');
const wib = s => Date.parse(s + ':00+07:00');
const DINI = 'https://www.bmkg.go.id/alerts/nowcast/id';
/* BMKG tiruan: titik prakiraan setiap 3 jam dan satu peringatan dini untuk Jakarta. */
const lokal = t => new Date(t + 7 * 36e5).toISOString().slice(0, 19).replace('T', ' ');
function siapkan(kini, titik, opsi = {}) {
  const simpan = opsi.simpan || {}, minta = [];
  const Waktu = class extends Date { constructor(...a) { super(...(a.length ? a : [kini])); } static now() { return kini; } };
  const jawab = url => {
    if (opsi.gagal) return Promise.reject(new Error('jaringan'));
    if (url === DINI) return '<rss><channel><item><title>Hujan Lebat di Jawa Barat</title><link>' + DINI + '/JB_alert.xml</link></item>' + (opsi.dini ? '<item><title>Hujan Lebat di DKI Jakarta</title><link>' + DINI + '/JK_alert.xml</link></item>' : '') + '</channel></rss>';
    if (url === DINI + '/JK_alert.xml') return '<alert><identifier>a1</identifier><info><event>Hujan Lebat dan Petir</event><effective>' + opsi.dini.dari + ':00+07:00</effective><expires>' + opsi.dini.sampai + ':00+07:00</expires><area><polygon>' + opsi.dini.poligon + '</polygon></area></info></alert>';
    return JSON.stringify({ lokasi: { provinsi: 'DKI Jakarta', lat: -6.27, lon: 106.78 }, data: [{ cuaca: [titik.map(([t, weather, suhu]) => ({ local_datetime: lokal(wib(t)), weather, t: suhu }))] }] });
  };
  const ctx = {
    Date: Waktu, console: { warn() {} }, setTimeout: () => 0, clearTimeout() {}, AbortController: class { abort() {} },
    localStorage: { getItem: k => k in simpan ? simpan[k] : null, setItem: (k, v) => { simpan[k] = v; } },
    fetch: url => { minta.push(url); return Promise.resolve(jawab(url)).then(x => ({ ok: true, text: () => Promise.resolve(x) })); }
  };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(peduli, ctx);
  return { cari: outlet => ctx.window.BI_HOME_PEDULI.cari(outlet), minta, simpan };
}
const kunci = async (kini, titik, outlet = 'BIPM', opsi) => (await siapkan(wib(kini), titik, opsi).cari(outlet)).map(x => x.kunci.split(':')[0]).join();

// Hari raya: dua hari sebelumnya, besok, lalu harinya. Hari biasa tidak ada.
const raya = async kini => { const r = await siapkan(wib(kini), []).cari('XX'); return r.length ? r[0].isi[0] : ''; };
assert.equal(await raya('2026-12-22T10:00'), '');
assert.match(await raya('2026-12-23T00:30'), /^2 hari lagi Natal\. Selamat merayakan/);
assert.match(await raya('2026-12-24T10:00'), /^Besok Natal\./);
assert.match(await raya('2026-12-25T23:30'), /^Hari ini Natal\./);
assert.match(await raya('2027-03-08T10:00'), /^Hari ini Nyepi\./);
assert.match(await raya('2027-03-09T10:00'), /^Besok Idulfitri\./);

// Cuaca: menjelang hujan, panas terik dan jam pulang. Cuaca biasa, sudah hujan, atau malam: tidak dibahas.
const cerah = [['2027-02-10T07:00', 1, 28], ['2027-02-10T10:00', 1, 31], ['2027-02-10T13:00', 3, 32], ['2027-02-10T16:00', 3, 30], ['2027-02-10T19:00', 3, 28]];
const ganti = (jam, kode, suhu) => cerah.map(x => x[0].endsWith(jam) ? [x[0], kode, suhu] : x);
assert.equal(await kunci('2027-02-10T12:00', cerah), '');
assert.equal(await kunci('2027-02-10T11:30', ganti('13:00', 61, 29)), 'hujan');
assert.equal(await kunci('2027-02-10T13:30', ganti('13:00', 61, 29)), '');
assert.equal(await kunci('2027-02-10T12:30', ganti('13:00', 1, 34)), 'panas');
assert.equal(await kunci('2027-02-10T17:00', ganti('16:00', 63, 26)), 'pulang');
assert.equal(await kunci('2027-02-10T17:00', cerah), '');
assert.equal(await kunci('2027-02-10T05:00', ganti('07:00', 63, 26)), '');

// Peringatan dini hanya untuk outlet di dalam wilayahnya dan selama masih berlaku.
const dalam = '-6.0,106.6 -6.0,107.0 -6.5,107.0 -6.5,106.6 -6.0,106.6', luar = '-6.0,107.2 -6.0,107.6 -6.5,107.6 -6.5,107.2 -6.0,107.2';
const dini = { dari: '2027-02-10T11:00', sampai: '2027-02-10T14:00', poligon: dalam };
assert.equal(await kunci('2027-02-10T12:00', cerah, 'BIPM', { dini }), 'dini');
assert.equal(await kunci('2027-02-10T12:00', cerah, 'BIPM', { dini: { ...dini, poligon: luar } }), '');
assert.equal(await kunci('2027-02-10T15:00', cerah, 'BIPM', { dini }), '');

// Outlet yang belum terdaftar tidak memanggil BMKG. Jawaban disimpan, dan BMKG yang mati tidak dicoba terus-menerus.
const asing = siapkan(wib('2027-02-10T12:00'), cerah); await asing.cari('BIHQ'); assert.equal(asing.minta.length, 0);
const biasa = siapkan(wib('2027-02-10T12:00'), cerah); await Promise.all([biasa.cari('BIPM'), biasa.cari('BIPM')]); await biasa.cari('BIPM');
assert.equal(biasa.minta.length, 2, 'satu prakiraan dan satu daftar peringatan');
const mati = siapkan(wib('2027-02-10T12:00'), cerah, { gagal: true });
assert.equal((await mati.cari('BIPM')).length, 0); await mati.cari('BIPM'); assert.equal(mati.minta.length, 1);

// Semua isi memakai Bahasa Indonesia sopan dengan sumber BMKG, dan berkasnya terpasang di Home.
assert.equal((peduli.match(/SUMBER\]/g) || []).length, 4);
const home = await readFile('docs/index.html','utf8'), sapaan = await readFile('docs/home-sapaan.js','utf8'), tasks = await readFile('docs/home-tasks.js','utf8');
for (const f of ['home-peduli.js','home-sapaan.js','home-sapaan.css']) assert.ok(home.includes(f + '?v='), f);
assert.ok(home.indexOf('home-peduli.js?v=') < home.indexOf('home-sapaan.js?v='));
assert.match(home, /BI_HOME_SAPAAN\.pasang\(\)/); assert.match(home, /family=Nunito:wght@400;700/);
// Isi dari pengguna selalu ditulis sebagai teks, tidak pernah sebagai HTML.
assert.doesNotMatch(sapaan, /innerHTML|insertAdjacentHTML/);
// Jempol memberi tahu SOPi, juga bila gerakan dimatikan.
assert.match(tasks, /function jempol\(titik, besar\) \{\n\s*window\.dispatchEvent\(new CustomEvent\('bi:task-selesai'\)\);\n\s*if \(diam\(\)\) return;/);
assert.match(sapaan, /addEventListener\('bi:task-selesai'/);

console.log('Home greeting: holidays, BMKG weather, early warnings, caching and silent failure work as agreed.');
