import * as C from './core.js';
import { icon, CAT_ICONS } from './icons.js';
import { load, save } from './store.js';

const $ = (q, r = document) => r.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const today = () => C.ymd(new Date());
const nowT = () => new Date().toTimeString().slice(0, 5);
const RANGES = [['1W', '1周', -7], ['1M', '1月', 1], ['3M', '3月', 3], ['YTD', '今年', 0], ['1Y', '1年', 12], ['ALL', '全部', 0]];
const RNAME = { '1W': '过去 1 周', '1M': '过去 1 个月', '3M': '过去 3 个月', YTD: '今年以来', '1Y': '过去 1 年', ALL: '开始记账以来' };
const WEEK = '日一二三四五六';

let S = C.fresh();
const ui = { tab: 'home', range: '3M', month: today().slice(0, 7), q: '', type: '', acc: '', cat: '', cal: false, day: '', stat: 'month', kind: 'out' };
const sheets = [];
let hist = [];

/* ---------- 显示 ---------- */
const money = (v, cur = S.base, o) => S.hide ? '••••••' : C.fmt(v, cur, o);
const short = v => S.hide ? '••' : C.compact(v);
const cat = id => S.cats.find(c => c.id === id) || { name: '未分类', icon: 'box' };
const acc = id => C.accOf(S, id) || { name: '已删除账户', cur: S.base, type: 'cash' };
const live = () => S.accounts.filter(a => !a.archived);
const size = s => s.length > 17 ? 'l2' : s.length > 14 ? 'l1' : '';
const monthName = ym => { const [y, m] = ym.split('-'); return `${y}年${+m}月`; };
function dayName(d) {
  const n = C.daysBetween(d, today()), D = C.toDate(d);
  return (n === 0 ? '今天' : n === 1 ? '昨天' : `${d.slice(0, 4) === today().slice(0, 4) ? '' : d.slice(0, 4) + '年'}${D.getMonth() + 1}月${D.getDate()}日`) + ` 周${WEEK[D.getDay()]}`;
}
const sec = (t, act, label = '更多') => `<div class="sec"><h2>${t}</h2>${act ? `<button class="more" ${act}>${label}${icon('right', 's')}</button>` : ''}</div>`;
const empty = (i, t) => `<div class="empty">${icon(i)}<p>${t}</p></div>`;
const top = (t, extra = '') => `<header class="top"><h1>${t}</h1>${extra}<button class="ib" data-act="open" data-sheet="settings" aria-label="设置">${icon('gear')}</button></header>`;
const accIcon = a => `<span class="ic ${esc(a.type)}">${icon(C.ACC_TYPES[a.type][1])}</span>`;

function txRow(t, date = false) {
  const a = acc(t.acc), c = cat(t.cat), mv = t.type === 'move', ad = t.type === 'adjust';
  const name = mv ? '转账' : ad ? '余额调整' : c.name;
  const sub = [date && dayName(t.date).split(' ')[0], mv ? `${a.name} → ${acc(t.to).name}` : a.name, t.note].filter(Boolean).join(' · ');
  const amt = mv ? money(t.amt, a.cur) : ad ? money(t.amt, a.cur, { plus: true }) : money(t.type === 'in' ? t.amt : -t.amt, a.cur, { plus: true });
  return `<button class="li" data-act="tx" data-id="${esc(t.id)}"><span class="ic">${icon(mv ? 'swap' : ad ? 'edit' : c.icon)}</span><span class="grow"><span class="t ell" style="display:block">${esc(name)}</span><span class="sm mut ell" style="display:block">${esc(sub)}</span></span><span class="amt ${t.type === 'in' ? 'up' : ''}">${amt}</span></button>`;
}
const newest = (a, b) => (b.date + b.time).localeCompare(a.date + a.time) || b.ts - a.ts;

/* ---------- 首页 ---------- */
function rangeStart() {
  const t = today(), first = C.firstDate(S, t), n = RANGES.find(r => r[0] === ui.range)[2];
  const st = ui.range === 'ALL' ? first : ui.range === 'YTD' ? t.slice(0, 4) + '-01-01' : n < 0 ? C.addDays(t, n) : C.addMonths(t, -n);
  const s = st < first ? first : st; return s >= t ? C.addDays(t, -1) : s;
}
function lineChart() {
  hist = C.history(S, rangeStart(), today());
  const vs = hist.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, H = 190;
  const y = v => hi === lo ? H / 2 : 14 + (1 - (v - lo) / span) * (H - 28), x = i => i / (hist.length - 1) * 1000;
  hist.forEach(p => { p[2] = y(p[1]); });
  const up = vs.at(-1) >= vs[0], col = up ? 'var(--up)' : 'var(--down)';
  return `<div class="line" id="line" role="img" aria-label="净资产走势，从 ${esc(money(vs[0]))} 到 ${esc(money(vs.at(-1)))}"><svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none" style="padding-right:16px;box-sizing:border-box"><path stroke="${col}" d="M${hist.map((p, i) => x(i).toFixed(1) + ' ' + p[2].toFixed(1)).join('L')}"/></svg><i class="cur" hidden></i><i class="dot" style="background:${col};left:calc(100% - 16px);top:${hist.at(-1)[2]}px"></i></div>`;
}
function heroNums(i = hist.length - 1) {
  const v = hist[i][1], d = v - hist[0][1], base = hist[0][1], pct = base > 0 ? ` (${(Math.abs(d) / base * 100).toFixed(2)}%)` : '', s = money(v);
  const label = i === hist.length - 1 ? RNAME[ui.range] : `截至 ${hist[i][0].replace(/-/g, '/')}`;
  return [s, `<b class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${money(Math.abs(d))}${S.hide ? '' : pct}</b> <span>${label}</span>`];
}
function notices() {
  let h = '';
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  if (S.demo) h += `<div class="note"><span class="grow">正在看示例数据，都是假的。</span><button data-act="endDemo">清空并开始</button></div>`;
  else if (ios) h += `<div class="note"><span class="grow">先点 Safari 的「分享 → 添加到主屏幕」，再从桌面图标打开记账。两边的账本不互通。</span></div>`;
  else if (S.txs.length >= 20 && (!S.backupAt || C.daysBetween(S.backupAt, today()) > 30)) h += `<div class="note"><span class="grow">${S.backupAt ? '超过 30 天没有备份了' : '还没有备份过账本'}，换手机或清理浏览器会丢数据。</span><button data-act="backup">备份</button></div>`;
  return h;
}
function home() {
  const w = C.worth(S, today()), bal = C.balances(S, today()), chart = lineChart(), [n, d] = heroNums(), m = today().slice(0, 7), r = C.monthRange(m), t = C.totals(S, ...r);
  const curs = {}; for (const a of live()) if (a.include !== false && !C.isDebt(a.type)) curs[a.cur] = (curs[a.cur] || 0) + bal[a.id];
  const goal = S.goals[0], left = S.budget.total - t.out;
  const soon = S.recs.filter(x => x.on && C.daysBetween(today(), C.nextOf(x)) <= 14).sort((a, b) => C.nextOf(a).localeCompare(C.nextOf(b)));
  const recent = S.txs.filter(x => x.date <= today()).sort(newest).slice(0, 6);
  return top('余白') + notices() + `
  <section class="hero"><div class="lab">净资产<button class="ib" data-act="hide" aria-label="${S.hide ? '显示金额' : '隐藏金额'}">${icon(S.hide ? 'eyeoff' : 'eye')}</button></div>
  <div class="big ${size(n)}" id="hv">${n}</div><div class="delta" id="hd">${d}</div></section>
  ${chart}
  <div class="pills">${RANGES.map(([k, l]) => `<button data-act="range" data-v="${k}" aria-pressed="${k === ui.range}"><span>${l}</span></button>`).join('')}</div>
  <div class="acts"><button data-act="add"><b>${icon('plus')}</b>记一笔</button><button data-act="add" data-type="move"><b>${icon('swap')}</b>转账</button><button data-act="open" data-sheet="budget"><b>${icon('budget')}</b>预算</button><button data-act="open" data-sheet="recs"><b>${icon('repeat')}</b>周期账单</button></div>
  <section class="card"><div class="row btw"><h2 style="font-size:18px">资金</h2><button class="more" data-act="tab" data-v="assets">更多${icon('right', 's')}</button></div>
    <p class="sm mut" style="margin-top:8px">总资产</p><div class="mid">${money(w.assets)}</div><div style="margin-top:10px">
    ${Object.entries(curs).map(([c, v]) => `<div class="li" style="min-height:46px"><span class="grow">${c} <span class="sm mut">${C.CUR[c][1]}</span></span><span class="amt">${money(v, c)}</span></div>`).join('')}
    <div class="li" style="min-height:46px"><span class="grow">负债</span><span class="amt">${money(-w.debts)}</span></div></div>
    ${Object.keys(curs).length > 1 ? `<p class="sm mut" style="margin-top:8px">总资产按 ${esc(S.ratesAt || '你填写')} 的汇率估算</p>` : ''}</section>
  <div class="tiles">
    <button class="tile" data-act="stat" data-v="out"><span class="h">本月支出${icon('right', 's')}</span><span class="ic">${icon('cart')}</span><span class="v ell" style="display:block">${money(t.out)}</span><span class="sm mut">${t.n} 笔收支</span></button>
    <button class="tile" data-act="stat" data-v="in"><span class="h">本月收入${icon('right', 's')}</span><span class="ic cash">${icon('down')}</span><span class="v ell" style="display:block">${money(t.in)}</span><span class="sm mut">结余 ${money(t.net)}</span></button>
    <button class="tile" data-act="open" data-sheet="budget"><span class="h">预算${icon('right', 's')}</span><span class="ic bank">${icon('budget')}</span>${S.budget.total ? `<span class="v ell" style="display:block">${money(Math.abs(left))}</span><span class="sm mut">${left < 0 ? '已超出' : '本月还能花'}</span>` : `<span class="v" style="display:block">未设置</span><span class="sm mut">给本月定个上限</span>`}</button>
    <button class="tile" data-act="open" data-sheet="goals"><span class="h">存钱目标${icon('right', 's')}</span><span class="ic invest">${icon('target')}</span>${goal ? `<span class="v ell" style="display:block">${money(goal.saved)}</span><span class="sm mut ell" style="display:block">${esc(goal.name)} · ${Math.floor(goal.saved / goal.target * 100)}%</span>` : `<span class="v" style="display:block">未设置</span><span class="sm mut">为想做的事攒钱</span>`}</button>
  </div>
  ${soon.length ? sec('即将入账', 'data-act="open" data-sheet="recs"') + `<div class="card">${soon.slice(0, 4).map(recRow).join('')}</div>` : ''}
  ${sec('最近账单', 'data-act="tab" data-v="list"', '全部')}<div class="card">${recent.length ? recent.map(t => txRow(t, true)).join('') : empty('list', '还没有账单，点下方的加号记第一笔')}</div>`;
}
function recRow(r) {
  const n = C.daysBetween(today(), C.nextOf(r)), a = acc(r.tpl.acc);
  return `<button class="li" data-act="editRec" data-id="${esc(r.id)}"><span class="ic">${icon(r.tpl.type === 'move' ? 'swap' : cat(r.tpl.cat).icon)}</span><span class="grow"><span class="t ell" style="display:block">${esc(r.name)}</span><span class="sm mut">${C.FREQ[r.freq]} · ${r.on ? (n === 1 ? '明天' : n + ' 天后') : '已暂停'}</span></span><span class="amt ${r.tpl.type === 'in' ? 'up' : ''}">${money(r.tpl.type === 'out' ? -r.tpl.amt : r.tpl.amt, a.cur, { plus: r.tpl.type === 'in' })}</span></button>`;
}

