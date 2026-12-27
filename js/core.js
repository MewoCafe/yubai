// 纯计算逻辑：不碰 DOM。金额一律用「分」（整数）保存，避免小数误差。
export const CUR = {
  CNY: ['¥', '人民币'], USD: ['$', '美元'], HKD: ['HK$', '港币'], TWD: ['NT$', '新台币'], EUR: ['€', '欧元'],
  GBP: ['£', '英镑'], JPY: ['JP¥', '日元', 0], KRW: ['₩', '韩元', 0], AUD: ['A$', '澳元'], NZD: ['NZ$', '新西兰元'],
  CAD: ['C$', '加元'], SGD: ['S$', '新加坡元'], MYR: ['RM', '马来西亚林吉特'], THB: ['฿', '泰铢'],
};
export const ACC_TYPES = {
  cash: ['现金', 'cash'], bank: ['储蓄卡', 'bank'], wallet: ['电子钱包', 'phone'], invest: ['投资理财', 'trend'],
  credit: ['信用卡', 'card'], loan: ['借款 / 负债', 'loan'],
};
export const isDebt = t => t === 'credit' || t === 'loan';
export const FREQ = { day: '每天', week: '每周', month: '每月', year: '每年' };

const p2 = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
export const daysIn = (y, m) => new Date(y, m, 0).getDate(); // m: 1-12
export const addMonths = (s, n) => {
  const [y, m, d] = s.split('-').map(Number), t = y * 12 + m - 1 + n, Y = Math.floor(t / 12), M = t % 12 + 1;
  return `${Y}-${p2(M)}-${p2(Math.min(d, daysIn(Y, M)))}`;
};
export const monthRange = ym => { const [y, m] = ym.split('-').map(Number); return [`${ym}-01`, `${ym}-${p2(daysIn(y, m))}`]; };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);

export function fmt(v, cur = 'CNY', { plus = false, code = false } = {}) {
  const [sym, , dp = 2] = CUR[cur] || [cur + ' '], n = Math.abs(v) / 100;
  const body = n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return (v < 0 ? '−' : plus && v > 0 ? '+' : '') + sym + body + (code ? ' ' + cur : '');
}
export function compact(v) {
  const n = Math.abs(v) / 100, s = v < 0 ? '−' : '', t = x => String(+x.toFixed(1));
  return s + (n >= 1e8 ? t(n / 1e8) + '亿' : n >= 1e4 ? t(n / 1e4) + '万' : n >= 100 ? Math.round(n).toLocaleString('en-US') : t(n));
}
// 输入框里的金额 → 分；空或不合法返回 null
export function parseAmt(s) {
  s = String(s ?? '').replace(/[,，\s¥$€£]/g, '').replace('−', '-');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const v = Math.round(parseFloat(s) * 100);
  return Number.isSafeInteger(v) ? v : null;
}
export function calc(expr) { // 键盘算式：只有加减
  let total = 0, m; const re = /([+-]?)(\d+\.?\d*|\.\d+)/g;
  while ((m = re.exec(expr))) total += (m[1] === '-' ? -1 : 1) * Math.round(parseFloat(m[2]) * 100);
  return total;
}
export function pressKey(expr, k) {
  if (k === 'del') return expr.slice(0, -1);
  const last = expr.split(/[+-]/).pop();
  if (k === '+' || k === '-') return !expr ? '' : /[+-]$/.test(expr) ? expr.slice(0, -1) + k : expr + k;
  if (k === '.') return last.includes('.') ? expr : expr + (last ? '.' : '0.');
  if (/\.\d\d$/.test(last) || last.replace('.', '').length >= 11) return expr;
  return last === '0' ? expr.slice(0, -1) + k : expr + k;
}

