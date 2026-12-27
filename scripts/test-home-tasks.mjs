import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const backend = await readFile('docs/Code.gs','utf8');
const pick = name => {
  const start = backend.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return backend.slice(start, backend.indexOf('\n}', start) + 2);
};
const source = ['cleanText_','chatRoomId_','chatIsCustomRoom_','chatRoomOutlet_','chatSheetRows_','chatRoomRow_','chatRoomMemberNiks_','chatRoomMetaMap_','chatTaskAttachmentMap_','requireChatRoom_','chatDueValue_',
  'chatTaskRooms_','requireChatTaskRooms_','announceChatTask_','chatPendingTasks_','chatTaskProgressView_','getChatTaskProgress','requireChatTaskManager_','updateChatTask','deleteChatTask','completeChatTask','getChatAttachment',
  'homeTaskExtra_','homeTaskDate_','homeTaskTime_','homeTaskTitle_','homeTaskWibDate_','homeTaskTarget_','getHomeTasks','createHomeTask','updateHomeTask','homeTaskForManager_','attachHomeTaskFiles','detachHomeTaskFile'].map(pick).join('\n');

const sheets = {
  CHAT_ROOMS: [['h'],['GENERAL','GENERAL','','General',true,'',0,'','','',''],['CUSTOM:1','CUSTOM','','Tim',true,'',0,'','','','']],
  CHAT_MEMBERS: [['h'],['CUSTOM:1','A1']], CHAT_MESSAGES: [['h']], CHAT_ATTACHMENTS: [['h']], CHAT_TASKS: [['h']], CHAT_ASSIGNMENTS: [['h']], CHAT_AUDIT: [['h']]
};
const people = [['A1','Rani','A'],['A2','Dewi','A'],['B1','Bayu','B'],['C1','Tari','C'],['HQ1','Sinta','BIHQ'],['HQ2','Dara','BIHQ']].map(([nik,name,outlet]) => ({ nik, name, outlet }));
let locked = false, ids = 0, sent = [], notes = [], now = '2026-12-19T03:00:00.000Z';
const sheet = name => ({
  getLastRow: () => sheets[name].length, getLastColumn: () => Math.max(...sheets[name].map(row => row.length)),
  appendRow: row => { assert.ok(locked, name + ' written under the lock'); sheets[name].push(row); },
  deleteRow: index => { assert.ok(locked); sheets[name].splice(index - 1,1); },
  getRange: (r,c,nr = 1,nc = 1) => ({
    getValues: () => Array.from({length:nr},(_,i) => Array.from({length:nc},(_,j) => (sheets[name][r - 1 + i] || [])[c - 1 + j] ?? '')),
    setValue: value => { assert.ok(locked); sheets[name][r - 1][c - 1] = value; },
    setValues: values => { assert.ok(locked); values.forEach((row,i) => { const at = sheets[name][r - 1 + i] = sheets[name][r - 1 + i] || []; row.forEach((value,j) => { at[c - 1 + j] = value; }); }); }
  })
});
const book = { getSheetByName: name => sheet(name) };
const ctx = vm.createContext({
  console: { warn() {} }, CHAT_TIMEZONE_OFFSET_MS: 7 * 3600000, CHAT_MULTI_ROOM: 'MULTI', CHAT_HQ_ROOM: 'HQ', CHAT_ME_ROOM: 'ME', HOME_TASK_DONE_DAYS: 7, HOME_TASK_MAX_SUBS: 30, HOME_TASK_MAX_FILES: 10,
  safe_: fn => { try { return { ok: true, data: fn() }; } catch (error) { assert.notEqual(error.name,'ReferenceError',error.message); return { ok: false, error: error.message }; } },
  requireSession_: token => { if (!token) throw new Error('Sesi tidak ditemukan'); return { nik: token }; },
  findEmployee_: nik => people.find(person => person.nik === nik), assertEmployeeActive_() {}, userView_: person => person,
  normalizeNik_: value => String(value || '').trim().toUpperCase(), chatIso_: value => String(value), chatNow_: () => now,
  parseTimestamp_: value => { const date = new Date(value); return isNaN(date.getTime()) ? null : date; },
  chatSpreadsheet_: () => book, ensureChatDatabase_: () => book, chatEmployees_: () => people, readActiveOutlets_: () => ['A','B','BIHQ','C'],
  appendChatMessage_: (roomId, employee, type, body, reply, files, taskId) => { assert.ok(!locked,'message after the lock'); sent.push(roomId + '|' + type + '|' + body); const id = 'm' + ++ids; sheets.CHAT_MESSAGES.push([id,roomId,0,employee.nik,employee.name,employee.outlet,type,body,'',JSON.stringify(files),taskId,'','']); return { id }; },
  notifyChatRoom_: (roomId, employee, title, body, entity, skip) => notes.push(roomId + (skip ? '-hq' : '')),
  saveChatAttachments_: (uploads, employee, messageId, taskId) => uploads.map(file => { const id = 'f' + ++ids; sheets.CHAT_ATTACHMENTS.push([id,messageId,taskId,'drive-' + id,file.fileName,file.mimeType,1,employee.nik,now]); return id; }),
  DriveApp: { getFileById: () => ({ getBlob: () => ({ getBytes: () => [1] }) }) }, SpreadsheetApp: { flush() {} },
  Utilities: { getUuid: () => 'u' + ++ids, base64Encode: () => 'AQ==' },
  LockService: { getScriptLock: () => ({ waitLock: () => { assert.ok(!locked,'no nested lock'); locked = true; }, releaseLock: () => { locked = false; } }) }
});
// Jam server ikut tanggal tetap di tes ini, supaya task selesai tidak hilang sendiri seminggu kemudian.
vm.runInContext('Date.now = () => new Date(chatNow_()).getTime();', ctx);
vm.runInContext(source, ctx);
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const fails = result => { assert.equal(result.ok,false); return result.error; };
const ok = result => { assert.equal(result.ok,true,result.error); return result.data; };
const board = nik => ok(ctx.getHomeTasks(nik)).tasks, find = (nik, n) => board(nik).find(task => task.id === uuid(n));
const create = (nik, n, extra = {}) => { sent = []; notes = []; return ctx.createHomeTask(nik, { id: uuid(n), title: 'Task ' + n, ...extra }); };
const chatRooms = (nik, n) => ctx.chatPendingTasks_(people.find(person => person.nik === nik)).filter(task => task.id === uuid(n)).map(task => task.roomId).join(',');