/* ---------- 明细 ---------- */
const monthBar = () => `<div class="mon"><button class="ib" data-act="month" data-v="-1" aria-label="上一个">${icon('left')}</button><b>${ui.tab === 'stats' && ui.stat === 'year' ? ui.month.slice(0, 4) + '年' : monthName(ui.month)}</b><button class="ib" data-act="month" data-v="1" aria-label="下一个">${icon('right')}</button></div>`;
function listView() {
  const opts = (arr, sel, all) => `<option value="">${all}</option>` + arr.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}${x.kind ? (x.kind === 'in' ? '（收）' : '') : ''}</option>`).join('');
  return top('明细', `<button class="ib" data-act="cal" aria-pressed="${ui.cal}" aria-label="日历视图">${icon(ui.cal ? 'list' : 'cal')}</button>`) + `
  <label class="search">${icon('search')}<input id="q" type="search" placeholder="搜索备注、分类、账户或金额" value="${esc(ui.q)}" aria-label="搜索账单"></label>
  <div class="chips">${[['', '全部'], ['out', '支出'], ['in', '收入'], ['move', '转账']].map(([v, l]) => `<button class="chip" data-act="ftype" data-v="${v}" aria-pressed="${ui.type === v}">${l}</button>`).join('')}
  <label class="chip ${ui.acc ? 'on' : ''}"><select data-filter="acc" aria-label="按账户筛选">${opts(S.accounts, ui.acc, '所有账户')}</select></label><label class="chip ${ui.cat ? 'on' : ''}"><select data-filter="cat" aria-label="按分类筛选">${opts(S.cats, ui.cat, '所有分类')}</select></label></div>
  <div id="results">${results()}</div>`;
}
function results() {
  const q = ui.q.trim().toLowerCase(), [a, b] = C.monthRange(ui.month);
  let l = S.txs.filter(t => (!ui.type || t.type === ui.type) && (!ui.acc || t.acc === ui.acc || t.to === ui.acc) && (!ui.cat || t.cat === ui.cat));
  if (q) l = l.filter(t => [t.note, t.type === 'move' ? '转账' : t.type === 'adjust' ? '余额调整' : cat(t.cat).name, acc(t.acc).name, t.to && acc(t.to).name, (t.amt / 100).toFixed(2)].join(' ').toLowerCase().includes(q));
  else l = l.filter(t => t.date >= a && t.date <= b);
  let inn = 0, out = 0; const days = {};
  for (const t of l) { const v = C.txBase(S, t), d = days[t.date] ||= { in: 0, out: 0 }; if (t.type === 'in') { inn += v; d.in += v; } if (t.type === 'out') { out += v; d.out += v; } }
  let h = (q ? `<p class="sm mut" style="margin:14px 2px 0">在全部日期里找到 ${l.length} 笔</p>` : monthBar()) + `<div class="card sum3"><p>支出<b class="ell">${money(out)}</b></p><p>收入<b class="ell">${money(inn)}</b></p><p>结余<b class="ell">${money(inn - out)}</b></p></div>`;
  if (ui.cal && !q) {
    const [y, m] = ui.month.split('-').map(Number), off = new Date(y, m - 1, 1).getDay();
    h += `<div class="card calg">${[...WEEK].map(w => `<span>${w}</span>`).join('')}${'<i></i>'.repeat(off)}${Array.from({ length: C.daysIn(y, m) }, (_, i) => { const d = `${ui.month}-${String(i + 1).padStart(2, '0')}`, x = days[d]; return `<button data-act="day" data-v="${d}" class="${d === today() ? 'now' : ''}" aria-pressed="${ui.day === d}">${i + 1}<small>${x?.out ? '-' + short(x.out) : ''}</small><small class="${ui.day === d ? '' : 'up'}">${x?.in ? '+' + short(x.in) : ''}</small></button>`; }).join('')}</div>`;
    if (ui.day) l = l.filter(t => t.date === ui.day);
  }
  l.sort(newest); const total = l.length; l = l.slice(0, 400); let cur = '';
  if (!l.length) return h + `<div class="card">${empty('search', q || ui.type || ui.acc || ui.cat ? '没有符合条件的账单' : '这段时间还没有账单')}</div>`;
  for (const t of l) { if (t.date !== cur) { if (cur) h += '</div>'; cur = t.date; const d = days[cur]; h += `<div class="day"><span>${dayName(cur)}</span><span>${d.out ? '支 ' + money(d.out) : ''}${d.in ? '　收 ' + money(d.in) : ''}</span></div><div class="card">`; } h += txRow(t); }
  return h + '</div>' + (total > 400 ? `<p class="sm mut" style="text-align:center;margin-top:16px">只显示前 400 笔，请缩小范围</p>` : '');
}

/* ---------- 统计 ---------- */
function cols(items, two) { // items: [短标签, 完整标签, 支出, 收入]
  const max = Math.max(1, ...items.flatMap(i => two ? [i[2], i[3]] : [i[2]])), h = v => v > 0 ? Math.max(1.5, v / max * 100) : 0;
  return `<div class="cols">${items.map(i => `<div class="c" data-tip="${esc(two ? `${i[1]}　支出 ${money(i[2])}　收入 ${money(i[3])}` : `${i[1]}　${money(i[2])}`)}"><i class="${!two && ui.kind === 'in' ? 'in' : ''}" style="height:${h(i[2])}%"></i>${two ? `<i class="in" style="height:${h(i[3])}%"></i>` : ''}</div>`).join('')}</div>`;
}
function stats() {
  const yr = ui.stat === 'year', y = ui.month.slice(0, 4), r = yr ? [y + '-01-01', y + '-12-31'] : C.monthRange(ui.month);
  const pm = C.addMonths(ui.month + '-01', -1).slice(0, 7), pr = yr ? [`${y - 1}-01-01`, `${y - 1}-12-31`] : C.monthRange(pm);
  const t = C.totals(S, ...r), p = C.totals(S, ...pr), k = ui.kind, kn = k === 'out' ? '支出' : '收入', cs = C.byCat(S, k, ...r), sum = t[k], T = today();
  const cur = r[0] <= T && T <= r[1], elapsed = Math.max(1, C.daysBetween(r[0], cur ? T : r[1]) + 1), diff = p[k] ? (t[k] - p[k]) / p[k] * 100 : null;
  const [yy, mm] = ui.month.split('-').map(Number), bd = C.byDay(S, k, ...r);
  const daily = yr ? [] : Array.from({ length: C.daysIn(yy, mm) }, (_, i) => { const d = `${ui.month}-${String(i + 1).padStart(2, '0')}`; return [i + 1, `${mm}月${i + 1}日`, bd[d] || 0]; });
  const ms = Array.from({ length: yr ? 12 : 6 }, (_, i) => { const m = yr ? `${y}-${String(i + 1).padStart(2, '0')}` : C.addMonths(ui.month + '-01', i - 5).slice(0, 7), x = C.totals(S, ...C.monthRange(m)); return [+m.slice(5) + (yr ? '' : '月'), monthName(m), x.out, x.in, x.net]; });
  const big = C.inRange(S, ...r).filter(x => x.type === k).sort((a, b) => C.txBase(S, b) - C.txBase(S, a)).slice(0, 5);
  return top('统计') + `<div class="seg" style="margin-top:4px">${[['month', '按月'], ['year', '按年']].map(([v, l]) => `<button data-act="smode" data-v="${v}" aria-pressed="${ui.stat === v}">${l}</button>`).join('')}</div>${monthBar()}
  <div class="card sum3"><p>支出<b class="ell">${money(t.out)}</b></p><p>收入<b class="ell">${money(t.in)}</b></p><p>储蓄率<b>${t.in ? Math.round(t.net / t.in * 100) + '%' : '—'}</b></p></div>
  <div class="seg" style="margin-top:14px">${[['out', '支出'], ['in', '收入']].map(([v, l]) => `<button data-act="kind" data-v="${v}" aria-pressed="${k === v}">${l}</button>`).join('')}</div>
  <section class="card"><p class="sm mut">${yr ? '全年' : '本月'}${kn}</p><div class="mid">${money(sum)}</div><p class="sm mut" style="margin-top:4px">日均 ${money(Math.round(sum / elapsed))}${diff === null ? '' : ` · 比${yr ? '去年' : '上月'}${cur ? '全' + (yr ? '年' : '月') : ''}${diff >= 0 ? '多' : '少'} ${Math.abs(diff).toFixed(0)}%`}</p>
  ${yr ? '' : `<div class="chart"><p class="tip">点按柱子看当天金额</p>${cols(daily)}<div class="xs wide">${[1, 8, 15, 22, daily.length].map(n => `<span>${n}日</span>`).join('')}</div></div>`}</section>
  ${sec(kn + '分类')}<div class="card">${cs.length ? cs.map(x => { const c = cat(x.cat); return `<button class="li" data-act="catList" data-id="${esc(x.cat)}"><span class="ic">${icon(c.icon)}</span><span class="grow"><span class="row btw"><span class="t ell">${esc(c.name)} <span class="sm mut">${x.n} 笔</span></span><span class="amt">${money(x.sum)}</span></span><span class="row" style="gap:8px"><span class="bar grow"><i style="width:${x.sum / cs[0].sum * 100}%"></i></span><span class="sm mut" style="width:42px;text-align:right">${(x.sum / sum * 100).toFixed(x.sum / sum < .1 ? 1 : 0)}%</span></span></span></button>`; }).join('') : empty('chart', `这段时间没有${kn}`)}</div>
  ${sec(yr ? '每月收支' : '近 6 个月收支')}<section class="card chart"><div class="leg"><span><i></i>支出</span><span><i class="in"></i>收入</span></div><p class="tip">点按柱子看金额</p>${cols(ms, true)}<div class="xs">${ms.map(m => `<span>${m[0]}</span>`).join('')}</div>
  <div style="margin-top:14px">${[...ms].reverse().filter(m => m[2] || m[3]).map(m => `<div class="li sm" style="min-height:40px;padding:8px 0"><span class="grow">${m[1]}</span><span class="mut">结余</span><b>${money(m[4])}</b></div>`).join('')}</div></section>
  ${big.length ? sec(`最大的 ${big.length} 笔${kn}`) + `<div class="card">${big.map(t => txRow(t, true)).join('')}</div>` : ''}`;
}

/* ---------- 资产 ---------- */
function assets() {
  const w = C.worth(S, today()), b = C.balances(S, today()), n = money(w.net), tot = w.assets + w.debts;
  const row = a => { const v = b[a.id]; return `<button class="li" data-act="acc" data-id="${esc(a.id)}">${accIcon(a)}<span class="grow"><span class="t ell" style="display:block">${esc(a.name)}</span><span class="sm mut ell" style="display:block">${a.type === 'credit' && a.limit ? `可用 ${money(a.limit + v, a.cur)}` : C.ACC_TYPES[a.type][0]}${a.dueDay && C.isDebt(a.type) ? ` · 每月 ${a.dueDay} 日还款` : ''}${a.include === false ? ' · 不计入净资产' : ''}</span></span><span class="amt">${money(v, a.cur)}${a.cur !== S.base ? `<span class="sm mut" style="display:block;font-weight:400">≈ ${money(C.toBase(S, v, a.cur))}</span>` : ''}</span></button>`; };
  const old = S.accounts.filter(a => a.archived);
  return top('资产') + `<section class="hero"><div class="lab">净资产<button class="ib" data-act="hide" aria-label="${S.hide ? '显示金额' : '隐藏金额'}">${icon(S.hide ? 'eyeoff' : 'eye')}</button></div><div class="big ${size(n)}">${n}</div></section>
  <section class="card"><div class="row btw"><div><p class="sm mut">资产</p><b style="font-size:18px">${money(w.assets)}</b></div><div style="text-align:right"><p class="sm mut">负债</p><b style="font-size:18px">${money(w.debts)}</b></div></div>${tot > 0 ? `<div class="meter" role="img" aria-label="资产占比 ${Math.round(w.assets / tot * 100)}%"><i style="width:${w.assets / tot * 100}%"></i></div>` : ''}</section>
  ${Object.keys(C.ACC_TYPES).map(k => { const l = live().filter(a => a.type === k); return l.length ? sec(C.ACC_TYPES[k][0]) + `<div class="card">${l.map(row).join('')}</div>` : ''; }).join('')}
  <button class="btn alt" data-act="newAcc">${icon('plus')}添加账户</button>
  ${old.length ? sec('已停用') + `<div class="card">${old.map(row).join('')}</div>` : ''}`;
}

/* ---------- 欢迎页 ---------- */
const START = [['微信钱包', 'wallet'], ['支付宝', 'wallet'], ['储蓄卡', 'bank'], ['现金', 'cash'], ['信用卡', 'credit']];
const curOpts = sel => Object.entries(C.CUR).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v[1]} ${k}</option>`).join('');
const welcome = () => `<div class="wel"><img src="icons/icon-192.png" alt=""><h1>钱去了哪里，<br>心里有数。</h1><p class="mut">填上手头的余额就能开始。没有的留空，以后随时可以改。数据只留在这台设备上。</p>
  <form id="wf"><div class="card"><label class="fld"><span>主要使用的货币</span><select name="base">${curOpts('CNY')}</select></label>${START.map(([n, t], i) => `<label class="fld"><span>${n}${t === 'credit' ? ' · 当前欠款' : ' · 余额'}</span><input name="a${i}" inputmode="decimal" autocomplete="off" placeholder="留空则不添加"></label>`).join('')}</div>
  <button class="btn">开始记账</button><button type="button" class="btn alt" data-act="demo">先看看示例</button><button type="button" class="btn alt" data-act="import">从备份恢复</button></form></div>`;

