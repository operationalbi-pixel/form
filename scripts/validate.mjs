import { readFile, readdir } from 'node:fs/promises';
import vm from 'node:vm';

const pairs = [
  ['docs/Code.gs', 'gas/Code.gs']
];

const failures = [];
const contents = new Map();

async function text(path) {
  if (!contents.has(path)) contents.set(path, (await readFile(path, 'utf8')).replace(/\r\n/g, '\n'));
  return contents.get(path);
}

for (const name of await readdir('docs')) {
  if (name.endsWith('.html') && !(await text('docs/' + name)).includes('workspace.css')) {
    failures.push(name + ' belum terhubung ke tema Form');
  }
}

for (const [source, copy] of pairs) {
  if (await text(source) !== await text(copy)) failures.push(`${copy} tidak sinkron dengan ${source}`);
}

for (const path of ['docs/config.js', 'docs/api-client.js', 'docs/chat-enhancements.js', 'docs/Code.gs']) {
  try {
    new vm.Script(await text(path), { filename: path });
  } catch (error) {
    failures.push(`${path}: ${error.message}`);
  }
}

const apiClient = await text('docs/api-client.js');
if (!apiClient.includes('messageTargets = [global]') || !apiClient.includes('messageTargets.push(global.top)')) {
  failures.push('API client belum menerima respons GAS ketika halaman dibuka di dalam iframe chat');
}

const chatHtml = await text('docs/chat.html');
const chatEnhancements = await text('docs/chat-enhancements.js');
const chatBackend = await text('docs/Code.gs');
const inventoryWorker = await text('cloudflare/inventory-api/src/index.js');
const stockCardHtml = await text('docs/stock-card.html');
const frontendShowcase = await text('docs/showcaselog.html');
const staffPerformanceHtml = await text('docs/staff-performance.html');
const staffPerformanceMigration = await text('gas/StaffPerformanceCloudflareMigration.gs');
const sopiHtml = await text('docs/sopi.html');
const sopiAdminHtml = await text('docs/sopi-admin.html');
const sopiSourceHtml = await text('docs/sopi-source.html');
const sopiSeed = JSON.parse(await text('cloudflare/inventory-api/data/sopi-seed.json'));
const sopiWrangler = await text('cloudflare/inventory-api/wrangler.jsonc');
const sopiKnowledgeMigration = await text('cloudflare/migrations/0007_sopi_knowledge_center.sql');
const sopiManagementMigration = await text('cloudflare/migrations/0009_sopi_knowledge_management.sql');
const sopiLinkSourceMigration = await text('cloudflare/migrations/0010_sopi_link_sources.sql');
if (!apiClient.includes('id = \'biSopiFloat\'') || !apiClient.includes('sopi.html?v=')) {
  failures.push('Widget SOPi belum dipasang di atas chat global');
}
if (!chatBackend.includes('sopiChat: askSopi') || !chatBackend.includes("'/v1/sopi/chat'")) {
  failures.push('Gateway GAS SOPi belum tersedia');
}
for (const functionName of ['askSopi', 'getSopiAdminBootstrap', 'saveSopiAdminAnswer', 'deleteSopiAdminQuestion', 'uploadSopiKnowledge', 'updateSopiKnowledge', 'deleteSopiKnowledge', 'syncSopiDriveKnowledge', 'getSopiDocument', 'downloadSopiAttachment']) {
  const contractPattern = new RegExp(`function ${functionName}\\([^)]*\\) \\{\\s*return safe_\\(function \\(\\) \\{`);
  if (!contractPattern.test(chatBackend)) failures.push(`Gateway SOPi '${functionName}' belum mengembalikan kontrak {ok,data}`);
}
for (const action of ['sopiAdminBootstrap', 'sopiAdminAnswer', 'sopiAdminDeleteQuestion', 'sopiAdminUpload', 'sopiAdminUpdateKnowledge', 'sopiAdminDeleteKnowledge', 'sopiAdminSyncImages', 'sopiAdminSyncDrive', 'sopiDocument', 'sopiDownload']) {
  if (!chatBackend.includes(`${action}:`)) failures.push(`Gateway GAS SOPi belum menyediakan aksi '${action}'`);
}
if (!chatBackend.includes('requireAdmin_(token)') || !chatBackend.includes('function uploadSopiKnowledge(')) {
  failures.push('Knowledge Center SOPi belum dibatasi untuk akun BIHQ');
}
if (!apiClient.includes("adminButton.id = 'biSopiAdminFloat'") || !apiClient.includes("String(user.outlet || '').toUpperCase() === 'BIHQ'")) {
  failures.push('Lampu Knowledge Center belum tersedia khusus akun BIHQ');
}
if (!apiClient.includes("dock.id = 'biSopiDock'") || !apiClient.includes('biSopiAssistantFloat') || !apiClient.includes('assets/sopi-assistant-v2.png')) {
  failures.push('SOPi belum memiliki dock kiri dan karakter referensi yang baru');
}
if (!apiClient.includes('panel.appendChild(adminButton)') || !apiClient.includes('--bi-sopi-visual-top') || !sopiHtml.includes('max(env(safe-area-inset-top),28px)')) {
  failures.push('Lampu BIHQ atau perlindungan safe-area mobile SOPi belum lengkap');
}
if (!sopiHtml.includes('Kamu bisa tanya apapun tentang Operasional Bakerzin') || sopiHtml.includes('Sumber SOP terhubung') || !sopiHtml.includes("send.addEventListener('pointerdown'") || !sopiHtml.includes("document.activeElement===input)input.blur()")) {
  failures.push('Header dan perilaku keyboard mobile SOPi belum mengikuti desain terbaru');
}
if (!sopiHtml.includes('sopi-assistant-closeup-v3.png') || !sopiAdminHtml.includes('Sinkronkan Sekarang') || !inventoryWorker.includes('/v1/sopi/admin/drive-document')) {
  failures.push('Karakter close-up atau sinkronisasi rekursif Google Drive SOPi belum lengkap');
}
if (!chatBackend.includes('userName: String(employee') || !inventoryWorker.includes('Nama staff yang sedang berbicara') || !sopiHtml.includes('biSopiUser')) {
  failures.push('SOPi belum mengenali nama pengguna dari sesi login tervalidasi');
}
if (!inventoryWorker.includes('async function sopiChat(') || !inventoryWorker.includes('SUMBER SOP TERVERIFIKASI')) {
  failures.push('Cloudflare Worker SOPi belum menerapkan jawaban berbasis sumber');
}
if (!inventoryWorker.includes('async function sopiRunAi(') || !inventoryWorker.includes('sopiConversationFallback') || !inventoryWorker.includes('mode: hasDocuments ? "knowledge" : "conversation"')) {
  failures.push('SOPi belum memakai AI untuk percakapan ringan dengan pemisahan mode pengetahuan');
}
if (!inventoryWorker.includes('async function sopiDocument(') || !inventoryWorker.includes('url.pathname === "/v1/sopi/document"')) {
  failures.push('Worker belum menyediakan dokumen SOP terstruktur untuk viewer');
}
if (!inventoryWorker.includes('env.AI.toMarkdown') || !inventoryWorker.includes('env.FILES.put') || !inventoryWorker.includes('async function sopiFile(')) {
  failures.push('Worker SOPi belum mengonversi lampiran, menyimpan file privat, dan menyediakan unduhan aman');
}
if (!sopiKnowledgeMigration.includes('CREATE TABLE IF NOT EXISTS sopi_unanswered') || !sopiKnowledgeMigration.includes('CREATE TABLE IF NOT EXISTS sopi_attachments')) {
  failures.push('Migrasi Knowledge Center SOPi belum lengkap');
}
if (!sopiManagementMigration.includes('ADD COLUMN admin_content') || !inventoryWorker.includes('/v1/sopi/admin/json-document')) {
  failures.push('Migrasi pengelolaan pengetahuan atau sinkronisasi dokumen JSON SOPi belum lengkap');
}
if (!sopiLinkSourceMigration.includes('ADD COLUMN source_content') || !inventoryWorker.includes('sopiConvertSourceFile') || !chatBackend.includes('sopiSourceFilePayload_') || !sopiAdminHtml.includes('id="sourceUrl"')) {
  failures.push('Sumber link pada Knowledge Center SOPi belum lengkap');
}
if (!chatBackend.includes('function runSopiAutoSync()') || !chatBackend.includes('everyMinutes(5)') || !chatBackend.includes('/v1/sopi/admin/source-status') || !sopiAdminHtml.includes('Otomatis aktif')) {
  failures.push('Sinkronisasi otomatis folder Drive SOPi setiap lima menit belum lengkap');
}
if (!inventoryWorker.includes('async function sopiAdminSourceStatus') || !inventoryWorker.includes('/v1/sopi/admin/source-status')) {
  failures.push('Endpoint pemeriksaan sumber untuk sinkronisasi inkremental SOPi belum tersedia');
}
if (!inventoryWorker.includes('Standar Operasional Prosedur, IK, Instruksi Kerja') || !inventoryWorker.includes('Internal Memo, IM, dan Memo')) {
  failures.push('Kamus sinonim dokumen operasional SOPi belum dikonfigurasi');
}
if (!chatBackend.includes("'/v1/sopi/file-link?'") || !inventoryWorker.includes('async function sopiFileContent') || !inventoryWorker.includes('/v1/sopi/file-content') || !inventoryWorker.includes('range: request.headers')) {
  failures.push('Streaming file SOPi langsung dari R2 dengan dukungan Range belum lengkap');
}
if (!sopiHtml.includes('id="sourceViewer"') || !sopiHtml.includes('function openViewer(') || !sopiHtml.includes('biSopiSourceClose') || sopiHtml.includes("window.open('','_blank')") || sopiHtml.includes('fileWindow.location.replace(url)') || sopiHtml.includes("atob(String(data.base64")) {
  failures.push('Viewer SOPi belum membuka PDF/dokumen di dalam chat tanpa about:blank');
}
if (!sopiSourceHtml.includes('id="closeDocument"') || !sopiSourceHtml.includes('biSopiSourceClose')) {
  failures.push('Tampilan SOP terstruktur belum menyediakan tombol kembali ke chat');
}
if (!inventoryWorker.includes('sopiIsUsableAiAnswer') || !inventoryWorker.includes('rejectIfBusy: true') || !inventoryWorker.includes('Math.min(models.length, 2)')) {
  failures.push('Fallback cepat dan penyaring jawaban AI SOPi belum lengkap');
}
if (!apiClient.includes("SOPI_ASSET_VERSION = '20261119-sopi13'")) {
  failures.push('Cache aset SOPi belum diperbarui untuk viewer internal');
}
if (!sopiWrangler.includes('"binding": "AI"') || !sopiWrangler.includes('@cf/openai/gpt-oss-120b') || !sopiWrangler.includes('@cf/google/gemma-4-26b-a4b-it') || !sopiWrangler.includes('gemma-sea-lion')) {
  failures.push('Workers AI binding atau susunan model cerdas SOPi belum dikonfigurasi');
}
if (!Array.isArray(sopiSeed.documents) || sopiSeed.documents.length !== 100) {
  failures.push('Seed SOPi harus berisi 100 dokumen JSON terverifikasi');
}
let sopiInlineIndex = 0;
for (const match of sopiHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  sopiInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/sopi.html#inline-${sopiInlineIndex}` }); }
  catch (error) { failures.push(`docs/sopi.html inline script ${sopiInlineIndex}: ${error.message}`); }
}
let sopiAdminInlineIndex = 0;
for (const match of sopiAdminHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  sopiAdminInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/sopi-admin.html#inline-${sopiAdminInlineIndex}` }); }
  catch (error) { failures.push(`docs/sopi-admin.html inline script ${sopiAdminInlineIndex}: ${error.message}`); }
}
if (!sopiAdminHtml.includes('Pertanyaan Belum Terjawab') || !sopiAdminHtml.includes('Upload Informasi') || !sopiAdminHtml.includes('accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.gif,.bmp"')) {
  failures.push('UI Knowledge Center SOPi belum menyediakan dua tab dan format lampiran yang diminta');
}
if (!sopiAdminHtml.includes('Informasi Tersimpan') || !sopiAdminHtml.includes('delete-question') || !sopiAdminHtml.includes('save-knowledge') || !sopiAdminHtml.includes('delete-knowledge')) {
  failures.push('UI Knowledge Center SOPi belum menyediakan edit/hapus informasi dan pembersihan pertanyaan spam');
}
let sopiSourceInlineIndex = 0;
for (const match of sopiSourceHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  sopiSourceInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/sopi-source.html#inline-${sopiSourceInlineIndex}` }); }
  catch (error) { failures.push(`docs/sopi-source.html inline script ${sopiSourceInlineIndex}: ${error.message}`); }
}
if (!sopiHtml.includes('sopi-source.html?id=') || sopiHtml.includes('source.url')) {
  failures.push('Sumber SOP masih dapat membuka JSON mentah atau belum diarahkan ke viewer');
}
if (!sopiSourceHtml.includes("call('sopiDocument'") || !sopiSourceHtml.includes('Bahan & Takaran') || !sopiSourceHtml.includes('Metode Pembuatan') || !sopiSourceHtml.includes('finalImageUrl') || !sopiSourceHtml.includes('sopi-assistant-v2.png')) {
  failures.push('Viewer SOP belum menampilkan dokumen terstruktur');
}
if (!chatBackend.includes("fastSource: 'CLOUDFLARE_D1'") || !chatBackend.includes('normalizeStockHistoryPageDays_(payload.pageDays)')) {
  failures.push('Stock History belum menggunakan Cloudflare D1 dan pembacaan per halaman');
}
if (/stockFifoFefoStatus_\(readStockHistoryForFifoRecalculation_/.test(chatBackend)) {
  failures.push('Stock History masih menjalankan full-history FIFO query terpisah saat drawer dibuka');
}
if (/\bBigQuery\.(?:Jobs|Tabledata|Tables|Datasets)\s*\./.test(chatBackend)) {
  failures.push('Pengaman maksimum biaya per query BigQuery belum aktif');
}
if (!chatBackend.includes('function runUiReadQuery_(') || !chatBackend.includes("getProperty('BQ_UI_MAX_BYTES_BILLED')") || !chatBackend.includes('268435456')) {
  failures.push('Query UI belum memiliki batas biaya 256 MB yang terpisah');
}
if (!chatBackend.includes("insertAll_('stock_item_daily_summary'") || !chatBackend.includes("insertAll_('stock_item_lot_summary'") || !chatBackend.includes('function processStockItemSummaryJobs()')) {
  failures.push('Tabel ringkasan harian/lot atau worker perubahan item belum tersedia');
}
if (!chatBackend.includes("everyMinutes(5)") || !chatBackend.includes('function startBigQueryCostOptimization()')) {
  failures.push('Watchdog hemat biaya atau aktivasi optimasi terpadu belum tersedia');
}
if (!stockCardHtml.includes('readStockHistoryBrowserCache') || !stockCardHtml.includes('writeStockHistoryBrowserCache') || !stockCardHtml.includes('if(cached)applyStockHistoryData')) {
  failures.push('Stock History belum memakai cache instan dengan refresh server di background');
}
if (!stockCardHtml.includes('id="historyLoadMore"') || !stockCardHtml.includes('function loadMoreHistory()') || !stockCardHtml.includes('pageDays:12')) {
  failures.push('Stock History belum menyediakan pagination per 12 tanggal');
}
if (!stockCardHtml.includes('itemPageSize:10') || !stockCardHtml.includes('function changeItemPage(delta)') || !stockCardHtml.includes('id="itemPagination"')) {
  failures.push('Daftar Stock Card belum menyediakan pagination 10 item per halaman');
}
if (!chatBackend.includes("}, 5000, 100).map(function (row)") || !chatBackend.includes('const item = readStockItemsWithQtyCached_(outlet, location).filter')) {
  failures.push('Pembacaan saldo Cloudflare belum kompatibel dengan pagination Worker 200 baris');
}
let chatInlineIndex = 0;
for (const match of chatHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  chatInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/chat.html#inline-${chatInlineIndex}` }); }
  catch (error) { failures.push(`docs/chat.html inline script ${chatInlineIndex}: ${error.message}`); }
}
if (chatHtml.includes('taskPicker') || chatHtml.includes('pickerLabel') || chatHtml.includes('renderTaskPicker')) {
  failures.push('Form Create Task masih meminta daftar outlet atau person secara manual');
}
if (!chatHtml.includes("picType:type") || chatHtml.includes('outlets:type') || chatHtml.includes('niks:type')) {
  failures.push('Create Task belum mengirim PIC Outlet/Person dengan cakupan otomatis');
}
if (!chatBackend.includes("const outlets = roomOutlet ? [roomOutlet]") || !chatBackend.includes("const recipients = roomOutlet ? people.filter")) {
  failures.push('Backend Create Task belum membuat assignment otomatis berdasarkan grup dan tipe PIC');
}
if (!chatHtml.includes('data-reply=') || !chatHtml.includes('id="replyBar"') || !chatHtml.includes('replyToId:draft.replyToId')) {
  failures.push('Chat belum menyediakan reply pesan yang terlihat dan tersimpan');
}
if (!chatHtml.includes('id="roomCreateTask"') || !chatHtml.includes('function openRoomCreateTask(')) {
  failures.push('Header grup belum memiliki tombol tambah tugas langsung');
}
if (!chatHtml.includes('capture="environment"') || !chatHtml.includes('id="taskCamera"')) {
  failures.push('Lampiran task belum dapat membuka kamera langsung');
}
if (!chatHtml.includes('function taskAgeLabel(') || !chatHtml.includes('UMUR TUGAS')) {
  failures.push('Detail task belum menampilkan umur tugas');
}
if (!chatBackend.includes('function chatTaskAttachmentMap_()') || !chatHtml.includes('task-detail-attachments')) {
  failures.push('Lampiran task belum tersedia pada detail task');
}
if (!chatHtml.includes("q('roomTitle').dataset.roomId=room.id") || !chatHtml.includes("new CustomEvent('bi:room-change'")) {
  failures.push('Room chat aktif belum dipublikasikan ke panel Task/Target');
}
if (!chatEnhancements.includes('title && title.dataset.roomId || currentRoom') || !chatEnhancements.includes("global.addEventListener('bi:chat-bootstrap'")) {
  failures.push('Panel Task/Target belum memiliki fallback dan sinkronisasi group aktif');
}

for (const path of ['docs/index.html', 'docs/stock-card.html', 'docs/showcaselog.html']) {
  const html = await text(path);
  if (!html.includes('ui-modern.css')) failures.push(`${path} belum memuat ui-modern.css`);
  if (!html.includes('name="viewport"')) failures.push(`${path} tidak memiliki viewport responsif`);
  const staticHtml = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  const ids = [...staticHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length) failures.push(`${path} memiliki ID duplikat: ${duplicateIds.join(', ')}`);
  let inlineIndex = 0;
  const functionNames = [];
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    inlineIndex += 1;
    for (const functionMatch of match[1].matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) functionNames.push(functionMatch[1]);
    try {
      new vm.Script(match[1], { filename: `${path}#inline-${inlineIndex}` });
    } catch (error) {
      failures.push(`${path} inline script ${inlineIndex}: ${error.message}`);
    }
  }
  const duplicateFunctions = [...new Set(functionNames.filter((name, index) => functionNames.indexOf(name) !== index))];
  if (duplicateFunctions.length) failures.push(`${path} memiliki fungsi duplikat: ${duplicateFunctions.join(', ')}`);
}