// Outlet: only a name is needed, the task goes to its own chat, and other outlets never see it.
ok(create('A1',1,{ outlets: ['B'] }));
assert.equal(sent.join(),'OUTLET:A|TASK|Task 1');
assert.equal(find('A2',1).canManage,false);
assert.equal(find('A1',1).canManage,true);
assert.equal(find('B1',1),undefined);
assert.equal(find('HQ1',1).targets[0].key,'A');
// Sending the same id again never duplicates a task.
assert.equal(ok(create('A1',1)).existing,true);
assert.equal(sent.length + sheets.CHAT_TASKS.length + sheets.CHAT_ASSIGNMENTS.length,4);

// BIHQ without an outlet: BIHQ only, not in any chat.
ok(create('HQ1',2,{ start: '2026-12-20', time: '09:30', description: 'Rahasia' }));
assert.equal(sent.length + notes.length,0);
assert.equal(find('A1',2),undefined);
assert.equal(find('HQ2',2).start + find('HQ2',2).time,'2026-12-2009:30');
assert.equal(chatRooms('HQ2',2),'');
ok(create('A1',7,{ start: '2026-12-20', time: '09:30' }));
assert.equal(ctx.chatPendingTasks_(people[0]).find(task => task.id === uuid(7)).start,'2026-12-20');
assert.match(fails(ctx.updateHomeTask('A1',uuid(2),{ pin: 1 })),/akses/);
assert.match(fails(ctx.getChatTaskProgress('A1',uuid(2))),/akses/);