/* ---------- 弹层 ---------- */
const inp = (f, label, v, x = '') => `<label class="fld"><span>${label}</span><input data-f="${f}" value="${esc(v ?? '')}" autocomplete="off" ${x}></label>`;
const num = (f, l, v, x = '') => inp(f, l, v, `inputmode="decimal" ${x}`);
const sel = (f, label, opts, v) => `<label class="fld"><span>${label}</span><select data-f="${f}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const ck = (f, l, v) => `<label class="fld ck"><span>${l}</span><input type="checkbox" data-f="${f}" ${v ? 'checked' : ''}></label>`;
const accOpts = keep => S.accounts.filter(a => !a.archived || a.id === keep).map(a => [a.id, a.name]);
const catOpts = (kind, keep) => S.cats.filter(c => c.kind === kind && (!c.gone || c.id === keep)).map(c => [c.id, c.name]);
const go = (i, t, sub, attrs) => `<button class="li" ${attrs}><span class="ic">${icon(i)}</span><span class="grow"><span class="t" style="display:block">${t}</span>${sub ? `<span class="sm mut" style="display:block">${sub}</span>` : ''}</span>${icon('right', 's')}</button>`;
const amtStr = v => v ? String(v / 100) : '';

const SHEETS = {
  tx: { title: d => d.id ? '编辑账单' : '记一笔', full: d => {
    const mv = d.type === 'move', a = acc(d.acc), cs = S.cats.filter(c => c.kind === d.type && (!c.gone || c.id === d.cat)), o = (id) => accOpts(id).map(([k, l]) => `<option value="${esc(k)}" ${k === id ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const cross = mv && acc(d.to).cur !== a.cur;
    return `<div class="txs"><div class="seg">${[['out', '支出'], ['in', '收入'], ['move', '转账']].map(([v, l]) => `<button data-act="ttype" data-v="${v}" aria-pressed="${d.type === v}">${l}</button>`).join('')}</div><div id="amtl">${amtLine(d)}</div></div>
    ${mv ? `<div class="sb" style="padding-bottom:10px"><div class="card" style="margin-top:0">${sel('acc', '转出账户', accOpts(d.acc), d.acc)}${sel('to', '转入账户', accOpts(d.to), d.to)}${cross ? num('toAmt', `到账金额（${acc(d.to).cur}）`, d.toAmt, 'placeholder="按汇率自动换算"') : ''}</div></div>`
      : `<div class="cats">${cs.map(c => `<button data-act="tcat" data-id="${esc(c.id)}" aria-pressed="${c.id === d.cat}"><span class="ic">${icon(c.icon)}</span><span class="ell">${esc(c.name)}</span></button>`).join('')}<button data-act="newCat" data-kind="${d.type}"><span class="ic">${icon('plus')}</span><span>新分类</span></button></div>`}
    <div class="txs"><div class="chips">${mv ? '' : `<label class="chip">${icon('wallet', 's')}<select data-f="acc" aria-label="账户">${o(d.acc)}</select></label>`}<label class="chip">${icon('cal', 's')}<input type="date" data-f="date" value="${d.date}" aria-label="日期"></label><label class="chip">${icon('edit', 's')}<input data-f="note" value="${esc(d.note)}" placeholder="写备注" maxlength="100" aria-label="备注" autocomplete="off"></label></div></div>
    <div class="pad">${['1', '2', '3', 'del', '4', '5', '6', '+', '7', '8', '9', '-', '.', '0'].map(k => `<button data-act="key" data-v="${k}" ${k === 'del' ? 'aria-label="退格"' : ''}>${k === 'del' ? icon('back') : k === '-' ? '−' : k}</button>`).join('')}${d.id ? `<button class="txt" data-act="delTx">删除</button>` : `<button class="txt" data-act="saveTx" data-v="again">再记</button>`}<button class="ok" data-act="saveTx">完成</button></div>`; } },
  view: { title: () => '账单详情', body: d => { const t = S.txs.find(x => x.id === d.id); if (!t) return ''; const a = acc(t.acc), mv = t.type === 'move', ad = t.type === 'adjust', L = (k, v) => v ? `<div class="li" style="min-height:46px"><span class="mut">${k}</span><span class="grow" style="text-align:right;overflow-wrap:anywhere">${esc(v)}</span></div>` : '';
    return `<div class="empty" style="color:var(--ink);padding:14px 0 6px"><span class="ic" style="margin:0 auto 10px;width:52px;height:52px">${icon(mv ? 'swap' : ad ? 'edit' : cat(t.cat).icon)}</span><p class="mut">${mv ? '转账' : ad ? '余额调整' : esc(cat(t.cat).name)}</p><p class="mid ${t.type === 'in' ? 'up' : ''}">${money(t.type === 'out' ? -t.amt : t.amt, a.cur, { plus: !mv })}</p></div>
    <div class="card">${L(mv ? '转出账户' : '账户', a.name)}${mv ? L('转入账户', acc(t.to).name) : ''}${mv && acc(t.to).cur !== a.cur ? L('到账金额', money(t.toAmt, acc(t.to).cur)) : ''}${!mv && a.cur !== S.base ? L('约合', money(C.txBase(S, t))) : ''}${L('时间', dayName(t.date) + ' ' + t.time)}${L('备注', t.note)}${t.rec ? L('来源', '周期账单自动记入') : ''}</div>
    ${ad ? '' : `<button class="btn" data-act="editTx" data-id="${esc(t.id)}">编辑</button><button class="btn alt" data-act="copyTx" data-id="${esc(t.id)}">${icon('copy')}今天再记一笔</button>`}<button class="btn del" data-act="delTx" data-id="${esc(t.id)}">删除</button>`; } },
  acc: { title: d => esc(acc(d.id).name), body: d => { const a = C.accOf(S, d.id); if (!a) return ''; const v = C.balances(S, today())[a.id], l = S.txs.filter(t => t.acc === a.id || t.to === a.id).sort(newest);
    return `<div class="hero"><p class="mut">${C.isDebt(a.type) ? '当前余额（负数为欠款）' : '当前余额'}</p><div class="big l1">${money(v, a.cur)}</div></div>${a.type === 'credit' && a.limit ? `<div class="card"><div class="row btw"><span>可用额度</span><b>${money(a.limit + v, a.cur)}</b></div><div class="meter ${-v > a.limit * .8 ? 'bad' : ''}"><i style="width:${Math.min(100, Math.max(0, -v / a.limit * 100))}%"></i></div><p class="sm mut">总额度 ${money(a.limit, a.cur)}</p></div>` : ''}
    <div class="acts"><button data-act="add" data-acc="${esc(a.id)}"><b>${icon('plus')}</b>记一笔</button><button data-act="add" data-type="move" ${C.isDebt(a.type) ? 'data-to' : 'data-acc'}="${esc(a.id)}"><b>${icon('swap')}</b>${C.isDebt(a.type) ? '还款' : '转账'}</button><button data-act="open" data-sheet="fix" data-id="${esc(a.id)}"><b>${icon('sliders')}</b>校准余额</button><button data-act="editAcc" data-id="${esc(a.id)}"><b>${icon('edit')}</b>编辑</button></div>
    ${sec('账单')}<div class="card">${l.length ? l.slice(0, 60).map(t => txRow(t, true)).join('') : empty('list', '这个账户还没有账单')}</div>${l.length > 60 ? `<button class="btn alt" data-act="accList" data-id="${esc(a.id)}">在明细里查看</button>` : ''}`; } },
  fix: { title: () => '校准余额', init: d => { d.v = String(C.balances(S, today())[d.id] / 100); }, body: d => `<div class="card">${num('v', `实际余额（${acc(d.id).cur}，欠款填负数）`, d.v)}</div><p class="sm mut" style="margin:12px 2px 0">差额会记成一条「余额调整」，不算进收入和支出。</p><button class="btn" data-act="saveFix">保存</button>` },
  accEdit: { title: d => d.id ? '编辑账户' : '添加账户', body: d => { const used = !!d.id && (S.txs.some(t => t.acc === d.id || t.to === d.id) || S.recs.some(r => r.tpl.acc === d.id || r.tpl.to === d.id)), debt = C.isDebt(d.type);
    return `<div class="card" style="margin-top:4px">${inp('name', '账户名称', d.name, 'maxlength="20" placeholder="例如 招商银行"')}${sel('type', '类型', Object.entries(C.ACC_TYPES).map(([k, v]) => [k, v[0]]), d.type)}${used ? '' : sel('cur', '币种', Object.entries(C.CUR).map(([k, v]) => [k, `${v[1]} ${k}`]), d.cur)}${d.id ? '' : num('opening', debt ? '当前欠款' : '当前余额', d.opening, 'placeholder="0"')}${d.type === 'credit' ? num('limit', '信用额度', d.limit, 'placeholder="可不填"') : ''}${debt ? inp('dueDay', '每月还款日', d.dueDay, 'inputmode="numeric" placeholder="1–31，可不填"') : ''}${d.cur !== S.base ? num('rate', `汇率：1 ${d.cur} 等于多少 ${S.base}`, d.rate) : ''}${ck('include', '计入净资产', d.include)}</div>
    ${d.cur !== S.base ? `<button class="btn alt" data-act="fetchRate">联网获取汇率</button>` : ''}<button class="btn" data-act="saveAcc">保存</button>${d.id ? `<button class="btn alt" data-act="archive">${acc(d.id).archived ? '重新启用' : '停用账户'}</button>${used ? '<p class="sm mut" style="margin:12px 2px 0">这个账户有账单，不能直接删除。停用后历史记录会保留。</p>' : '<button class="btn del" data-act="delAcc">删除账户</button>'}` : ''}`; } },
  budget: { title: () => '预算', body: () => { const r = C.monthRange(today().slice(0, 7)), out = C.totals(S, ...r).out, m = Object.fromEntries(C.byCat(S, 'out', ...r).map(x => [x.cat, x.sum])), rest = C.daysBetween(today(), r[1]) + 1;
    const bar = (v, b) => `<div class="meter ${v > b ? 'bad' : ''}"><i style="width:${Math.min(100, v / b * 100)}%"></i></div><div class="row btw sm mut"><span>已用 ${money(v)}</span><span>${v > b ? '超出 ' + money(v - b) : '剩余 ' + money(b - v)}</span></div>`;
    const cs = S.cats.filter(c => S.budget.cats[c.id]);
    return `<div class="card"><p class="mut sm">本月总预算</p><div class="mid">${S.budget.total ? money(S.budget.total) : '未设置'}</div>${S.budget.total ? bar(out, S.budget.total) + `<p class="sm" style="margin-top:12px">${out < S.budget.total ? `还剩 ${rest} 天，平均每天可以花 <b>${money(Math.floor((S.budget.total - out) / rest))}</b>` : '本月预算已用完'}</p>` : ''}</div>${cs.length ? sec('分类预算') + cs.map(c => `<div class="card"><div class="row"><span class="ic">${icon(c.icon)}</span><b class="grow">${esc(c.name)}</b><b>${money(S.budget.cats[c.id])}</b></div>${bar(m[c.id] || 0, S.budget.cats[c.id])}</div>`).join('') : ''}<button class="btn" data-act="open" data-sheet="budgetEdit">设置预算</button>`; } },
  budgetEdit: { title: () => '设置预算', init: d => { d.total = amtStr(S.budget.total); for (const c in S.budget.cats) d['c_' + c] = amtStr(S.budget.cats[c]); }, body: d => `<div class="card">${num('total', `每月总预算（${S.base}）`, d.total, 'placeholder="不设置"')}</div>${sec('分类预算')}<div class="card">${catOpts('out').map(([id, n]) => num('c_' + id, esc(n), d['c_' + id], 'placeholder="不设置"')).join('')}</div><button class="btn" data-act="saveBudget">保存</button>` },
  goals: { title: () => '存钱目标', body: () => (S.goals.length ? S.goals.map(g => { const p = Math.min(100, g.saved / g.target * 100), left = g.target - g.saved, days = g.due ? C.daysBetween(today(), g.due) : 0; return `<div class="card"><button class="row btw" style="width:100%;min-height:44px" data-act="editGoal" data-id="${esc(g.id)}"><b class="ell">${esc(g.name)}</b><span class="more">编辑${icon('right', 's')}</span></button><div class="mid">${money(g.saved)}</div><div class="meter good"><i style="width:${p}%"></i></div><div class="row btw sm mut"><span>目标 ${money(g.target)}</span><span>${Math.floor(p)}%</span></div>${left > 0 && days > 0 ? `<p class="sm" style="margin-top:10px">到 ${g.due.replace(/-/g, '/')} 每月存 <b>${money(Math.ceil(left / Math.max(1, days / 30.4)))}</b></p>` : ''}<button class="btn alt" data-act="open" data-sheet="goalAdd" data-id="${esc(g.id)}">存入或取出</button></div>`; }).join('') : empty('target', '想存钱做点什么？先定个目标')) + `<p class="sm mut" style="margin:14px 2px 0">目标只是进度记录，不会改动账户余额。</p><button class="btn" data-act="open" data-sheet="goalEdit">新建目标</button>` },
  goalEdit: { title: d => d.id ? '编辑目标' : '新建目标', init: d => { const g = S.goals.find(x => x.id === d.id); if (g) Object.assign(d, g, { target: amtStr(g.target), saved: amtStr(g.saved) }); }, body: d => `<div class="card">${inp('name', '名称', d.name, 'maxlength="20" placeholder="例如 春天去旅行"')}${num('target', `目标金额（${S.base}）`, d.target)}${num('saved', '已经存了', d.saved, 'placeholder="0"')}${inp('due', '希望达成的日期（可不填）', d.due, 'type="date"')}</div><button class="btn" data-act="saveGoal">保存</button>${d.id ? '<button class="btn del" data-act="delGoal">删除目标</button>' : ''}` },
  goalAdd: { title: () => '存入或取出', body: d => `<div class="card">${num('v', '金额（取出填负数）', d.v)}</div><button class="btn" data-act="saveGoalAdd">保存</button>` },
  recs: { title: () => '周期账单', body: () => { const m = S.recs.filter(r => r.on && r.tpl.type === 'out').reduce((n, r) => n + C.toBase(S, r.tpl.amt, acc(r.tpl.acc).cur) * { day: 30.4, week: 4.35, month: 1, year: 1 / 12 }[r.freq], 0); return (S.recs.length ? `<div class="card"><p class="sm mut">固定支出，平均每月约</p><div class="mid">${money(Math.round(m))}</div></div><div class="card">${[...S.recs].sort((a, b) => C.nextOf(a).localeCompare(C.nextOf(b))).map(recRow).join('')}</div>` : empty('repeat', '房租、工资、会员订阅，设一次就自动记')) + `<p class="sm mut" style="margin:14px 2px 0">到了日期，下次打开余白时会自动补记。这里只记账，不会真的扣款。</p><button class="btn" data-act="open" data-sheet="recEdit">新建周期账单</button>`; } },
  recEdit: { title: d => d.id ? '编辑周期账单' : '新建周期账单', init: d => { const r = S.recs.find(x => x.id === d.id); r ? Object.assign(d, { name: r.name, type: r.tpl.type, amt: amtStr(r.tpl.amt), acc: r.tpl.acc, to: r.tpl.to, cat: r.tpl.cat, freq: r.freq, start: C.nextOf(r), on: r.on }) : Object.assign(d, { name: '', type: 'out', amt: '', acc: live()[0]?.id, cat: catOpts('out')[0][0], freq: 'month', start: today(), on: true }); }, body: d => `<div class="card" style="margin-top:4px">${inp('name', '名称', d.name, 'maxlength="20" placeholder="例如 房租"')}${sel('type', '类型', [['out', '支出'], ['in', '收入'], ['move', '转账']], d.type)}${num('amt', `金额（${acc(d.acc).cur}）`, d.amt)}${sel('acc', d.type === 'move' ? '转出账户' : '账户', accOpts(d.acc), d.acc)}${d.type === 'move' ? sel('to', '转入账户（同币种）', [['', '请选择'], ...accOpts(d.to).filter(([id]) => id !== d.acc && acc(id).cur === acc(d.acc).cur)], d.to) : sel('cat', '分类', catOpts(d.type, d.cat), d.cat)}${sel('freq', '频率', Object.entries(C.FREQ), d.freq)}${inp('start', '下一次日期', d.start, 'type="date"')}${ck('on', '启用', d.on)}</div><button class="btn" data-act="saveRec">保存</button>${d.id ? '<button class="btn del" data-act="delRec">删除（已记的账单会保留）</button>' : ''}` },
  cats: { title: () => '分类管理', init: d => { d.kind ||= 'out'; }, body: d => `<div class="seg">${[['out', '支出'], ['in', '收入']].map(([v, l]) => `<button data-act="setd" data-k="kind" data-v="${v}" aria-pressed="${d.kind === v}">${l}</button>`).join('')}</div><div class="card">${S.cats.filter(c => c.kind === d.kind && !c.gone).map(c => go(c.icon, esc(c.name), '', `data-act="open" data-sheet="catEdit" data-id="${esc(c.id)}"`)).join('')}</div><button class="btn" data-act="newCat" data-kind="${d.kind}">新建分类</button>` },
  catEdit: { title: d => d.id ? '编辑分类' : '新建分类', init: d => { const c = S.cats.find(x => x.id === d.id); if (c) Object.assign(d, c); d.icon ||= 'tag'; }, body: d => `<div class="card" style="margin-top:4px">${inp('name', '名称', d.name, 'maxlength="8"')}</div><div class="cats" style="padding:16px 0 0;overflow:visible">${CAT_ICONS.map(i => `<button data-act="setd" data-k="icon" data-v="${i}" aria-pressed="${d.icon === i}" aria-label="图标 ${i}"><span class="ic">${icon(i)}</span></button>`).join('')}</div><button class="btn" data-act="saveCat">保存</button>${d.id ? '<button class="btn del" data-act="delCat">删除分类（旧账单会保留它）</button>' : ''}` },
  rates: { title: () => '货币与汇率', init: d => { for (const c in S.rates) d['r_' + c] = String(+S.rates[c].toFixed(6)); }, body: d => { const cs = [...new Set(S.accounts.map(a => a.cur))].filter(c => c !== S.base); return `<div class="card"><label class="fld"><span>本位币（总额都换算成它）</span><select data-act="base">${curOpts(S.base)}</select></label></div>${cs.length ? sec('汇率') + `<div class="card">${cs.map(c => num('r_' + c, `1 ${c} 等于多少 ${S.base}`, d['r_' + c])).join('')}</div><p class="sm mut" style="margin:12px 2px 0">更新于 ${esc(S.ratesAt || '手动填写')}。联网更新只会发送币种代码，不会发送账目。</p><button class="btn" data-act="saveRates">保存</button><button class="btn alt" data-act="fetchRates">联网更新汇率</button>` : '<p class="sm mut" style="margin:14px 2px 0">添加外币账户后，可以在这里管理汇率。</p>'}`; } },
  settings: { title: () => '设置', body: () => `<div class="card" style="margin-top:4px">${go('tag', '分类管理', '增删分类、换图标', 'data-act="open" data-sheet="cats"')}${go('budget', '预算', '', 'data-act="open" data-sheet="budget"')}${go('repeat', '周期账单', '', 'data-act="open" data-sheet="recs"')}${go('target', '存钱目标', '', 'data-act="open" data-sheet="goals"')}${go('globe', '货币与汇率', `本位币 ${S.base}`, 'data-act="open" data-sheet="rates"')}</div>
    ${sec('数据')}<div class="card">${go('up', '备份账本', S.backupAt ? `上次备份 ${esc(S.backupAt)}` : '还没有备份过', 'data-act="backup"')}${go('down', '从备份恢复', '会替换现在的账本', 'data-act="import"')}${go('list', '导出表格', 'CSV，可用 Excel 或 Numbers 打开', 'data-act="csv"')}</div>
    <p class="sm mut" style="margin:14px 2px 0">账本只存在这台设备的浏览器里，不会上传。备份文件没有加密，请放在可靠的地方。深浅色跟随系统设置。</p><button class="btn del" data-act="wipe">清空所有数据</button>` },
};
function amtLine(d) {
  const a = acc(d.acc), op = /\d[+-]/.test(d.expr), v = C.calc(d.expr), sym = C.CUR[a.cur][0], s = sym + (d.expr || '0').replace(/-/g, '−');
  return `<div class="amtl ${s.length > 22 ? 'l2' : s.length > 14 ? 'l1' : ''}">${op ? `<span class="mut">= ${C.fmt(v, a.cur)}</span>` : ''}<b class="${d.expr ? '' : 'mut'}">${s}</b></div>`;
}

