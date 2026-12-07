/*
 * OrderHub di BI-Space.
 * Halaman Order Hampers dulu dilayani Apps Script (HtmlService) dan memanggil server
 * lewat google.script.run. Sekarang HTML-nya ada di repo ini; Code.gs tetap di Apps Script
 * dan menerima panggilan yang sama lewat doPost ({ fn, args } -> { ok, result | error }).
 * File ini menyediakan google.script.run tiruan, jadi kode halaman tidak perlu diubah.
 */
(function (global) {
  'use strict';
  var config = global.BAKERZIN_CONFIG || {};
  var API_URL = config.ORDERHUB_API_URL || '';

  function callServer(fn, args) {
    if (!API_URL) return Promise.reject(new Error('ORDERHUB_API_URL belum diisi di config.js.'));
    return fetch(API_URL, {
      method: 'POST',
      // text/plain agar browser tidak mengirim preflight CORS ke Apps Script.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: fn, args: args }),
      redirect: 'follow'
    }).then(function (response) {
      if (!response.ok) throw new Error('Server OrderHub membalas HTTP ' + response.status + '.');
      return response.text();
    }).then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (error) {
        throw new Error('Balasan server OrderHub tidak terbaca. Pastikan Code.gs sudah memiliki doPost dan sudah di-deploy ulang.');
      }
      if (!data || data.ok !== true) throw new Error((data && data.error) || 'Server OrderHub gagal memproses permintaan.');
      return data.result;
    });
  }

  // Sama seperti google.script.run: tiap with...Handler mengembalikan runner baru.
  function runner(onSuccess, onFailure, userObject) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (fn) { return runner(fn, onFailure, userObject); };
        if (name === 'withFailureHandler') return function (fn) { return runner(onSuccess, fn, userObject); };
        if (name === 'withUserObject') return function (obj) { return runner(onSuccess, onFailure, obj); };
        if (typeof name !== 'string' || name === 'then' || name === 'toJSON') return undefined;
        return function () {
          var args = Array.prototype.slice.call(arguments);
          var work = name === 'getScriptUrl' ? Promise.resolve(new URL('order-hampers.html', location.href).href) : callServer(name, args);
          work.then(function (result) {
            if (onSuccess) onSuccess(result, userObject);
          }, function (error) {
            if (onFailure) onFailure(error instanceof Error ? error : new Error(String(error)), userObject);
            else console.error('OrderHub ' + name + ':', error);
          });
        };
      }
    });
  }

  global.google = global.google || {};
  global.google.script = global.google.script || {};
  global.google.script.run = runner(null, null, undefined);

  // Pindah halaman User <-> Admin tetap di dalam frame BI-Space, dan alamat workspace ikut diperbarui
  // supaya muat ulang membuka halaman yang sama.
  global.orderHubOpen = function (page) {
    var url = new URL(page, location.href);
    try {
      var parent = global.parent;
      if (parent !== global && parent.location.origin === location.origin && parent.location.hash.indexOf('#form=') === 0) {
        var path = url.pathname + url.search;
        parent.history.replaceState(null, '', '#form=' + encodeURIComponent(path));
        var host = parent.document.querySelector('.report-frame');
        if (host) host.dataset.formUrl = path;
      }
    } catch (error) { /* parent tidak dapat diakses: cukup pindah halaman di frame ini. */ }
    location.href = url.href;
  };
  global.orderHubLegacyUrl = function (page) {
    return API_URL ? API_URL + (page ? '?page=' + encodeURIComponent(page) : '') : '';
  };
})(window);