export const DEFAULT_CATS = [
  ['out', '餐饮', 'food'], ['out', '咖啡零食', 'coffee'], ['out', '购物', 'cart'], ['out', '交通', 'bus'], ['out', '住房', 'house'],
  ['out', '水电网', 'bolt'], ['out', '通讯订阅', 'phone'], ['out', '服饰', 'shirt'], ['out', '美妆护理', 'sparkle'], ['out', '医疗', 'heart'],
  ['out', '学习', 'book'], ['out', '娱乐', 'game'], ['out', '旅行', 'plane'], ['out', '人情礼物', 'gift'], ['out', '宠物', 'paw'], ['out', '其他', 'box'],
  ['in', '工资', 'briefcase'], ['in', '奖金', 'award'], ['in', '兼职副业', 'wrench'], ['in', '理财收益', 'trend'], ['in', '红包', 'gift'],
  ['in', '退款', 'repeat'], ['in', '其他', 'box'],
];
export const fresh = () => ({
  v: 1, ready: false, demo: false, base: 'CNY', rates: {}, ratesAt: '', hide: false, backupAt: '',
  accounts: [], txs: [], recs: [], goals: [], budget: { total: 0, cats: {} },
  cats: DEFAULT_CATS.map(([kind, name, icon], i) => ({ id: 'c' + i, kind, name, icon })),
});

export const rate = (s, cur) => cur === s.base ? 1 : s.rates[cur] || 0;
export const toBase = (s, v, cur) => Math.round(v * rate(s, cur));
export const accOf = (s, id) => s.accounts.find(a => a.id === id);
export const txBase = (s, t) => toBase(s, t.amt, accOf(s, t.acc)?.cur || s.base);

// 一笔账对各账户的影响
export function effects(t) {
  if (t.type === 'move') return [[t.acc, -t.amt], [t.to, t.toAmt ?? t.amt]];
  return [[t.acc, t.type === 'out' ? -t.amt : t.amt]];
}
export function balances(s, until = '9999') {
  const b = Object.fromEntries(s.accounts.map(a => [a.id, a.opening]));
  for (const t of s.txs) if (t.date <= until) for (const [id, v] of effects(t)) if (id in b) b[id] += v;
  return b;
}
export function worth(s, until) {
  const b = balances(s, until); let assets = 0, debts = 0;
  for (const a of s.accounts) if (a.include !== false) { const v = toBase(s, b[a.id], a.cur); v >= 0 ? assets += v : debts -= v; }
  return { assets, debts, net: assets - debts };
}
export function firstDate(s, today) {
  let d = today; for (const x of s.txs) if (x.date < d) d = x.date;
  for (const a of s.accounts) if (a.created && a.created < d) d = a.created;
  return d;
}
// 每天结束时的净资产；期初余额视为记账开始前就存在
export function history(s, from, to) {
  const inc = new Map(s.accounts.filter(a => a.include !== false).map(a => [a.id, a.cur])), delta = {};
  let cur = 0; for (const a of s.accounts) if (inc.has(a.id)) cur += a.opening * rate(s, a.cur);
  for (const t of s.txs) for (const [id, v] of effects(t)) if (inc.has(id)) {
    const x = v * rate(s, inc.get(id));
    if (t.date < from) cur += x; else delta[t.date] = (delta[t.date] || 0) + x;
  }
  const out = []; for (let d = from; d <= to; d = addDays(d, 1)) { cur += delta[d] || 0; out.push([d, Math.round(cur)]); }
  return out;
}
export const inRange = (s, a, b) => s.txs.filter(t => t.date >= a && t.date <= b);
export function totals(s, a, b) {
  let inn = 0, out = 0, n = 0;
  for (const t of inRange(s, a, b)) { if (t.type === 'in') { inn += txBase(s, t); n++; } if (t.type === 'out') { out += txBase(s, t); n++; } }
  return { in: inn, out, net: inn - out, n };
}
export function byCat(s, kind, a, b) {
  const m = new Map();
  for (const t of inRange(s, a, b)) if (t.type === kind) { const x = m.get(t.cat) || { cat: t.cat, sum: 0, n: 0 }; x.sum += txBase(s, t); x.n++; m.set(t.cat, x); }
  return [...m.values()].sort((x, y) => y.sum - x.sum);
}
export function byDay(s, kind, a, b) {
  const m = {}; for (const t of inRange(s, a, b)) if (t.type === kind) m[t.date] = (m[t.date] || 0) + txBase(s, t); return m;
}