// Several outlets: one shared task, one card per outlet group, one push to BIHQ.
ok(create('HQ1',3,{ outlets: ['b','A'] }));
assert.equal(sent.join(),'OUTLET:A|TASK|Task 3,OUTLET:B|TASK|Task 3');
assert.equal(notes.join(),'OUTLET:A,OUTLET:B-hq');
assert.equal(chatRooms('A1',3),'OUTLET:A');
assert.equal(chatRooms('HQ2',3),'OUTLET:A,OUTLET:B');
assert.equal(find('C1',3),undefined);
assert.equal(find('A1',3).createdByName + find('A1',3).createdByOutlet,'SintaBIHQ');
assert.equal(find('A1',3).targets.length,1);
assert.equal(find('HQ1',3).targets.length,2);
assert.match(fails(ctx.completeChatTask('C1',uuid(3))),/akses/);

// Every outlet selected: the General group.
ok(create('HQ1',4,{ outlets: ['A','B','C'] }));
assert.equal(sent.join(),'GENERAL|TASK|Task 4');
assert.equal(find('B1',4).everyone,true);
assert.match(fails(create('HQ1',5,{ outlets: ['A','ZZ'] })),/tidak aktif/);
assert.match(fails(create('A1',5,{ title: 'x'.repeat(51) })),/50/);
assert.match(fails(create('A1',5,{ title: ' ' })),/wajib/);
assert.match(fails(create('A1',5,{ start: '2026-02-30' })),/tidak valid/);
assert.equal(fails(ctx.getHomeTasks('')),'Sesi tidak ditemukan');

// Two dates: the deadline is the end of that day in WIB and never before the do-date.
assert.match(fails(ctx.updateHomeTask('A2',uuid(1),{ title: 'Ganti' })),/pembuat/);
ok(ctx.updateHomeTask('A1',uuid(1),{ start: '2026-12-21', time: '' }));
assert.match(fails(ctx.updateHomeTask('A1',uuid(1),{ due: '2026-12-20' })),/Deadline/);
ok(ctx.updateHomeTask('A1',uuid(1),{ due: '2026-12-22' }));
assert.equal(find('A1',1).dueAt + find('A1',1).due,'2026-12-22T16:59:00.000Z2026-12-22');
ok(ctx.updateHomeTask('A1',uuid(1),{ title: 'Nama baru', description: 'Rinci' }));
assert.equal(find('A1',1).title + find('A1',1).description + find('A1',1).due,'Nama baruRinci2026-12-22');
assert.equal(sheets.CHAT_MESSAGES.find(row => row[10] === uuid(1))[7],'Nama baru');

// Subtasks are ticked per outlet, pins are per account.
ok(ctx.updateHomeTask('HQ1',uuid(3),{ addSub: { id: 's1', name: 'Foto' } }));
ok(ctx.updateHomeTask('HQ1',uuid(3),{ addSub: { id: 's1', name: 'Foto' } }));
assert.match(fails(ctx.updateHomeTask('A1',uuid(3),{ addSub: { id: 's2', name: 'X' } })),/pembuat/);
ok(ctx.updateHomeTask('A1',uuid(3),{ toggleSub: { id: 's1', target: 'A', done: true } }));
assert.match(fails(ctx.updateHomeTask('A1',uuid(3),{ toggleSub: { id: 's1', target: 'B', done: true } })),/bukan untuk/);
assert.equal(find('HQ1',3).subs.length,1);
assert.equal(Object.keys(find('HQ1',3).subs[0].done).join(),'A');
assert.equal(Object.keys(find('B1',3).subs[0].done).length,0);
ok(ctx.updateHomeTask('A2',uuid(3),{ pin: 1 }));
assert.ok(find('A2',3).pinned && !find('A1',3).pinned);

