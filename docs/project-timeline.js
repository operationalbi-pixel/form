(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { user:null, projects:[], archives:[], selected:'', busy:false };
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
  const palette = [
    {line:'#203584'}, {line:'#2559a4'}, {line:'#00769a'},
    {line:'#087e7a'}, {line:'#47802c'}
  ];
  const timelineLevels = [68,12,25,70,60,10,40];
  function segmentLevel(index) { return timelineLevels[index % timelineLevels.length]; }
  function createTrack(rows, offset) {
    const track = make('div','timeline-track');
    track.style.setProperty('--count', rows.length);
    track.style.setProperty('--track-min', (rows.length * 220) + 'px');
    track.style.setProperty('--track-width', (rows.length * 248) + 'px');
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('timeline-path');
    svg.setAttribute('viewBox','0 0 ' + (rows.length * 248) + ' 80');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    rows.forEach((row, index) => {
      const color = palette[(offset + index) % palette.length].line;
      const start = index * 248, end = start + 248;
      const y1 = segmentLevel(offset + index), y2 = segmentLevel(offset + index + 1);
      const path = document.createElementNS(svg.namespaceURI,'path');
      path.setAttribute('d','M ' + start + ' ' + y1 + ' C ' + (start + 124) + ' ' + y1 + ', ' + (start + 124) + ' ' + y2 + ', ' + end + ' ' + y2);
      path.setAttribute('fill','none'); path.setAttribute('stroke',color); path.setAttribute('stroke-width','13');
      svg.appendChild(path);
      // Cut a pair of right-facing chevrons into the band, rotated with the curve.
      const t = .72, x = start + 248 * (1.5*t - 1.5*t*t + t*t*t);
      const y = y1 + (y2 - y1) * (3*t*t - 2*t*t*t);
      const dx = 248 * (1.5 - 3*t + 3*t*t), dy = (y2 - y1) * (6*t - 6*t*t);
      const direction = document.createElementNS(svg.namespaceURI,'path');
      direction.setAttribute('d','M -8 -7 L -1 0 L -8 7 M 0 -7 L 7 0 L 0 7');
      direction.setAttribute('transform','translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') rotate(' + (Math.atan2(dy,dx)*180/Math.PI).toFixed(2) + ')');
      direction.setAttribute('fill','none'); direction.setAttribute('stroke','#fff'); direction.setAttribute('stroke-width','3.5'); direction.setAttribute('stroke-linecap','round'); direction.setAttribute('stroke-linejoin','round');
      svg.appendChild(direction);
    });
    rows.forEach((row, index) => {
      const color = palette[(offset + index) % palette.length].line;
      const x = index * 248 + 124;
      const y = (segmentLevel(offset + index) + segmentLevel(offset + index + 1)) / 2;
      const outer = document.createElementNS(svg.namespaceURI,'circle');
      outer.setAttribute('cx',x); outer.setAttribute('cy',y); outer.setAttribute('r','17'); outer.setAttribute('fill','#fff');
      const node = document.createElementNS(svg.namespaceURI,'circle');
      node.setAttribute('cx',x); node.setAttribute('cy',y); node.setAttribute('r','12');
      node.setAttribute('fill',row.status === 'Done' ? '#15803d' : '#fff');
      node.setAttribute('stroke',row.status === 'Done' ? '#15803d' : color); node.setAttribute('stroke-width','3');
      svg.append(outer,node);
      if (row.status === 'Done') {
        const check = document.createElementNS(svg.namespaceURI,'path');
        check.setAttribute('d','M ' + (x - 6) + ' ' + y + ' l 4 4 l 8 -9');
        check.setAttribute('fill','none'); check.setAttribute('stroke','#fff'); check.setAttribute('stroke-width','3'); check.setAttribute('stroke-linecap','round'); check.setAttribute('stroke-linejoin','round');
        svg.appendChild(check);
      }
    });
    track.appendChild(svg);
    return track;
  }
  function getRows() { return $('archive-toggle').checked ? state.archives : state.projects; }
  function renderSelect() {
    const rows = getRows(); const keys = new Map();
    rows.forEach(row => { const k = key(row); if (!keys.has(k)) keys.set(k, row); });
    const select = $('project-select'); select.replaceChildren();
    if (!keys.size) { const option = make('option', '', 'Belum ada proyek'); option.value = ''; select.appendChild(option); select.disabled = true; state.selected = ''; return; }
    select.disabled = false;
    Array.from(keys.entries()).sort((a,b) => a[1].name.localeCompare(b[1].name, 'id')).forEach(([value,row]) => {
      const option = make('option', '', row.name + (row.outlet ? ' · ' + row.outlet : '')); option.value = value; select.appendChild(option);
    });
    if (!keys.has(state.selected)) state.selected = keys.keys().next().value;
    select.value = state.selected;
  }
  function selectedRows() { return getRows().filter(row => key(row) === state.selected).slice().sort((a,b) => (a.start || '').localeCompare(b.start || '') || a.todo.localeCompare(b.todo, 'id')); }
  function render() {
    renderSelect();
    const rows = selectedRows(); const first = rows[0]; const archived = $('archive-toggle').checked;
    $('project-title').textContent = first ? first.name : 'Belum ada proyek';
    $('project-outlet').textContent = first ? first.outlet + (archived ? ' · Arsip' : '') : 'Tambahkan kegiatan untuk memulai.';
    const done = rows.filter(row => row.status === 'Done').length;
    const percentage = rows.length ? Math.round(done / rows.length * 100) : 0;
    $('progress-value').textContent = percentage + '%';
    $('progress-label').textContent = done + ' dari ' + rows.length + ' selesai';
    $('progress-ring').style.setProperty('--progress', percentage + '%');
    $('progress-ring').setAttribute('aria-label', 'Progress ' + percentage + ' persen, ' + done + ' dari ' + rows.length + ' kegiatan selesai');
    $('new-button').disabled = archived || !state.user;
    $('new-project-button').disabled = !state.user;
    $('timeline').replaceChildren();
    if (!rows.length) { $('timeline').appendChild(make('p','empty','Belum ada kegiatan dalam proyek ini.')); return; }
    const track = createTrack(rows,0);
    track.classList.add('screen-track');
    $('timeline').appendChild(track);
    rows.forEach((row,index) => {
      const step = make('article','step'); const line = make('div','step-line'); line.setAttribute('aria-hidden','true');
      const colors = palette[index % palette.length];
      step.style.setProperty('--color',colors.line); step.style.setProperty('--column',String(index + 1));
      const y1 = segmentLevel(index), y2 = segmentLevel(index + 1);
      const shift = index % 2 === 0 ? Math.max(0, Math.min(y1,y2) - 20) : -Math.max(0, 80 - Math.max(y1,y2) - 20);
      step.style.setProperty('--label-shift',shift + 'px');
      const card = make('div','step-card');
      card.classList.add(index % 2 === 0 ? 'step-above' : 'step-below');
      card.appendChild(make('p','step-date',dateLabel(row.start) + (row.end && row.end !== row.start ? ' – ' + dateLabel(row.end) : '')));
      card.appendChild(make('h3','step-title',row.todo));
      if (row.pic) card.appendChild(make('p','step-meta','PIC: ' + row.pic));
      if (row.note) card.appendChild(make('p','step-meta',row.note));
      if (row.status !== 'Done') card.appendChild(make('p','step-meta','Status: ' + (row.status === 'On Progress' ? 'In Progress' : row.status)));
      if (row.status === 'Done') card.appendChild(make('span','sr-only','Selesai'));
      else card.appendChild(make('p','print-status',row.status === 'Cancel' ? 'Dibatalkan' : '☐ Mark As Done'));
      const actions = make('div','step-actions');
      if (!archived) {
        const edit = make('button','','Edit'); edit.type = 'button'; edit.addEventListener('click',() => openDialog(row)); actions.appendChild(edit);
        if (row.status !== 'Done' && row.status !== 'Cancel') { const doneButton = make('button','done-button','Mark As Done'); doneButton.type = 'button'; doneButton.addEventListener('click',() => markDone(row,doneButton)); actions.appendChild(doneButton); }
      }
      card.appendChild(actions); step.append(line,card); track.appendChild(step);
    });
    const printTracks = make('div','print-tracks'); printTracks.setAttribute('aria-hidden','true');
    const steps = track.querySelectorAll('.step');
    for (let offset = 0; offset < rows.length; offset += 4) {
      const printTrack = createTrack(rows.slice(offset,offset + 4),offset);
      for (let index = offset; index < Math.min(offset + 4,rows.length); index++) {
        const clone = steps[index].cloneNode(true); clone.style.setProperty('--column',String(index - offset + 1)); printTrack.appendChild(clone);
      }
      printTracks.appendChild(printTrack);
    }
    $('timeline').appendChild(printTracks);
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
    $('dialog-title').textContent = row ? 'Edit kegiatan' : (newProject ? 'Tambah proyek' : 'Tambah kegiatan');
    $('dialog-help').hidden = !newProject;
    $('activity-dialog').showModal();
  }
  async function markDone(row, button) {
    button.disabled = true;
    try { await call('projectTimelineSave',[{id:row.id,markDone:true}]); await load(); message('Kegiatan ditandai selesai.'); }
    catch (error) { button.disabled = false; message(error.message,true); }
  }
  $('project-select').addEventListener('change',event => { state.selected = event.target.value; render(); });
  $('archive-toggle').addEventListener('change',() => { state.selected = ''; render(); });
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
    finally { state.busy = false; button.disabled = false; }
  });
  if (!token()) { message('Sesi tidak tersedia. Silakan masuk melalui Form.',true); $('timeline').replaceChildren(make('p','empty','Silakan masuk untuk melihat proyek.')); }
  else load().catch(error => { message(error.message,true); $('timeline').replaceChildren(make('p','empty','Proyek belum dapat dimuat.')); });
})();