export const occ = (r, n) => r.freq === 'day' ? addDays(r.start, n) : r.freq === 'week' ? addDays(r.start, n * 7) : addMonths(r.start, n * (r.freq === 'year' ? 12 : 1));
export const nextOf = r => occ(r, r.n);
// 把到期的周期账单补记进来，返回新增笔数
export function runRecs(s, today, uid) {
  let added = 0;
  for (const r of s.recs) {
    if (!r.on) continue;
    for (let i = 0; i < 1000 && nextOf(r) <= today; i++, r.n++, added++)
      s.txs.push({ ...r.tpl, id: uid(), date: nextOf(r), time: '09:00', rec: r.id, ts: Date.now() });
  }
  return added;
}
export function rebase(s, cur) { // 更换本位币
  if (cur === s.base) return;
  const k = rate(s, cur); if (!k) throw Error('缺少汇率');
  const f = v => Math.round(v / k), rates = { [s.base]: 1 / k };
  for (const c in s.rates) if (c !== cur) rates[c] = s.rates[c] / k;
  s.budget.total = f(s.budget.total); for (const c in s.budget.cats) s.budget.cats[c] = f(s.budget.cats[c]);
  for (const g of s.goals) { g.target = f(g.target); g.saved = f(g.saved); }
  s.rates = rates; s.base = cur;
}

