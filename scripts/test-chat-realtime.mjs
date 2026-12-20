import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('docs/Code.gs','utf8');
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\n}', start) + 2);
};
const source = ['chatRoomId_','chatIsCustomRoom_','chatRoomOutlet_','chatSheetRows_','chatLatestSequenceMap_','getChatMessages','appendChatMessage_','chatRememberLatestSequence_','chatKnownLatestSequence_','chatPreview_','chatPreviewMap_','getChatReadState','setChatRoomArchived_','completeChatTask','homeTaskExtra_','chatTaskRooms_','requireChatTaskRooms_','announceChatTask_','chatRoomRow_','chatRoomMemberNiks_','requireChatRoom_'].map(pick).join('\n');

const sheets = {
  CHAT_ROOMS: [['h'],['GENERAL','GENERAL','','General',true,'',0],['OUTLET:A','OUTLET','A','A',true,'',0]],
  CHAT_MESSAGES: [['h']], CHAT_READS: [['h']], CHAT_ATTACHMENTS: [['h']], CHAT_TASKS: [['h']]
};
let messageReads = 0, flushed = 0, ticks = [], tickFails = false, locked = false;
const cache = {};
const sheet = name => ({
  getLastRow: () => sheets[name].length,
  getLastColumn: () => Math.max(...sheets[name].map(row => row.length)),
  appendRow: row => { assert.ok(locked); sheets[name].push(row); },
  getRange: (r,c,nr = 1,nc = 1) => ({
    getValues: () => { if (name === 'CHAT_MESSAGES') messageReads += nr; return Array.from({length:nr},(_,i) => Array.from({length:nc},(_,j) => sheets[name][r - 1 + i][c - 1 + j] ?? '')); },
    setValue: value => { sheets[name][r - 1][c - 1] = value; },
    setValues: values => { values.forEach((row,i) => row.forEach((value,j) => { sheets[name][r - 1 + i][c - 1 + j] = value; })); }
  })
});
const book = { getSheetByName: name => sheet(name) };
const ctx = vm.createContext({
  console: { warn() {} }, CHAT_MULTI_ROOM: 'MULTI', CHAT_HQ_ROOM: 'HQ', CHAT_ME_ROOM: 'ME',
  CHAT_DB: { MESSAGES: new Array(13).fill('x'), ROOMS: new Array(11).fill('x') },
  safe_: fn => { try { return { ok: true, data: fn() }; } catch (error) { return { ok: false, error: error.message }; } },
  requireSession_: token => { if (!token) throw new Error('Sesi tidak ditemukan'); return { nik: token }; },
  findEmployee_: nik => ({ nik, name: nik, outlet: nik === 'Z' ? 'B' : nik === 'HQ' ? 'BIHQ' : 'A' }), assertEmployeeActive_() {},
  normalizeNik_: value => String(value || '').trim().toUpperCase(),
  chatIso_: value => String(value), chatNow_: () => '2026-12-14T03:00:00.000Z',
  chatSpreadsheet_: () => book, ensureChatDatabase_: () => book, ensureChatRoomRow_() {}, notifyChatRoom_() {},
  chatMembers_: () => ['ME','P1','P2','P3'].map(nik => ({ nik })),
  SpreadsheetApp: { flush: () => { assert.ok(locked,'flush before the lock is released'); flushed++; } },
  Utilities: { getUuid: () => 'id-' + sheets.CHAT_MESSAGES.length },
  LockService: { getScriptLock: () => ({ waitLock: () => { locked = true; }, releaseLock: () => { locked = false; } }) },
  CacheService: { getScriptCache: () => ({ get: key => cache[key] ?? null, put: (key,value) => { cache[key] = value; }, remove: key => { delete cache[key]; } }) },
  readScriptJsonCache_: key => cache[key] ? JSON.parse(cache[key]) : null,
  writeScriptJsonCache_: (key,value) => { cache[key] = JSON.stringify(value); },
  publishChatRealtimeTick_: (roomId, message) => { assert.ok(!locked,'signal after the lock is released'); if (tickFails) throw new Error('RTDB'); ticks.push(roomId + '#' + message.sequence); }
});
vm.runInContext(source, ctx);
const me = { nik: 'ME', name: 'Dara', outlet: 'A' };
const add = (room, body, files) => ctx.appendChatMessage_(room, me, 'MESSAGE', body, '', files || [], '');