let lastFocus;
function openSheet(name, d = {}) {
  if (!sheets.length) lastFocus = document.activeElement;
  SHEETS[name].init?.(d); sheets.push({ name, d }); drawSheets(true); $('#sheets .ov:last-child .sheet')?.focus({ preventScroll: true });
}
function closeSheet(n = 1) { sheets.splice(-n); drawSheets(); if (!sheets.length && lastFocus?.isConnected) lastFocus.focus({ preventScroll: true }); }
function drawSheets(fresh) {
  const box = $('#sheets'), pos = [...box.children].map(o => ['.sb', '.cats', '.chips'].map(q => { const e = $(q, o); return e ? [e.scrollTop, e.scrollLeft] : [0, 0]; }));
  box.innerHTML = sheets.map(({ name, d }, i) => { const s = SHEETS[name], last = i === sheets.length - 1; return `<div class="ov ${fresh && last ? 'new' : ''}" ${last ? '' : 'inert'}><div class="sheet" role="dialog" aria-modal="true" aria-label="${s.title(d)}" tabindex="-1"><div class="sh"><button class="ib" data-act="close" aria-label="关闭">${icon(sheets.length > 1 ? 'left' : 'close')}</button><h2 class="ell">${s.title(d)}</h2></div>${s.full ? s.full(d) : `<div class="sb">${s.body(d)}</div>`}</div></div>`; }).join('');
  [...box.children].forEach((o, i) => { if (!pos[i] || fresh && i === sheets.length - 1) return; ['.sb', '.cats', '.chips'].forEach((q, j) => { const e = $(q, o); if (e) { e.scrollTop = pos[i][j][0]; e.scrollLeft = pos[i][j][1]; } }); });
  document.body.classList.toggle('lock', !!sheets.length); $('#view').inert = $('#nav').inert = !!sheets.length;
}
const D = () => sheets.at(-1)?.d;

