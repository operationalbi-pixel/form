/* OrderHub mengikuti dashboard BI-Space. Muat setelah tailwind-palette.js.
   Warna  : dasar 60/30 latar #f5f5f4 dan kartu putih, teks stone.
            Merah Boga (kelas maroon-*) hanya untuk aksi + New Order.
            Biru elektrik (kelas electric-*, --electric) untuk data: progress, angka terjual, tab aktif.
            Hijau tetap untuk centang / selesai. Merah-rose (belum ada / tolak) menjadi abu pudar.
            Keluarga warna lain menjadi stone.
   Sudut  : 8px kontrol/badge, 12px isi kartu, 20px kartu/tile/modal.
   Jarak  : kelipatan 4px; jarak antar-kartu 12px.
   Bayangan: kartu datar; hanya lapisan melayang (modal, menu) memakai xl/2xl. */
(function () {
  var tw = window.tailwind && window.tailwind.config;
  if (!tw) return;
  var ext = tw.theme.extend;
  var stone = ext.colors.stone;
  var faint = { 50: '#fafaf9', 100: '#f5f5f4', 200: '#e7e5e4', 300: '#d6d3d1', 400: '#a8a29e',
    500: '#a8a29e', 600: '#78716c', 700: '#57534e', 800: '#44403c', 900: '#44403c', 950: '#44403c' };
  ['blue', 'indigo', 'sky', 'cyan', 'teal', 'violet', 'purple', 'fuchsia', 'orange', 'amber', 'yellow', 'lime']
    .forEach(function (name) { ext.colors[name] = stone; });
  // Hijau tetap hijau: centang dan status selesai.
  // Biru elektrik untuk data (progress, angka terjual, tab aktif).
  ext.colors.electric = { 50: '#eef3ff', 100: '#dfe8ff', 200: '#c3d3ff', 300: '#9db6ff', 400: '#5f86ff',
    500: '#1f5bff', 600: '#1f5bff', 700: '#1647d6', 800: '#1238a8', 900: '#0e2b80', 950: '#0e2b80' };
  ext.colors.rose = faint; ext.colors.red = faint; ext.colors.pink = faint;
  ext.borderRadius = { sm: '4px', DEFAULT: '8px', md: '8px', lg: '8px', xl: '12px', '2xl': '20px', '3xl': '20px' };
  var layout = { 4: '12px', 5: '12px', 6: '12px', 8: '12px' };
  ext.gap = layout; ext.space = layout;
  ext.boxShadow = { sm: 'none', DEFAULT: 'none', md: 'none', lg: 'none', inner: 'none' };
})();