// Saving sends one signal, and a failed signal never loses the message.
assert.equal(add('OUTLET:A','satu').sequence,1);
tickFails = true;
assert.equal(add('OUTLET:A','dua').sequence,2);
tickFails = false;
assert.equal(ticks.join(','),'OUTLET:A#1');
assert.equal(flushed,2);

// Polling reads no messages when nothing is new, and returns only new ones otherwise.
messageReads = 0;
let poll = ctx.getChatMessages('ME','OUTLET:A',0,2);
assert.equal(poll.data.messages.length,0);
assert.equal(poll.data.latestSequence,2);
assert.equal(messageReads,0);
add('OUTLET:A','tiga');
poll = ctx.getChatMessages('ME','OUTLET:A',0,2);
assert.equal(poll.data.messages.map(m => m.body).join(','),'tiga');
assert.equal(poll.data.latestSequence,3);
delete cache['chat-latest-seq:OUTLET:A'];
assert.equal(ctx.getChatMessages('ME','OUTLET:A',0,3).data.latestSequence,3);
assert.equal(ctx.getChatMessages('ME','OUTLET:A',0).data.messages.length,3);
assert.equal(ctx.getChatMessages('ME','OUTLET:A',3).data.messages.length,2);
assert.equal(ctx.getChatMessages('Z','OUTLET:A',0,2).ok,false);

// Previews follow the latest message, hide target markers, and reuse the cache.
add('GENERAL','Target dibuat: X\nMinimal 1\n[[BI_TARGET_V1|2026-10|CREATE|abc]]',['f1']);
let previews = ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_());
assert.equal(previews['OUTLET:A'].preview.body,'tiga');
assert.equal(previews.GENERAL.preview.body,'Target dibuat: X Minimal 1');
assert.equal(previews.GENERAL.preview.hasAttachment,true);
messageReads = 0;
ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_());
assert.equal(messageReads,0);
add('OUTLET:A','empat');
previews = ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_());
assert.equal(previews['OUTLET:A'].preview.body,'empat');
// An old message outside the last 200 rows is still found, and a missing row is checked only once.
for (let i = 0; i < 250; i++) add('GENERAL','g' + i);
delete cache['chat-room-previews-v1'];
assert.equal(ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_())['OUTLET:A'].preview.body,'empat');
sheets.CHAT_ROOMS[2][6] = 99;
assert.equal(ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_())['OUTLET:A'].preview.body,'empat');
messageReads = 0;
ctx.chatPreviewMap_(ctx.chatLatestSequenceMap_());
assert.equal(messageReads,0);

// Read state excludes the requester and other rooms, and carries no names.
sheets.CHAT_READS.push(['OUTLET:A','ME',9],['OUTLET:A','P1',3],['OUTLET:A','P2',4],['GENERAL','P3',5],['OUTLET:A','GONE',9]);
const state = ctx.getChatReadState('ME','OUTLET:A').data;
assert.equal(state.total,3);
assert.equal(state.reads.join(','),'3,4');
assert.equal(ctx.getChatReadState('Z','OUTLET:A').ok,false);