// Attachments: managers add and detach, every recipient may open them, others may not.
const file = [{ fileName: 'a.pdf', mimeType: 'application/pdf' }];
assert.match(fails(ctx.attachHomeTaskFiles('A1',uuid(3),file)),/pembuat/);
const added = ok(ctx.attachHomeTaskFiles('HQ1',uuid(3),file)).files[0];
assert.equal(find('B1',3).files[0].name,'a.pdf');
assert.equal(ok(ctx.getChatAttachment('B1',added.id)).name,'a.pdf');
assert.match(fails(ctx.getChatAttachment('C1',added.id)),/akses/);
assert.match(fails(ctx.detachHomeTaskFile('A1',uuid(3),added.id)),/pembuat/);
ok(ctx.detachHomeTaskFile('HQ1',uuid(3),added.id));
assert.equal(find('B1',3).files.length,0);

// Completion per outlet: the note goes to that outlet's group, and the task closes with the last one.
sent = []; notes = [];
ok(ctx.completeChatTask('A1',uuid(3)));
assert.equal(sent.join(),'OUTLET:A|SYSTEM|Rani telah menyelesaikan tugas Task 3');
assert.equal(chatRooms('A1',3),'');
assert.equal(find('A1',3).targets[0].by,'Rani');
assert.match(fails(ctx.completeChatTask('A2',uuid(3))),/sudah/);
assert.equal(ok(ctx.getChatTaskProgress('HQ1',uuid(3))).percent,50);
assert.match(fails(ctx.completeChatTask('HQ1',uuid(3),'A')),/sudah/);
sent = [];
ok(ctx.completeChatTask('HQ1',uuid(3),'B'));
assert.equal(sent.join(),'OUTLET:B|SYSTEM|Sinta telah menyelesaikan tugas Task 3');
assert.equal(sheets.CHAT_TASKS.find(row => row[0] === uuid(3))[6],'DONE');
sent = [];
ok(ctx.completeChatTask('HQ1',uuid(4),'B'));
assert.equal(sent.join(),'GENERAL|SYSTEM|Sinta telah menyelesaikan tugas Task 4 untuk B');
assert.equal(find('A1',4).targets[0].done,false);
// An outlet cannot use the outlet argument to finish another outlet's part.
ok(ctx.completeChatTask('A1',uuid(4),'C'));
assert.equal(find('HQ1',4).targets.filter(target => target.done).map(target => target.key).join(''),'AB');
sent = [];
ok(ctx.completeChatTask('HQ1',uuid(2)));
assert.equal(sent.length,0);
assert.equal(find('HQ1',2).targets[0].done,true);

// Deleting a shared task removes it from every group; finished tasks disappear after a week.
ok(create('HQ1',6,{ outlets: ['A','C'] })); sent = [];
ok(ctx.deleteChatTask('HQ2',uuid(6)));
assert.equal(sent.join(),'OUTLET:A|SYSTEM|Dara menghapus tugas Task 6,OUTLET:C|SYSTEM|Dara menghapus tugas Task 6');
assert.equal(find('HQ1',6),undefined);
sheets.CHAT_TASKS.find(row => row[0] === uuid(3))[10] = '2020-01-01T00:00:00.000Z';
assert.equal(find('HQ1',3),undefined);