/* ---------- 渲染与保存 ---------- */
function render(topScroll) {
  if (!S.ready) { $('#view').innerHTML = welcome(); $('#nav').innerHTML = ''; return; }
  $('#view').innerHTML = { home, list: listView, stats, assets }[ui.tab]();
  const b = (k, i, l) => `<button data-act="tab" data-v="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon(i)}${l}</button>`;
  $('#nav').innerHTML = b('home', 'home', '首页') + b('list', 'list', '明细') + `<button class="add" data-act="add" aria-label="记一笔"><b>${icon('plus')}</b></button>` + b('stats', 'chart', '统计') + b('assets', 'wallet', '资产');
  if (topScroll) scrollTo(0, 0);
}
let toastT, undo;
function toast(msg, undoFn) {
  undo = undoFn; const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undoFn ? '<button data-act="undo">撤销</button>' : ''}`; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), undoFn ? 6000 : 2600);
}
const bc = 'BroadcastChannel' in self ? new BroadcastChannel('yubai') : null;
let chain = Promise.resolve();
function commit() { // 先画界面，再落盘；失败必须让人知道
  render(); drawSheets(); const snap = structuredClone(S);
  chain = chain.then(() => save(snap)).then(() => bc?.postMessage(1)).catch(e => { console.error(e); toast('没有保存成功，请先导出备份'); });
}
bc?.addEventListener('message', async () => { const x = await load(); if (x) { S = x; render(); if (!sheets.length) drawSheets(); } });
const need = (v, m) => { if (v) return true; toast(m); return false; };

function shareFile(name, text, type, done) {
  const f = new File([text], name, { type });
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).then(done, e => { if (e.name !== 'AbortError') toast('没有导出成功'); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); done?.();
}
async function getRates(from, to) { // 返回 1 from = ? to[i]
  const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to.join(',')}`); if (!r.ok) throw Error(r.status); return r.json();
}
async function pullRates(curs) {
  const j = await getRates(S.base, curs); let n = 0; for (const c of curs) if (j.rates?.[c] > 0) { S.rates[c] = 1 / j.rates[c]; n++; } if (n) S.ratesAt = j.date; return n;
}
function pickFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => { try { const n = C.normalize(JSON.parse(await i.files[0].text()));
    if (S.ready && !S.demo && !confirm(`用这份备份（${n.accounts.length} 个账户、${n.txs.length} 笔账单）替换现在的 ${S.txs.length} 笔账单？\n现在的账本会被覆盖。`)) return;
    S = n; C.runRecs(S, today(), uid); sheets.length = 0; commit(); toast(`已恢复 ${n.txs.length} 笔账单`); } catch (e) { toast(e instanceof SyntaxError ? '文件读不出来，请选择余白的备份文件' : e.message); } };
  i.click();
}
function newTx(o = {}) {
  if (!live().length) { toast('先添加一个账户'); return openAcc(); }
  const last = S.txs.filter(t => t.type === 'out').sort((a, b) => b.ts - a.ts)[0], ok = id => live().some(a => a.id === id), type = o.type || 'out';
  const from = ok(o.acc) ? o.acc : ok(last?.acc) && last.acc !== o.to ? last.acc : live().find(a => a.id !== o.to)?.id;
  if (type === 'move' && live().length < 2) return toast('转账需要至少两个账户');
  openSheet('tx', { type, expr: o.expr || '', acc: from, to: ok(o.to) ? o.to : live().find(a => a.id !== from)?.id, toAmt: '', cat: S.cats.find(c => c.kind === type && c.name === o.cat)?.id || catOpts(type)[0]?.[0] || '', date: today(), note: o.note || '' });
}
function openAcc(a) {
  openSheet('accEdit', a ? { ...a, limit: amtStr(a.limit), dueDay: a.dueDay || '', rate: S.rates[a.cur] || '' } : { name: '', type: 'bank', cur: S.base, opening: '', limit: '', dueDay: '', rate: '', include: true });
}
const editTx = t => openSheet('tx', { ...t, expr: String(t.amt / 100), to: t.to || live().find(a => a.id !== t.acc)?.id, toAmt: t.toAmt ? String(t.toAmt / 100) : '' });