// Only the creator archives or restores a custom group; members keep reading it, nobody can write.
sheets.CHAT_AUDIT = [['h']];
sheets.CHAT_MEMBERS = [['h'],['CUSTOM:1','ME','','','','ME'],['CUSTOM:1','P1','','','','ME']];
sheets.CHAT_ROOMS.push(['CUSTOM:1','CUSTOM','','Tim',true,'',0,'','ME','ME','']);
add('CUSTOM:1','pesan lama');
const archive = (nik, room) => ctx.setChatRoomArchived_(nik, room, true).ok, restore = (nik, room) => ctx.setChatRoomArchived_(nik, room, false).ok;
const row = () => sheets.CHAT_ROOMS.find(item => item[0] === 'CUSTOM:1');
const canWrite = nik => { try { return ctx.requireChatRoom_({ nik, outlet: 'A' },'CUSTOM:1') === 'CUSTOM:1'; } catch { return false; } };
assert.equal(archive('P1','CUSTOM:1'),false);
assert.equal(archive('P2','CUSTOM:1'),false);
assert.equal(archive('ME','OUTLET:A'),false);
assert.equal(archive('ME','GENERAL'),false);
assert.equal(sheets.CHAT_ROOMS.filter(item => item[4] === false).length,0);
assert.ok(canWrite('P1'));
assert.equal(archive('ME','CUSTOM:1'),true);
assert.equal(row()[4],false);
assert.equal(row()[3] + row()[6],'Tim1');
assert.equal(canWrite('ME'),false);
assert.equal(ctx.getChatMessages('P1','CUSTOM:1',0).data.messages[0].body,'pesan lama');
assert.equal(ctx.getChatMessages('P2','CUSTOM:1',0).ok,false);
assert.equal(archive('ME','CUSTOM:1'),true);
assert.equal(restore('P1','CUSTOM:1'),false);
assert.equal(restore('ME','CUSTOM:1'),true);
assert.equal(row()[4],true);
assert.ok(canWrite('P1'));
assert.equal(sheets.CHAT_AUDIT.slice(1).map(item => item[1]).join(','),'ARCHIVE_ROOM,RESTORE_ROOM');
assert.ok(backend.includes('chatArchiveRoom: archiveChatRoom,') && backend.includes('chatRestoreRoom: restoreChatRoom,') && backend.includes('!rooms[String(row[1])].active) return;'));
assert.equal(backend.split('requireChatRoom_(employee, roomId, true)').length,8);

// BIHQ can finish any task for every recipient; other accounts only finish their own part.
const task = (id, status = 'OPEN') => [id,'OUTLET:A','Tugas ' + id,'','','PERSON',status,'P1','P1','2026-12-01',''];
const part = (id, nik) => ['x',id,'PERSON','A',nik,nik,'OPEN','','',''];
sheets.CHAT_TASKS = [['h'],task('T1'),task('T2'),task('T3'),task('T4','DONE')];
sheets.CHAT_ASSIGNMENTS = [['h'],part('T1','P1'),part('T1','P2'),part('T2','P1'),part('T2','P2')];
const statusOf = id => sheets.CHAT_TASKS.find(row => row[0] === id)[6];
const partsOf = id => sheets.CHAT_ASSIGNMENTS.filter(row => row[1] === id).map(row => row[6] + ':' + row[7]).join(',');
assert.equal(ctx.completeChatTask('ME','T1').ok,false);
assert.equal(ctx.completeChatTask('HQ','T1').ok,true);
assert.equal(statusOf('T1'),'DONE');
assert.equal(partsOf('T1'),'DONE:HQ,DONE:HQ');
assert.equal(partsOf('T2'),'OPEN:,OPEN:');
assert.equal(ctx.completeChatTask('P1','T2').ok,true);
assert.equal(statusOf('T2'),'OPEN');
assert.equal(partsOf('T2'),'DONE:P1,OPEN:');
assert.equal(ctx.completeChatTask('P1','T2').ok,false);
assert.equal(ctx.completeChatTask('HQ','T2').ok,true);
assert.equal(partsOf('T2'),'DONE:P1,DONE:HQ');
assert.equal(ctx.completeChatTask('HQ','T3').ok,true);
assert.equal(statusOf('T3'),'DONE');
assert.equal(ctx.completeChatTask('HQ','T4').ok,false);

// Only one definition may exist: a second file silently replaced getChatMessages before.
const realtime = await readFile('gas/FirebaseRtdb.gs','utf8');
assert.ok(realtime.includes('function publishChatRealtimeTick_(') && realtime.includes('function getFirebasePublicConfig('));
assert.ok(backend.includes('getFirebasePublicConfig: getFirebasePublicConfig,'));
assert.equal(backend.split('function getChatMessages(').length,2);
await assert.rejects(readFile('gas/ChatRealtime.snippet.gs','utf8'));
console.log('Chat sends realtime signals, polls only new messages, and reports previews and read state.');