const lostFoundHtml = await text('docs/lost-and-found.html');
if (!lostFoundHtml.includes('name="viewport"') || !lostFoundHtml.includes('viewport-fit=cover')) failures.push('Lost And Found belum memiliki viewport WebView yang aman');
if (!apiClient.includes('CHAT_ASSET_VERSION = Date.now()')) failures.push('Jendela Pesan harus memuat chat.html dengan alamat baru agar versi lama dari cache tidak terpakai');
if (!lostFoundHtml.includes('src="config.js"') || !lostFoundHtml.includes('src="api-client.js')) failures.push('Lost And Found belum terhubung ke API BI-Space');
if (!lostFoundHtml.includes('localStorage.getItem("bakerzin_session")')) failures.push('Lost And Found belum memakai sesi login BI-Space');
if (!lostFoundHtml.includes('window.location.href = "index.html"')) failures.push('Lost And Found belum memiliki navigasi kembali ke BI-Space');
const lostFoundStaticHtml = lostFoundHtml.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
const lostFoundIds = [...lostFoundStaticHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
const lostFoundDuplicateIds = [...new Set(lostFoundIds.filter((id, index) => lostFoundIds.indexOf(id) !== index))];
if (lostFoundDuplicateIds.length) failures.push(`docs/lost-and-found.html memiliki ID duplikat: ${lostFoundDuplicateIds.join(', ')}`);
let lostFoundInlineIndex = 0;
for (const match of lostFoundHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  lostFoundInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/lost-and-found.html#inline-${lostFoundInlineIndex}` }); }
  catch (error) { failures.push(`docs/lost-and-found.html inline script ${lostFoundInlineIndex}: ${error.message}`); }
}

const salesAnalysisHtml = await text('docs/sales-analysis.html');
if (!salesAnalysisHtml.includes('name="viewport"') || !salesAnalysisHtml.includes('viewport-fit=cover')) failures.push('Analisa Sales belum memiliki viewport WebView yang aman');
if (!salesAnalysisHtml.includes('src="config.js"') || !salesAnalysisHtml.includes('src="api-client.js')) failures.push('Analisa Sales belum terhubung ke API BI-Space');
if (!salesAnalysisHtml.includes("localStorage.getItem('bakerzin_session')")) failures.push('Analisa Sales belum memakai sesi login BI-Space');
if (!salesAnalysisHtml.includes("location.href='index.html'")) failures.push('Analisa Sales belum memiliki navigasi kembali ke BI-Space');
if (salesAnalysisHtml.includes('id="loginView"') || salesAnalysisHtml.includes('id="loginOutlet"') || salesAnalysisHtml.includes('function doLogin(')) failures.push('Analisa Sales masih memiliki login kedua di luar sesi BI-Space');
if (!salesAnalysisHtml.includes('database Google Sheets outlet Anda') || salesAnalysisHtml.includes('BigQuery-only mode')) failures.push('UI Analisa Sales belum menampilkan sumber data Google Sheets');
if (!chatBackend.includes("getProperty('SALES_ANALYSIS_SPREADSHEET_ID')") || !chatBackend.includes('GOOGLE SHEETS RUNTIME — V10')) failures.push('Backend Analisa Sales belum memakai database Google Sheets privat hasil migrasi');
if (!chatBackend.includes('function testSalesAnalysisDatabase()') || !chatBackend.includes('return SALES_ANALYSIS.testDatabase()')) failures.push('Fungsi tes database Analisa Sales belum tersedia di dropdown Apps Script');
if (!chatBackend.includes('var SALES_SHEET_READ_CACHE = {}') || !chatBackend.includes('SALES_ANALYSIS.beginRequest()')) failures.push('Pembacaan Google Sheets Analisa Sales belum memakai cache per permintaan');
for (const tab of ['daily_sales', 'daily_targets', 'global_daily_analysis', 'global_daily_analysis_items', 'monthly_analysis', 'targets', 'weekly_analysis']) {
  if (!chatBackend.includes(`${tab}: [`)) failures.push(`Backend Analisa Sales belum memetakan tab ${tab}`);
}
if (salesAnalysisHtml.includes('<?')) failures.push('Analisa Sales masih memiliki template server-side yang tidak didukung GitHub Pages');
if (salesAnalysisHtml.includes('id="copyFallbackModal"') || salesAnalysisHtml.includes('showCopyFallback(')) failures.push('Copy Daily Report masih membuka modal salin manual');
if (!salesAnalysisHtml.includes('dailyReportCopyCache.get(reportDate)') || !salesAnalysisHtml.includes('if(showCopyButton){\n    prepareDailyReport(reportDate);')) failures.push('Daily Report belum dipersiapkan dari tanggal modal sebelum aksi clipboard mobile');
if (salesAnalysisHtml.includes("button.textContent='Sales Belum Diisi'") || !salesAnalysisHtml.includes("button.textContent='Coba Salin Lagi'") || !salesAnalysisHtml.includes('await prepareDailyReport(reportDate)')) failures.push('Salin Daily Report harus tetap tersedia untuk sales parsial dan dapat dicoba ulang');
if (salesAnalysisHtml.includes('<strong>HQ:</strong>') || salesAnalysisHtml.includes('Angka pembagi = seluruh outlet aktif selain BIHQ')) failures.push('Catatan penjelasan kalender HQ masih ditampilkan');
const salesAnalysisStaticHtml = salesAnalysisHtml.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
const salesAnalysisIds = [...salesAnalysisStaticHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
const salesAnalysisDuplicateIds = [...new Set(salesAnalysisIds.filter((id, index) => salesAnalysisIds.indexOf(id) !== index))];
if (salesAnalysisDuplicateIds.length) failures.push(`docs/sales-analysis.html memiliki ID duplikat: ${salesAnalysisDuplicateIds.join(', ')}`);
let salesAnalysisInlineIndex = 0;
for (const match of salesAnalysisHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  salesAnalysisInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/sales-analysis.html#inline-${salesAnalysisInlineIndex}` }); }
  catch (error) { failures.push(`docs/sales-analysis.html inline script ${salesAnalysisInlineIndex}: ${error.message}`); }
}

const mppHtml = await text('docs/mpp-schedule.html');
if (!mppHtml.includes('name="viewport"')) failures.push('MPP · Schedule · Uang Tip belum memiliki viewport responsif');
if (!mppHtml.includes('src="config.js"') || !mppHtml.includes('src="api-client.js')) failures.push('MPP · Schedule · Uang Tip belum terhubung ke API BI-Space');
if (!mppHtml.includes("localStorage.getItem('bakerzin_session')")) failures.push('MPP · Schedule · Uang Tip belum memakai sesi BI-Space');
if (mppHtml.includes('id="login-view"') || mppHtml.includes('id="inp-nik"')) failures.push('Login lama masih terdapat di MPP · Schedule · Uang Tip');
if (mppHtml.includes('<?!= include(')) failures.push('MPP · Schedule · Uang Tip masih memiliki include khusus GAS');
if (!mppHtml.includes('@media (max-width: 900px)')) failures.push('MPP · Schedule · Uang Tip belum memiliki layout mobile');
if (!mppHtml.includes('function requestedMppModule()') || !mppHtml.includes("view === 'schedule'") || !mppHtml.includes("view === 'tip'")) failures.push('Tombol MPP, Schedule, dan Tip belum membuka modul masing-masing');
if (!chatBackend.includes('splitCombinedMppScheduleTipTask_(sheet)') || !chatBackend.includes("scheduleRow[1] = 'Schedule'") || !chatBackend.includes("tipRow[1] = 'Tip'")) failures.push('Menu gabungan MPP · Schedule · Tip belum dimigrasikan menjadi tiga tombol');
if (!await text('docs/index.html').then(value => /mpp-schedule\.html\?[^'"\s]*view=/.test(value) && value.includes('mppScheduleView(task)'))) failures.push('Dashboard belum mengarahkan tiga tombol MPP ke modul yang sesuai');
if (!chatBackend.includes('function mppAllocateTipPoolByAttendance_(') || !chatBackend.includes('const netPool = totalIncome - totalExpense') || !chatBackend.includes('totalAttendance: attendanceAllocation.totalAttendance')) failures.push('Uang Tip belum membagi pendapatan dikurangi pengeluaran secara proporsional terhadap kehadiran');
if (!mppHtml.includes('POOL TIP BERSIH (PENDAPATAN - PENGELUARAN)') || !mppHtml.includes('TIP DASAR PROPORSIONAL')) failures.push('Ringkasan Uang Tip belum menjelaskan mekanisme pembagian proporsional');
if (!mppHtml.includes('Total Kehadiran Outlet') || !mppHtml.includes('Tip Dasar Proporsional') || !mppHtml.includes('app.tipStaffAdjustment')) failures.push('Laporan detail per staff belum mengikuti format pembagian proporsional terbaru');
if (!mppHtml.includes("orientation: 'landscape'") || !mppHtml.includes("'Tip Proporsional', 'Penyesuaian', 'Pinjaman', 'Total Diterima'")) failures.push('Laporan summary bulanan belum menampilkan komponen pembagian tip terbaru');
if (!mppHtml.includes('app.tipEmployeesLoaded') || !mppHtml.includes("app.setupStaffAutocomplete('inp-rwpn-staff'") || !mppHtml.includes("app.setupStaffAutocomplete('inp-loan-staff'")) failures.push('Daftar staff Uang Tip belum dimuat untuk autocomplete Reward/Punishment dan Pinjaman');
if (!mppHtml.includes("moduleToolbar.classList.toggle('d-none', !isMppPage)") || !mppHtml.includes('id="tip-year"') || !mppHtml.includes('dashboard-back-standard')) failures.push('Tombol Dashboard modul langsung belum dirapikan bersama filter periode');
if (!chatBackend.includes('mppUpdateTipTransaction: updateMppTipTransaction') || !chatBackend.includes('function updateMppTipTransaction(') || !mppHtml.includes("app.openEditLoan('${entry.id}')")) failures.push('Pinjaman Uang Tip belum mendukung edit dari ikon pensil');
if (!chatBackend.includes('Math.max(0, Math.min(100, val))') || !chatBackend.includes('const nonLoanBalance = Math.max(0, incomes -') || !mppHtml.includes('app.handleRwPnValueInput')) failures.push('Persentase Reward/Punishment belum dibatasi 0–100% atau masih dapat membuat saldo non-pinjaman minus');
if (!mppHtml.includes('app.tipAutoRefreshTimer') || !mppHtml.includes('app.refreshTipSilently')) failures.push('Daily Income Tip belum memperbarui perhitungan secara otomatis');
if (!mppHtml.includes("app.deleteTipTx('LOAN', '${entry.id}')") || !mppHtml.includes('loan-delete-button')) failures.push('Transaksi pinjaman belum memiliki tombol hapus pada matriks');
if (!mppHtml.includes('app.applyTipOptimisticDelta') || !mppHtml.includes('app.refreshTipSilently') || !mppHtml.includes('app.loadRekapTip({ silent: true })')) failures.push('Simpan pendapatan/pengeluaran Tip masih menunggu pemuatan ulang penuh');
if (!chatBackend.includes('rotationOutlets: mppRotationOutlets_()') || !chatBackend.includes('mppValidateRotationOutlet_(targetEmployee, payload.newOutlet)')) failures.push('Rotasi staff outlet belum memakai daftar outlet aktif dan validasi tujuan khusus');
if (!mppHtml.includes('app.rotationOutlets.length > 0 ? app.rotationOutlets : app.allOutlets') || !mppHtml.includes("withFailureHandler(error => { ui.loader(false);")) failures.push('Popup rotasi staff outlet belum memakai daftar tujuan lintas outlet atau belum menangani kegagalan');
try {
  const tipContext = vm.createContext({ Intl });
  new vm.Script(chatBackend, { filename: 'docs/Code.gs#tip-allocation' }).runInContext(tipContext);
  const positive = vm.runInContext("(function(){var staff={a:{nik:'A',daysCount:2,tipDaily:0},b:{nik:'B',daysCount:1,tipDaily:0}};var result=mppAllocateTipPoolByAttendance_(staff,100);return {a:staff.a.tipDaily,b:staff.b.tipDaily,total:result.allocated,attendance:result.totalAttendance};})()", tipContext);
  const negative = vm.runInContext("(function(){var staff={a:{nik:'A',daysCount:2,tipDaily:0},b:{nik:'B',daysCount:1,tipDaily:0}};var result=mppAllocateTipPoolByAttendance_(staff,-100);return {a:staff.a.tipDaily,b:staff.b.tipDaily,total:result.allocated};})()", tipContext);
  if (positive.a !== 67 || positive.b !== 33 || positive.total !== 100 || positive.attendance !== 3) failures.push('Pembulatan proporsional Uang Tip tidak menjaga total pool positif');
  if (negative.a !== -67 || negative.b !== -33 || negative.total !== -100) failures.push('Pembulatan proporsional Uang Tip tidak menjaga total pool negatif');
} catch (error) {
  failures.push(`Pengujian pembagian proporsional Uang Tip gagal: ${error.message}`);
}
const mppStaticHtml = mppHtml.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
const mppIds = [...mppStaticHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
const mppDuplicateIds = [...new Set(mppIds.filter((id, index) => mppIds.indexOf(id) !== index))];
if (mppDuplicateIds.length) failures.push(`docs/mpp-schedule.html memiliki ID duplikat: ${mppDuplicateIds.join(', ')}`);
let mppInlineIndex = 0;
for (const match of mppHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  mppInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/mpp-schedule.html#inline-${mppInlineIndex}` }); }
  catch (error) { failures.push(`docs/mpp-schedule.html inline script ${mppInlineIndex}: ${error.message}`); }
}

const socializationHtml = await text('docs/sosialisasi.html');
if (!socializationHtml.includes('viewport-fit=cover')) failures.push('Portal Sosialisasi belum aman untuk notch WebView');
if (!socializationHtml.includes('src="config.js"') || !socializationHtml.includes('src="api-client.js')) failures.push('Portal Sosialisasi belum terhubung ke API BI-Space');
if (!socializationHtml.includes("localStorage.getItem('bakerzin_session')")) failures.push('Portal Sosialisasi belum memakai sesi BI-Space');
if (socializationHtml.includes("view === 'LOGIN'") || socializationHtml.includes('function LoginScreen') || socializationHtml.includes("runServer('loginUser'")) failures.push('Halaman login lama masih aktif di Portal Sosialisasi');
if (!socializationHtml.includes("location.href = 'index.html'")) failures.push('Portal Sosialisasi belum memiliki tombol kembali ke Dashboard');
if (!socializationHtml.includes('socializationBootstrap') || !socializationHtml.includes('socializationSubmitQuiz')) failures.push('Portal Sosialisasi belum memakai endpoint internal');
if (!socializationHtml.includes('--bi-red: #c8102e')) failures.push('Tema BI-Space belum diterapkan ke Portal Sosialisasi');
if (!socializationHtml.includes('@media (max-width: 640px)')) failures.push('Portal Sosialisasi belum memiliki layout mobile');
if (!await text('docs/index.html').then(value => value.includes("sosialisasi.html?task="))) failures.push('Menu Sosialisasi belum diarahkan ke halaman internal');

const memoHtml = await text('docs/internal-memo.html');
if (!memoHtml.includes('src="config.js"') || !memoHtml.includes('src="api-client.js') || !memoHtml.includes("localStorage.getItem('bakerzin_session')")) failures.push('Internal Memo belum memakai sesi dan API BI-Space');
if (memoHtml.includes('loginUser') || memoHtml.includes('nikInput')) failures.push('Login NIK lama masih aktif di Internal Memo');
if (/script\.google\.com/.test(memoHtml) || !memoHtml.includes("location.href = 'index.html'")) failures.push('Internal Memo masih bergantung pada Web App lama atau belum punya tombol kembali ke Dashboard');
if (!chatBackend.includes('function memoContext_(token)') || !chatBackend.includes("const isPublisher = employee.outlet === 'BIHQ'") || chatBackend.slice(chatBackend.indexOf('const MEMO = Object.freeze(')).includes("getSheetByName('Data Base')")) failures.push('Internal Memo belum memakai EMP_LIST sebagai data pengguna');
for (const action of new Set([...memoHtml.matchAll(/:\s*'(memo[A-Za-z]+)'/g)].map(match => match[1]))) {
  if (!chatBackend.includes(`    ${action}: `)) failures.push(`Aksi Internal Memo '${action}' belum tersedia di apiActions_`);
}
if (!await text('docs/index.html').then(value => value.includes("internal-memo.html?task="))) failures.push('Menu Internal Memo belum diarahkan ke halaman internal');

const css = await text('docs/ui-modern.css');
if (!/@media\s*\(max-width:\s*760px\)/.test(css)) failures.push('Breakpoint tablet/mobile belum tersedia');
if (!/prefers-reduced-motion/.test(css)) failures.push('Dukungan reduced motion belum tersedia');
if (!/:focus-visible/.test(css)) failures.push('Focus keyboard belum tersedia');

const backend = await text('docs/Code.gs');
if (!backend.includes("SALES_ANALYSIS_SPREADSHEET_ID: '1akfbA3BNDa4sZK95eSRBdYu2BhC60MrxvPZ09pYO7wk'") || !backend.includes('const SHEET_ID  = CONFIG.SALES_ANALYSIS_SPREADSHEET_ID;')) failures.push('Spreadsheet ID Sales Analysis hilang atau tidak lagi menjadi fallback permanen');
if (!backend.includes('mobileNotifications: getMobileNotifications')) failures.push('Endpoint mobileNotifications belum terdaftar');
if (!backend.includes('function getMobileNotifications(token)')) failures.push('Feed notifikasi Android belum tersedia');
if (!backend.includes('mobilePayload')) failures.push('Gateway JSON Android belum tersedia');
if (!backend.includes('mppBootstrap: getMppBootstrap')) failures.push('Endpoint bootstrap MPP belum terdaftar');
if (!backend.includes('function mppSessionEmployee_(token)')) failures.push('Endpoint MPP belum memvalidasi sesi BI-Space');
if (!backend.includes("const MPP_SHEET_BUDGET = 'MPP_BUDGET'")) failures.push('MPP tidak lagi memakai sheet database lama');
if (!backend.includes('socializationBootstrap: getSocializationBootstrap') || !backend.includes('function getSocializationBootstrap(token)')) failures.push('Endpoint bootstrap Portal Sosialisasi belum terdaftar');
if (!backend.includes("const SOCIALIZATION_SPREADSHEET_ID = '1S3aXdOMMcvPePgaQZFnxgMOY7PwFMHv7mApCVBU30Lk'")) failures.push('Portal Sosialisasi tidak lagi memakai database lama yang diminta');
if (!backend.includes('function submitSocializationQuiz(token, materialId, score)')) failures.push('Penyimpanan quiz Portal Sosialisasi belum tersedia');
if (backend.includes('normalizeHeader_(row.productCategory)')) failures.push('Upload Sales COGS masih memakai kategori sebagai penentu WIP');
if ((backend.match(/targetIsWip && !directWip/g) || []).length < 6) failures.push('DIRECT_WIP belum diterapkan konsisten pada upload, background, dan repair Sales COGS');
if (!backend.includes("if (directWip) return;") || !backend.includes("salesUsageMode: directWip ? 'DIRECT_WIP' : 'AUTO_RECIPE'")) failures.push('Mock Recall belum menghentikan penelusuran resep untuk DIRECT_WIP');
try {
  const insertCalls = [];
  const insertContext = vm.createContext({
    console,
    CONFIG: { BQ_PROJECT_ID: 'test-project', BQ_DATASET_ID: 'test-dataset' },
    Utilities: {
      newBlob(value) {
        return { getBytes() { return Array.from(Buffer.from(String(value), 'utf8')); } };
      }
    },
    BigQuery: {
      Tabledata: {
        insertAll(request, projectId, datasetId, tableId) {
          insertCalls.push({ request, projectId, datasetId, tableId });
          return {};
        }
      }
    }
  });
  new vm.Script(backend, { filename: 'docs/Code.gs#insert-all-batch-test' }).runInContext(insertContext);
  insertContext.cloudflareInventoryRequest_ = (method,path,request) => { insertCalls.push({request,path}); return {confirmed:request.rows.length}; };
  const batchRows = Array.from({ length: 1201 }, (_, index) => ({ insertId: `ROW-${index}`, json: { value: `Data ${index}` } }));
  const batchResult = insertContext.insertAll_('stock_card_test', batchRows);
  const batchSizes = insertCalls.map(call => call.request.rows.length);
  if (batchSizes.length !== 25 || batchSizes.slice(0,-1).some(size=>size!==50) || batchSizes.at(-1)!==1) failures.push(`Cloudflare records belum membagi 1.201 baris secara aman: ${batchSizes.join(',')}`);
  if (batchResult.insertedRows !== 1201 || batchResult.batchCount !== 25) failures.push('Ringkasan batch Cloudflare tidak sesuai jumlah baris yang dikirim');
  const showcaseResult = insertContext.resolveSalesTarget_('SHOWCASE PRODUCT', {
    showcase: [{ code: 'SC-1', name: 'SHOWCASE PRODUCT' }],
    wip: [{ code: 'WIP-1', name: 'SHOWCASE PRODUCT' }],
    wipAll: [{ code: 'WIP-1', name: 'SHOWCASE PRODUCT' }],
    products: []
  }, { 'SHOWCASE PRODUCT': { targetType: 'WIP', targetCode: 'WIP-1' } });
  if (showcaseResult.type !== 'SHOWCASE' || showcaseResult.target.code !== 'SC-1') failures.push('Product Showcase belum menang atas kategori atau mapping WIP lama');
  const codeWipResult = insertContext.resolveSalesTarget_('STOCK WIP NAME', {
    showcase: [],
    products: [{ code: 'WIP-2', name: 'STOCK WIP NAME' }],
    wip: [{ code: 'WIP-2', name: 'FORMULA NAME', salesUsageMode: 'AUTO_RECIPE' }],
    wipAll: [{ code: 'WIP-2', name: 'FORMULA NAME', salesUsageMode: 'AUTO_RECIPE' }]
  }, {});
  if (codeWipResult.type !== 'WIP' || codeWipResult.target.code !== 'WIP-2') failures.push('WIP belum ditentukan dari ITEM_CODE hasil pencocokan STOCK_ITEMS.ITEM_NAME');
  const directCatalog = { byCode: { 'WIP-DIRECT': [{ code: 'WIP-DIRECT', name: 'DIRECT ITEM', salesUsageMode: 'DIRECT_WIP', materials: [{ code: 'RAW-1' }] }] } };
  const directSale = { item: { code: 'WIP-DIRECT', name: 'DIRECT ITEM' }, target: { name: 'DIRECT ITEM' }, targetType: 'WIP' };
  if (!insertContext.salesTargetUsesDirectWip_(directSale, directCatalog)) failures.push('SALES_USAGE_MODE DIRECT_WIP belum dikenali pada target penjualan');
  const directRows = [];
  const autoResult = insertContext.autoProduceSalesWipRecursive_({ wipCatalog: directCatalog, rows: directRows }, directSale.item, directSale.item.name, 2, {}, 0);
  if (autoResult !== null || directRows.length) failures.push('DIRECT_WIP masih menghasilkan Production atau pemotongan raw material');
  const fifoState = { OUTLET: { 'WIP-TEST': { '2026-09-12': [] } }, __balances: { OUTLET: { 'WIP-TEST': { '2026-09-12': -0.18 } } } };
  const recoveryPlan = insertContext.salesWipProductionPlan_(fifoState, 'OUTLET', 'WIP-TEST', '2026-09-12', 0.18);
  insertContext.salesAddGeneratedWipLot_(fifoState, 'OUTLET', 'WIP-TEST', '2026-09-12', recoveryPlan.lotShortage, recoveryPlan.productionQty);
  const recoveredLots = insertContext.salesConsumeInventoryLots_(fifoState, 'OUTLET', 'WIP-TEST', '2026-09-12', 0.18);
  if (Math.abs(recoveryPlan.productionQty - 0.36) > 0.0000001 || recoveredLots.some(lot => lot.uncovered) ||
      Math.abs(insertContext.salesBalanceFor_(fifoState, 'OUTLET', 'WIP-TEST', '2026-09-12')) > 0.0000001) {
    failures.push('Pemulihan WIP belum menutup lot FIFO dan saldo minus secara bersamaan');
  }
  insertContext.mockRecallGeneratedWipAllocation_ = function () { throw new Error('Mock Recall DIRECT_WIP tidak boleh membuka generated recipe'); };
  insertContext.mockRecallWipExistingLots_ = function () { return []; };
  const recallState = { materials: [], wipCatalog: directCatalog };
  insertContext.appendMockRecallWipTree_(recallState, 'WIP-DIRECT', 'DIRECT ITEM', [{ qty: 2, unit: 'PCS' }], 1, 0, {}, false);
  if (recallState.materials.length !== 1 || recallState.materials[0].salesUsageMode !== 'DIRECT_WIP') failures.push('Mock Recall DIRECT_WIP masih menampilkan turunan material resep');
} catch (error) {
  failures.push(`Uji batch Cloudflare gagal: ${error.message}`);
}
const frontendStockCard = await text('docs/stock-card.html');
if (!frontendStockCard.includes("item.salesUsageMode==='DIRECT_WIP'?'DIRECT WIP':'WIP'")) failures.push('Mock Recall belum memberi label DIRECT WIP');
if (!frontendStockCard.includes("label+' · '+elapsed+' dtk'") || !frontendStockCard.includes("startBihqBatchProgress('Upload '+(index+1)+'/'+rows.length")) {
  failures.push('Progress Batch Usage belum bergerak dan menampilkan durasi saat server bekerja');
}
const modernUiCss = await text('docs/ui-modern.css');
if (!frontendStockCard.includes('id="stockOpnameButton"') || !frontendStockCard.includes('id="stockOpnameDate"') || !frontendStockCard.includes('id="stockOpnameProgressBar"')) failures.push('UI Upload Stock Opname belum memiliki tombol, pilihan tanggal, dan progress upload');
if (!frontendStockCard.includes('grid-template-columns:repeat(7,minmax(0,1fr))') || !modernUiCss.includes('grid-template-columns: repeat(7, minmax(0, 1fr))')) failures.push('Toolbar Stock Card desktop belum menampung tujuh aksi dalam satu baris');
if (!modernUiCss.includes('.logout-icon-button.dashboard-back-standard') || !modernUiCss.includes('grid-template-columns: 36px minmax(0, auto) auto')) failures.push('Tombol Dashboard pada header Stock Card/Showcase masih berisiko keluar layar');
for (const path of ['docs/index.html', 'docs/stock-card.html', 'docs/showcaselog.html']) {
  if (!(await text(path)).includes('ui-modern.css?v=20261201-1')) failures.push(`${path} belum memaksa browser mengambil perbaikan UI terbaru`);
}
if (!frontendStockCard.includes("server('verifyStockOpname'") || !frontendStockCard.includes("queueOtherStockUpload('STOCK_OPNAME')")) failures.push('UI Upload Stock Opname belum terhubung ke proses verifikasi dan upload');
if (!frontendStockCard.includes('id="stockOpnameConversionModal"') || !frontendStockCard.includes('function continueStockOpnameConversion()') ||
    !frontendStockCard.includes("server('changeDefaultUnit'") || !frontendStockCard.includes('Unit Default baru')) failures.push('Popup perubahan Unit Default dari Stock Opname belum tersedia');
if (!frontendStockCard.includes('id="stockOpnameHistoryButton"') || !frontendStockCard.includes('id="stockOpnameHistorySearch"') ||
    !frontendStockCard.includes('id="stockOpnameHistoryDetailSearch"') || !frontendStockCard.includes("server('stockOpnameHistory'") ||
    !frontendStockCard.includes("server('stockOpnameHistoryDetail'")) failures.push('UI History Upload Stock Opname dan detailnya belum lengkap');
if (!frontendStockCard.includes('id="stockOpnameCorrectDateButton"') || !frontendStockCard.includes('id="stockOpnameCorrectionReason"') ||
    !frontendStockCard.includes("server('stockOpnameCorrectionPreview'") || !frontendStockCard.includes("server('stockOpnameCorrectionApply'")) failures.push('UI koreksi tanggal Stock Opname dengan preview dan alasan wajib belum lengkap');
if (!backend.includes('verifyStockOpname: previewStockOpnameUpload') || !backend.includes('uploadStockOpname: uploadStockOpname')) failures.push('Endpoint Upload Stock Opname belum terdaftar');
if (!backend.includes('stockOpnameHistory: getStockOpnameUploadHistory') || !backend.includes('stockOpnameHistoryDetail: getStockOpnameUploadHistoryDetail') ||
    !backend.includes("record_type: 'OPNAME_DETAIL'")) failures.push('Backend History Stock Opname atau audit detail seluruh item belum tersedia');
if (!backend.includes('stockOpnameCorrectionPreview: previewStockOpnameDateCorrection') || !backend.includes('stockOpnameCorrectionApply: applyStockOpnameDateCorrection') ||
    !backend.includes("record_type: 'OPNAME_CORRECTION'") || !backend.includes('correctionReason: prepared.reason')) failures.push('Backend koreksi tanggal Stock Opname belum menyimpan versi baru dan audit koreksi');
if (!backend.includes('payload.useProvidedFactor === true') || !backend.includes('oldUnit: oldUnit') ||
    !backend.includes("'/v1/items/convert-unit'")) failures.push('Perubahan Unit Default belum mengonversi saldo, riwayat, transfer, dan audit Stock Opname secara konsisten');
if (!backend.includes("event_date: prepared.eventDate") || !backend.includes("event_date <= CAST(@eventDate AS DATE)")) failures.push('Stock Opname backdate belum menghitung dan menyimpan balance pada tanggal SO yang dipilih');
if (!backend.includes('currentQtyAfter: Number(currentBalance[row.code] || 0) + delta')) failures.push('Stock Opname backdate belum meneruskan selisih ke saldo tanggal berikutnya');
if (!backend.includes("'BRANCH', 'LOCATION', 'PRODUCT', 'PRODUCT CODE', 'CATEGORY', 'SUBCATEGORY', 'UNIT', 'OPNAME STOCK'")) failures.push('Parser Stock Opname belum mengikuti header file Excel yang disediakan');
if (!backend.includes("header.columns.BRANCH !== 'A'") || !backend.includes("cells['A' + rowNumber]")) failures.push('Stock Opname belum mewajibkan dan membaca BRANCH dari kolom A');
if (!backend.includes("if (employee.outlet !== 'BIHQ') throw new Error('Upload Stock Opname hanya dapat dilakukan oleh BIHQ.')") ||
    !frontendStockCard.includes("byId('stockOpnameButton').classList.toggle('hidden',!admin)") ||
    !frontendStockCard.includes("if(!APP.user||!APP.user.isAdmin||APP.user.outlet!=='BIHQ')")) failures.push('Upload Stock Opname belum dibatasi khusus BIHQ pada UI dan backend');
if (!backend.includes("if (actualQty < 0) { negativeQty.push")) failures.push('Stock Opname belum menolak dan merinci item dengan QTY negatif');
if (!backend.includes('const effectiveDate = eventDate;') ||
    !backend.includes("'Hasil Stock Opname tanggal '") ||
    !frontendStockCard.includes('QTY hasil SO akan menjadi balance pada tanggal yang dipilih.')) failures.push('Stock Opname belum diterapkan sebagai balance pada tanggal yang dipilih');
if (!frontendStockCard.includes('stock-opname-history-highlight') || !frontendStockCard.includes("Hasil Stock Opname '+formatDate")) failures.push('Riwayat Stock Card belum memiliki baris highlight hasil Stock Opname');
if (!backend.includes("normalizeLocation_(payload.location || 'Store') || 'Store'") ||
    !frontendStockCard.includes("APP.stockOpname.backgroundContext.location:APP.location||'Store'")) failures.push('Upload Stock Opname BIHQ belum memakai penyimpanan Store saat outlet belum dipilih');
if (!frontendStockCard.includes('>Daily Upload</span>') || !frontendStockCard.includes('stock-opname-modal')) failures.push('Label Daily Upload atau penyempurnaan modal Stock Opname belum tersedia');
if (!frontendStockCard.includes('Bulk Repair Konversi Transaksi (BIHQ)') || !frontendStockCard.includes('id="salesRepairType"') ||
    !frontendStockCard.includes("server('previewTransactionRepair'") || !frontendStockCard.includes("queueOtherStockUpload('TRANSACTION_REPAIR')")) {
  failures.push('Tombol atau modal Bulk Repair Konversi Transaksi BIHQ belum lengkap');
}
if (!backend.includes('previewTransactionRepair: previewTransactionConversionRepair') ||
    !backend.includes('repairTransactionConversions: repairTransactionConversions') ||
    !backend.includes('function prepareItemJournalRepairPlan_(')) {
  failures.push('Backend Bulk Repair belum mencakup Sales COGS dan Item Journal');
}
if (!frontendStockCard.includes("server('queueUsageUpload'") || !frontendStockCard.includes("server('usageUploadStatus'") ||
    !frontendStockCard.includes('function pollUsageUploadJob(') || !frontendStockCard.includes('rememberUsageJob(')) {
  failures.push('Upload Sales COGS belum memakai job background dengan progress polling dan resume');
}
if (!backend.includes('queueUsageUpload: queueSalesCogsUpload') || !backend.includes('usageUploadStatus: getSalesCogsUploadStatus') ||
    !backend.includes('function processSalesCogsUploadJobs(') || !backend.includes('function processSalesCogsJobChunk_(') ||
    !backend.includes("recoverStockUploadWorkers_(otherStockUploadJobs_())")) {
  failures.push('Backend job background Sales COGS belum lengkap atau belum terhubung ke maintenance worker');
}
if (!backend.includes("cloudflareInventoryRequest_('POST', '/v1/movements/preload'") ||
    !backend.includes('const batchSize = 100;') ||
    !backend.includes('const runtime = {}, deadline = Date.now() + 240000;') ||
    backend.slice(backend.indexOf('function preloadSalesFifoLots_('), backend.indexOf('function salesHistoryBalanceAtDate_(')).includes('runNamedQuery_(')) {
  failures.push('Upload Sales COGS belum memakai preload FIFO Cloudflare, batch tulis terpecah, dan multi-batch worker');
}
if (!backend.includes('function salesCogsFifoHistoryCache_(') || !backend.includes('function salesCogsFifoCacheApplyRows_(') ||
    !backend.includes('Menyiapkan cache FIFO satu kali untuk seluruh file.') || !backend.includes('job.fifoHistoryDriveId')) {
  failures.push('Upload Sales COGS belum menyimpan dan memakai ulang histori FIFO per pekerjaan');
}
if (!inventoryWorker.includes('async function preloadMovements(') ||
    !inventoryWorker.includes('url.pathname === "/v1/movements/preload"') ||
    !inventoryWorker.includes('STOCK_MOVEMENT_D1_STATEMENTS_PER_BATCH') ||
    !inventoryWorker.includes('env.OPERATIONS_DB.batch(entries.map((entry) => entry.statement))')) {
  failures.push('Worker Cloudflare belum mendukung preload FIFO dan pemecahan batch transaksi stok');
}
const uploadProgressBackend = backend.slice(
  backend.indexOf('function readStockUploadProgress_('),
  backend.indexOf('function ensureStockUploadSummaryShowcaseIsolation_(')
);
const uploadMonitoringBackend = backend.slice(
  backend.indexOf('function getStockUploadMonitoring('),
  backend.indexOf('function parseBihqBatchGroups_(')
);
if (!inventoryWorker.includes('async function listUploadProgress(') ||
    !inventoryWorker.includes('url.pathname === "/v1/upload-progress"') ||
    !backend.includes("cloudflareInventoryRequest_('GET', '/v1/upload-progress?'") ||
    uploadProgressBackend.includes('runNamedQuery_(') ||
    uploadMonitoringBackend.includes('runNamedQuery_(')) {
  failures.push('Progress Daily Upload belum membaca transaksi aktual langsung dari Cloudflare');
}
const showcaseBackend = backend.slice(
  backend.indexOf('function buildShowcaseProgressCalendar_('),
  backend.indexOf('function legacyReadShowcaseAgingBreakdownBigQuery_(')
);
const showcaseBootstrapBackend = backend.slice(
  backend.indexOf('function getShowcaseLogBootstrap('),
  backend.indexOf('function saveShowcaseLog(')
);
const showcaseSaveFrontend = frontendShowcase.slice(
  frontendShowcase.indexOf('function save(){'),
  frontendShowcase.indexOf("byId('eventDate').value=today()")
);
if (!inventoryWorker.includes('async function listShowcaseLog(') ||
    !inventoryWorker.includes('async function listShowcaseAging(') ||
    !inventoryWorker.includes('function buildCurrentShowcaseSummary(') ||
    !inventoryWorker.includes('async function listShowcaseProgress(') ||
    !inventoryWorker.includes('url.pathname === "/v1/showcase-log"') ||
    !inventoryWorker.includes('url.pathname === "/v1/showcase-aging"') ||
    !inventoryWorker.includes('url.pathname === "/v1/showcase-progress"') ||
    !backend.includes("cloudflareInventoryRequest_('GET', '/v1/showcase-log?'") ||
    !backend.includes("cloudflareInventoryRequest_('GET', '/v1/showcase-aging?'") ||
    !backend.includes("current: eventDate === todayIso_() ? 1 : ''") ||
    !backend.includes("cloudflareInventoryRequest_('GET', '/v1/showcase-progress?'") ||
    !frontendShowcase.includes("BAKERZIN_API.call('showcaseLogAging'") ||
    showcaseBackend.includes('runNamedQuery_(') ||
    showcaseBootstrapBackend.includes('readCompletionMap_(') ||
    showcaseBootstrapBackend.includes('runNamedQuery_(') ||
    frontendShowcase.includes('setTimeout(load,250)') ||
    showcaseSaveFrontend.includes('loadShowcaseMonitoring(')) {
  failures.push('Showcase Log belum sepenuhnya membaca Cloudflare atau masih memuat ulang setelah penyimpanan');
}
if (!backend.includes('queueStockPosition: queueStockPositionUpload') ||
    !backend.includes('findStockPositionUpload: findStockPositionUpload') ||
    !backend.includes('stockPositionUploadStatus: getStockPositionUploadStatus') ||
    !backend.includes('retryStockPositionUpload: retryStockPositionUpload') ||
    !backend.includes('function processStockPositionJobItem_(job, prepared, availableLots, scopeAlreadyHeld)') ||
    !backend.includes('existingStockPositionRecordIds_(job, rows)') ||
    !backend.includes('cloudflareBalanceAtDate_(outlet, location')) {
  failures.push('Stock Posisi belum diproses bertahap dengan pemulihan per item dan query saldo terbatas outlet');
}
if (!frontendStockCard.includes("server('queueStockPosition'") ||
    !frontendStockCard.includes("server('findStockPositionUpload'") ||
    !frontendStockCard.includes("server('stockPositionUploadStatus'") ||
    !frontendStockCard.includes("server('retryStockPositionUpload'") ||
    !frontendStockCard.includes('rememberStockPositionJob(') ||
    frontendStockCard.includes("server('uploadStockPosition'")) {
  failures.push('Upload Stock Posisi masih menunggu penyimpanan sinkron atau belum dapat menyambungkan ulang job');
}
if (!backend.includes("const scheduleKey = 'sales-cogs-worker-recurring-v1'") ||
    !backend.includes("everyMinutes(1).create()") ||
    !backend.includes("if (!jobs.length) { clearSalesCogsWorkerTrigger_();") ||
    !backend.includes('Proses terhenti terdeteksi. Worker dijalankan kembali otomatis.') ||
    !backend.includes('candidate.workerLeaseUntil') || !backend.includes('a.lastWorkedAt || a.createdAt')) {
  failures.push('Antrean Sales COGS belum dapat memulihkan trigger macet atau melewati job lama yang masih terkunci');
}
const maintenanceSalesIndex = backend.indexOf('try { recoverStockUploadWorkers_(', backend.indexOf('function refreshDirtyStockBalances()'));
const maintenanceBalanceIndex = backend.indexOf('try { processStockItemSummaryJobs(); }', backend.indexOf('function refreshDirtyStockBalances()'));
if (maintenanceSalesIndex < 0 || maintenanceBalanceIndex < 0 || maintenanceSalesIndex > maintenanceBalanceIndex) {
  failures.push('Maintenance worker masih menjalankan antrean ringkasan sebelum antrean Sales COGS');
}
if (!frontendStockCard.includes("openExpiryAlertModal(\\'TRANSFER\\')") ||
    !frontendStockCard.includes('function openPendingTransferFromAlerts(index)') ||
    frontendStockCard.includes('id="transferNotifications"')) failures.push('Transfer pending belum diringkas bersama notifikasi Expired dan FIFO/FEFO');
if (!backend.includes('function prepareStockOpnameMasterItems_(') || !backend.includes('function addStockOpnameMasterItems_(') ||
    !frontendStockCard.includes('ITEM MASTER BARU')) failures.push('Item baru Stock Opname belum otomatis disiapkan dan ditambahkan ke Master Stock Card');
if (!backend.includes('recalculateFifoFefo: recalculateStockFifoFefo')) failures.push('Endpoint rekalkulasi FIFO/FEFO belum terdaftar');
if (!backend.includes('const startDate = requestedStartDate || stockDefaultRecalcStartDate_(today, days);') ||
    !backend.includes('const baselineDate = stockDateOffset_(startDate, -1);')) failures.push('Baseline rekalkulasi belum ditempatkan sebelum tanggal awal periode');
if (!frontendStockCard.includes('Recalculate FIFO &amp; FEFO')) failures.push('Tombol rekalkulasi FIFO/FEFO belum tersedia');
if (!frontendStockCard.includes("openExpiryAlertModal('FIFO')") && !frontendStockCard.includes("openExpiryAlertModal(\\'FIFO\\')")) failures.push('Daftar detail item FIFO/FEFO belum tersedia');
if (!backend.includes('correctMovement: correctUploadedStockMovement') || !backend.includes('function correctUploadedStockMovement(token, payload)')) failures.push('Endpoint koreksi transaksi upload Stock Card belum tersedia');
if (!backend.includes("insertAll_('stock_movement_corrections'") || !backend.includes('old_qty: oldQty, new_qty: newQty, reason: reason')) failures.push('Audit QTY lama, QTY baru, dan alasan koreksi belum tersimpan');
if (!backend.includes('function convertStockDefaultUnitBigQuery_(')) failures.push('Audit koreksi QTY belum ikut berubah saat Unit Default dikonversi');
if (!backend.includes('function appendLocalTransferCounterpartCorrection_(') ||
    !backend.includes("cloudflareReadTransferEvents_({ transfer_id: transferId })")) failures.push('Koreksi transfer belum menjaga pasangan lokal dan QTY transfer pending di Cloudflare');
if (backend.includes("insertAll_('stock_transfers'") ||
    !backend.includes("function readPendingStockTransfers_(outlet) {\n  const grouped = {};\n  cloudflareReadTransferEvents_({ outlet: outlet })") ||
    !backend.includes("function readStockTransfer_(transferId, outlet) {\n  const rows = cloudflareReadTransferEvents_({ transfer_id: transferId })")) {
  failures.push('Alur transfer Stock Card masih menulis atau membaca stock_transfers melalui BigQuery');
}
if (!backend.includes('function appendGoodsDeliveryRecoveryEvents_(') ||
    !backend.includes('recoveredTransferLineCount: (prepared.recoveryTransfers || []).length')) {
  failures.push('Goods Delivery belum dapat memulihkan event transfer tanpa menggandakan stock OUT');
}
if (!inventoryWorker.includes('source_event_id: cleanText(source.source_event_id') ||
    !inventoryWorker.includes('"photo_data_json", "source_event_id"')) {
  failures.push('Worker transfer belum menyimpan relasi source_event_id');
}
if (!frontendStockCard.includes('id="uploadedCorrectionModal"') || !frontendStockCard.includes('id="uploadedCorrectionReason"') || !frontendStockCard.includes("server('correctMovement'")) failures.push('Modal koreksi transaksi dan alasan wajib belum tersedia di Stock Card');
if (!frontendStockCard.includes('clone.summaryRows=[row]') || !frontendStockCard.includes('map[key].summaryRows.push(row)')) failures.push('Baris penjualan yang diringkas belum dapat dipilih satu per satu saat koreksi');
if (!frontendStockCard.includes('inputmode="decimal"') || !frontendStockCard.includes("parseLocaleNumber(byId('uploadedCorrectionQty').value)")) failures.push('QTY koreksi belum menerima format desimal perangkat Indonesia');
try {
  const transferContext = vm.createContext({ console });
  new vm.Script(backend, { filename: 'docs/Code.gs#transfer-correction-test' }).runInContext(transferContext);
  transferContext.cloudflareReadTransferEvents_ = () => [];
  transferContext.cloudflareLedgerRows_ = () => [{
    source_hash: 'HASH-1', source_file: 'gd.xlsx', source_row: 7, created_at: '2026-09-26T01:00:00Z',
    transfer_id: 'TRF-RECOVERY', quantity: 5, expiry_date: '2026-10-01', item_code: 'ITEM-1',
    item_name: 'Mushroom', category: 'FOOD', unit: 'KG'
  }];
  const recoveryDuplicates = transferContext.findGoodsDeliveryDuplicateRows_('BICP', [{
    rowHash: 'HASH-1', sourceRow: 7, transactionDate: '2026-09-26', gdNumber: 'GD-1',
    itemCode: 'ITEM-1', itemName: 'Mushroom', qty: 5, unit: 'KG'
  }]);
  if (!recoveryDuplicates.length || recoveryDuplicates[0].recoveryMovements.length !== 1 ||
      recoveryDuplicates[0].recoveryMovements[0].transferId !== 'TRF-RECOVERY') {
    failures.push('Pemulihan Goods Delivery tidak menemukan stock OUT Cloudflare yang kehilangan event transfer');
  }
  const rows = [
    { event_id: 'LINE-1', transfer_id: 'TRF-1', status: 'PENDING', from_outlet: 'BICP', from_location: 'Store', to_outlet: 'BIPS', item_code: 'ITEM-1', item_name: 'Mushroom', unit: 'KG', qty: 638, created_at: '2026-09-04T01:00:00Z' },
    { event_id: 'FIX-1', transfer_id: 'TRF-1', status: 'CORRECTED', source_event_id: 'LINE-1', from_outlet: 'BICP', from_location: 'Store', to_outlet: 'BIPS', item_code: 'ITEM-1', item_name: 'Mushroom', unit: 'KG', qty: 6.38, created_at: '2026-09-04T02:00:00Z' },
    { event_id: 'ACCEPT-1', transfer_id: 'TRF-1', status: 'ACCEPTED', source_event_id: 'LINE-1', from_outlet: 'BICP', from_location: 'Store', to_outlet: 'BIPS', to_location: 'Store', item_code: 'ITEM-1', item_name: 'Mushroom', unit: 'KG', qty: 638, received_qty: 6.2, created_at: '2026-09-04T03:00:00Z' }
  ];
  const transfer = transferContext.buildStockTransferFromRows_(rows);
  if (!transfer || Math.abs(transfer.items[0].qty - 6.38) > 0.000001) failures.push('QTY kirim terkoreksi belum dipakai pada detail transfer');
  if (!transfer || Math.abs(transfer.items[0].receivedQty - 6.2) > 0.000001) failures.push('QTY aktual yang sudah diterima berubah akibat koreksi sisi pengirim');
  let pairedRows = [];
  transferContext.Utilities = { getUuid: () => 'NEW-PAIR' };
  transferContext.latestStockMovementCte_ = () => 'WITH latest AS (SELECT 1)';
  transferContext.cloudflareLedgerRows_ = () => [{ record_id: 'PAIR-1', logical_id: 'PAIR-1', version: 1, outlet: 'BICP', location: 'Gudang', item_code: 'ITEM-1', item_name: 'Mushroom', unit: 'KG', direction: 'IN', qty: 638, movement_type: 'Transfer In', info: 'Transfer From Store', expiry_date: '2026-09-30', event_date: '2026-09-04' }];
  transferContext.insertStockCardRows_ = value => { pairedRows = value; };
  const pairedCount = transferContext.appendLocalTransferCounterpartCorrection_({ transfer_id: 'LOCAL-1', logical_id: 'SOURCE-1', outlet: 'BICP', item_code: 'ITEM-1', direction: 'OUT', qty: 638, movement_type: 'Transfer Out', expiry_date: '2026-09-30' }, 6.38, 'Salah desimal', { nik: 'EMP-1', name: 'User Test' }, new Date('2026-09-04T04:00:00Z'));
  if (pairedCount !== 1 || !pairedRows.length || Math.abs(pairedRows[0].json.qty - 6.38) > 0.000001 || pairedRows[0].json.version !== 2) failures.push('Pasangan IN/OUT transfer internal belum dikoreksi sebagai versi baru');
  const londonConversions = {
    'LONDON-CAKE|PCS|PACK': { itemCode: 'LONDON-CAKE', fromUnit: 'PCS', toUnit: 'PACK', factor: 0.2 },
    'LONDON-CAKE|PACK|BOX@15PCS': { itemCode: 'LONDON-CAKE', fromUnit: 'PACK', toUnit: 'BOX@15PCS', factor: 1 / 3 }
  };
  const londonFactor = transferContext.resolveUnitConversionFactor_('LONDON-CAKE', 'PCS', 'BOX@15PCS', {}, londonConversions);
  const londonQty = transferContext.safeSalesConvertedQty_(5, londonFactor, { product: 'LONDON CAKE', sourceRow: 2, unit: 'PCS' }, { name: 'LONDON CAKE', unit: 'BOX@15PCS' });
  if (Math.abs(londonFactor - (1 / 15)) > 0.000000001 || Math.abs(londonQty - (5 / 15)) > 0.000000001) failures.push('Sales PCS belum memakai rangkaian STOCK_UNIT_CONVERSIONS per item menuju BOX@15PCS');
  if (Math.abs(transferContext.resolveUnitConversionFactor_('LONDON-CAKE', 'BOX@15PCS', 'PCS', {}, londonConversions) - 15) > 0.000000001) failures.push('Arah balik rangkaian STOCK_UNIT_CONVERSIONS belum dihitung otomatis');
  const roundedMilkConversions = {
    'FRESH-MILK|ML|PCK@946ML': { itemCode: 'FRESH-MILK', fromUnit: 'ML', toUnit: 'PCK@946ML', factor: 0.001057 }
  };
  const milkFactor = transferContext.resolveUnitConversionFactor_('FRESH-MILK', 'ML', 'PCK@946ML', {}, roundedMilkConversions);
  const milkQty = transferContext.safeSalesConvertedQty_(946, 0.001057, { product: 'FRESH MILK', sourceRow: 37, unit: 'ML' }, { name: 'FRESH MILK', unit: 'PCK@946ML' });
  if (Math.abs(milkFactor - (1 / 946)) > 0.000000000001 || Math.abs(milkQty - 1) > 0.000000000001) {
    failures.push('Konversi kemasan eksplisit belum otomatis mengoreksi faktor manual yang dibulatkan');
  }
} catch (error) {
  failures.push(`Uji koreksi transfer gagal: ${error.message}`);
}
try {
  const backgroundContext = vm.createContext({ console });
  new vm.Script(backend, { filename: 'docs/Code.gs#sales-background-job-test' }).runInContext(backgroundContext);
  const preparedJob = { fileName: 'sales.xlsx', rows: Array.from({ length: 101 }, (_, index) => ({ sourceRow: index + 2 })),
    showcaseRows: Array.from({ length: 26 }, (_, index) => ({ sourceRow: index + 103 })) };
  const batchSizes = [];
  let completed = 0;
  backgroundContext.readSalesCogsJobJson_ = id => id === 'PREPARED' ? preparedJob : { conversions: {}, wipChoices: {} };
  backgroundContext.writePreparedSalesCogsChunk_ = chunk => {
    const size = chunk.rows.length + chunk.showcaseRows.length;
    batchSizes.push(size);
    return { stockRows: [], movementRows: size, autoWipProductionCount: 0 };
  };
  const pendingPlans=new Map();let pendingSequence=0;
  const readPrepared=backgroundContext.readSalesCogsJobJson_;
  backgroundContext.readSalesCogsJobJson_=id=>pendingPlans.has(id)?pendingPlans.get(id):readPrepared(id);
  backgroundContext.Utilities={newBlob:value=>({value})};
  backgroundContext.DriveApp={createFile:blob=>{const id='PENDING-'+(++pendingSequence);pendingPlans.set(id,JSON.parse(blob.value));return{getId:()=>id};},getFileById:id=>({setTrashed:()=>pendingPlans.delete(id)})};
  backgroundContext.stockUploadJobEmployee_=()=>({nik:'HQ-1',outlet:'BIHQ'});
  backgroundContext.acquireStockUploadLock_=()=>({releaseLock(){}});
   backgroundContext.salesCogsFifoHistoryCache_=(job,prepared,runtime)=>runtime.salesCogsFifoHistoryCache={histories:{},targets:{}};
   backgroundContext.salesCogsFifoEnsureRows_=()=>{};
   backgroundContext.salesCogsFifoCacheApplyRows_=()=>{};
  backgroundContext.writeSalesCogsJob_ = job => job;
  backgroundContext.markStockTaskCompleteFromUploads_ = () => { completed++; };
  backgroundContext.cleanupSalesCogsJobFiles_ = () => {};
  const job = { writePlanVersion:2, jobId: 'JOB-1', preparedDriveId: 'PREPARED', requestDriveId: 'REQUEST', status: 'PROCESSING', processed: 0, total: 127, batchSize: 500,
    itemCount: 101, outlets: ['BICP'], transactionDates: ['2026-09-01'], movementRows: 0, autoWipProductionCount: 0,
    ownerNik: 'HQ-1', ownerName: 'HQ', ownerOutlet: 'BIHQ' };
  backgroundContext.processSalesCogsJobChunk_(job);
  if (batchSizes[0] !== 100 || job.processed !== 100 || job.status !== 'PROCESSING') failures.push('Batch pertama Sales COGS background belum membatasi 100 baris');
  backgroundContext.processSalesCogsJobChunk_(job);
  if (batchSizes[1] !== 1 || job.processed !== 101 || job.status !== 'PROCESSING') failures.push('Batas antara Sales dan Showcase belum dijaga');
  backgroundContext.processSalesCogsJobChunk_(job);
  if (batchSizes[2] !== 26 || job.processed !== 127 || job.status !== 'COMPLETE' || job.progress !== 100 || completed !== 1) {
    failures.push('Job Sales COGS background belum menyelesaikan cursor dan status secara bertahap');
  }
  backgroundContext.reduceSalesCogsBatchSize_(job);
  if (job.batchSize !== 50) failures.push('Batch Sales COGS belum mengecil setelah eksekusi melewati waktu');
  const fallbackJob = { ...job, processed: 0, status: 'PROCESSING', batchSize: job.batchSize };
  backgroundContext.processSalesCogsJobChunk_(fallbackJob);
  if (batchSizes[3] !== 50 || fallbackJob.processed !== 50) failures.push('Ukuran batch pemulihan Sales COGS belum diterapkan');
  const recoveryJob = { ...job, jobId: 'JOB-RECOVERY', processed: 0, status: 'PROCESSING', batchSize: 10, d1CpuRecovery: true };
  backgroundContext.processSalesCogsJobChunk_(recoveryJob);
  if (batchSizes[4] !== 10 || recoveryJob.processed !== 10 || recoveryJob.batchSize !== 20) failures.push('Batch Sales COGS belum naik bertahap setelah pemulihan D1');
} catch (error) {
  failures.push(`Uji job background Sales COGS gagal: ${error.message}`);
}
try {
  const repairContext = vm.createContext({ console });
  new vm.Script(backend, { filename: 'docs/Code.gs#item-journal-repair-test' }).runInContext(repairContext);
  repairContext.cleanText_ = value => String(value || '');
  repairContext.parseItemJournalReport_ = () => ({ unauthorizedRowsSkipped: 0, rows: [{
    sourceRow: 2, journalNumber: 'IJ-1', transactionDate: '2026-09-01', outletName: 'Bakerzin Central Park',
    code: 'ITEM1', name: 'London Cake', unit: 'PCS', qty: 5, additionalInfo: 'Koreksi test'
  }] });
  repairContext.readStoreCodeDirectory_ = () => ({ byName: { 'BAKERZIN CENTRAL PARK': { code: 'BICP' } } });
  repairContext.normalizeStoreName_ = value => String(value || '').trim().toUpperCase();
  repairContext.readStockMaster_ = () => [{ code: 'ITEM1', category: 'Food', name: 'London Cake', unit: 'BOX@15PCS' }];
  repairContext.readStockUnitConversions_ = () => ({});
  repairContext.resolveUnitConversionFactor_ = () => 1 / 15;
  repairContext.stockCardTable_ = () => '`test.stock_card`';
  repairContext.digest_ = value => String(value).includes('BICP|2026-09-01|IJ-1') ? 'ROW-HASH' : 'REPAIR-TOKEN';
  repairContext.Utilities = { getUuid: (() => { let id = 0; return () => `ID-${++id}`; })() };
  repairContext.cloudflareLedgerRows_ = () => [{
    record_id: 'OLD-1', logical_id: 'OLD-1', version: 1, outlet: 'BICP', location: 'Store', item_code: 'ITEM1',
    category: 'Food', item_name: 'London Cake', unit: 'BOX@15PCS', direction: 'OUT', qty: 5,
    movement_type: 'Item Journal', info: 'Item Journal Number: IJ-1', event_date: '2026-09-01',
    source_file: 'ITEM_JOURNAL|old.xlsx', source_hash: 'ROW-HASH', source_row: 2
  }];
  const journalPlan = repairContext.prepareItemJournalRepairPlan_({ nik: 'HQ-1', outlet: 'BIHQ' }, { fileName: 'journal.xlsx', base64: 'DATA' });
  const journalChange = journalPlan.changes[0];
  if (journalPlan.changedHashes.length !== 1 || !journalChange || Math.abs(journalChange.correctedSoldQty - (5 / 15)) > 0.0000001 || journalChange.sourceUnit !== 'PCS') {
    failures.push('Bulk Repair Item Journal belum menghitung ulang QTY menggunakan konversi unit terbaru');
  }
} catch (error) {
  failures.push(`Uji Bulk Repair Item Journal gagal: ${error.message}`);
}
try {
  const backendContext = vm.createContext({ console });
  new vm.Script(backend, { filename: 'docs/Code.gs#fifo-fefo-test' }).runInContext(backendContext);
  backendContext.cleanText_ = value => String(value || '');
  backendContext.digest_ = () => 'HASH-SO';
  backendContext.todayIso_ = () => '2026-09-10';
  backendContext.normalizeDate_ = value => String(value || '');
  backendContext.stockOpnameAlreadyImported_ = () => false;
  const realStockOpnameParser = backendContext.parseStockOpnameReport_;
  backendContext.requireSession_ = () => ({ nik: 'HQ-1' });
  backendContext.findEmployee_ = () => ({ nik: 'HQ-1', outlet: 'BIHQ' });
  backendContext.assertEmployeeActive_ = () => {};
  backendContext.ensureStockCardInfrastructure_ = () => {};
  backendContext.normalizeLocation_ = () => 'Store';
  backendContext.readActiveOutlets_ = () => ['BICP', 'BIKK'];
  backendContext.readStockLocations_ = () => ['Store'];
  backendContext.parseStockOpnameReport_ = () => ({ outlets: ['BICP', 'BIKK'], rows: [
    { sourceRow: 2, outlet: 'BICP', code: 'ITEM1', name: 'Item 1', unit: 'PCS', actualQty: 7 },
    { sourceRow: 3, outlet: 'BIKK', code: 'ITEM2', name: 'Item 2', unit: 'KG', actualQty: 4 },
    { sourceRow: 4, outlet: 'BICP', code: 'OTHO1041', name: 'PAJANGAN DEKORASI', category: 'OTHERS', unit: 'PCS', actualQty: 1 }
  ] });
  backendContext.readStockMaster_ = () => [
    { code: 'ITEM1', category: 'Food', name: 'Item 1', unit: 'PCS' },
    { code: 'ITEM2', category: 'Food', name: 'Item 2', unit: 'KG' }
  ];
  backendContext.readStockUnitConversions_ = () => ({});
  // SO now reconciles Sheet-only gaps against D1; this FIFO test has no external API.
  backendContext.cloudflareInventoryRequest_ = () => ({ ok: true, data: [], nextCursor: null });
  backendContext.readStockCodeQtyMapAtDate_ = outlet => outlet === 'BICP' ? { ITEM1: 10 } : { ITEM2: 3 };
  backendContext.readCurrentStockCodeQtyMapForItems_ = outlet => outlet === 'BICP' ? { ITEM1: 14 } : { ITEM2: 8 };
  const opname = backendContext.prepareStockOpnameImport_('TOKEN', { fileName: 'SO.xlsx', base64: 'DATA', eventDate: '2026-09-01', location: 'Store' });
  const item1Opname = opname.items.find(item => item.item.code === 'ITEM1');
  if (!item1Opname || item1Opname.delta !== -3 || item1Opname.currentQtyAfter !== 11) failures.push('Backdate Stock Opname belum mempertahankan flow transaksi setelah tanggal opname');
  if (opname.effectiveDate !== '2026-09-01') failures.push('Tanggal efektif Stock Opname belum sama dengan tanggal yang dipilih');
  if (backendContext.stockIsoDateOffset_('2026-08-31', 1) !== '2026-09-01') failures.push('Tanggal efektif Stock Opname belum aman saat melewati pergantian bulan');
  if (opname.outletCount !== 2 || opname.outlets.map(entry => entry.outlet).join(',') !== 'BICP,BIKK') failures.push('Stock Opname BIHQ belum mengelompokkan satu file berdasarkan multi-branch');
  if (opname.auditItems.length !== 3 || opname.outlets.reduce((total, entry) => total + entry.auditItems.length, 0) !== 3) failures.push('Audit Stock Opname belum menyimpan seluruh item file untuk kebutuhan history');
  if (opname.newItems.length !== 1 || opname.newItems[0].code !== 'OTHO1041' || opname.newItems[0].name !== 'PAJANGAN DEKORASI') failures.push('Item file yang belum ada belum disiapkan sebagai Master Stock Card baru');
  backendContext.parseStockOpnameReport_ = () => ({ outlets: ['BICP'], rows: [
    { sourceRow: 2, outlet: 'BICP', code: 'ITEM1', name: 'Item 1', unit: 'BOX', actualQty: 2 }
  ] });
  const conversionKey = backendContext.stockConversionKey_('ITEM1', 'PCS', 'BOX');
  const pendingConversion = backendContext.prepareStockOpnameImport_('TOKEN', { fileName: 'SO-unit.xlsx', base64: 'UNIT-DATA', eventDate: '2026-09-01', location: 'Store' });
  if (!pendingConversion.requiresConversion || pendingConversion.conversionRequests?.[0]?.key !== conversionKey || pendingConversion.conversionRequests?.[0]?.oldUnit !== 'PCS' || pendingConversion.conversionRequests?.[0]?.newUnit !== 'BOX') failures.push('Perbedaan unit Stock Opname belum meminta Unit file menjadi Unit Default baru');
  backendContext.readStockMaster_ = () => [{ code: 'ITEM1', category: 'Food', name: 'Item 1', unit: 'BOX' }];
  const convertedOpname = backendContext.prepareStockOpnameImport_('TOKEN', { fileName: 'SO-unit.xlsx', base64: 'UNIT-DATA', eventDate: '2026-09-01', location: 'Store' });
  const convertedLine = convertedOpname.items.find(item => item.item.code === 'ITEM1');
  if (!convertedLine || convertedLine.actualQty !== 2 || convertedLine.delta !== -8 || convertedLine.item.unit !== 'BOX') failures.push('Stock Opname belum memakai QTY file setelah Unit file menjadi Unit Default Master');
  backendContext.findEmployee_ = () => ({ nik: 'OUTLET-1', outlet: 'BICP' });
  let outletOpnameRejected = false;
  try {
    backendContext.prepareStockOpnameImport_('TOKEN', { fileName: 'SO-outlet.xlsx', base64: 'OUTLET-DATA', eventDate: '2026-09-01', location: 'Store' });
  } catch (error) { outletOpnameRejected = /hanya dapat dilakukan oleh BIHQ/.test(error.message); }
  if (!outletOpnameRejected) failures.push('Backend masih menerima Upload Stock Opname dari akun outlet');
  backendContext.findEmployee_ = () => ({ nik: 'HQ-1', outlet: 'BIHQ' });
  let inconsistentNewItemRejected = false;
  try {
    backendContext.prepareStockOpnameMasterItems_([
      { code: 'NEW-1', name: 'Item Baru', unit: 'PCS' },
      { code: 'NEW-1', name: 'Item Baru Beda', unit: 'KG' }
    ], []);
  } catch (error) { inconsistentNewItemRejected = /berbeda antar branch/.test(error.message); }
  if (!inconsistentNewItemRejected) failures.push('Item master baru dengan nama/unit berbeda antar branch belum ditolak');
  let insertedMasterRows = [];
  backendContext.ensureStockMasterSheet_ = () => ({
    getLastRow: () => 1,
    getRange: () => ({ setValues: rows => { insertedMasterRows = rows; } })
  });
  backendContext.SpreadsheetApp = { flush() {} };
  backendContext.removeScriptCacheKeys_ = () => {};
  const autoAdded = backendContext.addStockOpnameMasterItems_([{ code: 'OTHO1041', category: 'OTHERS', name: 'PAJANGAN DEKORASI', unit: 'PCS' }]);
  if (autoAdded !== 1 || insertedMasterRows[0]?.join('|') !== 'OTHO1041|OTHERS|PAJANGAN DEKORASI|PCS|true') failures.push('Penulisan item baru ke kolom STOCK_ITEMS belum sesuai urutan master');
  let savedOpnameRows = [];
  let uuidCounter = 0;
  backendContext.safe_ = fn => fn();
  backendContext.acquireStockWriteLock_ = () => ({ releaseLock() {} });
  backendContext.Utilities = { getUuid: () => `SO-${++uuidCounter}` };
  backendContext.formatQty_ = value => String(value);
  backendContext.insertStockCardRows_ = rows => { savedOpnameRows = rows; };
  backendContext.addStockOpnameMasterItems_ = items => items.length;
  backendContext.prepareStockOpnameImport_ = () => ({
    employee: { nik: 'HQ-1' }, fileName: 'SO.xlsx', sourceHash: 'HASH-SO', eventDate: '2026-08-31', effectiveDate: '2026-08-31',
    location: 'Store', outletCount: 1, sourceItemCount: 2, unchangedCount: 1, increaseCount: 1, decreaseCount: 0,
    newItems: [{ code: 'NEW-1', category: 'Food', name: 'Item Baru', unit: 'PCS' }],
    items: [{}], auditItems: [{}, {}], outlets: [{ outlet: 'BICP', sourceItemCount: 2, unchangedCount: 1, increaseCount: 1, decreaseCount: 0,
      auditItems: [{ sourceRow: 2, item: { code: 'ITEM1', category: 'Food', name: 'Item 1', unit: 'PCS' }, cardQty: 5, actualQty: 7, reportQty: 7, conversionFactor: 1, delta: 2, currentQtyAfter: 9 },
        { sourceRow: 3, item: { code: 'ITEM2', category: 'Food', name: 'Item 2', unit: 'KG' }, cardQty: 4, actualQty: 4, reportQty: 4, conversionFactor: 1, delta: 0, currentQtyAfter: 4 }],
      items: [{ sourceRow: 2, item: { code: 'ITEM1', category: 'Food', name: 'Item 1', unit: 'PCS' }, cardQty: 5, actualQty: 7, delta: 2, currentQtyAfter: 9 }] }]
  });
  const uploadedOpname = backendContext.uploadStockOpname('TOKEN', {});
  const savedOpnameMovement = savedOpnameRows.find(row => row.json.record_type === 'MOVEMENT');
  const unchangedOpnameMarker = savedOpnameRows.find(row => row.json.record_type === 'MOVEMENT' && row.json.item_code === 'ITEM2');
  const savedOpnameAudit = savedOpnameRows.find(row => row.json.record_type === 'OPNAME_DETAIL');
  if (uploadedOpname.effectiveDate !== '2026-08-31' || uploadedOpname.masterItemsAdded !== 1 || savedOpnameMovement?.json?.event_date !== '2026-08-31' || savedOpnameMovement?.json?.source_arrival_date !== '2026-08-31') failures.push('Jurnal Stock Opname atau penambahan Master Item belum tersimpan sebagai balance pada tanggal SO');
  if (!savedOpnameAudit || savedOpnameAudit.json.qty !== 7 || JSON.parse(savedOpnameAudit.json.info).cardQty !== 5) failures.push('Audit detail Stock Opname belum menyimpan QTY sebelum dan hasil SO');
  if (!unchangedOpnameMarker || unchangedOpnameMarker.json.qty !== 0 || unchangedOpnameMarker.json.direction !== 'IN') failures.push('Item Stock Opname tanpa selisih belum tetap menyimpan marker balance untuk riwayat');
  backendContext.stockCardTable_ = () => '`test.stock_card`';
  backendContext.cloudflareLedgerRows_ = () => Array.from({length:11},(_,index)=>({record_id:'IMP-'+index, outlet: 'BICP', location: 'Store', source_hash: 'HASH-SO', source_file: 'SO.xlsx', event_date: '2026-09-01', info: 'Import Stock Opname 2026-08-31 · Opening 2026-09-01', created_at: '2026-09-01T00:00:00Z', created_by: 'HQ-1'}));
  const uploadHistory = backendContext.getStockOpnameUploadHistory('TOKEN', { page: 2, query: 'bicp' });
  if (uploadHistory.page !== 2 || uploadHistory.pages !== 2 || uploadHistory.rows[0]?.eventDate !== '2026-08-31') failures.push('Pagination 10 baris atau tanggal History Upload Stock Opname belum benar');
  backendContext.cloudflareLedgerRows_ = () => [{ record_type: 'OPNAME_DETAIL', item_code: 'ITEM1', item_name: 'Item 1', unit: 'PCS', qty: 7, direction: null, info: JSON.stringify({ cardQty: 5, actualQty: 7 }), source_row: 2 }];
  const uploadDetail = backendContext.getStockOpnameUploadHistoryDetail('TOKEN', { outlet: 'BICP', location: 'Store', sourceHash: 'HASH-SO', effectiveDate: '2026-09-01', page: 1, query: 'item' });
  if (uploadDetail.pageSize !== 20 || uploadDetail.rows[0]?.openingQty !== 5 || uploadDetail.rows[0]?.opnameQty !== 7) failures.push('Detail History Stock Opname belum memuat QTY sebelum dan hasil SO dengan pagination 20 baris');
  const correctionSourceRows = [
    { record_id: 'IMP-1', logical_id: 'IMP-1', version: 1, record_type: 'IMPORT', outlet: 'BICP', location: 'Store', movement_type: 'Stock Opname', info: 'Import Stock Opname 2026-08-31 · Opening 2026-09-01', event_date: '2026-09-01', source_file: 'SO.xlsx', source_hash: 'HASH-SO', source_row: 0 },
    { record_id: 'AUD-1', logical_id: 'AUD-1', version: 1, record_type: 'OPNAME_DETAIL', outlet: 'BICP', location: 'Store', item_code: 'ITEM1', category: 'Food', item_name: 'Item 1', unit: 'PCS', qty: 7, movement_type: 'Stock Opname Audit', info: JSON.stringify({ cardQty: 5, actualQty: 7 }), event_date: '2026-09-01', source_file: 'SO.xlsx', source_hash: 'HASH-SO', source_row: 2 },
    { record_id: 'MOV-1', logical_id: 'MOV-1', version: 1, record_type: 'MOVEMENT', outlet: 'BICP', location: 'Store', item_code: 'ITEM1', category: 'Food', item_name: 'Item 1', unit: 'PCS', direction: 'IN', qty: 2, movement_type: 'Stock Opname', event_date: '2026-09-01', source_file: 'SO.xlsx', source_hash: 'HASH-SO', source_row: 2 }
  ];
  backendContext.requireAdmin_ = () => ({ nik: 'HQ-1', outlet: 'BIHQ' });
  backendContext.cloudflareLedgerRows_ = scope => scope.sourceHash ? correctionSourceRows : [];
  backendContext.cloudflareBalanceAtDate_ = () => ({ITEM1:6});
  const correctionPayload = { outlet: 'BICP', location: 'Store', sourceHash: 'HASH-SO', effectiveDate: '2026-09-01', newEventDate: '2026-09-02', reason: 'Tanggal upload sebelumnya salah' };
  const correctionPreview = backendContext.previewStockOpnameDateCorrection('TOKEN', correctionPayload);
  const correctionLine = correctionPreview.items?.[0];
  if (correctionPreview.newEffectiveDate !== '2026-09-02' || correctionLine?.newCardQty !== 6 || correctionLine?.newDelta !== 1 || correctionLine?.currentImpact !== -1) failures.push('Preview koreksi tanggal Stock Opname belum menghitung ulang balance tanggal baru dan dampak saldo dengan benar');
  let savedCorrectionRows = [];
  backendContext.insertStockCardRows_ = rows => { savedCorrectionRows = rows; };
  const correctionResult = backendContext.applyStockOpnameDateCorrection('TOKEN', correctionPayload);
  const correctedMovement = savedCorrectionRows.find(row => row.json.record_type === 'MOVEMENT');
  const correctionAudit = savedCorrectionRows.find(row => row.json.record_type === 'OPNAME_CORRECTION');
  const correctedDetail = savedCorrectionRows.find(row => row.json.record_type === 'OPNAME_DETAIL');
  if (!correctionResult.corrected || correctedMovement?.json?.logical_id !== 'MOV-1' || correctedMovement?.json?.version !== 2 || correctedMovement?.json?.event_date !== '2026-09-02' || !correctionAudit || JSON.parse(correctedDetail?.json?.info || '{}').correctionReason !== correctionPayload.reason) failures.push('Penerapan koreksi tanggal belum menulis versi movement baru dan jejak audit lengkap');
  const historyOpnameMarker = backendContext.mapStockHistoryQueryRow_({ record_id: 'MOV-SO', event_date: '2026-09-02', direction: 'IN', qty: 1, movement_type: 'Stock Opname', info: 'Hasil Stock Opname tanggal 2026-09-02 · Saldo sistem 6 → Balance 7' });
  if (historyOpnameMarker.opnameDate !== '2026-09-02' || historyOpnameMarker.opnameBalance !== 7) failures.push('Data marker Stock Opname pada riwayat belum membawa tanggal dan balance hasil upload');
  backendContext.extractReportCells_ = () => ({
    A1: 'BRANCH', B1: 'LOCATION', C1: 'PRODUCT', D1: 'PRODUCT CODE', E1: 'CATEGORY', F1: 'SUBCATEGORY', G1: 'UNIT', H1: 'OPNAME STOCK',
    A2: 'Bakerzin Central Park', B2: 'Bakerzin Central Park', C2: 'Item Negatif', D2: 'NEG-1', E2: 'Food', F2: 'Raw', G2: 'KG', H2: -0.3
  });
  backendContext.readStoreCodeDirectory_ = () => ({ byName: { 'BAKERZIN CENTRAL PARK': { code: 'BICP' } }, byCode: { BICP: { code: 'BICP' } } });
  let negativeRejected = false;
  try { realStockOpnameParser('DATA', 'SO.xlsx'); }
  catch (error) { negativeRejected = error.message.includes('NEG-1') && error.message.includes('Item Negatif') && error.message.includes('negatif'); }
  if (!negativeRejected) failures.push('Notifikasi Stock Opname belum menampilkan kode dan nama item dengan QTY negatif');
  const outbound = { recordId: 'OUT-1', logicalId: 'OUT-1', date: '2026-08-05', createdAt: '2026-08-05T10:00:00Z', direction: 'OUT', qty: 3, movementType: 'Pemakaian' };
  const testHistory = [
    { recordId: 'IN-1', logicalId: 'IN-1', date: '2026-07-31', createdAt: '2026-07-31T10:00:00Z', direction: 'IN', qty: 10, movementType: 'Goods Receipt', expiryDate: '', sourceArrivalDate: '2026-07-31' },
    { recordId: 'BASE-1', logicalId: 'BASE-1', date: '2026-08-04', createdAt: '2026-08-11T10:00:00Z', direction: 'LOT', qty: 10, movementType: 'Lot Balance Override', info: JSON.stringify({ lots: [{ qty: 10, arrivalDate: '2026-07-31', stockInDate: '2026-07-31', expiryDate: '2026-08-20' }] }) },
    outbound
  ];
  backendContext.calculateFifoSnapshots_(testHistory);
  if (!outbound.fifoUsageLots?.length || outbound.fifoUsageLots[0].expiryDate !== '2026-08-20') failures.push('Rekalkulasi belum mengalokasikan OUT ke expiry FEFO hasil baseline');
  const fefoOutbound = { recordId: 'OUT-FEFO', logicalId: 'OUT-FEFO', date: '2026-08-05', createdAt: '2026-08-05T10:00:00Z', direction: 'OUT', qty: 6, movementType: 'Pemakaian' };
  const fefoSnapshots = backendContext.calculateFifoSnapshots_([
    { recordId: 'BASE-FEFO', logicalId: 'BASE-FEFO', date: '2026-08-04', createdAt: '2026-08-11T10:00:00Z', direction: 'LOT', qty: 10, movementType: 'Lot Balance Override', info: JSON.stringify({ lots: [
      { qty: 5, arrivalDate: '2026-07-30', stockInDate: '2026-07-30', expiryDate: '2026-09-01' },
      { qty: 5, arrivalDate: '2026-08-01', stockInDate: '2026-08-01', expiryDate: '2026-08-20' }
    ] }) },
    fefoOutbound
  ]);
  const fefoUsage = fefoOutbound.fifoUsageLots || [];
  if (fefoUsage.length !== 2 || fefoUsage[0].expiryDate !== '2026-08-20' || fefoUsage[0].qty !== 5 || fefoUsage[1].expiryDate !== '2026-09-01' || fefoUsage[1].qty !== 1) failures.push('Urutan rekalkulasi belum FEFO terlebih dahulu');
  const fefoRemaining = fefoSnapshots['2026-08-05'] || [];
  if (Math.abs(fefoRemaining.reduce((sum, lot) => sum + Number(lot.qty || 0), 0) - 4) > 0.0000001) failures.push('Rekalkulasi FIFO/FEFO mengubah total saldo lot');
  const screenshotOutbound = { recordId: 'OUT-SCREENSHOT', logicalId: 'OUT-SCREENSHOT', date: '2026-08-04', createdAt: '2026-08-04T12:00:00Z', direction: 'OUT', qty: 1.49, movementType: 'WIP Material Usage' };
  const screenshotSnapshots = backendContext.calculateFifoSnapshots_([
    { recordId: 'BASE-SCREENSHOT', logicalId: 'BASE-SCREENSHOT', date: '2026-08-03', createdAt: '2026-08-11T10:00:00Z', direction: 'LOT', qty: 8.47, movementType: 'Lot Balance Override', info: JSON.stringify({ recalculation: { days: 7, baselineDate: '2026-08-03' }, lots: [
      { qty: 8.47, arrivalDate: '2026-07-31', stockInDate: '2026-07-31', expiryDate: '' }
    ] }) },
    { recordId: 'IN-SCREENSHOT', logicalId: 'IN-SCREENSHOT', date: '2026-08-04', createdAt: '2026-08-04T10:00:00Z', direction: 'IN', qty: 100, movementType: 'Goods Receipt', expiryDate: '2027-07-29', sourceArrivalDate: '2026-08-04' },
    screenshotOutbound,
    { recordId: 'OLD-BUGGY-RECALC', logicalId: 'OLD-BUGGY-RECALC', date: '2026-08-04', createdAt: '2026-08-10T10:00:00Z', direction: 'LOT', qty: 106.98, movementType: 'Lot Balance Override', info: JSON.stringify({ recalculation: { days: 7, baselineDate: '2026-08-04' }, lots: [
      { qty: 8.47, arrivalDate: '2026-07-31', stockInDate: '2026-07-31', expiryDate: '' },
      { qty: 98.51, arrivalDate: '2026-08-04', stockInDate: '2026-08-04', expiryDate: '2027-07-29' }
    ] }) }
  ]);
  const screenshotUsage = screenshotOutbound.fifoUsageLots || [];
  const screenshotRemaining = screenshotSnapshots['2026-08-04'] || [];
  const oldRemaining = screenshotRemaining.find(lot => lot.sourceDate === '2026-07-31');
  const newRemaining = screenshotRemaining.find(lot => lot.sourceDate === '2026-08-04');
  if (screenshotUsage.length !== 1 || screenshotUsage[0].sourceDate !== '2026-07-31' || Math.abs(Number(screenshotUsage[0].qty) - 1.49) > 0.0000001) failures.push('Lot lama tanpa expiry belum dipakai secara FIFO sebelum kedatangan baru');
  if (!oldRemaining || Math.abs(Number(oldRemaining.qty) - 6.98) > 0.0000001 || !newRemaining || Math.abs(Number(newRemaining.qty) - 100) > 0.0000001) failures.push('Balance lot setelah rekalkulasi belum menyisakan 6,98 lot lama dan 100 lot baru');
  const dayEightOut = { recordId: 'OUT-DAY-8', logicalId: 'OUT-DAY-8', date: '2026-08-08', createdAt: '2026-08-08T12:00:00Z', direction: 'OUT', qty: 1.8, movementType: 'WIP Material Usage' };
  const dayNineOut = { recordId: 'OUT-DAY-9', logicalId: 'OUT-DAY-9', date: '2026-08-09', createdAt: '2026-08-09T12:00:00Z', direction: 'OUT', qty: 2.09, movementType: 'WIP Material Usage' };
  const reappearanceSnapshots = backendContext.calculateFifoSnapshots_([
    { recordId: 'ACTIVE-RECALC', logicalId: 'ACTIVE-RECALC', date: '2026-08-03', createdAt: '2026-08-11T10:00:00Z', direction: 'LOT', qty: 1.76, movementType: 'Lot Balance Override', info: JSON.stringify({ recalculation: { days: 7 }, lots: [
      { qty: 1.76, arrivalDate: '2026-07-31', stockInDate: '2026-07-31', expiryDate: '' }
    ] }) },
    { recordId: 'IN-100', logicalId: 'IN-100', date: '2026-08-04', createdAt: '2026-08-04T10:00:00Z', direction: 'IN', qty: 100, movementType: 'Goods Receipt', expiryDate: '2027-07-29', sourceArrivalDate: '2026-08-04' },
    dayEightOut,
    { recordId: 'STALE-EXPIRY-OVERRIDE', logicalId: 'STALE-EXPIRY-OVERRIDE', date: '2026-08-09', createdAt: '2026-08-09T10:00:00Z', direction: 'LOT', qty: 99.96, movementType: 'Lot Balance Override', info: JSON.stringify({ note: 'Lengkapi Expired Date melalui notifikasi', lots: [
      { qty: 8.47, arrivalDate: '2026-07-31', stockInDate: '2026-07-31', expiryDate: '2027-06-11' },
      { qty: 91.49, arrivalDate: '2026-08-04', stockInDate: '2026-08-04', expiryDate: '2027-07-29' }
    ] }) },
    dayNineOut
  ]);
  const dayEightLots = reappearanceSnapshots['2026-08-08'] || [];
  const dayNineLots = reappearanceSnapshots['2026-08-09'] || [];
  if (dayEightLots.some(lot => lot.sourceDate === '2026-07-31') || Math.abs(dayEightLots.reduce((sum, lot) => sum + Number(lot.qty || 0), 0) - 99.96) > 0.0000001) failures.push('Lot lama belum habis pada snapshot tanggal 08/08');
  if (dayNineLots.some(lot => lot.sourceDate === '2026-07-31') || Math.abs(dayNineLots.reduce((sum, lot) => sum + Number(lot.qty || 0), 0) - 97.87) > 0.0000001) failures.push('Lot yang sudah habis muncul kembali pada tanggal 09/08');
  const enriched = backendContext.applyKnownExpiryToBaselineLots_([
    { qty: 10, expiryDate: '', sourceDate: '2026-07-31', showcaseDate: '2026-07-31' }
  ], [
    { qty: 4, expiryDate: '2026-08-20', sourceDate: '2026-07-31', showcaseDate: '2026-07-31' }
  ]);
  const enrichedDated = enriched.find(lot => lot.expiryDate === '2026-08-20');
  const enrichedUndated = enriched.find(lot => !lot.expiryDate);
  if (enriched.length !== 2 || !enrichedDated || enrichedDated.qty !== 4 || !enrichedUndated || enrichedUndated.qty !== 6) failures.push('Baseline lot belum membagi QTY dated dan undated dengan benar');
  const expiryCompletion = { date: '2026-08-11', createdAt: '2026-08-11T10:00:00Z', direction: 'LOT', movementType: 'Lot Balance Override', info: JSON.stringify({ note: 'Lengkapi Expired Date melalui notifikasi', lots: [{ qty: 4, expiryDate: '2026-08-20' }] }) };
  if (!backendContext.stockFifoFefoIssue_([expiryCompletion], { code: 'ITEM1', name: 'Item Test', unit: 'PCS' })) failures.push('Item dengan expired terlambat belum ditandai perlu rekalkulasi');
  const recalcMarker = { date: '2026-08-04', createdAt: '2026-08-11T11:00:00Z', direction: 'LOT', movementType: 'Lot Balance Override', info: JSON.stringify({ recalculation: { days: 7 }, lots: [{ qty: 4, expiryDate: '2026-08-20' }] }) };
  if (backendContext.stockFifoFefoIssue_([expiryCompletion, recalcMarker], { code: 'ITEM1', name: 'Item Test', unit: 'PCS' })) failures.push('Notifikasi FIFO/FEFO belum hilang setelah rekalkulasi terbaru');
} catch (error) {
  failures.push(`Pengujian rekalkulasi FIFO/FEFO gagal: ${error.message}`);
}
const transferAuditRequirements = [
  [backend.includes("'Transfer To ' + toLocation + ' · Dari ' + fromLocation"), 'Transfer Out antar-storage belum menyimpan lokasi tujuan dan asal'],
  [backend.includes("'Transfer From ' + fromLocation + ' · Ke ' + toLocation"), 'Transfer In antar-storage belum menyimpan lokasi asal dan tujuan'],
  [backend.includes("'Transfer To Showcase · Dari Store") || backend.includes("'Transfer To Showcase untuk Produk "), 'Transfer Out Store ke Showcase belum memiliki keterangan tujuan'],
  [backend.includes("'Transfer From Store · Ke Showcase"), 'Transfer In Showcase belum memiliki keterangan asal'],
  [backend.includes('isTransferMovementType_(movementType) && !info'), 'Backend belum menolak transaksi transfer otomatis tanpa keterangan'],
  [backend.includes('ensureTransferMovementInfo_(direction, movementType, payload.info)'), 'Backend belum mewajibkan keterangan untuk transfer manual'],
  [frontendStockCard.includes('ASAL / TUJUAN TRANSFER'), 'Form Stock Card belum meminta asal atau tujuan transfer manual']
];
for (const [ok, message] of transferAuditRequirements) {
  if (!ok) failures.push(message);
}

{
  const path = 'docs/absensibreak.html';
  const html = await text(path);
  if (!html.includes('name="viewport"')) failures.push(`${path} tidak memiliki viewport responsif`);
  if (!html.includes("localStorage.getItem('bakerzin_session')")) failures.push(`${path} belum memakai sesi Dashboard utama`);
  if (!html.includes("localStorage.getItem('bakerzin_app_cache')")) failures.push(`${path} belum membaca identitas pengguna Dashboard`);
  if (!html.includes('AKfycbw_KKIyLwdvGWxGtP79-Rj9bc1crEH6Or4QkPnTYknfhUCxC8cXwHNa-SZ3y_B37ybpFw')) failures.push(`${path} tidak memakai endpoint Absensi Break yang disepakati`);
  const staticHtml = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  const ids = [...staticHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length) failures.push(`${path} memiliki ID duplikat: ${duplicateIds.join(', ')}`);
  let inlineIndex = 0;
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    inlineIndex += 1;
    try {
      new vm.Script(match[1], { filename: `${path}#inline-${inlineIndex}` });
    } catch (error) {
      failures.push(`${path} inline script ${inlineIndex}: ${error.message}`);
    }
  }
}

{
  const wrapperPath = 'docs/berita-acara.html';
  const wrapper = await text(wrapperPath) + await text('docs/ba-entry.js');
  if (!wrapper.includes("BAKERZIN_API.call('beritaAcaraHandoff'")) failures.push(`${wrapperPath} belum meminta kode SSO satu kali dari BI-Space`);
  if (!wrapper.includes('AKfycbxBCTJ4BbHWrcVqXNZmtQEjfV_AFnPy_G7J8tkz88hXGPrpX_l01BNOozI0COQenXDyxg')) failures.push(`${wrapperPath} tidak menuju deployment Berita Acara yang disepakati`);
  if (!wrapper.includes('env(safe-area-inset-top')) failures.push(`${wrapperPath} belum aman untuk notch aplikasi mobile`);

  const baBackendPath = 'berita-acara-gas/Code.gs';
  const baBackend = await text(baBackendPath);
  try { new vm.Script(baBackend, { filename: baBackendPath }); }
  catch (error) { failures.push(`${baBackendPath}: ${error.message}`); }
  // Berita Acara production is Cloudflare-only. BigQuery is forbidden here.
  if (!baBackend.includes('CLOUDFLARE ONLY BACKEND')) failures.push('Backend Berita Acara belum ditandai sebagai Cloudflare-only');
  if (!baBackend.includes('BA_CLOUDFLARE_DEFAULT_URL') || !baBackend.includes('bakerzin-inventory-api.operational-bi.workers.dev')) failures.push('Backend Berita Acara belum menunjuk Worker Cloudflare production');
  if (!baBackend.includes('function baCloudflareRequest_(') || !baBackend.includes('function baCloudflareAppend_(')) failures.push('Backend Berita Acara belum memakai helper read/write Cloudflare');
  if (/\bBigQuery\.|BQ_PROJECT_ID|BQ_DATASET_ID|BQ_TABLE_ID|runBqQuery\s*\(|insertToBq\s*\(|berita-acara-digital|berita_acara_app/.test(baBackend)) failures.push('Backend Berita Acara masih memiliki akses atau fallback BigQuery');
  if (!/consumeBeritaAcaraHandoff/.test(baBackend)) failures.push('Backend Berita Acara belum memvalidasi handoff melalui EMP_LIST BI-Space');
  if (!baBackend.includes('function requireBaSession_(')) failures.push('Operasi Berita Acara belum dilindungi sesi server-side');
  if (!baBackend.includes('function baResolveApprovalState_(') || !baBackend.includes('Current_Approval_Position')) failures.push('Alur approval Berita Acara belum memakai pemetaan dinamis');
  if (!baBackend.includes('at: row.submitted_at || row.timestamp || null')) failures.push('Timeline Berita Acara masih dapat memakai waktu approval sebagai waktu dibuat');
  if (!baBackend.includes("BA_MPP_EMP_LIST_SHEET =\n  'EMP_LIST'") || !baBackend.includes('getRange(2, 5, lastRow - 1, 1)')) failures.push('Dropdown posisi approval belum berasal dari EMP_LIST kolom E');
  if (!baBackend.includes('function authorizeBeritaAcaraServices()')) failures.push('Backend Berita Acara belum memiliki fungsi otorisasi satu kali untuk scope Spreadsheet');
  if (!baBackend.includes('function notifyBiSpaceBaEvent_(')) failures.push('Backend Berita Acara belum mengirim aktivitas ke push BI-Space');
  if (!baBackend.includes('function notifyCommittedBaEvent(') || !baBackend.includes("getRawLatestRow(\n      submissionId,\n      true")) failures.push('Approval Berita Acara belum memakai metadata-only dan notifikasi terverifikasi setelah commit');
  for (const kind of ['NEW', 'UPDATED', 'APPROVED', 'REJECTED']) {
    if (!new RegExp("kind\\s*:\\s*['\\\"]" + kind + "['\\\"]").test(baBackend)) failures.push(`Notifikasi Berita Acara belum mencakup ${kind}`);
  }
  if (/USER_SHEET_NAME|USER_SS_ID/.test(baBackend)) failures.push('Backend Berita Acara masih memakai database login lama');

  const baMobileIndex = await text('berita-acara-gas/Index.html');
  const baResponsive = await text('berita-acara-gas/MobileResponsiveStyles.html');
  if (!baMobileIndex.includes('viewport-fit=cover')) failures.push('Shell Berita Acara belum aman untuk notch WebView');
  if (!baMobileIndex.includes("include('MobileResponsiveStyles')")) failures.push('Shell Berita Acara belum memuat lapisan mobile bersama');
  if (!baMobileIndex.includes('refreshBeritaAcaraResponsiveLayout(container)')) failures.push('Form dinamis Berita Acara belum disegarkan setelah dimuat');
  if (!baResponsive.includes('.ba-responsive-table')) failures.push('Tabel Berita Acara belum memiliki tampilan kartu mobile');
  if (!baResponsive.includes("table.setAttribute") && !baResponsive.includes("cell.setAttribute('data-mobile-label'")) failures.push('Label kolom tabel mobile Berita Acara belum dibuat otomatis');
  if (!baResponsive.includes('ba-mobile-sidebar-open')) failures.push('Sidebar mobile Berita Acara belum dapat dibuka');
  if (!baResponsive.includes('safe-area-inset-top')) failures.push('Lapisan mobile Berita Acara belum memperhitungkan safe area');
  let baResponsiveScriptIndex = 0;
  for (const match of baResponsive.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    baResponsiveScriptIndex += 1;
    try { new vm.Script(match[1], { filename: `berita-acara-gas/MobileResponsiveStyles.html#inline-${baResponsiveScriptIndex}` }); }
    catch (error) { failures.push(`MobileResponsiveStyles inline script ${baResponsiveScriptIndex}: ${error.message}`); }
  }

  const baIndexPath = 'berita-acara-gas/Index.html';
  const baIndex = await text(baIndexPath);
  if (!baIndex.includes('initialBiSpaceUser')) failures.push('Berita Acara belum memuat identitas dari sesi BI-Space');
  if (!baIndex.includes('font-awesome/6.0.0/css/all.min.css')) failures.push('Shell Berita Acara belum memuat ikon Font Awesome untuk tombol pemetaan approval');
  if (!baIndex.includes('function switchBaMode(')) failures.push('Mode Approval dan User Berita Acara belum dapat ditukar');
  if (/id=["'](?:nik|outlet|loginBtn)["']/.test(baIndex)) failures.push('Halaman login lama masih tampil pada Berita Acara');
  const approvalDashboard = await text('berita-acara-gas/ApprovalDashboard.html');
  const outletDashboard = await text('berita-acara-gas/OutletDashboard.html');
  if (!approvalDashboard.includes('SWITCH TO USER MODE')) failures.push('Approval Dashboard belum memiliki tombol Switch to User Mode');
  if (!approvalDashboard.includes('ba-mode-label-mobile">USER MODE')) failures.push('Switch to User Mode belum jelas pada layar mobile');
  if (!outletDashboard.includes('ba-mode-label-mobile">APPROVAL')) failures.push('Switch to Approval Mode belum jelas pada layar mobile');
  if (!approvalDashboard.includes('ba-approval-table-wrap')) failures.push('Approval Dashboard belum memiliki pembungkus tabel khusus mobile');
  if (!approvalDashboard.includes('.ba-approval-table th:nth-child(4) { width: 8%; }') || !approvalDashboard.includes('ba-detail-button whitespace-nowrap')) failures.push('Kolom Outlet dan tombol Detail Approval Mode masih dapat turun baris pada desktop');
  if (!approvalDashboard.includes('ba-approve-button')) failures.push('Tombol Approve belum dilindungi dari pemenggalan teks');
  if (!approvalDashboard.includes('function sendCommittedNotification(') || !approvalDashboard.includes("sendCommittedNotification(item.Submission_ID, 'APPROVED')") || !approvalDashboard.includes('.withFailureHandler(error =>')) failures.push('Approval Dashboard belum merespons cepat dan menangani kegagalan server');
  if (!approvalDashboard.includes('openApprovalSettings()') || !approvalDashboard.includes('Pemetaan Approval')) failures.push('Approval Dashboard belum memiliki pengaturan pemetaan approval');
  if (!approvalDashboard.includes('fas fa-cog') || !/<div class="h-8 w-\[1px\][\s\S]*?<button onclick="openApprovalSettings\(\)"/.test(approvalDashboard)) failures.push('Ikon gerigi pemetaan approval belum terlihat di kanan garis vertikal');
  if (!outletDashboard.includes('ba-user-toolbar') || !outletDashboard.includes('ba-user-filters') || !outletDashboard.includes('ba-user-history-table')) failures.push('Dashboard User Berita Acara belum memiliki toolbar dan tabel responsif yang rapi');
  if (!approvalDashboard.includes('function renderApprovalTimeline(') || !outletDashboard.includes('function renderApprovalTimeline(')) failures.push('Detail Berita Acara belum menampilkan timeline approval');
  if (!baResponsive.includes('.ba-approval-toolbar')) failures.push('Filter Approval belum memiliki tata letak mobile khusus');
  if (!baResponsive.includes('white-space: nowrap !important')) failures.push('Teks aksi Approval masih dapat melipat');
  if (!baResponsive.includes('#appContainer .ba-mode-switch')) failures.push('Tombol pergantian mode belum memiliki layout mobile khusus');
  if (!baResponsive.includes('input[type="file"]::file-selector-button')) failures.push('Input foto/file belum dioptimalkan untuk mobile');
  if (!baResponsive.includes('#appContainer #modalActions')) failures.push('Tombol modal belum dapat membungkus pada mobile');
  if (!baResponsive.includes('max-width: 900px')) failures.push('Breakpoint responsif belum mencakup HP landscape dan tablet kecil');
  if (!baResponsive.includes('height: auto !important;') || !baResponsive.includes('overflow: visible !important;')) failures.push('Kartu mobile Berita Acara masih dapat tertutup area tabel yang terlalu tinggi');
  if (!approvalDashboard.includes('Memuat dokumen Berita Acara')) failures.push('Approval Dashboard belum memiliki status awal saat data dimuat');
  if (!approvalDashboard.includes('Data membutuhkan waktu lebih lama')) failures.push('Approval Dashboard belum memiliki timeout yang terlihat');
  if (!outletDashboard.includes('Memuat riwayat dokumen')) failures.push('Outlet Dashboard belum memiliki status awal saat data dimuat');
  if (!outletDashboard.includes('.withFailureHandler(function(error)')) failures.push('Outlet Dashboard belum menampilkan kegagalan pemuatan data');
  if (!/Data Berita Acara gagal dimuat(?: dari Cloudflare)?:/.test(baBackend)) failures.push('Backend Berita Acara masih menyembunyikan error pemuatan sebagai daftar kosong');
  const approvalFixture = await text('scripts/fixtures/approval-responsive.html');
  if (!approvalFixture.includes('Approval Dashboard Responsive Fixture')) failures.push('Fixture visual Approval Dashboard belum tersedia');
  const formFixture = await text('scripts/fixtures/form-responsive.html');
  if (!formFixture.includes('Berita Acara Form Responsive Fixture')) failures.push('Fixture visual seluruh form Berita Acara belum tersedia');
  const outletFixture = await text('scripts/fixtures/outlet-responsive.html');
  if (!outletFixture.includes('Outlet Dashboard Responsive Fixture')) failures.push('Fixture visual Outlet Dashboard belum tersedia');
  if (!outletDashboard.includes('SWITCH TO APPROVAL MODE')) failures.push('User Mode approver belum memiliki tombol kembali ke Approval Mode');

  const baHtmlFiles = (await readdir('berita-acara-gas')).filter(name => /\.html$/i.test(name));
  if (baHtmlFiles.length !== 23) failures.push(`Folder Berita Acara seharusnya berisi 23 HTML termasuk CSS terbangun dan lapisan responsif bersama, ditemukan ${baHtmlFiles.length}`);
  for (const fileName of baHtmlFiles) {
    const path = `berita-acara-gas/${fileName}`;
    const html = await text(path);
    let inlineIndex = 0;
    for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      inlineIndex += 1;
      const script = match[1].replace(/<\?[\s\S]*?\?>/g, 'null');
      try { new vm.Script(script, { filename: `${path}#inline-${inlineIndex}` }); }
      catch (error) { failures.push(`${path} inline script ${inlineIndex}: ${error.message}`); }
    }
  }
  try {
    const baManifestText = await text('berita-acara-gas/appsscript.json');
    const baManifest = JSON.parse(baManifestText);
    const baScopes = Array.isArray(baManifest.oauthScopes) ? baManifest.oauthScopes : [];
    const baServices = baManifest.dependencies && Array.isArray(baManifest.dependencies.enabledAdvancedServices)
      ? baManifest.dependencies.enabledAdvancedServices
      : [];
    if (baScopes.some(scope => /bigquery/i.test(String(scope)))) failures.push('Manifest Berita Acara masih meminta OAuth scope BigQuery');
    if (!baScopes.includes('https://www.googleapis.com/auth/spreadsheets')) failures.push('Manifest Berita Acara belum meminta izin Spreadsheet untuk membaca EMP_LIST');
    if (baServices.some(service => /bigquery/i.test(String(service.serviceId || service.userSymbol || '')))) failures.push('Manifest Berita Acara masih mengaktifkan Advanced Service BigQuery');
  } catch (error) {
    failures.push(`berita-acara-gas/appsscript.json: ${error.message}`);
  }

  const gasDeployWorkflow = await text('.github/workflows/deploy-berita-acara-gas.yml');
  if (!gasDeployWorkflow.includes('branches: [main]')) failures.push('Deployment GAS belum dibatasi ke branch main');
  if (!gasDeployWorkflow.includes('needs: validate')) failures.push('Deployment GAS belum menunggu validasi');
  if (!gasDeployWorkflow.includes('CLASPRC_JSON')) failures.push('Workflow GAS belum memakai credential clasp dari GitHub Secrets');
  if (!gasDeployWorkflow.includes('create-deployment --deploymentId')) failures.push('Workflow GAS belum memperbarui deployment lama');
  if (!gasDeployWorkflow.includes('clasp@3.1.3 push --force')) failures.push('Workflow GAS belum menyinkronkan seluruh source dari main');
  const gasIgnore = await text('berita-acara-gas/.claspignore');
  if (!gasIgnore.includes('!**/*.html') || !gasIgnore.includes('!**/*.gs')) failures.push('Daftar file clasp belum mencakup HTML dan Code.gs');
  const gasSetupScript = await text('setup-gas-auto-deploy.ps1');
  if (!gasSetupScript.includes('function Test-NpxCandidate')) failures.push('Setup GAS belum memvalidasi instalasi Node.js/npx');
  if (!gasSetupScript.includes('c97fa376d2becdc8863fcd3ca2dd9a83a9f3468ee7ccf7a6d076ec66a645c77a')) failures.push('Unduhan Node.js portable belum dilindungi verifikasi SHA-256');
}
if (!apiClient.includes('function installBakerzinTypography()') || !apiClient.includes('--bakerzin-ui-font')) failures.push('Tipografi global Bakerzin Workspace belum dipasang melalui API client bersama');
if (!(await text('docs/absensibreak.html')).includes('--sans: "Inter"')) failures.push('Absensi Break belum memakai tipografi Inter yang seragam');
if (/['"]Transfer (?:In|Out)(?: Antar Outlet)?['"]\s*,\s*['"]['"]/.test(backend)) {
  failures.push('Masih ada transaksi Transfer In/Out otomatis yang dibuat dengan keterangan kosong');
}
const actionBlock = backend.match(/function apiActions_\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || '';
const allowedActions = new Set([...actionBlock.matchAll(/^\s*([A-Za-z0-9_]+)\s*:/gm)].map(match => match[1]));
if (!allowedActions.has('chatMentions') || !backend.includes('function getChatMentionSuggestions(')) failures.push('Endpoint saran mention chat belum tersedia');
if (!chatHtml.includes("api('chatMentions'") || !chatHtml.includes('id="mentionMenu"')) failures.push('UI chat belum mendukung mention anggota dengan @');
if (!chatHtml.includes('id="dashboardBack"') || !chatHtml.includes('function backToDashboard(')) failures.push('Tombol kembali ke Dashboard belum tersedia di Pesan & Tugas');
if (!chatHtml.includes('.top{position:sticky;top:0;')) failures.push('Header nama grup chat belum dibuat sticky');
if (backend.includes("title: 'Outlet ' + outlet") || backend.includes("'Outlet ' + chatRoomOutlet_(roomId)")) failures.push('Nama grup outlet masih memakai awalan Outlet');
if (!chatHtml.includes('bi_chat_messages_v2:') || !chatHtml.includes("delivery:'pending'")) failures.push('Cache dan status kirim instan chat belum tersedia');
if (!chatHtml.includes('aria-label="Info dibaca"') || !chatHtml.includes("tasks.slice(0,3)")) failures.push('Ikon info baca atau batas tiga task belum tersedia');
if (!chatHtml.includes('function loadOlderMessages(') || !chatHtml.includes("api('chatMessages',[token,roomId,before])")) failures.push('Riwayat chat lama belum dapat dimuat saat scroll ke atas');
if (!chatHtml.includes('function wireMediaThumbnails(') || !chatHtml.includes('id="mediaModal"')) failures.push('Preview gambar dan PDF di dalam chat belum tersedia');
if (!chatHtml.includes('function syncVisualViewport(') || !chatHtml.includes('top:var(--chat-visual-top,0px)') || !chatHtml.includes('height:var(--chat-visual-height,100dvh)')) failures.push('Header grup chat belum dikunci saat keyboard mobile terbuka');
if (!backend.includes("dueAt: row[4] ? chatIso_(row[4]) : ''") || !backend.includes("employee.outlet === 'BIHQ' && type === 'OUTLET'")) failures.push('Deadline kosong atau visibilitas task outlet BIHQ belum benar');
if (!chatHtml.includes("timeZone:'Asia/Jakarta'") || !chatHtml.includes('id="completeModal"') || !chatHtml.includes('Menyimpan...')) failures.push('Zona waktu, modal penyelesaian, atau status simpan task belum tersedia');
if (!chatHtml.includes('grid-template-columns:repeat(auto-fit')) failures.push('Kartu task belum dibuat simetris dan memenuhi lebar');
if (!chatHtml.includes('delivery-dot pending') || !chatHtml.includes('delivery-dot sent')) failures.push('Status kirim belum memakai dot kuning dan hijau');
if (!chatHtml.includes("q('send').addEventListener('pointerdown'") || !chatHtml.includes('function keepComposerFocus(')) failures.push('Keyboard chat belum dipertahankan saat tombol Send ditekan');
if (!apiClient.includes('function syncChatLayerViewport()') || !apiClient.includes("global.visualViewport.addEventListener('resize', syncChatLayerViewport)")) failures.push('Iframe induk chat belum mengikuti visual viewport saat keyboard terbuka');
const chatMobileFixture = await text('scripts/fixtures/chat-mobile-cache.html');
if (!chatMobileFixture.includes('Chat Mobile Cache Fixture') || !chatMobileFixture.includes('bi_chat_bootstrap_v3:')) failures.push('Fixture pengujian header chat mobile belum tersedia');
if (!chatHtml.includes('placeholder="Tulis pesan..."')) failures.push('Placeholder input chat belum diringkas');
if (!chatHtml.includes('bi_chat_bootstrap_v3:') || !chatHtml.includes('function readBootstrapCache(') || !chatHtml.includes('function applyBootstrap(')) failures.push('Daftar grup chat belum memakai cache-first bootstrap');
for (const action of ['chatTaskProgress', 'chatSearch', 'chatRoomDetails', 'chatUpdateRoom', 'chatUpdateTask', 'chatDeleteTask']) {
  if (!allowedActions.has(action)) failures.push(`Endpoint Pesan & Tugas '${action}' belum tersedia`);
}
if (!backend.includes('function requireChatTaskManager_(') || !backend.includes("employee.outlet !== 'BIHQ' && creatorNik !== employee.nik")) failures.push('Izin edit/hapus task belum dibatasi untuk creator dan BIHQ');
if (!chatHtml.includes('data-task-menu=') || !chatHtml.includes('id="taskManageModal"') || !chatHtml.includes("api('chatDeleteTask'")) failures.push('Menu tiga titik edit/hapus task belum tersedia');
if (!backend.includes('Persist chat notification failed') || !chatHtml.includes('max=1280')) failures.push('Pembuatan task bergambar belum dilindungi dari kegagalan notifikasi atau ukuran gambar besar');
if (!chatHtml.includes('id="taskInfoModal"') || !chatHtml.includes("api('chatTaskProgress'")) failures.push('Informasi progress task per outlet/person belum tersedia');
if (!chatHtml.includes('id="chatSearch"') || !chatHtml.includes("api('chatSearch'")) failures.push('Pencarian pesan per grup belum tersedia');
if (!chatHtml.includes('id="groupModal"') || !chatHtml.includes("api('chatRoomDetails'") || !chatHtml.includes("api('chatUpdateRoom'")) failures.push('Edit keterangan grup dan history task belum tersedia');
if (!backend.includes("chat-schema-v4") || !backend.includes("'DESCRIPTION', 'UPDATED_BY_NIK'") || !backend.includes("MEMBERS: ['ROOM_ID', 'NIK'")) failures.push('Migrasi schema grup chat dan anggota belum tersedia');

// ---------- Dashboard fokus Informasi terbaru ----------
const dashboardHtml = await text('docs/index.html');
if (/BIHQ CONTROL TOWER/i.test(dashboardHtml) || dashboardHtml.includes('renderOutletProgressSection') || dashboardHtml.includes('bihq-progress')) {
  failures.push('Bagian BIHQ Control Tower masih ada di dashboard');
}
if (/Daftar pekerjaan aktif/i.test(dashboardHtml)) failures.push('Label Daftar pekerjaan aktif masih ada di dashboard');
if (!dashboardHtml.includes('renderDashboardNews()')) failures.push('Dashboard tidak lagi menampilkan Informasi terbaru');
if (!/BAKERZIN_STATE\.page==='dashboard'\?dashboard:taskCard/.test(dashboardHtml)) {
  failures.push('Dashboard belum fokus hanya pada Informasi terbaru');
}
for (const orphan of ['loadOutletProgress', 'filterOutletProgress', 'setOutletProgressView', 'renderProgressSummary', 'readOutletProgressCache']) {
  if (dashboardHtml.includes(orphan)) failures.push(`Sisa kode Control Tower '${orphan}' belum dibersihkan`);
}

// ---------- Waktu chat dan task konsisten WIB ----------
if (!backend.includes('function chatNow_()') || !backend.includes('function chatIso_(') || !backend.includes('function chatDueValue_(')) {
  failures.push('Helper waktu chat yang bebas zona waktu Spreadsheet belum tersedia');
}
if (!backend.includes('const CHAT_TIMEZONE_OFFSET_MS')) failures.push('Offset WIB untuk chat belum didefinisikan');
if (/appendRow\(\[id, roomId, sequence \+ 1,[^\]]*new Date\(\)/.test(backend)) {
  failures.push('Pesan chat masih menyimpan waktu sebagai Date yang bergantung zona waktu Spreadsheet');
}
if (!backend.includes("if (!/_AT$/.test(header) || sheet.getMaxRows() < 2) return;")) {
  failures.push('Kolom waktu chat belum dipaksa berformat teks');
}
try {
  const chatTimeContext = vm.createContext({
    console,
    Utilities: { formatDate(date, zone) { return { 'Asia/Jakarta': '+0700', 'Asia/Tokyo': '+0900' }[zone] || '+0000'; } }
  });
  new vm.Script(backend, { filename: 'docs/Code.gs#chat-timezone-test' }).runInContext(chatTimeContext);
  chatTimeContext.chatSpreadsheet_ = () => ({ getSpreadsheetTimeZone: () => 'Asia/Jakarta' });
  chatTimeContext.chatLegacyShiftMs_.cached = undefined;
  if (chatTimeContext.chatIso_('2026-08-22T03:15:00.000Z') !== '2026-08-22T03:15:00.000Z') {
    failures.push('Timestamp ISO chat tidak boleh digeser ulang saat dibaca');
  }
  if (chatTimeContext.chatDueValue_('2026-08-22T17:30') !== '2026-08-22T10:30:00.000Z') {
    failures.push('Batas waktu task belum dibaca sebagai waktu Asia/Jakarta');
  }
  const storedNow = chatTimeContext.chatNow_();
  if (typeof storedNow !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(storedNow)) {
    failures.push('Waktu chat harus disimpan sebagai teks ISO-8601 UTC, bukan objek Date');
  }
  chatTimeContext.chatSpreadsheet_ = () => ({ getSpreadsheetTimeZone: () => 'Asia/Tokyo' });
  chatTimeContext.chatLegacyShiftMs_.cached = undefined;
  const legacyCell = vm.runInContext("new Date('2026-08-22T03:15:00Z')", chatTimeContext);
  if (chatTimeContext.chatIso_(legacyCell) !== '2026-08-22T05:15:00.000Z') {
    failures.push('Jam chat lama belum dikoreksi terhadap zona waktu Spreadsheet');
  }
} catch (error) {
  failures.push(`Uji zona waktu chat gagal: ${error.message}`);
}

// ---------- Sticky task ringkas dan dapat dibuka ----------
if (!chatHtml.includes('class="task-done-btn"') || !chatHtml.includes('data-complete=')) {
  failures.push('Tombol Selesai sticky task belum diganti centang dalam kotak hijau');
}
if (/<button data-complete="'\+esc\(t\.id\)\+'">Selesai<\/button>/.test(chatHtml)) {
  failures.push('Tombol teks Selesai masih dipakai pada sticky task');
}
if (!/\.pin \.task-done-btn[^{]*\{[^}]*border-radius:7px/.test(chatHtml)) failures.push('Tombol centang sticky task belum berbentuk kotak');
if (!/\.pin \.task-done-btn\{[^}]*background:#15803d/.test(chatHtml)) failures.push('Tombol centang sticky task belum berwarna hijau');
if (chatHtml.includes('class="task-info-btn"')) failures.push('Tombol i sticky task belum disatukan dengan menu titik tiga');
if (!chatHtml.includes('id="taskInfoFromMenu"')) failures.push('Menu titik tiga belum memuat Informasi Penyelesaian');
if (!/\.pin\{[^}]*padding:(?:5px 6px 5px 10px|0 6px 0 0)/.test(chatHtml)) failures.push('Kotak sticky task belum diringkas tingginya');
if (!/\.pins\{[^}]*padding:(?:6px|2px) 14px/.test(chatHtml)) failures.push('Area sticky task masih menyisakan ruang kosong berlebih');
if (!chatHtml.includes('data-task-detail=') || !chatHtml.includes('function openTaskDetail(') || !chatHtml.includes('id="taskDetailModal"')) {
  failures.push('Task belum dapat diklik untuk menampilkan deskripsi dan deadline');
}
if (!chatHtml.includes('function taskDetailHtml(') || !/taskDetailHtml[\s\S]{0,1200}DEADLINE/.test(chatHtml) || !/taskDetailHtml[\s\S]{0,1200}DESKRIPSI/.test(chatHtml)) {
  failures.push('Detail task belum menampilkan deskripsi dan deadline');
}
for (const action of ['lostFoundBootstrap', 'lostFoundOutlets', 'lostFoundItems', 'lostFoundItemDetail', 'lostFoundSave', 'lostFoundUpdate', 'lostFoundProcess']) {
  if (!allowedActions.has(action)) failures.push(`Endpoint Lost And Found '${action}' belum tersedia`);
  if (!lostFoundHtml.includes(`"${action}"`)) failures.push(`UI Lost And Found belum memanggil '${action}'`);
}
for (const action of ['salesAnalysisBootstrap', 'salesAnalysisDashboard', 'salesAnalysisTargets', 'salesAnalysisUploadDailyTargets', 'salesAnalysisSaveDailyTargets', 'salesAnalysisDailyReport', 'salesAnalysisSaveDaily', 'salesAnalysisSaveWeekly', 'salesAnalysisSaveMonthly', 'salesAnalysisSaveGlobal', 'salesAnalysisAddGlobal', 'salesAnalysisDeleteGlobal']) {
  if (!allowedActions.has(action)) failures.push(`Endpoint Analisa Sales '${action}' belum tersedia`);
  if (!salesAnalysisHtml.includes(`'${action}'`)) failures.push(`UI Analisa Sales belum memanggil '${action}'`);
}
for (const action of ['staffPerformanceBootstrap', 'staffPerformanceLeaderboard', 'staffPerformanceDailyStats', 'staffPerformanceData', 'staffPerformanceSaveStaff', 'staffPerformanceDeleteStaff', 'staffPerformanceSaveIndicator', 'staffPerformanceSubmitScore']) {
  if (!allowedActions.has(action)) failures.push(`Endpoint Staff Performance '${action}' belum tersedia`);
  if (!staffPerformanceHtml.includes(`'${action}'`)) failures.push(`UI Staff Performance belum memanggil '${action}'`);
}
if (!staffPerformanceHtml.includes('src="config.js"') || !staffPerformanceHtml.includes('src="api-client.js')) failures.push('Staff Performance belum terhubung ke Bakerzin Workspace');
if (!staffPerformanceHtml.includes("localStorage.getItem('bakerzin_session')")) failures.push('Staff Performance belum memakai sesi Bakerzin Workspace');
if (staffPerformanceHtml.includes('google.script.run') || staffPerformanceHtml.includes('BigQuery')) failures.push('Runtime Staff Performance masih memiliki jalur Google Apps Script lama atau BigQuery');
if (!inventoryWorker.includes('/v1/staff-performance/bootstrap') || !inventoryWorker.includes('/v1/staff-performance/scores') || !inventoryWorker.includes('/v1/staff-performance/migrate/status') || !inventoryWorker.includes('/v1/staff-performance/staff/sync')) failures.push('Worker Staff Performance belum menyediakan endpoint runtime, sinkronisasi MPP, dan progres migrasi');
if (!staffPerformanceMigration.includes('startStaffPerformanceCloudflareMigration') || !staffPerformanceMigration.includes('checkStaffPerformanceCloudflareMigrationProgress') || !staffPerformanceMigration.includes('retryStaffPerformanceCloudflareMigration')) failures.push('Skrip migrasi Staff Performance belum menyediakan start, progress, dan retry');
if (!staffPerformanceMigration.includes("MPP_MASTER_SPREADSHEET_ID: '1PktH42uGDx64B4ZU4_UMYPnZWomNlXu5WYoIfpndrDw'") || !staffPerformanceMigration.includes("MPP_STAFF_SHEET: 'EMP_LIST'") || staffPerformanceMigration.includes("getSheetByName('Data_Staff')")) failures.push('Migrasi Staff Performance belum memakai EMP_LIST Master Data MPP');
if (!backend.includes('function syncStaffPerformanceStaffFromMpp_(') || !backend.includes("'/v1/staff-performance/staff/sync'") || !backend.includes('refreshStaffPerformanceStaffAfterMppWrite_();')) failures.push('Sinkronisasi EMP_LIST MPP ke Cloudflare Staff Performance belum aktif');
if (!backend.includes("STAFF_PERFORMANCE_CONFIG_SPREADSHEET_ID: '19A_QtC62JP6uQcCkQu0yUKTV60kuy2MfXIXKz7aVDSU'") || !backend.includes("STAFF_PERFORMANCE_INDICATOR_SHEET: 'Config_Indicators'") || !backend.includes('function staffPerformanceIndicatorRows_(') || !backend.includes('data.indicators = staffPerformanceIndicatorRows_(context.outlet);')) failures.push('Indikator Staff Performance belum dibaca langsung dari Google Sheets Config_Indicators');
if (!staffPerformanceHtml.includes('function indicatorWeightForPosition(') || !staffPerformanceHtml.includes('Config_Indicators') || !staffPerformanceHtml.includes('Hasil penilaian tersimpan di Cloudflare')) failures.push('UI Staff Performance belum memakai bobot indikator Sheet secara toleran dan menjelaskan pemisahan sumber data');
if (staffPerformanceHtml.includes("nav('member'") || staffPerformanceHtml.includes('id="page-member"')) failures.push('Halaman Teams Staff Performance belum dihapus setelah fungsi staff dipindahkan ke MPP');
if (!staffPerformanceHtml.includes('function openIndicatorEditor(') || !staffPerformanceHtml.includes("staffApiCall('staffPerformanceSaveIndicator'") || !backend.includes('function saveStaffPerformanceIndicator(') || !backend.includes('Hanya pengguna BIHQ')) failures.push('Editor Config_Indicators khusus BIHQ belum lengkap');
if (!staffPerformanceHtml.includes('@media (max-width: 820px)') || !staffPerformanceHtml.includes('data-label="Pencapaian"') || !staffPerformanceHtml.includes('table-layout:fixed')) failures.push('Input Penilaian belum memiliki layout desktop dan mobile yang aman dari tumpang tindih');
if (staffPerformanceHtml.includes('min-width:1120px') || !staffPerformanceHtml.includes('overflow-x:hidden') || !staffPerformanceHtml.includes('@media (max-width: 1100px) and (min-width: 821px)')) failures.push('Input Penilaian masih dapat memaksa scrollbar horizontal pada zoom 100% atau layar tablet');
let staffPerformanceInlineIndex = 0;
for (const match of staffPerformanceHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  staffPerformanceInlineIndex += 1;
  try { new vm.Script(match[1], { filename: `docs/staff-performance.html#inline-${staffPerformanceInlineIndex}` }); }
  catch (error) { failures.push(`docs/staff-performance.html inline script ${staffPerformanceInlineIndex}: ${error.message}`); }
}
if (!salesAnalysisHtml.includes('id="btnUploadDailyTargets"') || !salesAnalysisHtml.includes('id="btnCopyDailyReport"')) {
  failures.push('Kontrol BIHQ untuk upload target harian dan Copy Daily Report belum lengkap');
}
if (salesAnalysisHtml.includes('id="dailyReportDate"') || !/<div class="modal-bg" id="dayModal">[\s\S]{0,500}id="btnCopyDailyReport"/.test(salesAnalysisHtml)) {
  failures.push('Salin Daily Report belum dipindahkan tanpa pilihan tanggal ke modal Sales Harian');
}
if (salesAnalysisStaticHtml.includes('id="btnPrint"') || salesAnalysisStaticHtml.includes('id="btnSettings"') || salesAnalysisStaticHtml.includes('id="targetBanner"')) {
  failures.push('Kontrol cetak atau input target bulanan masih tampil di Analisa Sales');
}
if (!salesAnalysisHtml.includes("catch(error){ /* WebView dapat menolak Clipboard API") || !salesAnalysisHtml.includes("document.execCommand('copy')") || !salesAnalysisHtml.includes('dailyReportCopyCache.get(reportDate)')) {
  failures.push('Copy Daily Report belum menjaga aksi clipboard langsung pada WebView mobile');
}
if (!salesAnalysisHtml.includes('Report <b>${reportDone}/${allOutlets.length}</b>') || !salesAnalysisHtml.includes('Analisa <b>${analysisDone}/${allOutlets.length}</b>') || !salesAnalysisHtml.includes('className=\'daily-target\'')) {
  failures.push('Kalender belum menampilkan Report, Analisa, dan target harian ringkas');
}
if (salesAnalysisHtml.includes('Done Report <b>') || salesAnalysisHtml.includes('Done Analisa <b>') || !salesAnalysisHtml.includes('class="target-label target-icon"')) {
  failures.push('Label DONE belum dihapus atau target harian belum memakai ikon target');
}
if (!salesAnalysisHtml.includes('id="dayAmount" inputmode="numeric"') || !salesAnalysisHtml.includes("dayAmount').addEventListener('input'") || !salesAnalysisHtml.includes('const fmtIDRInput = value =>')) {
  failures.push('Input Sales Harian belum memformat pemisah ribuan secara realtime');
}
if (!salesAnalysisHtml.includes('outlet_code:outlet') || !salesAnalysisHtml.includes('data-hq-sales') || !salesAnalysisHtml.includes('updateModalSalesConfirmation(request,result)')) {
  failures.push('BIHQ belum dapat menyimpan Sales Harian untuk outlet terpilih dan dari modal harian');
}
if (!backend.includes("oc = String(payload.outlet_code || '').trim().toUpperCase()") || !backend.includes("outlet.role !== 'admin' && outlet.code === oc")) {
  failures.push('Backend belum mengizinkan BIHQ menyimpan sales hanya untuk outlet valid');
}
if (!backend.includes("function bqEnsureDailyTargetsTable_()") || !backend.includes("function parseDailyTargetWorkbook_(base64, fileName, year, month, outletRows)") || !backend.includes("function getDailyReport(token, reportDate, outletRows)")) {
  failures.push('Backend target harian dan Daily Report belum lengkap');
}
if (!backend.includes('function bqGetDailyTargetsByDate_(outletCodes, year, month)') || !backend.includes('function bqSaveDailyTargetUpdates_(key, updates, submittedBy)') || !backend.includes('function saveDailyTargets(token, payload)')) {
  failures.push('Backend baca/edit target harian per outlet belum lengkap');
}
if (!backend.includes("'_SHEETS_V13_CLOSURES_'") || backend.includes('Number(targetsMap[oc])||0 : defaultTarget')) {
  failures.push('Target bulanan kalender belum murni berasal dari akumulasi target harian atau cache belum dinaikkan');
}
if (!backend.includes('reported: !!row') || !backend.includes("if (sess.role !== 'admin') return { ok:false, error:'Hanya BIHQ yang boleh mengubah target harian.' }")) {
  failures.push('Done Report atau pembatasan edit target harian BIHQ belum aman');
}
if (!backend.includes("return code === 'BIPM' ? 'BIPIM' : code")) {
  failures.push('Alias outlet BIPM/BIPIM Analisa Sales belum dinormalisasi');
}
if (!backend.includes('var reportOutlets = outlets.filter') || !backend.includes('excludedOutlets:excludedOutlets')) {
  failures.push('Daily Report belum mengecualikan outlet tanpa target pada bulan berjalan');
}
if (!backend.includes('function reportMtdGapPct_(mtdSales, mtdTarget, monthlyTarget)') || !backend.includes('return ((Number(mtdSales) || 0) - (Number(mtdTarget) || 0)) / monthlyTarget * 100')) {
  failures.push('Selisih persentase Daily Report belum dihitung sebagai gap pencapaian terhadap target bulanan');
}
if (backend.includes('(Number(sales.mtdSales) / mtdTarget - 1) * 100') || backend.includes('(total.mtdSales / total.mtdTarget - 1) * 100')) {
  failures.push('Daily Report masih memakai selisih relatif terhadap target MTD');
}
const clientActions = new Set();
for (const path of ['docs/index.html', 'docs/stock-card.html', 'docs/showcaselog.html']) {
  for (const match of (await text(path)).matchAll(/(?:server|call)\(\s*['"]([^'"]+)['"]/g)) clientActions.add(match[1]);
}
for (const action of clientActions) {
  if (!allowedActions.has(action)) failures.push(`Aksi frontend '${action}' belum tersedia di apiActions_`);
}

const pushRequirements = [
  [backend.includes("PUSH_TOKEN_SHEET: 'APP_PUSH_TOKENS'"), 'Sheet token push Android belum dikonfigurasi'],
  [allowedActions.has('registerPushToken'), 'Endpoint pendaftaran token FCM belum tersedia'],
  [backend.includes('function registerMobilePushToken('), 'Pendaftaran perangkat Android belum tersedia'],
  [backend.includes('function sendRealtimeMobilePush_('), 'Pengiriman FCM realtime belum tersedia'],
  [allowedActions.has('notifyBeritaAcaraEvent'), 'Endpoint notifikasi realtime Berita Acara belum tersedia'],
  [backend.includes("type: 'BERITA_ACARA'"), 'Kategori push Berita Acara belum tersedia'],
  [backend.includes("CacheService.getScriptCache().put('ba-notify:'"), 'Callback notifikasi Berita Acara belum dilindungi token SSO singkat'],
  [backend.includes("MOBILE_EVENT_SHEET: 'APP_MOBILE_EVENTS'"), 'Riwayat pemulihan notifikasi Berita Acara belum tersedia'],
  [backend.includes('readPersistedMobileNotifications_(employee.nik)'), 'Polling pemulihan belum membaca notifikasi Berita Acara yang terlewat'],
  [backend.includes('notifyPendingStockTransfers_(pendingRows);'), 'Transfer pending belum memicu push realtime'],
  [backend.includes("id: 'NEWS:' + newsId"), 'Berita baru belum memicu push realtime']
];
for (const [ok, message] of pushRequirements) {
  if (!ok) failures.push(message);
}

if (failures.length) {
  console.error(failures.map(item => `- ${item}`).join('\n'));
  process.exit(1);
}

console.log(`OK: backend GAS sinkron, sintaks valid, kontrak API cocok, dan UI responsif terdeteksi.`);