/* ---------- 操作 ---------- */
const A = {
  tab: e => { ui.tab = e.v; ui.month = today().slice(0, 7); ui.day = ''; render(true); },
  stat: e => { ui.tab = 'stats'; ui.kind = e.v; ui.stat = 'month'; ui.month = today().slice(0, 7); render(true); },
  range: e => { ui.range = e.v; render(); }, hide: () => { S.hide = !S.hide; commit(); },
  open: e => openSheet(e.sheet, e.id ? { id: e.id } : {}), close: () => closeSheet(), undo: () => { undo?.(); undo = null; $('#toast').classList.remove('on'); },
  add: e => newTx(e), tx: e => openSheet('view', { id: e.id }), acc: e => openSheet('acc', { id: e.id }), newAcc: () => openAcc(), editAcc: e => openAcc(acc(e.id)),
  month: e => { ui.month = C.addMonths(ui.month + '-01', e.v * (ui.tab === 'stats' && ui.stat === 'year' ? 12 : 1)).slice(0, 7); ui.day = ''; render(); },
  ftype: e => { ui.type = e.v; if (ui.cat && cat(ui.cat).kind !== e.v) ui.cat = ''; render(); }, cal: () => { ui.cal = !ui.cal; ui.day = ''; render(); }, day: e => { ui.day = ui.day === e.v ? '' : e.v; $('#results').innerHTML = results(); },
  smode: e => { ui.stat = e.v; render(); }, kind: e => { ui.kind = e.v; render(); },
  catList: e => { Object.assign(ui, { tab: 'list', cat: e.id, type: '', acc: '', q: '', day: '', cal: false }); if (ui.stat === 'year') { const l = S.txs.filter(t => t.cat === e.id && t.date.startsWith(ui.month.slice(0, 4))).sort(newest)[0]; if (l) ui.month = l.date.slice(0, 7); } render(true); },
  accList: e => { Object.assign(ui, { tab: 'list', acc: e.id, cat: '', type: '', q: '', day: '' }); sheets.length = 0; drawSheets(); render(true); },
  setd: e => { D()[e.k] = e.v; drawSheets(); },
  /* 记账 */
  ttype: e => { const d = D(); if (e.v === 'move' && live().length < 2) return toast('转账需要至少两个账户'); d.type = e.v; if (e.v !== 'move' && cat(d.cat).kind !== e.v) d.cat = catOpts(e.v)[0]?.[0] || ''; drawSheets(); },
  tcat: e => { D().cat = e.id; drawSheets(); }, key: e => { const d = D(); d.expr = C.pressKey(d.expr, e.v); $('#amtl').innerHTML = amtLine(d); },
  saveTx: e => {
    const d = D(), amt = C.calc(d.expr); if (!need(amt > 0, '金额要大于 0') || !need(amt <= 1e13, '金额太大了') || !need(d.date, '请选择日期')) return;
    const t = { id: d.id || uid(), type: d.type, amt, acc: d.acc, cat: d.type === 'move' ? '' : d.cat, date: d.date, time: d.time || nowT(), note: d.note.trim(), rec: d.rec || '', ts: d.ts || Date.now() };
    if (d.type === 'move') {
      if (!need(d.acc !== d.to, '转出和转入不能是同一个账户')) return; t.to = d.to; const a = acc(d.acc), b = acc(d.to);
      t.toAmt = a.cur === b.cur ? amt : d.toAmt ? C.parseAmt(d.toAmt) : Math.round(amt * C.rate(S, a.cur) / C.rate(S, b.cur)); if (!need(t.toAmt > 0, '到账金额不对')) return;
    } else if (!need(S.cats.some(c => c.id === d.cat), '请选择分类')) return;
    const i = S.txs.findIndex(x => x.id === t.id); i < 0 ? S.txs.push(t) : S.txs[i] = t;
    if (e.v === 'again') { Object.assign(d, { expr: '', note: '', toAmt: '' }); } else closeSheet();
    commit(); toast(d.id ? '已修改' : t.date > today() ? '已记下，到日期后计入余额' : '已记下');
  },
  editTx: e => { sheets.pop(); editTx(S.txs.find(t => t.id === e.id)); }, copyTx: e => { const t = S.txs.find(t => t.id === e.id); sheets.pop(); editTx({ ...t, id: '', date: today(), time: '', rec: '', ts: 0 }); },
  delTx: e => { const id = e.id || D().id, t = S.txs.find(x => x.id === id); S.txs = S.txs.filter(x => x.id !== id); closeSheet(); commit(); toast('已删除', () => { S.txs.push(t); commit(); }); },
  /* 账户 */
  saveFix: () => { const d = D(), v = C.parseAmt(d.v); if (!need(v !== null, '请输入正确的金额')) return; const diff = v - C.balances(S, today())[d.id]; if (diff) S.txs.push({ id: uid(), type: 'adjust', amt: diff, acc: d.id, cat: '', date: today(), time: nowT(), note: '', rec: '', ts: Date.now() }); closeSheet(); commit(); toast(diff ? '余额已校准' : '余额没有变化'); },
  saveAcc: () => {
    const d = D(), n = (v, l) => { if (!String(v ?? '').trim()) return 0; const x = C.parseAmt(v); if (x === null || x < 0 && l) throw Error(l || '请输入正确的金额'); return x; };
    try {
      if (!need(d.name.trim(), '给账户起个名字')) return; const due = Number(d.dueDay || 0); if (!need(Number.isInteger(due) && due >= 0 && due <= 31, '还款日要在 1 到 31 之间')) return;
      if (d.cur !== S.base) { const r = Number(d.rate); if (!need(r > 0 && Number.isFinite(r), '请填写汇率')) return; if (r !== S.rates[d.cur]) { S.rates[d.cur] = r; S.ratesAt = d.rateAt || today(); } }
      const o = { name: d.name.trim(), type: d.type, cur: d.cur, limit: d.type === 'credit' ? n(d.limit, '额度不对') : 0, dueDay: C.isDebt(d.type) ? due : 0, include: !!d.include };
      if (d.id) Object.assign(acc(d.id), o); else { const v = n(d.opening); S.accounts.push({ id: uid(), ...o, opening: C.isDebt(d.type) ? -Math.abs(v) : v, created: today(), archived: false }); }
      closeSheet(); commit(); toast('账户已保存');
    } catch (e) { toast(e.message); }
  },
  fetchRate: async () => { const d = D(); try { const j = await getRates(d.cur, [S.base]); d.rate = String(j.rates[S.base]); d.rateAt = j.date; drawSheets(); toast(`已填入 ${j.date} 的汇率`); } catch { toast('没查到这个币种的汇率，请手动填写'); } },
  archive: () => { const a = acc(D().id); a.archived = !a.archived; if (a.archived) for (const r of S.recs) if (r.tpl.acc === a.id || r.tpl.to === a.id) r.on = false; closeSheet(2); commit(); toast(a.archived ? '已停用，相关周期账单也已暂停' : '已重新启用'); },
  delAcc: () => { const id = D().id, a = acc(id); S.accounts = S.accounts.filter(x => x.id !== id); closeSheet(2); commit(); toast('账户已删除', () => { S.accounts.push(a); commit(); }); },
  /* 预算、目标、周期、分类 */
  saveBudget: () => { const d = D(), b = { total: 0, cats: {} }; for (const k in d) { if (!String(d[k]).trim()) continue; const v = C.parseAmt(d[k]); if (!need(v !== null && v >= 0, '有一项预算金额不对')) return; if (k === 'total') b.total = v; else if (v) b.cats[k.slice(2)] = v; } S.budget = b; closeSheet(); commit(); toast('预算已保存'); },
  editGoal: e => openSheet('goalEdit', { id: e.id }),
  saveGoal: () => { const d = D(), g = { id: d.id || uid(), name: (d.name || '').trim(), target: C.parseAmt(d.target), saved: d.saved ? C.parseAmt(d.saved) : 0, due: d.due || '' }; if (!need(g.name, '给目标起个名字') || !need(g.target > 0, '目标金额要大于 0') || !need(g.saved !== null && g.saved >= 0, '已存金额不对')) return; const i = S.goals.findIndex(x => x.id === g.id); i < 0 ? S.goals.push(g) : S.goals[i] = g; closeSheet(); commit(); toast('目标已保存'); },
  saveGoalAdd: () => { const d = D(), g = S.goals.find(x => x.id === d.id), v = C.parseAmt(d.v); if (!need(v, '请输入金额') || !need(g.saved + v >= 0, '取出的比存的多')) return; g.saved += v; closeSheet(); commit(); toast(g.saved >= g.target ? '目标达成' : '进度已更新'); },
  delGoal: () => { const g = S.goals.find(x => x.id === D().id); S.goals = S.goals.filter(x => x !== g); closeSheet(); commit(); toast('目标已删除', () => { S.goals.push(g); commit(); }); },
  editRec: e => openSheet('recEdit', { id: e.id }),
  saveRec: () => { const d = D(), amt = C.parseAmt(d.amt), mv = d.type === 'move'; if (!need(d.name.trim(), '给它起个名字') || !need(amt > 0, '金额要大于 0') || !need(d.start, '请选择日期') || !need(d.acc, '先添加一个账户') || !need(!mv || d.to && d.to !== d.acc && acc(d.to).cur === acc(d.acc).cur, '请选择转入账户')) return;
    const r = { id: d.id || uid(), name: d.name.trim(), tpl: { type: d.type, amt, acc: d.acc, cat: mv ? '' : d.cat, note: d.name.trim(), ...(mv ? { to: d.to, toAmt: amt } : {}) }, freq: d.freq, start: d.start, n: 0, on: !!d.on }, i = S.recs.findIndex(x => x.id === r.id);
    // 只改金额或名称时保留原来的起始日，避免 31 号这类日期漂移
    if (i >= 0 && S.recs[i].freq === r.freq && C.nextOf(S.recs[i]) === r.start) { r.start = S.recs[i].start; r.n = S.recs[i].n; }
    i < 0 ? S.recs.push(r) : S.recs[i] = r; const n = C.runRecs(S, today(), uid); closeSheet(); commit(); toast(n ? `已保存，并记入 ${n} 笔到期账单` : '周期账单已保存'); },
  delRec: () => { const r = S.recs.find(x => x.id === D().id); S.recs = S.recs.filter(x => x !== r); closeSheet(); commit(); toast('已删除', () => { S.recs.push(r); commit(); }); },
  newCat: e => openSheet('catEdit', { kind: e.kind }),
  saveCat: () => { const d = D(), name = (d.name || '').trim(); if (!need(name, '给分类起个名字')) return; if (d.id) Object.assign(S.cats.find(c => c.id === d.id), { name, icon: d.icon }); else S.cats.push({ id: d.nid = uid(), kind: d.kind, name, icon: d.icon }); closeSheet(); if (d.nid && sheets.at(-1)?.name === 'tx') D().cat = d.nid; commit(); toast('分类已保存'); },
  delCat: () => { const c = S.cats.find(x => x.id === D().id); if (!need(catOpts(c.kind).length > 1, '至少保留一个分类')) return; c.gone = true; const b = S.budget.cats[c.id]; delete S.budget.cats[c.id]; closeSheet(); commit(); toast('分类已删除', () => { c.gone = false; if (b) S.budget.cats[c.id] = b; commit(); }); },
  /* 汇率与数据 */
  saveRates: () => { const d = D(), n = {}; for (const k in d) if (k.startsWith('r_')) { const v = Number(d[k]); if (!need(v > 0 && Number.isFinite(v), '汇率要大于 0')) return; n[k.slice(2)] = v; } Object.assign(S.rates, n); S.ratesAt = today() + ' 手动填写'; closeSheet(); commit(); toast('汇率已保存'); },
  fetchRates: async () => { const cs = [...new Set(S.accounts.map(a => a.cur))].filter(c => c !== S.base), d = D(); try { const n = await pullRates(cs); SHEETS.rates.init(d); commit(); toast(n === cs.length ? '汇率已更新' : `更新了 ${n} 种，其余请手动填写`); } catch { toast('没有连上汇率服务，请稍后再试'); } },
  backup: () => shareFile(`余白备份-${today()}.json`, JSON.stringify(S), 'application/json', () => { S.backupAt = today(); commit(); }), csv: () => shareFile(`余白账单-${today()}.csv`, C.toCSV(S), 'text/csv'), import: pickFile,
  demo: () => { S = C.demo(today(), uid); commit(); scrollTo(0, 0); }, endDemo: () => { S = C.fresh(); sheets.length = 0; commit(); scrollTo(0, 0); },
  wipe: () => { if (!confirm(`删除全部 ${S.accounts.length} 个账户和 ${S.txs.length} 笔账单？\n删除后无法找回，建议先备份。`)) return; S = C.fresh(); sheets.length = 0; ui.tab = 'home'; commit(); scrollTo(0, 0); toast('已清空'); },
};

