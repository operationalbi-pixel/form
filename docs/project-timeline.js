(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { user:null, projects:[], archives:[], published:new Set(), selected:'', draft:null, busy:false, month:new Date(new Date().getFullYear(),new Date().getMonth(),1), highlighted:'' };
  function token() { try { return localStorage.getItem('bakerzin_session') || ''; } catch (error) { return ''; } }
  async function call(action, args) {
    const response = await BAKERZIN_API.call(action, [token()].concat(args || []));
    if (!response || !response.ok) throw new Error(response && response.error || 'Server tidak merespons.');
    return response.data;
  }
  function icon(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    const path = document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('d',paths); svg.appendChild(path); return svg;
  }
  // Notifikasi kecil di kanan bawah, sama seperti di halaman Approval Berita Acara.
  function message(text, error) {
    const toast = make('div','toast' + (error ? ' toast-error' : ''));
    toast.append(icon(error ? 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.2 5h2.4v7h-2.4zM12 15.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z' : 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.5L6 12l1.700-1.700 2.8 2.8 5.800-5.800L18 9z'),make('span','',text));
    $('toast-container').appendChild(toast);
    setTimeout(() => toast.classList.add('show'),10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(),300); },error ? 6000 : 3000);
  }
  function key(row) { return JSON.stringify([row.name, row.outlet]); }
  function dateLabel(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return 'Tanggal belum tersedia';
    const parts = value.split('-').map(Number);
    return new Date(Date.UTC(parts[0],parts[1]-1,parts[2])).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  }
  function make(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; }
  function dateKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
  }
  function calendarDays(month) {
    const first = new Date(month.getFullYear(),month.getMonth(),1);
    const offset = (first.getDay()+6)%7;
    const count = Math.ceil((offset + new Date(month.getFullYear(),month.getMonth()+1,0).getDate())/7)*7;
    return Array.from({length:count},(_,i) => new Date(month.getFullYear(),month.getMonth(),1-offset+i));
  }
  function setMonth(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return;
    const [year,month] = value.split('-').map(Number);
    state.month = new Date(year,month-1,1);
  }
  function parseDay(value) { const p = value.split('-').map(Number); return new Date(p[0],p[1]-1,p[2]); }
  function dayDiff(a,b) { return Math.round((parseDay(b) - parseDay(a)) / 864e5); }
  function validDay(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || ''); }
  function endOf(row) { return validDay(row.end) && row.end >= row.start ? row.end : row.start; }
  function isLate(row) { return !$('archive-toggle').checked && validDay(row.start) && endOf(row) < dateKey(new Date()) && row.status !== 'Done' && row.status !== 'Cancel'; }
  function tone(row) { return row.status === 'Done' ? 'done' : row.status === 'Cancel' ? 'cancel' : isLate(row) ? 'late' : row.status === 'On Progress' ? 'progress' : 'pending'; }
  function rangeLabel(row, withYear) {
    if (!validDay(row.start)) return 'Belum ada tanggal';
    const a = parseDay(row.start), b = parseDay(endOf(row)), year = withYear || b.getFullYear() !== new Date().getFullYear() ? ' ' + b.getFullYear() : '';
    const month = d => d.toLocaleDateString('id-ID',{month:'short'});
    if (+a === +b) return a.getDate() + ' ' + month(a) + year;
    if (a.getFullYear() !== b.getFullYear()) return a.getDate() + ' ' + month(a) + ' ' + a.getFullYear() + ' – ' + b.getDate() + ' ' + month(b) + ' ' + b.getFullYear();
    return a.getDate() + (a.getMonth() === b.getMonth() ? '' : ' ' + month(a)) + '–' + b.getDate() + ' ' + month(b) + year;
  }
  // Satu kegiatan digambar sebagai satu batang per minggu, jadi kegiatan beberapa hari terlihat menyambung.
  function renderCalendar(rows) {
    $('calendar-month').textContent = state.month.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
    const grid = $('calendar-grid'); grid.replaceChildren();
    const today = dateKey(new Date()), days = calendarDays(state.month).map(dateKey);
    for (let w = 0; w < days.length; w += 7) {
      const week = days.slice(w,w+7), node = make('div','cal-week'), lanes = [];
      week.forEach((day,i) => {
        const cell = make('div','cal-day'); cell.style.gridColumn = i+1;
        if (Number(day.slice(5,7)) !== state.month.getMonth()+1) cell.classList.add('outside');
        if (day === state.highlighted) cell.classList.add('highlighted');
        const number = make('span','',String(Number(day.slice(8)))); if (day === today) number.className = 'today';
        cell.appendChild(number); node.appendChild(cell);
      });
      rows.map((row,index) => ({row,index})).filter(x => validDay(x.row.start) && x.row.start <= week[6] && endOf(x.row) >= week[0])
        .sort((a,b) => a.row.start.localeCompare(b.row.start) || endOf(b.row).localeCompare(endOf(a.row))).forEach(({row,index}) => {
          const from = Math.max(0,dayDiff(week[0],row.start)), to = Math.min(6,dayDiff(week[0],endOf(row)));
          let lane = lanes.findIndex(last => last < from); if (lane < 0) lane = lanes.length; lanes[lane] = to;
          const bar = make('button','cal-bar tone-' + tone(row),row.todo); bar.type = 'button';
          bar.title = row.todo + ', ' + rangeLabel(row) + (row.pic ? ', ' + row.pic : '');
          if (row.start < week[0]) bar.classList.add('from-before'); if (endOf(row) > week[6]) bar.classList.add('goes-on');
          bar.style.gridColumn = (from+1) + ' / ' + (to+2); bar.style.gridRow = lane+2;
          bar.addEventListener('click',() => { state.highlighted = row.start; setMonth(row.start); render(); const target = $('activity-row-'+index); if (target) target.scrollIntoView({block:'nearest'}); });
          node.appendChild(bar);
        });
      node.style.setProperty('--lanes',lanes.length); grid.appendChild(node);
    }
  }
  const STATUSES = [['Pending','Pending'],['On Progress','In Progress'],['Done','Done'],['Cancel','Cancel']];
  function statusLabel(value) { const found = STATUSES.find(item => item[0] === value); return found ? found[1] : 'Pending'; }
  function statusClass(value) { return value === 'Done' ? 'status-done' : value === 'Cancel' ? 'status-cancel' : value === 'On Progress' ? 'status-progress' : 'status-pending'; }
  // Status bisa diganti langsung dari baris: tampilan berubah seketika, lalu disimpan; jika gagal dikembalikan.
  function statusSelect(row) {
    const select = make('select','status-select ' + statusClass(row.status || 'Pending'));
    select.setAttribute('aria-label','Status ' + row.todo);
    STATUSES.forEach(item => { const option = make('option','',item[1]); option.value = item[0]; select.appendChild(option); });
    select.value = row.status || 'Pending';
    select.addEventListener('change',async () => {
      const previous = row.status || 'Pending', next = select.value;
      select.className = 'status-select ' + statusClass(next); select.disabled = true;
      try {
        await call('projectTimelineSave',[{ id:row.id, name:row.name, outlet:row.outlet, start:row.start, end:row.end || row.start, todo:row.todo, pic:row.pic, note:row.note, status:next }]);
        row.status = next; message('Status "' + row.todo + '" menjadi ' + statusLabel(next) + '.');
        render();
      } catch (error) {
        select.value = previous; select.className = 'status-select ' + statusClass(previous);
        message('Status belum tersimpan: ' + error.message,true);
      } finally { select.disabled = false; }
    });
    return select;
  }
  // Publish menampilkan kegiatan di kalender Beranda semua outlet dan BIHQ. Klik lagi untuk menariknya kembali.
  function publishButton(row) {
    const button = make('button','publish-button');
    button.type = 'button';
    const paint = () => {
      const on = state.published.has(row.id);
      button.classList.toggle('on',on); button.setAttribute('aria-pressed',String(on));
      button.replaceChildren(icon(on ? 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14zm-8.6-1.6-2.9-2.9 1.4-1.4 1.5 1.5 3.9-3.9 1.4 1.4z' : 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14zm-8-8h2v3h3v2h-3v3h-2v-3H8v-2h3z'));
      button.title = on ? 'Published to Calendar. Klik untuk menarik kembali.' : 'Publish to Calendar';
      button.setAttribute('aria-label',(on ? 'Published to Calendar, klik untuk menarik kembali: ' : 'Publish to Calendar: ') + row.todo);
    };
    paint();
    if (!validDay(row.start)) { button.disabled = true; button.title = 'Tambahkan tanggal kegiatan sebelum Publish'; }
    button.addEventListener('click',async () => {
      const on = !state.published.has(row.id);
      button.disabled = true;
      try {
        await call('projectTimelinePublish',[row.id,on]);
        if (on) state.published.add(row.id); else state.published.delete(row.id);
        paint();
        message(on ? '"' + row.todo + '" tampil di kalender Beranda.' : '"' + row.todo + '" ditarik dari kalender Beranda.');
      } catch (error) { message((on ? 'Belum bisa Publish: ' : 'Belum bisa menarik: ') + error.message,true); }
      finally { button.disabled = false; }
    });
    return button;
  }
  function renderActivities(rows, archived) {
    const list = $('activity-list'); list.replaceChildren();
    $('empty-activities').hidden = !!rows.length;
    rows.forEach((row,index) => {
      const tr = make('tr','activity-row tone-' + tone(row)); tr.id = 'activity-row-'+index;
      if (row.start === state.highlighted) tr.classList.add('highlighted');
      tr.addEventListener('click',event => { if (event.target.closest('button, input, select')) return; state.highlighted = row.start; setMonth(row.start); render(); });
      const date = make('td','activity-date',rangeLabel(row));
      if (isLate(row)) date.appendChild(make('span','late-note','Terlambat ' + dayDiff(endOf(row),dateKey(new Date())) + ' hari'));
      const details = make('td','activity-details'); details.appendChild(make('strong','',row.todo));
      if (row.pic) details.appendChild(make('span','activity-pic',row.pic));
      if (row.note) details.appendChild(make('p','activity-note',row.note));
      const status = make('td','activity-status');
      if (archived) { const badge = make('span','status-badge',statusLabel(row.status)); badge.classList.add(statusClass(row.status)); status.appendChild(badge); }
      else status.appendChild(statusSelect(row));
      const publish = make('td','activity-publish');
      if (!archived && row.id) publish.appendChild(publishButton(row));
      tr.append(date,details,status,publish); list.appendChild(tr);
    });
  }
  const TONES = [['done','Done'],['progress','In Progress'],['late','Terlambat'],['pending','Pending'],['cancel','Cancel']];
  function statusBar(rows) {
    const bar = make('span','status-bar'); bar.setAttribute('aria-hidden','true');
    TONES.forEach(([name]) => { const n = rows.filter(row => tone(row) === name).length; if (n) { const part = make('i','tone-' + name); part.style.flexGrow = n; bar.appendChild(part); } });
    return bar;
  }
  // Lembar cetak: seluruh rentang Project dalam satu garis waktu mingguan, bukan kalender satu bulan.
  function renderPrint(rows, archived) {
    const sheet = $('print-sheet'); sheet.replaceChildren(); if (!rows.length) return;
    const dated = rows.filter(row => validDay(row.start)), first = rows[0];
    const head = make('header','ps-head'), title = make('div',''), sum = make('div','ps-sum');
    title.appendChild(make('h1','',first.name + (archived ? ' (arsip)' : '')));
    const from = dated.map(row => row.start).sort()[0], until = dated.map(endOf).sort().pop();
    title.appendChild(make('p','',first.outlet + (from ? ', ' + rangeLabel({start:from,end:until},true) : '')));
    const late = rows.filter(isLate).length;
    const line = make('p','',rows.filter(row => row.status === 'Done').length + ' dari ' + rows.length + ' kegiatan selesai');
    if (late) line.appendChild(make('b','',', ' + late + ' terlambat'));
    sum.append(line,statusBar(rows)); head.append(title,sum);
    const table = make('table','ps-table'), thead = make('thead',''), tr = make('tr',''), body = make('tbody','');
    [['','No'],['','Kegiatan'],['','PIC'],['','Tanggal'],['','Status']].forEach(([c,t]) => tr.appendChild(make('th',c,t)));
    const scale = make('th','ps-scale'); tr.appendChild(scale); thead.appendChild(tr);
    let begin = null, total = 1;
    if (from) {
      begin = parseDay(from); begin.setDate(begin.getDate() - (begin.getDay()+6)%7);
      total = (Math.floor(dayDiff(dateKey(begin),until)/7)+1)*7;
    }
    const at = value => dayDiff(dateKey(begin),value)/total*100, weeks = total/7, step = Math.max(1,Math.ceil(weeks/14));
    const ticks = make('div','ps-ticks');
    if (begin) for (let d = new Date(begin), last = -1, w = 0; w < weeks; w++, d.setDate(d.getDate()+7)) {
      if (w % step) continue;
      const tick = make('span','',String(d.getDate())); tick.style.left = w/weeks*100 + '%';
      if (d.getMonth() !== last) { tick.prepend(make('b','',d.toLocaleDateString('id-ID',{month:'short'}))); last = d.getMonth(); }
      ticks.appendChild(tick);
    }
    scale.appendChild(ticks);
    const today = dateKey(new Date()), showToday = begin && at(today) >= 0 && at(today) < 100;
    if (showToday) {
      const x = at(today) + 50/total, flag = make('span','ps-today','Hari ini, ' + rangeLabel({start:today}));
      flag.style.left = x + '%'; flag.style.transform = 'translateX(' + (x > 90 ? '-100%' : x < 10 ? '0' : '-50%') + ')';
      const stem = make('i','ps-now'); stem.style.left = x + '%'; ticks.append(stem,flag);
    }
    rows.forEach((row,index) => {
      const line = make('tr','tone-' + tone(row)), track = make('td','ps-track'), box = make('div','');
      box.style.setProperty('--week',100/weeks*step + '%');
      if (showToday) { const now = make('i','ps-now'); now.style.left = at(today) + 50/total + '%'; box.appendChild(now); }
      if (validDay(row.start)) { const bar = make('i','ps-bar'); bar.style.left = at(row.start) + '%'; bar.style.width = (dayDiff(row.start,endOf(row))+1)/total*100 + '%'; box.appendChild(bar); }
      track.appendChild(box);
      line.append(make('td','',String(index+1)),make('td','ps-name',row.todo),make('td','',row.pic),make('td','ps-date',validDay(row.start) ? rangeLabel(row) : '–'),make('td','ps-status',isLate(row) ? 'Terlambat' : statusLabel(row.status)),track);
      body.appendChild(line);
    });
    table.append(thead,body);
    const foot = make('footer','ps-foot'), key = make('span','');
    TONES.filter(([name]) => rows.some(row => tone(row) === name)).forEach(([name,label]) => { const item = make('span','ps-key tone-' + name,label); item.prepend(make('i','')); key.appendChild(item); });
    foot.append(key,make('span','','Dicetak ' + rangeLabel({start:today},true)));
    sheet.append(head,table,foot);
  }
  function getRows() { return $('archive-toggle').checked ? state.archives : state.projects; }
  // Pilihan Project berupa tab. Tab hanya dibuat ulang bila daftarnya berubah agar fokus dan posisi geser tidak hilang.
  let tabsSignature = null, centeredTab = '';
  function updateTabArrows() {
    const tabs = $('project-tabs'), overflow = tabs.scrollWidth > tabs.clientWidth + 2;
    $('tabs-prev').hidden = $('tabs-next').hidden = !overflow;
    $('tabs-prev').disabled = tabs.scrollLeft < 2;
    $('tabs-next').disabled = tabs.scrollLeft + tabs.clientWidth > tabs.scrollWidth - 2;
  }
  function centerActiveTab() {
    const tabs = $('project-tabs'), tab = tabs.querySelector('[aria-selected="true"]');
    if (tab) tabs.scrollLeft += tab.getBoundingClientRect().left - tabs.getBoundingClientRect().left - (tabs.clientWidth - tab.offsetWidth) / 2;
  }
  function selectProject(value, focus) {
    state.selected = value; state.highlighted = '';
    const first = selectedRows()[0]; if (first) setMonth(first.start);
    render();
    if (focus) { const tab = $('project-tabs').querySelector('[aria-selected="true"]'); if (tab) tab.focus(); }
  }
  function renderTabs() {
    const keys = new Map(), names = new Map(), tabs = $('project-tabs');
    getRows().forEach(row => { const k = key(row); if (!keys.has(k)) { keys.set(k,row); names.set(row.name,(names.get(row.name) || 0) + 1); } });
    if (state.draft && !$('archive-toggle').checked) keys.set(key(state.draft),state.draft);
    const entries = Array.from(keys.entries()).sort((a,b) => a[1].name.localeCompare(b[1].name,'id') || a[1].outlet.localeCompare(b[1].outlet,'id'));
    if (!keys.has(state.selected)) state.selected = entries.length ? entries[0][0] : '';
    const signature = JSON.stringify(entries.map(entry => entry[0]));
    if (signature !== tabsSignature) {
      tabsSignature = signature; centeredTab = '';
      tabs.replaceChildren(...entries.map(([value,row]) => {
        const label = names.get(row.name) > 1 ? row.name + ' · ' + row.outlet : row.name;
        const tab = make('button','project-tab'); tab.type = 'button'; tab.dataset.project = value;
        tab.title = [row.name,row.outlet].filter(Boolean).join(' · ');
        tab.setAttribute('role','tab'); tab.setAttribute('aria-controls','timeline');
        tab.appendChild(make('span','',label));
        tab.addEventListener('click',() => selectProject(value));
        return tab;
      }));
      if (!entries.length) tabs.appendChild(make('span','tabs-empty','Belum ada Project'));
    }
    const all = Array.from(tabs.querySelectorAll('.project-tab'));
    all.forEach((tab,index) => {
      const active = tab.dataset.project === state.selected, next = all[index+1];
      tab.setAttribute('aria-selected',String(active)); tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('before-active',!!next && next.dataset.project === state.selected);
    });
    updateTabArrows();
    if (centeredTab !== state.selected) { centeredTab = state.selected; centerActiveTab(); }
  }
  function selectedRows() { return getRows().filter(row => key(row) === state.selected).slice().sort((a,b) => (a.start || '').localeCompare(b.start || '') || a.todo.localeCompare(b.todo, 'id')); }
  function render() {
    renderTabs();
    const rows = selectedRows(); const first = rows[0]; const archived = $('archive-toggle').checked;
    const done = rows.filter(row => row.status === 'Done').length;
    $('tab-new-project').disabled = !state.user || state.busy;
    $('archive-button').disabled = archived || !state.user || !rows.length || state.busy;
    $('copy-project-button').disabled = !state.user || !rows.length || state.busy;
    const late = rows.filter(isLate).length;
    $('activity-percent').textContent = (rows.length ? Math.round(done / rows.length * 100) : 0) + '%';
    $('edit-table-button').hidden = archived;
    $('edit-table-button').disabled = !state.user || !(rows.length || draftSelected()) || state.busy;
    $('pdf-button').disabled = $('excel-button').disabled = !rows.length;
    $('activity-summary').textContent = done + ' dari ' + rows.length + ' selesai';
    $('activity-late').textContent = late ? late + ' terlambat' : '';
    $('activity-progress-fill').replaceChildren(statusBar(rows));
    renderPrint(rows,archived);
    $('archive-info').textContent = archived && first ? [first.archiveStatus,first.archiveNote].filter(Boolean).join(' · ') : '';
    $('archive-info').hidden = !$('archive-info').textContent;
    renderCalendar(rows); renderActivities(rows,archived);
  }
  async function load() {
    // Status Publish dimuat bersamaan; bila gagal, daftar tetap tampil dan tombol mulai dari Publish.
    const [data, published] = await Promise.all([call('projectTimelineBootstrap'),call('calendarPublished').catch(() => null)]);
    state.user = data.user; state.projects = data.projects || []; state.archives = data.archives || []; state.published = new Set(published && published.ids || []); render();
  }
  // Server menyimpan Project sebagai kumpulan kegiatan, jadi Project baru baru tersimpan bersama kegiatan pertamanya.
  function draftSelected() { return !!state.draft && !$('archive-toggle').checked && key(state.draft) === state.selected; }
  $('project-tabs').addEventListener('keydown',event => {
    const all = Array.from($('project-tabs').querySelectorAll('.project-tab'));
    const current = all.findIndex(tab => tab.dataset.project === state.selected);
    const target = all[{ArrowRight:current+1,ArrowLeft:current-1,Home:0,End:all.length-1}[event.key]];
    if (!target) return;
    event.preventDefault(); selectProject(target.dataset.project,true);
  });
  $('project-tabs').addEventListener('wheel',event => {
    const tabs = $('project-tabs');
    if (!event.deltaY || event.ctrlKey || tabs.scrollWidth <= tabs.clientWidth) return;
    event.preventDefault(); tabs.scrollBy({left:event.deltaY,behavior:'auto'});
  },{passive:false});
  $('project-tabs').addEventListener('scroll',updateTabArrows);
  window.addEventListener('resize',() => { updateTabArrows(); centerActiveTab(); });
  $('tabs-prev').addEventListener('click',() => $('project-tabs').scrollBy({left:-$('project-tabs').clientWidth*.7}));
  $('tabs-next').addEventListener('click',() => $('project-tabs').scrollBy({left:$('project-tabs').clientWidth*.7}));
  $('tab-new-project').addEventListener('click',() => openProjectDialog('create'));
  $('archive-toggle').addEventListener('change',() => { state.selected = ''; render(); });
  $('archive-button').addEventListener('click',async () => {
    const row = selectedRows()[0];
    if (!row || state.busy || $('archive-toggle').checked) return;
    if (!window.confirm('Arsipkan Project "' + row.name + '" untuk outlet ' + row.outlet + ' beserta seluruh kegiatannya?')) return;
    state.busy = true; $('archive-button').disabled = true;
    try {
      await call('projectTimelineArchive',[row.name,row.outlet]);
      state.selected = key(row);
      $('archive-toggle').checked = true;
      try { await load(); message('Project berhasil diarsipkan.'); }
      catch (error) { message('Project diarsipkan, tetapi daftar belum diperbarui. Muat ulang halaman. ' + error.message,true); }
    } catch (error) { message(error.message,true); }
    finally { state.busy = false; if (state.user) render(); }
  });
  function exportModel() {
    const rows = selectedRows(), dated = rows.filter(row => validDay(row.start)), done = rows.filter(row => row.status === 'Done').length, today = dateKey(new Date());
    const from = dated.length ? dated.map(row => row.start).sort()[0] : '', until = dated.length ? dated.map(endOf).sort().pop() : '';
    return { name:rows[0].name + ($('archive-toggle').checked ? ' (arsip)' : ''), outlet:rows[0].outlet, from:from, until:until, range:from ? rangeLabel({start:from,end:until},true) : '',
      today:today, todayLabel:rangeLabel({start:today}), todayFull:rangeLabel({start:today},true), done:done, late:rows.filter(isLate).length, percent:Math.round(done / rows.length * 100),
      rows:rows.map(row => ({ todo:row.todo, pic:row.pic, start:validDay(row.start) ? row.start : '', end:validDay(row.start) ? endOf(row) : '', date:validDay(row.start) ? rangeLabel(row) : '–', tone:tone(row), statusText:isLate(row) ? 'Terlambat' : statusLabel(row.status) })) };
  }
  [['pdf-button','pdf'],['excel-button','excel']].forEach(([id,kind]) => $(id).addEventListener('click',async () => {
    const button = $(id); if (button.classList.contains('working') || !selectedRows().length) return;
    button.classList.add('working'); button.setAttribute('aria-busy','true');
    try { await TimelineExport[kind](exportModel()); }
    catch (error) { message('File belum dapat diunduh: ' + error.message,true); }
    finally { button.classList.remove('working'); button.removeAttribute('aria-busy'); }
  }));
  // Edit Project: nama Project dan semua kegiatannya dalam satu tabel. Hanya yang berubah yang disimpan.
  const tableDialog = $('table-dialog'), FIELDS = ['todo','pic','start','end','status','note'];
  let editing = [], tableProject = null, tableSaving = false;
  const TRASH = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', UNDO = 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3';
  const isChanged = item => !item.deleted && FIELDS.some(name => item.inputs[name].value !== item.saved[name]);
  const newName = () => $('table-name').value.trim();
  const isRenamed = () => !!tableProject && newName() !== tableProject.name.trim();
  function tableInfo(text, error) { $('table-info').textContent = text; $('table-info').classList.toggle('form-error',!!error); }
  function refreshTable() {
    const changed = editing.filter(isChanged), added = changed.filter(item => !item.row).length, edited = changed.length - added, deleted = editing.filter(item => item.deleted).length;
    editing.forEach(item => item.tr.classList.toggle('changed',isChanged(item)));
    $('save-table').disabled = tableSaving || !(changed.length || deleted || isRenamed());
    if (!tableSaving) tableInfo([isRenamed() ? 'nama Project diubah' : '',added ? added + ' kegiatan baru' : '',edited ? edited + ' kegiatan diubah' : '',deleted ? deleted + ' kegiatan akan dihapus' : ''].filter(Boolean).join(', '));
  }
  function markDeleted(item, deleted) {
    item.deleted = deleted; item.tr.classList.toggle('deleted',deleted);
    FIELDS.forEach(name => { item.inputs[name].disabled = deleted; });
    const label = deleted ? 'Batal hapus' : 'Hapus'; item.remove.title = label;
    item.remove.setAttribute('aria-label',label + ' ' + (item.inputs.todo.value || 'kegiatan baru')); item.remove.replaceChildren(icon(deleted ? UNDO : TRASH));
  }
  function tableRow(row) {
    const labels = {todo:'Kegiatan',pic:'PIC',start:'Mulai',end:'Selesai',status:'Status',note:'Catatan'}, limits = {todo:1000,pic:200,note:2000};
    const item = {row:row,inputs:{},saved:{},tr:make('tr','')}, values = row || {};
    FIELDS.forEach(name => {
      const td = make('td','cell-' + name), input = make(name === 'status' ? 'select' : name === 'start' || name === 'end' ? 'input' : 'textarea','');
      if (input.tagName === 'INPUT') input.type = 'date';
      if (input.tagName === 'TEXTAREA') { input.rows = 1; input.maxLength = limits[name]; }
      if (name === 'status') STATUSES.forEach(([value,label]) => { const option = make('option','',label); option.value = value; input.appendChild(option); });
      input.value = name === 'status' ? values.status || 'Pending' : name === 'end' ? values.end || values.start || '' : values[name] || '';
      item.saved[name] = input.value; item.inputs[name] = input;
      input.setAttribute('aria-label',labels[name] + (name === 'todo' ? '' : ' ' + (values.todo || 'kegiatan baru'))); td.dataset.label = labels[name];
      if (name === 'status') { const paint = () => { input.className = 'status-select ' + statusClass(input.value); }; paint(); input.addEventListener('change',paint); }
      if (name === 'start') input.addEventListener('change',() => { if (input.value && (!item.inputs.end.value || item.inputs.end.value < input.value)) item.inputs.end.value = input.value; });
      ['input','change'].forEach(type => input.addEventListener(type,() => { input.removeAttribute('aria-invalid'); refreshTable(); }));
      td.appendChild(input); item.tr.appendChild(td);
    });
    if (!row) item.inputs.todo.placeholder = 'Nama kegiatan';
    const cell = make('td','cell-remove'); item.remove = make('button','remove-row'); item.remove.type = 'button';
    // Baris baru langsung hilang. Kegiatan yang sudah tersimpan hanya ditandai, dan baru dihapus saat Simpan.
    item.remove.addEventListener('click',() => {
      if (!item.row) { editing = editing.filter(other => other !== item); item.tr.remove(); refreshTable(); $('add-row').focus(); return; }
      markDeleted(item,!item.deleted); refreshTable();
    });
    cell.appendChild(item.remove); item.tr.appendChild(cell); markDeleted(item,false);
    editing.push(item); $('edit-rows').appendChild(item.tr);
    return item;
  }
  function addRow() {
    const item = tableRow(null); refreshTable();
    item.tr.scrollIntoView({block:'nearest'}); item.inputs.todo.focus();
  }
  function openTable() {
    const rows = selectedRows(), project = rows[0] || (draftSelected() ? state.draft : null);
    if (!project || state.busy || $('archive-toggle').checked) return;
    tableProject = {name:project.name,outlet:project.outlet}; $('table-name').value = project.name; $('table-name').removeAttribute('aria-invalid');
    editing = []; $('edit-rows').replaceChildren(); rows.forEach(tableRow);
    tableDialog.showModal();
    if (rows.length) { refreshTable(); tableDialog.focus(); } else addRow();
  }
  function closeTable() {
    if (tableSaving || ((isRenamed() || editing.some(item => item.deleted || isChanged(item))) && !window.confirm('Perubahan belum disimpan. Tutup tanpa menyimpan?'))) return;
    tableDialog.close();
    if (draftSelected()) message('Project "' + state.draft.name + '" belum tersimpan. Klik ikon edit untuk mengisi kegiatan pertamanya.');
  }
  // Mengembalikan pesan kesalahan nama Project, atau kosong bila nama boleh dipakai.
  function nameProblem(name, outlet, current) {
    if (!name) return 'Nama Project wajib diisi.';
    if (/^[=+\-@]/.test(name)) return 'Nama Project tidak boleh diawali =, +, -, atau @.';
    const same = value => value.trim().toLowerCase() === name.toLowerCase();
    return state.projects.concat(state.draft || []).some(row => row.outlet === outlet && row.name !== current && same(row.name)) ? 'Nama Project sudah digunakan.' : '';
  }
  function invalidField(item) {
    const v = item.inputs;
    if (!v.todo.value.trim()) return ['todo','Nama kegiatan wajib diisi.'];
    if (!validDay(v.start.value)) return ['start','Tanggal mulai wajib diisi.'];
    if (!validDay(v.end.value) || v.end.value < v.start.value) return ['end','Tanggal selesai tidak boleh sebelum tanggal mulai.'];
    const formula = ['todo','pic','note'].find(name => /^[=+\-@]/.test(v[name].value.trim()));
    return formula ? [formula,'Teks tidak boleh diawali =, +, -, atau @.'] : null;
  }
  $('edit-table-button').addEventListener('click',openTable);
  $('add-row').addEventListener('click',addRow);
  $('table-name').addEventListener('input',() => { $('table-name').removeAttribute('aria-invalid'); refreshTable(); });
  $('close-table').addEventListener('click',closeTable);
  $('cancel-table').addEventListener('click',closeTable);
  tableDialog.addEventListener('cancel',event => { event.preventDefault(); closeTable(); });
  // Nama Project disimpan lebih dulu, karena setiap kegiatan ikut menyimpan nama Project-nya.
  async function renameTableProject() {
    const name = newName(), old = tableProject.name, outlet = tableProject.outlet;
    if (draftSelected()) state.draft.name = name;
    else {
      await call('projectTimelineRename',[old,outlet,name]);
      state.projects.forEach(row => { if (row.name === old && row.outlet === outlet) row.name = name; });
    }
    tableProject.name = name; state.selected = key(tableProject);
  }
  $('table-form').addEventListener('submit',async event => {
    event.preventDefault(); if (tableSaving || state.busy) return;
    const changed = editing.filter(isChanged), deleted = editing.filter(item => item.deleted);
    const emptied = deleted.length > 0 && !changed.length && deleted.length === editing.filter(item => item.row).length, renamed = isRenamed() && !emptied;
    if (!changed.length && !deleted.length && !renamed) return;
    const badName = renamed && nameProblem(newName(),tableProject.outlet,tableProject.name);
    if (badName) { $('table-name').setAttribute('aria-invalid','true'); $('table-name').focus(); tableInfo(badName,true); return; }
    for (const item of changed) {
      const problem = invalidField(item);
      if (problem) { const input = item.inputs[problem[0]]; input.setAttribute('aria-invalid','true'); input.focus(); tableInfo(problem[1],true); return; }
    }
    if (emptied && !window.confirm('Semua kegiatan akan dihapus, jadi Project "' + tableProject.name + '" ikut hilang. Lanjutkan?')) return;
    tableSaving = state.busy = true; $('table-form').classList.add('saving'); $('table-name').readOnly = true; $('add-row').disabled = $('save-table').disabled = true;
    let count = 0, removed = 0, failure = null;
    try {
      if (renamed) { tableInfo('Menyimpan nama Project…'); await renameTableProject(); }
      for (const item of changed) {
        tableInfo('Menyimpan ' + (count+1) + ' dari ' + changed.length + '…');
        const values = {}; FIELDS.forEach(name => { values[name] = item.inputs[name].value; });
        const result = await call('projectTimelineSave',[Object.assign({id:item.row ? item.row.id : ''},tableProject,values)]);
        if (item.row) Object.assign(item.row,values);
        else {
          item.row = Object.assign({id:result.id,archiveStatus:'',archiveNote:''},tableProject,values);
          state.projects.push(item.row); state.draft = draftSelected() ? null : state.draft;
        }
        item.saved = values; count++;
      }
      for (const item of deleted) {
        tableInfo('Menghapus ' + (removed+1) + ' dari ' + deleted.length + '…');
        await call('projectTimelineDelete',[item.row.id]);
        state.projects = state.projects.filter(row => row !== item.row); editing = editing.filter(other => other !== item); item.tr.remove(); removed++;
      }
    } catch (error) { failure = error; }
    tableSaving = state.busy = false; $('table-form').classList.remove('saving'); $('table-name').readOnly = false; $('add-row').disabled = false; render();
    const result = [count ? count + ' kegiatan tersimpan' : '',removed ? removed + ' kegiatan dihapus' : ''].filter(Boolean).join(', ');
    if (failure) { refreshTable(); tableInfo((count || removed ? result + ', sisanya belum: ' : 'Belum tersimpan: ') + failure.message,true); return; }
    const stillDraft = draftSelected();
    tableDialog.close();
    message(stillDraft ? 'Project "' + state.draft.name + '" belum tersimpan. Klik ikon edit untuk mengisi kegiatan pertamanya.' : removed ? result + '.' : count ? count + ' kegiatan berhasil disimpan.' : 'Nama Project berhasil diubah.');
  });
  let projectAction = null;
  const projectForm = $('project-form');
  function openProjectDialog(operation) {
    const row = selectedRows()[0], archived = $('archive-toggle').checked, create = operation === 'create';
    if (!state.user || state.busy || (!create && !row)) return;
    const outlet = create ? state.user.outlet || (row || state.draft || {}).outlet || '' : row.outlet;
    projectAction = {operation:operation, name:create ? '' : row.name, outlet:outlet, archived:archived};
    projectForm.reset(); $('project-form-error').hidden = true;
    $('project-dialog-title').textContent = create ? 'Tambah Project' : 'Copy Project';
    projectForm.querySelector('[type=submit]').textContent = create ? 'Lanjut' : 'Simpan';
    $('project-dialog-help').hidden = create;
    $('project-dialog-help').textContent = create ? '' : 'Salin semua kegiatan ke Project aktif baru. Status kegiatan menjadi Pending.';
    if (!create && getRows().some(item => item.name === row.name && item.outlet !== row.outlet)) $('project-dialog-help').textContent += ' Project ini milik outlet ' + row.outlet + '.';
    projectForm.elements.name.value = create ? '' : row.name + ' - Copy';
    $('project-dialog').showModal(); projectForm.elements.name.focus();
  }
  $('copy-project-button').addEventListener('click',() => openProjectDialog('copy'));
  $('close-project-dialog').addEventListener('click',() => $('project-dialog').close());
  $('cancel-project-dialog').addEventListener('click',() => $('project-dialog').close());
  projectForm.addEventListener('submit',async event => {
    event.preventDefault(); if (!projectAction || state.busy) return;
    const action = projectAction, newName = projectForm.elements.name.value.trim();
    if (!newName) { $('project-form-error').textContent = 'Nama Project wajib diisi.'; $('project-form-error').hidden = false; return; }
    if (action.operation === 'create') {
      const problem = action.outlet ? nameProblem(newName,action.outlet,'') : 'Outlet akun ini belum diatur.';
      if (problem) { $('project-form-error').textContent = problem; $('project-form-error').hidden = false; return; }
      state.draft = {name:newName,outlet:action.outlet}; state.selected = key(state.draft); state.highlighted = ''; $('archive-toggle').checked = false;
      $('project-dialog').close(); render(); openTable(); return;
    }
    state.busy = true; const button = projectForm.querySelector('[type=submit]'); button.disabled = true; $('project-form-error').hidden = true;
    try {
      await call('projectTimelineCopy',[action.name,action.outlet,newName,action.archived]);
      state.selected = JSON.stringify([newName,action.outlet]); $('archive-toggle').checked = false; $('project-dialog').close();
      try { await load(); message('Project berhasil disalin.'); }
      catch (error) { message('Perubahan tersimpan, tetapi daftar belum diperbarui. Muat ulang halaman. ' + error.message,true); }
    } catch (error) { $('project-form-error').textContent = error.message; $('project-form-error').hidden = false; }
    finally { state.busy = false; button.disabled = false; if (state.user) render(); }
  });
  const projectMenu = $('project-menu');
  projectMenu.querySelectorAll('button').forEach(button => button.addEventListener('click',() => { projectMenu.open = false; }));
  document.addEventListener('click',event => { if (!projectMenu.contains(event.target)) projectMenu.open = false; });
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && projectMenu.open) { projectMenu.open = false; projectMenu.querySelector('summary').focus(); } });
  $('calendar-prev').addEventListener('click',() => { state.month = new Date(state.month.getFullYear(),state.month.getMonth()-1,1); render(); });
  $('calendar-next').addEventListener('click',() => { state.month = new Date(state.month.getFullYear(),state.month.getMonth()+1,1); render(); });
  $('calendar-today').addEventListener('click',() => { const today = new Date(); state.month = new Date(today.getFullYear(),today.getMonth(),1); state.highlighted = dateKey(today); render(); });
  if (!token()) { message('Sesi tidak tersedia. Silakan masuk melalui Form.',true); $('empty-activities').hidden = false; $('empty-activities').textContent = 'Silakan masuk untuk melihat Project.'; }
  else load().catch(error => { message(error.message,true); $('empty-activities').hidden = false; $('empty-activities').textContent = 'Project belum dapat dimuat.'; });
})();
