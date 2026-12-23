/* Bahan sapaan SOPi di luar Task: hari raya dan cuaca di sekitar outlet.
   Cuaca dibaca langsung dari data terbuka BMKG dan disimpan di perangkat, jadi satu perangkat hanya sesekali memintanya.
   Bila BMKG tidak menjawab, SOPi cukup tidak membahas cuaca. */
(function () {
  'use strict';
  const WIB = 7 * 36e5, HARI = 864e5, SUMBER = 'Sumber: BMKG';
  const tgl = t => new Date(t + WIB).toISOString().slice(0, 10), jamWib = t => new Date(t + WIB).getUTCHours();

  /* ---------- Hari raya ----------
     Tanggal 2027 dari SKB 3 Menteri 15 September 2026. Perbarui setahun sekali setelah SKB tahun berikutnya terbit.
     [tanggal, nama, ucapan, ikon] */
  const RAYAKAN = 'Selamat merayakan buat yang merayakan, ya!', PERINGATI = 'Selamat memperingati buat yang memperingati, ya.';
  const RAYA = [
    ['2026-12-25', 'Natal', RAYAKAN, '🎄'], ['2027-01-01', 'Tahun Baru', 'Semoga tahun ini penuh kabar baik, ya!', '🎉'], ['2027-01-05', 'Isra Mikraj', PERINGATI, '🌙'],
    ['2027-02-06', 'Imlek', RAYAKAN, '🏮'], ['2027-03-08', 'Nyepi', RAYAKAN, '🙏'], ['2027-03-10', 'Idulfitri', RAYAKAN, '🌙'], ['2027-03-26', 'Wafat Yesus Kristus', PERINGATI, '🙏'],
    ['2027-03-28', 'Paskah', RAYAKAN, '🌷'], ['2027-05-01', 'Hari Buruh', 'Terima kasih untuk kerja kerasmu!', '💪'], ['2027-05-06', 'Kenaikan Yesus Kristus', PERINGATI, '🙏'],
    ['2027-05-17', 'Iduladha', RAYAKAN, '🌙'], ['2027-05-20', 'Waisak', RAYAKAN, '🙏'], ['2027-06-01', 'Hari Lahir Pancasila', 'Selamat memperingati, ya!', '🇮🇩'],
    ['2027-06-06', 'Tahun Baru Islam', RAYAKAN, '🌙'], ['2027-08-15', 'Maulid Nabi', PERINGATI, '🌙'], ['2027-08-17', 'Hari Kemerdekaan', 'Merdeka!', '🇮🇩'],
    ['2027-12-25', 'Natal', RAYAKAN, '🎄'], ['2027-12-26', 'Isra Mikraj', PERINGATI, '🌙']
  ];
  /* Disebut dua hari sebelumnya sampai harinya. Bila berdekatan, yang paling dekat. */
  function raya(kini) {
    const hari = Date.parse(tgl(kini)), r = RAYA.find(x => { const n = (Date.parse(x[0]) - hari) / HARI; return n >= 0 && n <= 2; });
    if (!r) return null;
    const n = (Date.parse(r[0]) - hari) / HARI;
    return { kunci: 'raya:' + r[0] + ':' + n, isi: [(n ? n === 1 ? 'Besok ' : '2 hari lagi ' : 'Hari ini ') + r[1] + '. ' + r[2], r[3]] };
  }

  /* ---------- Cuaca ----------
     Kode wilayah (kelurahan) BMKG tempat outlet berada. Outlet yang belum terdaftar tidak mendapat ucapan cuaca. */
  const WILAYAH = {
    BIPS: '31.71.07.1001', BISS: '31.71.07.1001', BIPM: '31.74.05.1002', BIPIM: '31.74.05.1002', BIKK: '31.74.01.1003', BICP: '31.73.02.1005',
    BILK: '31.74.03.1002', BIPR: '31.73.08.1006', BIMC: '32.76.06.1004', BIPWB: '32.75.04.1001', BITU: '36.71.04.1004'
  };
  const API = 'https://www.bmkg.go.id/publik/cuaca/', DINI = 'https://www.bmkg.go.id/alerts/nowcast/id';
  const baca = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (error) { return null; } };
  const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (error) { /* penyimpanan penuh atau diblokir */ } };
  const ambil = url => {
    const batal = new AbortController(), t = setTimeout(() => batal.abort(), 8000);
    return fetch(url, { signal: batal.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => { if (!r.ok) throw new Error('BMKG ' + r.status); return r.text(); }).finally(() => clearTimeout(t));
  };
  /* Isi simpanan dipakai selama masih baru. Sesudah gagal, tunggu 30 menit sebelum mencoba lagi. */
  const jalan = {};
  function simpanan(kunci, umur, muat) {
    const s = baca(kunci), lama = s ? Date.now() - s.t : Infinity;
    if (s && lama >= 0 && lama < (s.gagal ? 18e5 : umur)) return Promise.resolve(s.isi);
    if (jalan[kunci]) return jalan[kunci];
    return jalan[kunci] = muat().then(isi => { tulis(kunci, { t: Date.now(), isi: isi }); return isi; }, error => {
      console.warn('Cuaca SOPi: ' + error.message); tulis(kunci, { t: Date.now(), gagal: true, isi: null }); return null;
    }).finally(() => { delete jalan[kunci]; });
  }
  function urai(teks) {
    const d = JSON.parse(teks), l = d.lokasi || {}, titik = [];
    ((d.data || [])[0] || { cuaca: [] }).cuaca.forEach(h => h.forEach(x => {
      const at = Date.parse(String(x.local_datetime).replace(' ', 'T') + '+07:00'); if (at) titik.push({ at: at, kode: Number(x.weather), suhu: Number(x.t) });
    }));
    return { lat: Number(l.lat), lon: Number(l.lon), prov: String(l.provinsi || ''), titik: titik };
  }
  const prakiraan = kode => simpanan('bi_cuaca:' + kode, 3 * 36e5, () => ambil(API + kode).then(urai));

  /* Peringatan dini: judul menyebut provinsi, isinya poligon wilayah dan jam berlaku. */
  const bersih = s => s.replace(/<[^>]*>/g, '').trim();
  const tag = (x, n) => { const m = x.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')); return m ? bersih(m[1]) : ''; };
  function diDalam(lat, lon, poligon) {
    let d = false;
    for (let i = 0, j = poligon.length - 1; i < poligon.length; j = i++) {
      const [a, b] = poligon[i], [c, e] = poligon[j];
      if ((b > lon) !== (e > lon) && lat < (c - a) * (lon - b) / (e - b) + a) d = !d;
    }
    return d;
  }
  function dini(l) {
    const nama = l.prov.replace(/^DI |^DKI /, '').toLowerCase();
    if (!nama) return Promise.resolve([]);
    return simpanan('bi_cuaca_dini:' + nama, 6e5, () => ambil(DINI).then(rss => {
      const urls = (rss.match(/<item>[\s\S]*?<\/item>/g) || []).filter(x => tag(x, 'title').toLowerCase().includes(nama)).map(x => tag(x, 'link')).filter(u => u.startsWith(DINI + '/')).slice(0, 2);
      return Promise.all(urls.map(u => ambil(u).then(x => ({
        id: tag(x, 'identifier'), apa: tag(x, 'event'), dari: Date.parse(tag(x, 'effective')), sampai: Date.parse(tag(x, 'expires')),
        kena: (x.match(/<polygon>[\s\S]*?<\/polygon>/g) || []).some(p => diDalam(l.lat, l.lon, bersih(p).split(/\s+/).map(s => s.split(',').map(Number))))
      }))));
    })).then(x => x || []);
  }

  const HUJAN = [60, 61, 63, 80, 95, 97], hujan = x => !!x && HUJAN.includes(x.kode);
  /* Hanya yang berguna saat sudah di tempat kerja: menjelang hujan, panas terik, dan jam pulang (sore dan tutup toko). */
  function cuaca(l, kini) {
    const h = jamWib(kini), hari = tgl(kini), nanti = l.titik.find(x => x.at > kini && x.at - kini <= 3 * 36e5), tadi = l.titik.filter(x => x.at <= kini && kini - x.at < 3 * 36e5).pop();
    const dekat = [tadi, nanti].filter(Boolean).sort((a, b) => Math.abs(a.at - kini) - Math.abs(b.at - kini))[0];
    if ([16, 17, 18, 21, 22].includes(h)) return hujan(dekat) ? { kunci: 'pulang:' + hari + (h > 18 ? ':malam' : ''), isi: ['Di luar kemungkinan masih hujan. Kalau bisa, tunggu reda dulu. Hati-hati di jalan, ya!', '🌧️', SUMBER] } : null;
    if (h < 8 || h > 20) return null;
    if (hujan(nanti) && !hujan(tadi)) return { kunci: 'hujan:' + hari, isi: ['Sebentar lagi kemungkinan hujan. Yuk, siapkan keset dan cek lantai dekat pintu, biar tidak ada yang terpeleset.', '🌧️', SUMBER] };
    if (h >= 11 && h < 15 && dekat && dekat.suhu >= 33 && !hujan(dekat)) return { kunci: 'panas:' + hari, isi: ['Siang ini panas sekali. Jangan lupa minum air putih, ya!', '🥤', SUMBER] };
    return null;
  }
  /* Semua yang pantas disebut sekarang, yang paling mendesak lebih dulu. */
  function cari(outlet) {
    const kini = Date.now(), lain = [raya(kini)].filter(Boolean), kode = WILAYAH[outlet];
    if (!kode) return Promise.resolve(lain);
    return prakiraan(kode).then(l => {
      if (!l) return lain;
      return dini(l).then(d => {
        const p = d.find(x => x.kena && x.dari - kini <= 36e5 && kini < x.sampai);
        return [p && { kunci: 'dini:' + p.id, isi: ['Ada peringatan ' + (p.apa || 'cuaca ekstrem').toLowerCase() + '. Amankan dulu barang di area luar, ya.', '⚠️', SUMBER] }].concat(lain, cuaca(l, kini)).filter(Boolean);
      });
    }).catch(error => { console.warn('Cuaca SOPi: ' + error.message); return lain; });
  }
  window.BI_HOME_PEDULI = { cari: cari };
}());