document.addEventListener('click', e => {
  if (e.target.classList.contains('ov') && sheets.at(-1)?.name !== 'tx') return closeSheet();
  const b = e.target.closest('button[data-act]'); if (b) A[b.dataset.act]?.({ ...b.dataset });
  const c = e.target.closest('[data-tip]'); if (c) tip(c);
});
const tip = c => { const box = c.closest('.chart'); box.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); $('.tip', box).textContent = c.dataset.tip; };
document.addEventListener('pointerover', e => { const c = e.pointerType === 'mouse' && e.target.closest?.('[data-tip]'); if (c) tip(c); });
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'q') { ui.q = t.value; $('#results').innerHTML = results(); return; }
  if (t.dataset.f && D()) D()[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
});
document.addEventListener('change', async e => {
  const t = e.target; if (t.dataset.filter) { ui[t.dataset.filter] = t.value; if (t.dataset.filter === 'cat') ui.type = ''; return render(); }
  if (t.dataset.act === 'base') { const c = t.value; try { if (!C.rate(S, c)) { const old = { ...S.rates }, at = S.ratesAt; if (!await pullRates([c])) throw 0; const got = S.rates[c]; S.rates = { ...old, [c]: got }; S.ratesAt = Object.keys(old).length ? at : S.ratesAt; } C.rebase(S, c); const d = D(); for (const k in d) delete d[k]; SHEETS.rates.init(d); commit(); toast(`本位币已改为 ${c}，预算和目标已按汇率换算`); } catch { drawSheets(); toast('没有查到汇率，暂时换不了'); } return; }
  const d = D(); if (!d || t.tagName !== 'SELECT' || !t.dataset.f) return;
  if (t.dataset.f === 'cur') { d.rate = S.rates[t.value] || ''; d.rateAt = ''; } if (t.dataset.f === 'type' && sheets.at(-1).name === 'recEdit' && t.value !== 'move') d.cat = catOpts(t.value)[0][0];
  drawSheets(); $(`#sheets .ov:last-child [data-f="${t.dataset.f}"]`)?.focus({ preventScroll: true });
});
document.addEventListener('submit', e => {
  e.preventDefault(); if (e.target.id !== 'wf') return; const f = new FormData(e.target), n = C.fresh(); n.base = f.get('base');
  for (let i = 0; i < START.length; i++) { const raw = f.get('a' + i).trim(); if (!raw) continue; const v = C.parseAmt(raw); if (!need(v !== null, `${START[i][0]}的金额不对`)) return; const [name, type] = START[i]; n.accounts.push({ id: uid(), name, type, cur: n.base, opening: type === 'credit' ? -Math.abs(v) : v, limit: 0, dueDay: 0, created: today(), include: true, archived: false }); }
  if (!n.accounts.length) n.accounts.push({ id: uid(), name: '现金', type: 'cash', cur: n.base, opening: 0, limit: 0, dueDay: 0, created: today(), include: true, archived: false });
  n.ready = true; S = n; commit(); scrollTo(0, 0); navigator.storage?.persist?.();
});
document.addEventListener('keydown', e => {
  if (e.isComposing || !sheets.length) return; if (e.key === 'Escape') return closeSheet();
  if (sheets.at(-1).name !== 'tx' || e.metaKey || e.ctrlKey || e.target.matches('input,select')) return;
  if (/^[\d.+-]$/.test(e.key) || e.key === 'Backspace') { e.preventDefault(); A.key({ v: e.key === 'Backspace' ? 'del' : e.key }); } else if (e.key === 'Enter' && !e.target.closest('button')) A.saveTx({});
});

