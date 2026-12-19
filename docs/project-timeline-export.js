// Unduh PDF dan Excel Project Timeline. Pustaka baru dimuat saat tombol dipakai pertama kali.
(function (global) {
  'use strict';
  const LIBS = {
    jspdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    ExcelJS:'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'
  };
  const COLORS = {done:'15803D',progress:'D97706',late:'C8102E',pending:'A8A29E',cancel:'D6D3D1'};
  const TEXT = {done:'15803D',progress:'B45309',late:'C8102E',pending:'57534E',cancel:'57534E'};
  const LABELS = {done:'Done',progress:'In Progress',late:'Terlambat',pending:'Pending',cancel:'Cancel'};
  const INK = '1C1917', MUTED = '57534E', LINE = 'E7E5E4', TODAY = '1D4ED8', DAY = 864e5;
  const MONTHS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const loading = {};
  function load(name) {
    if (global[name]) return Promise.resolve(global[name]);
    if (!loading[name]) loading[name] = new Promise((resolve,reject) => {
      const script = document.createElement('script'); script.src = LIBS[name];
      script.onload = () => global[name] ? resolve(global[name]) : reject(new Error('Pembuat file tidak dapat dimuat.'));
      script.onerror = () => { delete loading[name]; script.remove(); reject(new Error('Pembuat file tidak dapat dimuat. Periksa koneksi internet lalu coba lagi.')); };
      document.head.appendChild(script);
    });
    return loading[name];
  }
  function download(blob, model, extension) {
    const link = document.createElement('a'), url = URL.createObjectURL(blob);
    link.href = url; link.download = (model.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').trim() || 'Project') + ' - Timeline.' + extension;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url),60000);
  }
  const utc = value => Date.parse(value + 'T00:00:00Z');
  // Skala dimulai hari Senin dan berakhir hari Minggu.
  function scaleOf(model) {
    if (!model.from) return null;
    const first = utc(model.from), begin = first - ((new Date(first).getUTCDay()+6)%7)*DAY;
    const weeks = Math.floor((utc(model.until) - begin)/DAY/7)+1, days = weeks*7;
    const at = value => Math.round((utc(value) - begin)/DAY), now = at(model.today);
    return {begin,weeks,days,at,now:now >= 0 && now < days ? now : -1};
  }
  function tonesIn(model) { return Object.keys(COLORS).filter(tone => model.rows.some(row => row.tone === tone)); }

  async function pdf(model) {
    const JsPDF = (await load('jspdf')).jsPDF, doc = new JsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
    const W = 297, H = 210, M = 12, right = W-M, scale = scaleOf(model);
    const col = {no:M,name:M+7,pic:M+64,date:M+84,status:M+108,track:M+128}, span = right-col.track;
    const rgb = hex => [0,2,4].map(i => parseInt(hex.slice(i,i+2),16));
    const fill = hex => doc.setFillColor(...rgb(hex)), draw = (hex,width) => { doc.setDrawColor(...rgb(hex)); doc.setLineWidth(width); };
    const font = (size,bold,hex) => { doc.setFont('helvetica',bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...rgb(hex || INK)); };
    // Font bawaan PDF hanya mengenal huruf Latin; tanda lain diganti agar tidak menjadi karakter rusak.
    const clean = value => String(value || '').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').replace(/[^\x20-\x7e\xa0-\xff\u2013\u2014\u2022\u2026]/g,'').trim();
    const x = day => col.track + day/scale.days*span;
    doc.setProperties({title:model.name + ' - Timeline'});
    font(21,true); const title = doc.splitTextToSize(clean(model.name),170).slice(0,2); doc.text(title,M,18);
    let y = 18 + (title.length-1)*8.5;
    font(9.5,false,MUTED); doc.text(clean(model.outlet + (model.range ? ', ' + model.range : '')),M,y+6);
    const barX = right-78; font(8.5,true); const sum = model.percent + '%, ' + model.done + ' dari ' + model.rows.length + ' kegiatan selesai'; doc.text(sum,barX,y+1.6);
    if (model.late) { const w = doc.getTextWidth(sum); font(8.5,true,TEXT.late); doc.text(', ' + model.late + ' terlambat',barX+w,y+1.6); }
    const tones = tonesIn(model), usable = 78-(tones.length-1)*.5; let cursor = barX;
    tones.forEach(tone => { const w = usable*model.rows.filter(row => row.tone === tone).length/model.rows.length; fill(COLORS[tone]); doc.rect(cursor,y+4.4,w,1.5,'F'); cursor += w+.5; });
    y += 9;
    const step = scale ? Math.max(1,Math.ceil(scale.weeks/14)) : 1;
    let top = 0;
    function header() {
      const base = y+11.4; font(7.5,true,MUTED);
      [['No',col.no],['Kegiatan',col.name],['PIC',col.pic],['Tanggal',col.date],['Status',col.status]].forEach(([label,left]) => doc.text(label,left,base));
      if (scale) for (let w = 0, last = -1; w < scale.weeks; w += step) {
        const date = new Date(scale.begin+w*7*DAY);
        font(7.5,false,MUTED); doc.text(String(date.getUTCDate()),x(w*7),base);
        if (date.getUTCMonth() !== last) { last = date.getUTCMonth(); font(7.5,true); doc.text(MONTHS[last],x(w*7),base-3.4); }
      }
      y += 13; top = y; draw(INK,.35); doc.line(M,y,right,y);
    }
    // Garis hari ini digambar terakhir di tiap halaman agar menyambung melewati semua baris.
    function today() {
      if (!scale || scale.now < 0) return;
      const left = x(scale.now+.5), label = 'Hari ini, ' + model.todayLabel; font(7.5,true,'FFFFFF');
      const w = doc.getTextWidth(label)+3.6, box = Math.min(right-w,Math.max(col.track,left-w/2));
      draw(TODAY,.5); doc.line(left,top-10,left,y); fill(TODAY); doc.roundedRect(box,top-13.2,w,4.4,.8,.8,'F'); doc.text(label,box+1.8,top-10.1);
    }
    header();
    model.rows.forEach((row,index) => {
      font(8,true); const name = doc.splitTextToSize(clean(row.todo),54); font(8,false); const pic = doc.splitTextToSize(clean(row.pic),18);
      const height = Math.max(6.1,Math.max(name.length,pic.length)*3.4+2.4);
      if (y+height > H-M) { today(); doc.addPage(); y = M-2; header(); }
      const mid = y+height/2, text = (lines,left) => lines.forEach((part,i) => doc.text(part,left,mid+1-(lines.length-1)*1.7+i*3.4));
      if (scale) { draw(LINE,.15); for (let w = 0; w < scale.weeks; w += step) doc.line(x(w*7),y,x(w*7),y+height); }
      font(8,false,'78716C'); doc.text(String(index+1),col.no,mid+1);
      font(8,true,row.tone === 'cancel' ? '78716C' : INK); text(name,col.name);
      if (row.tone === 'cancel') { draw('78716C',.25); name.forEach((part,i) => { const at = mid-(name.length-1)*1.7+i*3.4; doc.line(col.name,at,col.name+doc.getTextWidth(part),at); }); }
      font(8,false); text(pic,col.pic); doc.text(clean(row.date),col.date,mid+1);
      font(8,row.tone === 'late',TEXT[row.tone]); doc.text(row.statusText,col.status,mid+1);
      if (row.start) { const left = x(scale.at(row.start)), w = Math.max(1.2,x(scale.at(row.end)+1)-left); fill(COLORS[row.tone]); doc.roundedRect(left,mid-1.7,w,3.4,.6,.6,'F'); }
      y += height; draw(LINE,.15); doc.line(M,y,right,y);
    });
    today();
    if (y+7 > H-6) { doc.addPage(); y = M; }
    let left = M; font(7.5,false,MUTED);
    tones.forEach(tone => { fill(COLORS[tone]); doc.roundedRect(left,y+3.3,5,2.2,.5,.5,'F'); doc.text(LABELS[tone],left+6.5,y+5.2); left += 6.5+doc.getTextWidth(LABELS[tone])+5; });
    doc.text('Diunduh ' + model.todayFull,right,y+5.2,{align:'right'});
    const pages = doc.getNumberOfPages();
    if (pages > 1) for (let p = 1; p <= pages; p++) { doc.setPage(p); font(7.5,false,MUTED); doc.text('Halaman ' + p + ' dari ' + pages,right,H-5,{align:'right'}); }
    download(doc.output('blob'),model,'pdf');
  }

  async function excel(model) {
    const ExcelJS = await load('ExcelJS'), book = new ExcelJS.Workbook(), scale = scaleOf(model), FIRST = 7;
    // Satu kolom per hari; Project yang sangat panjang memakai satu kolom per minggu agar tetap terbaca.
    const unit = scale && scale.days > 182 ? 7 : 1, count = scale ? scale.days/unit : 0, lastCol = FIRST+Math.max(count,1)-1;
    const sheet = book.addWorksheet('Timeline',{views:[{state:'frozen',xSplit:2,ySplit:5,showGridLines:false}],
      pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'4:5',margins:{left:.4,right:.4,top:.4,bottom:.4,header:.2,footer:.2}}});
    const argb = hex => ({argb:'FF'+hex}), solid = hex => ({type:'pattern',pattern:'solid',fgColor:argb(hex)});
    const font = (size,bold,hex,more) => Object.assign({name:'Calibri',size:size,bold:!!bold,color:argb(hex || INK)},more);
    const hair = {style:'thin',color:argb(LINE)}, strong = {style:'medium',color:argb(INK)}, now = {style:'medium',color:argb(TODAY)};
    [5,38,15,13,13,13].forEach((width,i) => { sheet.getColumn(i+1).width = width; });
    for (let i = 0; i < count; i++) sheet.getColumn(FIRST+i).width = unit === 7 ? 3.2 : 1.9;
    const put = (row,column,value,style) => { const cell = sheet.getCell(row,column); cell.value = value; Object.assign(cell,style); return cell; };
    put(1,1,model.name,{font:font(20,true)}); sheet.getRow(1).height = 30;
    put(2,1,{richText:[{text:model.outlet + (model.range ? ', ' + model.range : '') + '     ',font:font(11,false,MUTED)},{text:model.percent + '%, ' + model.done + ' dari ' + model.rows.length + ' kegiatan selesai',font:font(11,true)}].concat(model.late ? [{text:', ' + model.late + ' terlambat',font:font(11,true,TEXT.late)}] : [])});
    const nowCol = scale && scale.now >= 0 ? FIRST+Math.floor(scale.now/unit) : 0;
    if (nowCol) put(3,nowCol,'Hari ini, ' + model.todayLabel,{font:font(9,true,TODAY),alignment:{horizontal:nowCol > lastCol-9 ? 'right' : 'left'}});
    ['No','Kegiatan','PIC','Mulai','Selesai','Status'].forEach((label,i) => put(5,i+1,label,{font:font(10,true,MUTED)}));
    if (scale) for (let i = 0, last = -1; i < count; i += unit === 7 ? 1 : 7) {
      const date = new Date(scale.begin+i*unit*DAY), column = FIRST+i;
      if (unit === 1) sheet.mergeCells(5,column,5,column+6);
      put(5,column,date.getUTCDate(),{font:font(9,false,MUTED),alignment:{horizontal:'left'}});
      if (date.getUTCMonth() !== last) { last = date.getUTCMonth(); put(4,column,MONTHS[last],{font:font(10,true)}); }
    }
    for (let c = 1; c <= lastCol; c++) sheet.getCell(5,c).border = {bottom:strong};
    model.rows.forEach((row,index) => {
      const r = 6+index, off = row.tone === 'cancel';
      put(r,1,index+1,{font:font(11,false,'78716C'),alignment:{horizontal:'left',vertical:'middle'}});
      put(r,2,row.todo,{font:font(11,true,off ? '78716C' : INK,off ? {strike:true} : {}),alignment:{vertical:'middle',wrapText:true}});
      put(r,3,row.pic,{font:font(11),alignment:{vertical:'middle',wrapText:true}});
      [row.start,row.end].forEach((value,i) => put(r,4+i,value ? new Date(utc(value)) : null,{font:font(11),numFmt:'[$-421]d mmm yyyy',alignment:{horizontal:'left',vertical:'middle'}}));
      put(r,6,row.statusText,{font:font(11,row.tone === 'late',TEXT[row.tone]),alignment:{vertical:'middle'}});
      sheet.getRow(r).height = Math.max(20,Math.ceil(row.todo.length/34)*15+5);
      const from = row.start ? Math.floor(scale.at(row.start)/unit) : -1, to = row.start ? Math.floor(scale.at(row.end)/unit) : -2;
      for (let c = 1; c <= lastCol; c++) {
        const cell = sheet.getCell(r,c), i = c-FIRST, border = {bottom:hair};
        if (i >= 0 && scale) {
          if (i % (unit === 7 ? 4 : 7) === 0 && !(i > from && i <= to)) border.left = hair;
          if (c === nowCol) border.left = now;
          if (i >= from && i <= to) cell.fill = solid(COLORS[row.tone]);
        }
        cell.border = border;
      }
    });
    const foot = 7+model.rows.length;
    tonesIn(model).forEach((tone,i) => { put(foot+i,1,null,{fill:solid(COLORS[tone])}); put(foot+i,2,LABELS[tone],{font:font(10,false,MUTED)}); });
    const buffer = await book.xlsx.writeBuffer();
    download(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),model,'xlsx');
  }
  global.TimelineExport = {pdf:pdf,excel:excel};
})(window);