// 校验备份文件：只取认识的字段，坏数据直接报错而不是悄悄吞掉
export function normalize(raw) {
  const bad = m => { throw Error(m); }, d = fresh();
  if (!raw || raw.v !== 1 || !Array.isArray(raw.accounts) || !Array.isArray(raw.txs) || !Array.isArray(raw.cats)) bad('这不是余白的备份文件');
  const int = v => Number.isSafeInteger(v) ? v : bad('备份里有无法识别的金额'), str = v => String(v ?? '');
  const date = v => /^\d{4}-\d\d-\d\d$/.test(v) && ymd(toDate(v)) === v ? v : bad('备份里有无法识别的日期'), opt = v => v ? int(v) : 0;
  const cur = v => CUR[v] ? v : bad('备份里有不支持的币种');
  d.base = cur(raw.base); d.ready = true; d.demo = !!raw.demo; d.hide = !!raw.hide; d.backupAt = str(raw.backupAt); d.ratesAt = str(raw.ratesAt);
  for (const c in raw.rates || {}) if (CUR[c] && raw.rates[c] > 0 && Number.isFinite(raw.rates[c])) d.rates[c] = raw.rates[c];
  d.accounts = raw.accounts.map(a => ({ id: str(a.id), name: str(a.name), type: ACC_TYPES[a.type] ? a.type : 'cash', cur: cur(a.cur), opening: int(a.opening), limit: opt(a.limit), dueDay: opt(a.dueDay), created: date(a.created), include: a.include !== false, archived: !!a.archived }));
  for (const a of d.accounts) if (!rate(d, a.cur)) bad('备份里缺少 ' + a.cur + ' 的汇率');
  const ids = new Set(d.accounts.map(a => a.id)), acc = v => ids.has(str(v)) ? str(v) : bad('备份里有账单找不到所属账户');
  const tpl = t => {
    if (!['in', 'out', 'move', 'adjust'].includes(t.type)) bad('备份里有无法识别的账单类型');
    const o = { type: t.type, amt: int(t.amt), acc: acc(t.acc), cat: str(t.cat), note: str(t.note) };
    if (t.type !== 'adjust' && o.amt <= 0) bad('备份里有无法识别的金额');
    if (t.type === 'move') { o.to = acc(t.to); o.toAmt = int(t.toAmt ?? t.amt); } return o;
  };
  d.txs = raw.txs.map(t => ({ ...tpl(t), id: str(t.id), date: date(t.date), time: str(t.time), rec: str(t.rec), ts: Number(t.ts) || 0 }));
  d.cats = raw.cats.map(c => ({ id: str(c.id), kind: c.kind === 'in' ? 'in' : 'out', name: str(c.name), icon: str(c.icon), gone: !!c.gone }));
  d.recs = (raw.recs || []).map(r => ({ id: str(r.id), name: str(r.name), tpl: tpl(r.tpl), freq: FREQ[r.freq] ? r.freq : 'month', start: date(r.start), n: opt(r.n), on: !!r.on }));
  d.goals = (raw.goals || []).map(g => ({ id: str(g.id), name: str(g.name), target: int(g.target), saved: int(g.saved), due: g.due ? date(g.due) : '' }));
  d.budget.total = opt(raw.budget?.total); for (const c in raw.budget?.cats || {}) d.budget.cats[c] = opt(raw.budget.cats[c]);
  return d;
}
export function toCSV(s) {
  const q = v => { v = String(v); if (/^[=+@\-]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const T = { in: '收入', out: '支出', move: '转账', adjust: '余额调整' }, n = v => (v / 100).toFixed(2);
  const rows = [...s.txs].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(t => {
    const a = accOf(s, t.acc); return [t.date, t.time, T[t.type], s.cats.find(c => c.id === t.cat)?.name || '', n(t.amt), a?.cur || '', a?.name || '', t.type === 'move' ? accOf(s, t.to)?.name || '' : '', t.type === 'move' ? n(t.toAmt) : '', t.note];
  });
  return '\ufeff' + [['日期', '时间', '类型', '分类', '金额', '币种', '账户', '转入账户', '到账金额', '备注'], ...rows].map(r => r.map(q).join(',')).join('\r\n');
}

export function demo(today, uid) {
  const s = fresh(); Object.assign(s, { ready: true, demo: true, rates: { USD: 7 }, ratesAt: '示例' });
  const start = addMonths(today.slice(0, 8) + '01', -5), A = (id, name, type, cur, v, x = {}) => s.accounts.push({ id, name, type, cur, opening: v * 100, limit: 0, dueDay: 0, created: start, include: true, archived: false, ...x });
  A('a1', '储蓄卡', 'bank', 'CNY', 26800); A('a2', '微信钱包', 'wallet', 'CNY', 1860); A('a3', '信用卡', 'credit', 'CNY', -1240, { limit: 2e6, dueDay: 8 });
  A('a4', '指数基金', 'invest', 'CNY', 18000); A('a5', '美元账户', 'bank', 'USD', 1200); A('a6', '现金', 'cash', 'CNY', 420);
  const add = (type, amt, acc, cat, date, note, x = {}) => date <= today && s.txs.push({ id: uid(), type, amt, acc, cat, date, time: '12:30', note, rec: '', ts: 0, ...x });
  let seed = 7; const R = (a, b) => { seed = seed * 16807 % 2147483647; return a + seed % (b - a + 1); };
  for (let m = 0; m < 6; m++) {
    const M = addMonths(start, m).slice(0, 8);
    add('in', 1280000, 'a1', 'c16', M + '10', '工资'); add('out', 320000, 'a1', 'c4', M + '03', '房租'); add('out', R(18000, 32000), 'a1', 'c5', M + '06', '水电燃气');
    add('move', 100000, 'a1', '', M + '12', '基金定投', { to: 'a4', toAmt: 100000 }); add('move', 60000, 'a1', '', M + '08', '还信用卡', { to: 'a3', toAmt: 60000 });
    add('in', R(3000, 42000), 'a4', 'c19', M + '26', '基金收益'); if (m % 2) add('in', R(60000, 160000), 'a2', 'c18', M + '20', '设计兼职');
    add('move', 120000, 'a1', '', M + '11', '零钱充值', { to: 'a2', toAmt: 120000 });
    for (let d = 1; d <= 28; d++) {
      const D = M + p2(d); add('out', R(1500, 5800), 'a2', 'c0', D, ['午餐', '晚餐', '外卖', '食堂'][R(0, 3)]);
      if (d % 3 === 0) add('out', R(1200, 3600), 'a2', 'c1', D, '拿铁'); if (d % 4 === 1) add('out', R(300, 2600), 'a2', 'c3', D, '地铁 / 打车');
      if (d % 9 === 5) add('out', R(8000, 42000), 'a3', ['c2', 'c7', 'c8', 'c11'][R(0, 3)], D, '');
    }
  }
  s.budget = { total: 750000, cats: { c0: 150000, c1: 30000, c2: 80000 } };
  s.goals = [{ id: uid(), name: '春天去旅行', target: 1200000, saved: 540000, due: addMonths(today, 4) }, { id: uid(), name: '应急备用金', target: 3000000, saved: 1860000, due: '' }];
  let r = today.slice(0, 8) + '03'; if (r <= today) r = addMonths(r, 1);
  s.recs = [{ id: uid(), name: '房租', tpl: { type: 'out', amt: 320000, acc: 'a1', cat: 'c4', note: '房租' }, freq: 'month', start: r, n: 0, on: true }];
  return s;
}