/* 走势图：按住滑动查看某一天 */
const scrub = e => { const l = e.target.closest?.('#line'); if (!l) return endScrub(); const r = l.getBoundingClientRect(), w = r.width - 16, i = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / w)) * (hist.length - 1)), x = i / (hist.length - 1) * w, [n, d] = heroNums(i); $('.cur', l).hidden = false; $('.cur', l).style.left = x + 'px'; Object.assign($('.dot', l).style, { left: x + 'px', top: hist[i][2] + 'px' }); $('#hv').textContent = n; $('#hd').innerHTML = d; };
const endScrub = () => { const l = $('#line'); if (!l || $('.cur', l).hidden) return; const [n, d] = heroNums(); $('.cur', l).hidden = true; Object.assign($('.dot', l).style, { left: 'calc(100% - 16px)', top: hist.at(-1)[2] + 'px' }); $('#hv').textContent = n; $('#hd').innerHTML = d; };
document.addEventListener('pointerdown', scrub); document.addEventListener('pointermove', scrub); ['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, endScrub));

/* 弹层：从标题往下拖关闭 */
let drag;
document.addEventListener('pointerdown', e => { const h = e.target.closest?.('.sh'); if (h && !e.target.closest('button')) { drag = { y: e.clientY, el: h.parentElement }; h.setPointerCapture(e.pointerId); } });
document.addEventListener('pointermove', e => { if (drag) drag.el.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`; });
document.addEventListener('pointerup', e => { if (!drag) return; const d = drag; drag = null; e.clientY - d.y > 90 ? closeSheet() : d.el.style.transform = ''; });
document.addEventListener('pointercancel', () => { if (drag) { drag.el.style.transform = ''; drag = null; } });

/* ---------- 住在“素日”里的时候 ---------- */
if (self !== top) document.documentElement.classList.add('embed');
function fromPhone() { // #add=1&expr=12.5&note=…：带着内容打开记一笔，由本人确认后才入账
  const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('add')) return; history.replaceState(null, '', location.pathname + location.search);
  if (!S.ready) return toast('先建好账本，再来记这一笔'); const v = q.get('expr') || '';
  newTx({ expr: /^\d{1,9}(\.\d{1,2})?$/.test(v) ? v : '', note: (q.get('note') || '').slice(0, 60), cat: q.get('cat') });
}
addEventListener('hashchange', fromPhone);

/* ---------- 启动 ---------- */
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.hidden || shown === today()) return; shown = today(); ui.month = shown.slice(0, 7); if (S.ready) { const n = C.runRecs(S, shown, uid); n ? commit() : render(); if (n) toast(`自动记入 ${n} 笔周期账单`); } });
(async () => {
  try { const x = await load(); if (x) S = x; } catch (e) { console.error(e); $('#view').innerHTML = `<div class="empty" style="padding-top:35vh">${icon('box')}<p>打不开本地账本。请关闭无痕模式，或重新打开页面。</p></div>`; return; }
  const n = S.ready ? C.runRecs(S, today(), uid) : 0; if (n) { commit(); toast(`自动记入 ${n} 笔周期账单`); } else render();
  fromPhone();
  if (S.ready && !S.demo) navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; let done;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done && !sheets.length) { done = true; chain.then(() => location.reload()); } });
    navigator.serviceWorker.register('sw.js').catch(console.error);
  }
})();
