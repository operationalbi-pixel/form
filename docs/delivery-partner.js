/*
 * Delivery Partner Portal: tab Pickup Set For Kurir untuk mitra ekspedisi, tanpa login.
 * Tampilannya memakai orderhub-pickup.js dan orderhub-pickup.css yang sama dengan halaman Admin.
 * File ini hanya menyiapkan yang biasanya disediakan halaman Admin:
 *   - kode rahasia dari alamat (#k=KODE) dipakai di tempat sesi Admin;
 *   - google.script.run tiruan yang meneruskan panggilan ke fungsi partner* di server OrderHub:
 *       getPickupSet(kode)                 -> partnerGetPickupSet(kode)
 *       savePickupAwb(order, ids, awb, k)  -> partnerSavePickupAwb(kode, order, ids, awb)
 *       savePickupStatus(order, ids, p, k) -> partnerSavePickupStatus(kode, order, ids, p)
 *     Fungsi lain (aturan pickup, detail pesanan) tidak tersedia di halaman ini.
 *   - pengganti kosong untuk popup detail Delivery Set, yang tidak ada di halaman ini.
 * Server memeriksa kode di setiap panggilan; kolom yang tidak perlu dilihat ekspedisi sudah dikosongkan di sana.
 */
(function (global) {
  'use strict';
  var config = global.BAKERZIN_CONFIG || {};
  var API_URL = config.ORDERHUB_API_URL || '';
  var ROUTE = {
    getPickupSet: function (a) { return ['partnerGetPickupSet', [a[0]]]; },
    savePickupAwb: function (a) { return ['partnerSavePickupAwb', [a[3], a[0], a[1], a[2]]]; },
    savePickupStatus: function (a) { return ['partnerSavePickupStatus', [a[3], a[0], a[1], a[2]]]; }
  };

  // Kode dibaca dari bagian # supaya tidak ikut terkirim ke server GitHub Pages atau ke situs lain.
  function readKey() {
    var m = /(?:^|[#&])k=([A-Za-z0-9_-]{24,128})(?:&|$)/.exec(location.hash || '');
    return m ? m[1] : '';
  }
  global.adminSessionToken = readKey();

  function callServer(fn, args) {
    if (!API_URL) return Promise.reject(new Error('Alamat server belum diatur.'));
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args }),
      redirect: 'follow'
    }).then(function (r) {
      if (!r.ok) throw new Error('Server membalas HTTP ' + r.status + '.');
      return r.text();
    }).then(function (text) {
      var d; try { d = JSON.parse(text); } catch (e) { throw new Error('Balasan server tidak terbaca.'); }
      if (!d || d.ok !== true) throw new Error((d && d.error) || 'Server gagal memproses permintaan.');
      return d.result;
    });
  }

  function runner(onSuccess, onFailure) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (fn) { return runner(fn, onFailure); };
        if (name === 'withFailureHandler') return function (fn) { return runner(onSuccess, fn); };
        if (name === 'withUserObject') return function () { return runner(onSuccess, onFailure); };
        if (typeof name !== 'string' || name === 'then' || name === 'toJSON') return undefined;
        return function () {
          var route = ROUTE[name], work = route ? callServer.apply(null, route([].slice.call(arguments))) : Promise.reject(new Error('Tidak tersedia di halaman ini.'));
          work.then(function (res) { if (onSuccess) onSuccess(res); }, function (err) { if (onFailure) onFailure(err instanceof Error ? err : new Error(String(err))); });
        };
      }
    });
  }
  global.google = { script: { run: runner(null, null) } };

  // Pemberitahuan kecil di bawah layar, pengganti showNotification halaman Admin.
  global.showNotification = function (title, message) {
    var e = document.getElementById('dp-toast'); if (!e) return;
    e.textContent = title + (message ? ': ' + message : '');
    e.classList.add('is-on'); clearTimeout(global.showNotification.t);
    global.showNotification.t = setTimeout(function () { e.classList.remove('is-on'); }, 3600);
  };

  // Popup detail Delivery Set tidak ada di halaman ini: klik baris tidak membuka apa-apa.
  global.mfRows = []; global.mfSession = ''; global.mfRequest = 0; global.mfPending = false; global.mfLoadedAt = 0;
  global.sortManifest = global.updateManifestBadge = global.openManifestDetail = function () {};

  function start() {
    if (!global.adminSessionToken) {
      document.getElementById('pickup-set').innerHTML = '<div class="pk-card dp-msg"><span class="material-icons" aria-hidden="true">link_off</span><h2>Link belum lengkap</h2><p>Buka halaman ini dari link yang diberikan Bakerzin.</p></div>';
      return;
    }
    if (global.OH_PICKUP) global.OH_PICKUP.load(true);
  }
  // Ditunda satu putaran supaya orderhub-pickup.js sudah memasang menu dan dialognya.
  document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); });
  addEventListener('hashchange', function () { location.reload(); });
})(window);
