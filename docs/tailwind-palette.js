/* Palet 60-30-10 untuk halaman yang memakai Tailwind CDN.
   Muat tepat setelah https://cdn.tailwindcss.com. Keluarga warna dekoratif
   (biru, ungu, cyan, slate, gray) dipetakan ke stone (arang), merah/rose/pink ke
   maroon Bakerzin, oranye/kuning ke amber (status). Hijau tetap untuk status sukses. */
(function () {
  var stone = {
    50: '#fafaf9', 100: '#f5f5f4', 200: '#e7e5e4', 300: '#d6d3d1', 400: '#a8a29e',
    500: '#78716c', 600: '#57534e', 700: '#44403c', 800: '#292524', 900: '#1c1917', 950: '#1c1917'
  };
  var maroon = {
    50: '#fbf1f2', 100: '#fbf1f2', 200: '#f2d9dd', 300: '#f2d9dd', 400: '#9f172b',
    500: '#9f172b', 600: '#9f172b', 700: '#811326', 800: '#811326', 900: '#811326', 950: '#811326'
  };
  var amber = {
    50: '#fffbeb', 100: '#fffbeb', 200: '#fde68a', 300: '#fde68a', 400: '#b45309',
    500: '#b45309', 600: '#b45309', 700: '#b45309', 800: '#b45309', 900: '#b45309', 950: '#b45309'
  };
  var colors = {
    maroon: maroon,
    slate: stone, gray: stone, zinc: stone, neutral: stone, stone: stone,
    blue: stone, sky: stone, cyan: stone, indigo: stone, violet: stone, purple: stone, teal: stone, fuchsia: stone,
    red: maroon, rose: maroon, pink: maroon,
    orange: amber, yellow: amber, amber: amber
  };
  window.tailwind = window.tailwind || {};
  var current = window.tailwind.config || {};
  current.theme = current.theme || {};
  current.theme.extend = current.theme.extend || {};
  current.theme.extend.colors = Object.assign({}, current.theme.extend.colors || {}, colors);
  window.tailwind.config = current;
})();
