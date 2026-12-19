(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { user:null, projects:[], archives:[], selected:'', busy:false, month:new Date(new Date().getFullYear(),new Date().getMonth(),1), highlighted:'' };
  const form = $('activity-form');
  function token() { try { return localStorage.getItem('bakerzin_session') || ''; } catch (error) { return ''; } }
  async function call(action, args) {
    const response = await BAKERZIN_API.call(action, [token()].concat(args || []));
    if (!response || !response.ok) throw new Error(response && response.error || 'Server tidak merespons.');
    return response.data;
  }
  function message(text, error) { const node = $('message'); node.textContent = text; node.hidden = !text; node.classList.toggle('error', !!error); }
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
  function renderCalendar(rows) {
    $('calendar-month').textContent = state.month.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
    const grid = $('calendar-grid'); grid.replaceChildren();
    const today = dateKey(new Date());
    calendarDays(state.month).forEach(date => {
      const day = dateKey(date), cell = make('div','calendar-cell');
      if (date.getMonth() !== state.month.getMonth()) cell.classList.add('outside');
      if (day === state.highlighted) cell.classList.add('highlighted');
      const label = make('span','calendar-day',String(date.getDate()));
      if (day === today) label.classList.add('today');
      cell.appendChild(label);
      rows.forEach((row,index) => {
        if (!row.start || day < row.start || day > (row.end || row.start)) return;
        const bar = make('button','calendar-task', (row.status === 'Done' ? '✓ ' : '') + row.todo);
        bar.type = 'button'; bar.title = row.todo; bar.style.setProperty('--bar-color',row.status === 'Done' ? '#15803d' : '#44403c');
        bar.addEventListener('click',() => { state.highlighted = row.start; setMonth(row.start); render(); const target = document.getElementById('activity-row-'+index); if (target) target.scrollIntoView({block:'nearest'}); });
        cell.appendChild(bar);
      });
      grid.appendChild(cell);
    });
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
  function renderActivities(rows, archived) {
    const list = $('activity-list'); list.replaceChildren();
    $('empty-activities').hidden = !!rows.length;
    rows.forEach((row,index) => {
      const tr = make('tr','activity-row'); tr.id = 'activity-row-'+index;
      if (row.start === state.highlighted) tr.classList.add('highlighted');
      tr.addEventListener('click',event => { if (event.target.closest('button, input, select')) return; state.highlighted = row.start; setMonth(row.start); render(); });
      const number = make('td','',''); number.appendChild(make('span','activity-number',String(index+1)));
      const date = make('td','activity-date',dateLabel(row.start));
      if (row.end && row.end !== row.start) date.appendChild(make('div','activity-end','→ ' + dateLabel(row.end)));
      const details = make('td','activity-details'); details.appendChild(make('strong','',row.todo));
      if (row.pic) details.appendChild(make('span','activity-pic',row.pic));
      if (row.note) details.appendChild(make('p','activity-note',row.note));
      const status = make('td','');
      if (archived) {
        const badge = make('span','status-badge',statusLabel(row.status)); badge.classList.add(statusClass(row.status)); status.appendChild(badge);
      } else status.appendChild(statusSelect(row));
      const actions = make('td','activity-actions');
      if (!archived) { const edit = make('button','edit-activity','Edit'); edit.type = 'button'; edit.addEventListener('click',() => openDialog(row)); actions.appendChild(edit); }
      tr.append(number,date,details,status,actions); list.appendChild(tr);
    });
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
    $('print-project-title').textContent = first ? first.name + (archived ? ' · Arsip' : '') : 'Belum ada Project';
    const done = rows.filter(row => row.status === 'Done').length;
    const percentage = rows.length ? Math.round(done / rows.length * 100) : 0;
    $('new-button').disabled = archived || !state.user;
    $('new-project-button').disabled = $('tab-new-project').disabled = !state.user;
    $('archive-button').disabled = archived || !state.user || !rows.length || state.busy;
    $('copy-project-button').disabled = !state.user || !rows.length || state.busy;
    $('edit-project-button').disabled = archived || !state.user || !rows.length || state.busy;
    $('activity-summary').textContent = done + ' / ' + rows.length + ' selesai (' + percentage + '%)';
    $('activity-progress-fill').style.width = percentage + '%';
    $('archive-info').textContent = archived && first ? [first.archiveStatus,first.archiveNote].filter(Boolean).join(' · ') : '';
    $('archive-info').hidden = !$('archive-info').textContent;
    renderCalendar(rows); renderActivities(rows,archived);
  }
  async function load() {
    const data = await call('projectTimelineBootstrap');
    state.user = data.user; state.projects = data.projects || []; state.archives = data.archives || []; render();
  }
  function openDialog(row, newProject) {
    form.reset(); $('form-error').hidden = true;
    const first = selectedRows()[0];
    const values = row || { name:newProject ? '' : (first && first.name || ''), outlet:newProject ? (state.user.outlet || '') : (first && first.outlet || state.user.outlet || ''), status:'Pending' };
    ['id','name','outlet','start','end','todo','pic','note','status'].forEach(name => { form.elements[name].value = values[name] || (name === 'status' ? 'Pending' : ''); });
    $('outlet-field').hidden = !state.user.all;
    $('dialog-title').textContent = row ? 'Edit kegiatan' : (newProject ? 'Tambah Project' : 'Tambah kegiatan');
    $('dialog-help').hidden = !newProject;
    $('activity-dialog').showModal();
  }
  async function markDone(row, button) {
    button.disabled = true;
    try { await call('projectTimelineSave',[{id:row.id,markDone:true}]); await load(); message('Kegiatan ditandai selesai.'); }
    catch (error) { button.disabled = false; message(error.message,true); }
  }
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
  $('tab-new-project').addEventListener('click',() => openDialog(null,true));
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
  let projectAction = null;
  const projectForm = $('project-form');
  function openProjectDialog(operation) {
    const row = selectedRows()[0], archived = $('archive-toggle').checked;
    if (!row || state.busy || (operation === 'rename' && archived)) return;
    projectAction = {operation:operation, name:row.name, outlet:row.outlet, archived:archived};
    projectForm.reset(); $('project-form-error').hidden = true;
    $('project-dialog-title').textContent = operation === 'copy' ? 'Copy Project' : 'Edit Project';
    $('project-dialog-help').textContent = operation === 'copy' ? 'Salin semua kegiatan ke Project aktif baru. Status kegiatan menjadi Pending.' : 'Ubah nama Project untuk semua kegiatannya.';
    if (getRows().some(item => item.name === row.name && item.outlet !== row.outlet)) $('project-dialog-help').textContent += ' Project ini milik outlet ' + row.outlet + '.';
    projectForm.elements.name.value = operation === 'copy' ? row.name + ' - Copy' : row.name;
    $('project-dialog').showModal(); projectForm.elements.name.focus();
  }
  $('copy-project-button').addEventListener('click',() => openProjectDialog('copy'));
  $('edit-project-button').addEventListener('click',() => openProjectDialog('rename'));
  $('close-project-dialog').addEventListener('click',() => $('project-dialog').close());
  $('cancel-project-dialog').addEventListener('click',() => $('project-dialog').close());
  projectForm.addEventListener('submit',async event => {
    event.preventDefault(); if (!projectAction || state.busy) return;
    const action = projectAction, newName = projectForm.elements.name.value.trim();
    if (!newName) { $('project-form-error').textContent = 'Nama Project wajib diisi.'; $('project-form-error').hidden = false; return; }
    state.busy = true; const button = projectForm.querySelector('[type=submit]'); button.disabled = true; $('project-form-error').hidden = true;
    try {
      const args = [action.name,action.outlet,newName];
      if (action.operation === 'copy') args.push(action.archived);
      await call(action.operation === 'copy' ? 'projectTimelineCopy' : 'projectTimelineRename',args);
      state.selected = JSON.stringify([newName,action.outlet]); $('archive-toggle').checked = false; $('project-dialog').close();
      try { await load(); message(action.operation === 'copy' ? 'Project berhasil disalin.' : 'Nama Project berhasil diubah.'); }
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
  $('new-button').addEventListener('click',() => openDialog(null));
  $('new-project-button').addEventListener('click',() => openDialog(null,true));
  $('print-button').addEventListener('click',() => window.print());
  $('close-dialog').addEventListener('click',() => $('activity-dialog').close());
  $('cancel-dialog').addEventListener('click',() => $('activity-dialog').close());
  form.addEventListener('submit',async event => {
    event.preventDefault(); if (state.busy) return;
    const data = Object.fromEntries(new FormData(form).entries());
    if (!state.user.all) data.outlet = state.user.outlet;
    if (!data.end) data.end = data.start;
    state.busy = true; const button = form.querySelector('[type=submit]'); button.disabled = true; $('form-error').hidden = true;
    try {
      await call('projectTimelineSave',[data]); state.selected = JSON.stringify([data.name,data.outlet]); $('archive-toggle').checked = false; $('activity-dialog').close();
      try { await load(); message('Kegiatan berhasil disimpan.'); }
      catch (error) { message('Kegiatan tersimpan, tetapi daftar belum diperbarui. Muat ulang halaman. ' + error.message,true); }
    } catch (error) { $('form-error').textContent = error.message; $('form-error').hidden = false; }
    finally { state.busy = false; button.disabled = false; if (state.user) render(); }
  });
  if (!token()) { message('Sesi tidak tersedia. Silakan masuk melalui Form.',true); $('empty-activities').hidden = false; $('empty-activities').textContent = 'Silakan masuk untuk melihat Project.'; }
  else load().catch(error => { message(error.message,true); $('empty-activities').hidden = false; $('empty-activities').textContent = 'Project belum dapat dimuat.'; });
})();
