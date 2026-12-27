import test from 'node:test'; import assert from 'node:assert/strict'; import * as C from '../js/core.js';
let i = 0; const uid = () => 't' + ++i;
const base = () => { const s = C.fresh(); s.ready = true; s.rates = { USD: 7 };
  const a = (id, type, cur, opening) => ({ id, name: id, type, cur, opening, created: '2026-01-01', include: true });
  s.accounts = [a('b', 'bank', 'CNY', 100000), a('u', 'bank', 'USD', 10000), a('k', 'credit', 'CNY', -20000)]; return s; };
const tx = (o) => ({ id: uid(), cat: 'c0', time: '', note: '', date: '2026-01-05', ...o });

test('金额与算式没有小数误差', () => {
  assert.equal(C.calc('0.1+0.2'), 30); assert.equal(C.calc('100-0.01+5'), 10499); assert.equal(C.calc(''), 0); assert.equal(C.calc('12+'), 1200);
  assert.equal(C.parseAmt('1,234.56'), 123456); assert.equal(C.parseAmt(''), null); assert.equal(C.parseAmt('1.2.3'), null); assert.equal(C.parseAmt('abc'), null);
  assert.equal(C.fmt(-123456789), '−¥1,234,567.89'); assert.equal(C.fmt(50000, 'JPY'), 'JP¥500');
});
test('键盘', () => { const go = ks => [...ks].reduce((e, k) => C.pressKey(e, k), '');
  assert.equal(go('1.234'), '1.23'); assert.equal(go('1..5'), '1.5'); assert.equal(go('007'), '7'); assert.equal(go('5+-3'), '5-3'); assert.equal(go('.5'), '0.5'); assert.equal(go('+'), ''); });
test('余额、转账、跨币种、负债', () => { const s = base();
  s.txs = [tx({ type: 'out', amt: 3000, acc: 'b' }), tx({ type: 'in', amt: 5000, acc: 'b' }), tx({ type: 'move', amt: 7000, acc: 'b', to: 'u', toAmt: 1000 }), tx({ type: 'move', amt: 20000, acc: 'b', to: 'k', toAmt: 20000 }), tx({ type: 'adjust', amt: -100, acc: 'b' })];
  assert.deepEqual(C.balances(s), { b: 74900, u: 11000, k: 0 }); assert.equal(C.worth(s).net, 74900 + 77000);
  const t = C.totals(s, '2026-01-01', '2026-01-31'); assert.deepEqual([t.in, t.out, t.n], [5000, 3000, 2]); });
test('趋势终点等于净资产', () => { const s = C.demo('2026-12-27', uid), h = C.history(s, '2026-10-01', '2026-12-27');
  assert.ok(Math.abs(h.at(-1)[1] - C.worth(s, '2026-12-27').net) <= 3); assert.equal(h.length, 88); assert.ok(Object.values(C.balances(s)).every(Number.isSafeInteger)); });
test('月末日期不漂移', () => { const r = { freq: 'month', start: '2026-01-31', n: 0 };
  assert.deepEqual([0, 1, 2, 12].map(n => C.occ(r, n)), ['2026-01-31', '2026-02-28', '2026-03-31', '2027-01-31']); assert.equal(C.addMonths('2026-01-15', -1), '2025-12-15'); assert.equal(C.occ({ freq: 'year', start: '2028-02-29' }, 1), '2029-02-28'); });
test('周期账单补记且不重复', () => { const s = base(); s.recs = [{ id: 'r', on: true, freq: 'month', start: '2026-01-31', n: 0, tpl: { type: 'out', amt: 100, acc: 'b', cat: 'c4', note: '' } }];
  assert.equal(C.runRecs(s, '2026-03-31', uid), 3); assert.equal(C.runRecs(s, '2026-03-31', uid), 0); assert.equal(C.nextOf(s.recs[0]), '2026-04-30'); });
test('更换本位币', () => { const s = base(); s.budget.total = 70000; const w = C.worth(s).net; C.rebase(s, 'USD'); assert.equal(s.budget.total, 10000); assert.ok(Math.abs(C.worth(s).net - w / 7) <= 2); });
test('备份可往返，坏文件会被拒绝', () => { const s = C.demo('2026-12-27', uid), r = C.normalize(JSON.parse(JSON.stringify(s)));
  assert.equal(r.txs.length, s.txs.length); assert.deepEqual(C.balances(r), C.balances(s)); assert.deepEqual(r.budget, s.budget);
  assert.throws(() => C.normalize({})); const b = JSON.parse(JSON.stringify(s)); b.txs[0].amt = 'x'; assert.throws(() => C.normalize(b)); b.txs[0].amt = 1; b.txs[0].acc = 'none'; assert.throws(() => C.normalize(b)); });
test('CSV 转义', () => { const s = base(); s.txs = [tx({ type: 'out', amt: 1250, acc: 'b', note: '=1+1,"a"' })]; const l = C.toCSV(s).split('\r\n')[1]; assert.match(l, /支出,餐饮,12\.50,CNY,b/); assert.ok(l.endsWith(`"'=1+1,""a"""`)); });
