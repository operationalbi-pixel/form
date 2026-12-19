(function () {
  'use strict';
  var STORAGE_KEY = 'bakerzin_dashboard_quick_menus_v4';
  var DEFAULT_MENUS = [];
  var MAX_MENUS = 3;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
      var map = {};
      map['&'] = '&' + 'amp;';
      map['<'] = '&' + 'lt;';
      map['>'] = '&' + 'gt;';
      map['"'] = '&' + 'quot;';
      map["'"] = '&#39;';
      return map[ch];
    });
  }

  function matchTaskIcon(titleNeedle, urlNeedle) {
    var tasks = (window.BAKERZIN_STATE && BAKERZIN_STATE.tasks) || [];
    var needles = (titleNeedle || '').toLowerCase().split('|').filter(Boolean);
    for (var i = 0; i < tasks.length; i++) {
      var t = tasks[i];
      var title = String(t.title || '').toLowerCase();
      var target = String(t.target || '').toLowerCase();
      var hit = needles.some(function (n) { return n && (title.indexOf(n) >= 0 || target.indexOf(n) >= 0); });
      if (!hit && urlNeedle) {
        hit = target.indexOf(String(urlNeedle).toLowerCase()) >= 0 || String(t.target || '').indexOf(urlNeedle) >= 0;
      }
      if (hit) {
        try {
          if (typeof taskIcon === 'function') return taskIcon(t);
        } catch (e) {}
        if (t.icon) return String(t.icon).toLowerCase().replace(/[^a-z0-9_]/g, '');
      }
    }
    return '';
  }

  function enrichMenuIcon(item) {
    if (!item) return item;
    var live = '';
    if (item.type === 'task' && item.taskId) {
      var task = ((window.BAKERZIN_STATE && BAKERZIN_STATE.tasks) || []).filter(function (t) { return t.id === item.taskId; })[0];
      if (task) {
        try { if (typeof taskIcon === 'function') live = taskIcon(task); } catch (e) {}
        if (!live && task.icon) live = String(task.icon).toLowerCase().replace(/[^a-z0-9_]/g, '');
      }
    } else if (item.type === 'page' && item.pageId) {
      var page = ((window.BAKERZIN_STATE && BAKERZIN_STATE.pages) || []).filter(function (p) { return p.id === item.pageId; })[0];
      if (page && page.icon) live = String(page.icon).toLowerCase().replace(/[^a-z0-9_]/g, '');
    } else if (item.type === 'static') {
      if (item.id === 'static:absensi-break') live = matchTaskIcon('absensi|break', 'absensibreak');
      else if (item.id === 'static:opening-closing') live = matchTaskIcon('opening|closing|checklist', '');
      else if (item.id === 'static:berita-acara') live = matchTaskIcon('berita acara|berita-acara', 'berita-acara');
      else if (item.id === 'static:stock-card') live = matchTaskIcon('stock card|stockcard', 'StockCard') || 'inventory_2';
      else if (item.id === 'static:lost-found') live = matchTaskIcon('lost|found|sabar', 'lost');
      else if (item.id === 'static:mpp') live = matchTaskIcon('mpp|uang tip', 'mpp-schedule');
      else if (item.id === 'static:sales') live = matchTaskIcon('sales|analisa', 'sales-analysis');
      else if (item.id === 'static:sosialisasi') live = matchTaskIcon('sosialisasi', 'sosialisasi');
      else if (item.id === 'static:showcase') live = matchTaskIcon('showcase', 'showcase');
      else if (item.id === 'static:chat') live = 'chat';
    }
    if (live) item.icon = live;
    return item;
  }

  function defaultMenus() {
    // Bawaan saat user belum menyusun menu: aplikasi yang bisa ia akses (lihat quickMenuTasks di index.html).
    if (typeof window.quickMenuTasks === 'function') {
      try {
        return window.quickMenuTasks().map(function (t) {
          var url = '';
          try { url = taskDestination(t).url; } catch (e) {}
          return enrichMenuIcon({ id: 'task:' + t.id, title: t.title || 'Tanpa judul', icon: 'link', type: 'task', taskId: t.id, url: url });
        });
      } catch (e) {}
    }
    return DEFAULT_MENUS.map(function (m) {
      return enrichMenuIcon({ id: m.id, title: m.title, icon: m.icon, type: m.type, url: m.url });
    });
  }

  function loadSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultMenus();
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return defaultMenus();
      return parsed.slice(0, MAX_MENUS).map(function (item) { return enrichMenuIcon(item); });
    } catch (e) {
      return defaultMenus();
    }
  }

  function saveMenus(menus) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(menus));
    } catch (e) {}
  }

  function resolveStaticUrl(item) {
    if (item.url) return item.url;
    var tasks = (window.BAKERZIN_STATE && BAKERZIN_STATE.tasks) || [];
    var match = tasks.filter(function (t) {
      var title = String(t.title || '').toLowerCase();
      return title.indexOf('opening') >= 0 || title.indexOf('closing') >= 0 || title.indexOf('checklist') >= 0;
    })[0];
    if (match && typeof taskDestination === 'function') {
      try { return taskDestination(match).url; } catch (e) {}
    }
    return 'index.html';
  }

  function catalog() {
    var items = [];
    var seen = {};
    function add(item) {
      if (!item || !item.id || seen[item.id]) return;
      seen[item.id] = true;
      items.push(item);
    }
    defaultMenus().forEach(add);
    var staticPages = [
      { id: 'static:chat', title: 'Pesan / Chat', icon: 'chat', type: 'static', url: 'chat.html?v=20260826-chat110' },
      { id: 'static:stock-card', title: 'Stock Card', icon: 'inventory_2', type: 'static', url: 'stock-card.html?v=20260915-stock-position-bg1' },
      { id: 'static:lost-found', title: 'Lost & Found', icon: 'search', type: 'static', url: 'lost-and-found.html' },
      { id: 'static:mpp', title: 'MPP', icon: 'calendar_month', type: 'static', url: 'mpp-schedule.html?v=20260913-fast-tip1' },
      { id: 'static:sales', title: 'Sales Analysis', icon: 'analytics', type: 'static', url: 'sales-analysis.html?v=20261201-ui1' },
      { id: 'static:sosialisasi', title: 'Sosialisasi', icon: 'campaign', type: 'static', url: 'sosialisasi.html' },
      { id: 'static:showcase', title: 'Showcase Log', icon: 'storefront', type: 'static', url: 'showcaselog.html' }
    ];
    staticPages.forEach(function (p) { add(enrichMenuIcon(p)); });
    var tasks = (window.BAKERZIN_STATE && BAKERZIN_STATE.tasks) || [];
    tasks.forEach(function (t) {
      var icon = 'link';
      try {
        if (typeof taskIcon === 'function') icon = taskIcon(t);
      } catch (e) {}
      var url = '';
      try {
        if (typeof taskDestination === 'function') url = taskDestination(t).url;
      } catch (e) {}
      add({
        id: 'task:' + t.id,
        title: t.title || 'Tanpa judul',
        icon: icon,
        type: 'task',
        taskId: t.id,
        url: url
      });
    });
    var pages = (window.BAKERZIN_STATE && BAKERZIN_STATE.pages) || [];
    pages.forEach(function (p) {
      add({
        id: 'page:' + p.id,
        title: p.title || 'Halaman',
        icon: p.icon || 'folder',
        type: 'page',
        pageId: p.id,
        url: ''
      });
    });
    return items;
  }

  function openItem(item) {
    if (item.type === 'page' && item.pageId && typeof navigate === 'function') {
      navigate('PAGE:' + item.pageId);
      return;
    }
    if (item.type === 'task' && item.taskId) {
      var task = ((window.BAKERZIN_STATE && BAKERZIN_STATE.tasks) || []).filter(function (t) { return t.id === item.taskId; })[0];
      if (task && typeof taskDestination === 'function') {
        var dest = taskDestination(task);
        if (dest && dest.url) {
          if (String(dest.attrs || '').indexOf('_blank') >= 0) window.open(dest.url, '_blank');
          else window.location.href = dest.url;
          return;
        }
      }
    }
    var url = item.type === 'static' ? resolveStaticUrl(item) : item.url;
    if (url) window.location.href = url;
  }

  function renderGrid() {
    var menus = loadSaved();
    var html = '<section class="qm-section"><div class="qm-head"><h2>Menu cepat</h2>';
    html += '<button type="button" class="qm-edit" id="qmEdit" aria-label="Ubah menu cepat" title="Ubah menu cepat"><span class="material-symbols-rounded" aria-hidden="true">edit</span></button></div>';
    html += menus.length ? '<div class="qm-grid">' : '<p class="qm-empty">Belum ada menu yang dipilih.</p>';
    menus.forEach(function (item, index) {
      html += '<button type="button" class="qm-item" data-qm-index="' + index + '">';
      html += '<span class="material-symbols-rounded qm-icon" aria-hidden="true">' + esc(item.icon || 'link') + '</span>';
      html += '<span class="qm-label">' + esc(item.title) + '</span></button>';
    });
    return html + (menus.length ? '</div>' : '') + '</section>';
  }

  function ensureStyles() {
    if (!document.getElementById('qm-material-icons')) {
      var link = document.createElement('link');
      link.id = 'qm-material-icons';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0,0&display=block';
      document.head.appendChild(link);
    }
    var oldStyle = document.getElementById('qm-styles');
    if (oldStyle) oldStyle.remove();
    var style = document.createElement('style');
    style.id = 'qm-styles';
    style.textContent = [
      '.qm-section{margin:0 0 20px}',
      '.qm-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 8px}',
      '.qm-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
      '.qm-item{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:84px;padding:10px 6px;border:0;border-radius:14px;background:#fff;cursor:pointer;font:inherit;text-align:center}',
      '.qm-icon.material-symbols-rounded{font-family:"Material Symbols Rounded";font-weight:normal;font-style:normal;font-size:24px;line-height:1;letter-spacing:normal;text-transform:none;display:inline-block;white-space:nowrap;word-wrap:normal;direction:ltr;font-feature-settings:"liga";-webkit-font-feature-settings:"liga";-webkit-font-smoothing:antialiased;color:var(--red,#c8102e);font-variation-settings:"FILL" 0,"wght" 400,"GRAD" 0,"opsz" 24}',
      '.qm-label{font-size:12px;font-weight:600;color:#1c1917;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}',
      '#qmModal{box-sizing:border-box;width:min(400px,calc(100% - 32px));margin:auto;padding:22px;border:0;border-radius:16px;background:#fff;color:#1c1917;box-shadow:0 20px 48px rgba(28,25,23,.24)}',
      '#qmModal::backdrop{background:rgba(28,25,23,.48)}',
      '#qmModal h2{margin:0;font-size:18px;font-weight:700;letter-spacing:-.01em}',
      '#qmModal p{margin:6px 0 12px;font-size:13.5px;color:#57534e}',
      '#qmModalBody{max-height:min(380px,50vh);margin:0 -8px;overflow-y:auto;outline:0!important;scrollbar-width:thin}',
      '#qmModal label{display:flex;align-items:center;gap:12px;min-height:44px;margin:0;padding:0 8px;border-radius:10px;font-size:14px;font-weight:500;cursor:pointer}',
      '#qmModal label:hover{background:#f5f5f4}',
      '#qmModal label .material-symbols-rounded{flex:none;font-size:21px;color:#c8102e}',
      '#qmModal label input{flex:none;width:18px;height:18px;min-height:0!important;margin:0 0 0 auto;accent-color:#c8102e}',
      '#qmModal label.off{opacity:.45;cursor:default}',
      '#qmModal .qm-ok{display:block;height:40px;margin:16px 0 0 auto;padding:0 22px;border:0;border-radius:20px;background:#c8102e;color:#fff;font-size:13.5px;font-weight:600;cursor:pointer}'
    ].join('');
    document.head.appendChild(style);
  }

  function ensureModal() {
    if (document.getElementById('qmModal')) return;
    var modal = document.createElement('dialog');
    modal.id = 'qmModal';
    modal.setAttribute('aria-labelledby', 'qmModalTitle');
    modal.innerHTML = '<h2 id="qmModalTitle">Menu cepat</h2><p id="qmModalCount" role="status"></p><div id="qmModalBody"></div><button type="button" class="qm-ok" id="qmModalClose" autofocus>Selesai</button>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.close();
    });
    document.getElementById('qmModalClose').onclick = function () { modal.close(); };
  }

  // Centang langsung tersimpan dan terlihat. Pilihan keempat terkunci sampai salah satu dilepas.
  function openPicker() {
    ensureModal();
    var body = document.getElementById('qmModalBody');
    var items = catalog();
    loadSaved().forEach(function (menu) {
      if (!items.some(function (item) { return item.id === menu.id; })) items.unshift(menu);
    });
    body.innerHTML = items.map(function (item, index) {
      return '<label><span class="material-symbols-rounded" aria-hidden="true">' + esc(item.icon || 'link') + '</span><span>' + esc(item.title) + '</span><input type="checkbox" data-qm-pick="' + index + '"></label>';
    }).join('') || '<p>Tidak ada menu tersedia.</p>';
    function sync() {
      var ids = loadSaved().map(function (menu) { return menu.id; });
      body.querySelectorAll('[data-qm-pick]').forEach(function (box) {
        box.checked = ids.indexOf(items[Number(box.getAttribute('data-qm-pick'))].id) >= 0;
        box.disabled = !box.checked && ids.length >= MAX_MENUS;
        box.parentNode.classList.toggle('off', box.disabled);
      });
      document.getElementById('qmModalCount').textContent = ids.length + ' dari ' + MAX_MENUS + ' dipilih';
    }
    body.onchange = function (e) {
      var item = items[Number(e.target.getAttribute('data-qm-pick'))];
      if (!item) return;
      var menus = loadSaved().filter(function (menu) { return menu.id !== item.id; });
      if (e.target.checked) menus.push(item);
      saveMenus(menus.slice(0, MAX_MENUS));
      injectGrid(true);
      sync();
    };
    sync();
    document.getElementById('qmModal').showModal();
  }

  function wireGrid(root) {
    if (!root) return;
    root.querySelectorAll('.qm-item').forEach(function (btn) {
      btn.onclick = function () {
        var item = loadSaved()[Number(btn.getAttribute('data-qm-index'))];
        if (item) openItem(item);
      };
    });
    var edit = root.querySelector('#qmEdit');
    if (edit) edit.onclick = openPicker;
  }

  function injectGrid(force) {
    var workspace = document.getElementById('workspace');
    // A queued dashboard render can fire after a form iframe replaces the dashboard.
    if (!workspace || workspace.querySelector('.report-frame') || document.getElementById('app')?.classList.contains('report-open')) return;
    ensureStyles();
    ensureModal();
    // Dashboard bento: menu cepat mengisi kotaknya sendiri.
    var slot = workspace.querySelector('#bentoQuick');
    if (slot) {
      slot.innerHTML = renderGrid();
      wireGrid(slot.querySelector('.qm-section'));
      return;
    }
    var existing = workspace.querySelector('.qm-section');
    var news = workspace.querySelector('#dashboardNews') || workspace.querySelector('.dashboard-news');
    if (!force && existing) {
      wireGrid(existing);
      return;
    }
    var html = renderGrid();
    if (existing) {
      existing.outerHTML = html;
    } else if (news) {
      news.insertAdjacentHTML('afterend', html);
    } else if (window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard') {
      var hero = workspace.querySelector('.dashboard-hero');
      if (hero) hero.insertAdjacentHTML('afterend', html);
      else workspace.insertAdjacentHTML('afterbegin', html);
    } else {
      return;
    }
    wireGrid(workspace.querySelector('.qm-section'));
  }

  function hookRenderPage() {
    if (typeof window.renderPage !== 'function') return false;
    if (window.renderPage.__qmHooked) return true;
    var original = window.renderPage;
    window.renderPage = function () {
      var result = original.apply(this, arguments);
      try {
        if (window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard') {
          setTimeout(function () { injectGrid(true); }, 0);
        }
      } catch (e) {}
      return result;
    };
    window.renderPage.__qmHooked = true;
    return true;
  }

  function boot() {
    ensureStyles();
    if (!hookRenderPage()) {
      setTimeout(boot, 200);
      return;
    }
    if (window.BAKERZIN_STATE && BAKERZIN_STATE.page === 'dashboard') {
      injectGrid(true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 300); });
  } else {
    setTimeout(boot, 300);
  }
})();