// Existing chat tasks without the new column still work, and custom groups stay private to members.
sheets.CHAT_TASKS.push(['old','GENERAL','Lama','','2026-12-25T10:00:00.000Z','PERSON','OPEN','HQ1','Sinta',now,''],['priv','CUSTOM:1','Grup','','','PERSON','OPEN','A1','Rani',now,'']);
sheets.CHAT_ASSIGNMENTS.push(['x','old','PERSON','A','A1','Rani','OPEN','','',''],['y','old','PERSON','B','B1','Bayu','OPEN','','',''],['z','priv','PERSON','A','A1','Rani','OPEN','','','']);
const has = (nik, id) => board(nik).some(task => task.id === id);
assert.ok(has('A1','old') && !has('A2','old') && has('HQ1','old') && has('A1','priv') && !has('HQ1','priv'));
assert.equal(board('A1').find(task => task.id === 'old').targets[0].key,'A1');
// Chip deadline memuat kata "Deadline" di samping ikon target.
assert.match(await readFile('docs/home-tasks.js', 'utf8'), /icon\('target'\), el\('span', 'tk-dl-w', 'Deadline'\)/);
// Centang dari user lain terlihat paling lama 30 detik kemudian selama Beranda terbuka.
assert.match(await readFile('docs/home-tasks.js', 'utf8'), /REFRESH = 30000;[\s\S]*setInterval\(\(\) => \{ if \(visible\(\)\) load\(\); \}, REFRESH\)/);
// Visibility. Only Me: a personal task, only its creator (and BIHQ) sees and ticks it, never in a chat.
ok(create('A1',20,{ visibility: 'ONLY_ME' }));
assert.equal(sent.length + notes.length,0);
assert.ok(find('A1',20) && find('HQ1',20));
assert.equal(find('A2',20),undefined);
assert.equal(find('B1',20),undefined);
assert.equal(find('A1',20).targets.map(target => target.key).join(),'A1');
assert.equal(chatRooms('A1',20) + chatRooms('HQ1',20),'');
assert.match(fails(ctx.completeChatTask('A2',uuid(20))),/akses/);
assert.match(fails(ctx.getChatTaskProgress('A2',uuid(20))),/akses/);
const own = ok(ctx.attachHomeTaskFiles('A1',uuid(20),file)).files[0];
assert.match(fails(ctx.getChatAttachment('A2',own.id)),/akses/);
assert.equal(ok(ctx.getChatAttachment('HQ1',own.id)).name,'a.pdf');
sent = [];
ok(ctx.completeChatTask('A1',uuid(20)));
assert.equal(sent.length,0);
// Your Location: the creator's outlet, as before (BIHQ: BIHQ only).
ok(create('A1',21,{ visibility: 'only_loc', outlets: ['B'] }));
assert.equal(sent.join(),'OUTLET:A|TASK|Task 21');
assert.ok(find('A2',21) && !find('B1',21));
ok(create('HQ1',22,{ visibility: 'ONLY_LOC' }));
assert.equal(sent.length,0);
assert.ok(find('HQ2',22) && !find('A1',22));
// All: every outlet gets the task, also when an outlet account makes it.
ok(create('A1',23,{ visibility: 'ALL' }));
assert.equal(sent.join(),'GENERAL|TASK|Task 23');
assert.ok(find('B1',23).everyone && find('C1',23));
assert.equal(find('HQ1',23).targets.length,3);
// Specified Store: BIHQ only, the chosen outlets.
ok(create('HQ1',24,{ visibility: 'STORES', outlets: ['c','A'] }));
assert.equal(sent.join(),'OUTLET:A|TASK|Task 24,OUTLET:C|TASK|Task 24');
assert.ok(find('C1',24) && !find('B1',24));
ok(create('HQ1',25,{ visibility: 'STORES', outlets: ['B'] }));
assert.equal(sent.join(),'OUTLET:B|TASK|Task 25');
assert.match(fails(create('A1',26,{ visibility: 'STORES', outlets: ['B'] })),/BIHQ/);
assert.match(fails(create('HQ1',26,{ visibility: 'STORES', outlets: [] })),/minimal/);
assert.match(fails(create('HQ1',26,{ visibility: 'STORES', outlets: ['ZZ'] })),/tidak aktif/);
assert.match(fails(create('A1',26,{ visibility: 'SEMUA' })),/tidak dikenal/);
assert.equal(sheets.CHAT_TASKS.some(row => row[0] === uuid(26)),false);

for (const action of ['homeTasks: getHomeTasks','homeTaskCreate: createHomeTask','homeTaskUpdate: updateHomeTask','homeTaskAttach: attachHomeTaskFiles','homeTaskDetach: detachHomeTaskFile']) assert.ok(backend.includes(action),action);
assert.ok(backend.includes("'COMPLETED_AT', 'EXTRA_JSON']"));
console.log('Home tasks share the chat data, stay inside their outlets, and finish per outlet.');
