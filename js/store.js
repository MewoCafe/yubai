// 数据只存在这台设备的 IndexedDB 里。整份账本作为一个文档写入，要么成功要么保持原样。
const open = () => new Promise((ok, no) => { const r = indexedDB.open('yubai-ledger', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db;
const run = async (mode, f) => { db ||= await open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
export const load = () => run('readonly', s => s.get('state'));
export const save = v => run('readwrite', s => s.put(JSON.parse(JSON.stringify(v)), 'state'));
