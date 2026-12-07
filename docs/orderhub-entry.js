/* OrderHub: tautan langsung tanpa login BI-Space.
   orderhub.html membuka order-hampers.html?direct=1. Mode langsung disimpan per tab (sessionStorage),
   sehingga pindah ke halaman Admin tetap tidak dialihkan ke BI-Space. Admin tetap memakai PIN.
   Tanpa mode langsung, halaman dibuka di dalam BI-Space seperti form lainnya (workspace-entry.js). */
(function () {
  var asked = /[?&]direct=1(?:&|$)/.test(location.search);
  var direct = asked;
  try {
    if (asked) sessionStorage.setItem('orderhub_direct', '1');
    direct = direct || sessionStorage.getItem('orderhub_direct') === '1';
  } catch (error) { /* storage diblokir: cukup parameter di alamat. */ }
  if (direct && window.top === window.self) {
    document.documentElement.classList.add('orderhub-direct');
    return;
  }
  document.write('<script src="workspace-entry.js?v=1"><\/script>');
})();
