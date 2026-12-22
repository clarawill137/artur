// ✦ А.Р.Т.У.Р. — Штаб А.И.М. (0.8): организация работает сама по дням истории. Миссии с доски раздаются людям,
// идут несколько дней и решаются кубиком с поправками за состав; по дороге бывают осложнения — тогда решает директор.
// Контракты с правительствами: аванс, условия, миссии, расчёт. Казна: зарплаты и содержание баз первого числа,
// дивиденды Stark Industries, чёрный бюджет Рафа. Миссии «только директор» — сцены для чата: дата в календаре Life,
// модель знает, что сегодня Хеди ждут; итог — тапом «сыграно» или кубиком «за кадром». Патенты Stark Industries:
// заявка → экспертиза → выдан, споры с конкурентами, лицензия у Пеппер, роялти в казну.
//
// Время идёт только вперёд и только по принятым ответам: тик — при сборке промпта (не при свайпе и перегенерации)
// и при открытии Штаба. Модель видит короткую заметку: кто в разъездах (их нет на базе), кто ранен, что сегодня
// у директора, и разово — новости за прошедшие дни.

import * as C from './core.js';
import * as Q from './hqdata.js';

const esc = (v) => C.esc(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const d20 = () => 1 + Math.floor(Math.random() * 20);
const rint = (a, b) => a + Math.floor(Math.random() * (Math.max(a, b) - a + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const uid = (p = 'q') => `${p}${Math.random().toString(36).slice(2, 9)}`;
const clampN = (v, a, b) => Math.max(a, Math.min(b, Math.round(num(v))));
const plural = (n, a, b, c) => { const x = Math.abs(n) % 100; const y = x % 10; return x > 10 && x < 20 ? c : y > 1 && y < 5 ? b : y === 1 ? a : c; };

// ───────────── даты (ISO ГГГГ-ММ-ДД, полдень — без перехода на летнее время) ─────────────

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (iso) => new Date(`${iso}T12:00:00`);
export const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
export const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);
export const dm = (iso) => { const m = str(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}` : ''; };
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dLong = (iso) => { const m = str(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : ''; };
/** Сегодня по истории (Horae) или ''. */
export function today() { try { return C.clock().day || ''; } catch { return ''; } }
const nextFirst = (iso) => { const d = dateOf(iso); d.setMonth(d.getMonth() + 1, 1); return isoOf(d); };

/** $ по-человечески: 14 800 000 → «$14,8 млн», 820 000 → «$820 тыс.», 1 → «$1». sign — со знаком. */
export function money(n, sign = false) {
    const v = Math.round(num(n));
    const a = Math.abs(v);
    const s = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : '';
    let body;
    if (a >= 1e6) body = `${(a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',')} млн`;
    else if (a >= 1e3) body = `${Math.round(a / 1e3)} тыс.`;
    else body = String(a);
    return `${s}$${body}`;
}

// ───────────── состояние (chat_metadata.artur.hq) ─────────────

function seedStaff(s) {
    return { id: s.id, name: s.name, post: s.post, sal: s.sal, sk: { ...s.sk }, unit: s.unit || 0, flags: [...(s.flags || [])], note: s.note || '', st: 'free', until: '', mid: '', fat: 10, mor: 70, xp: 0, done: 0, log: [] };
}
function blank() {
    const rep = Object.fromEntries(Q.CLIENTS.map(c => [c.id, c.rep]));
    return { v: 1, t: '', cash: Q.START_CASH, ledger: [], staff: Q.STAFF.map(seedStaff), missions: [], contracts: [], patents: [], alerts: [], rep, flows: Q.FLOWS.map(f => ({ ...f, on: true })), board: '', offers: '', seeded: false, news: [] };
}
export function H() {
    const m = C.M();
    if (!m.hq || typeof m.hq !== 'object') m.hq = blank();
    const h = m.hq;
    const b = blank();
    for (const [k, v] of Object.entries(b)) if (h[k] === undefined || (Array.isArray(v) && !Array.isArray(h[k]))) h[k] = v;
    if (!h.rep || typeof h.rep !== 'object') h.rep = b.rep;
    for (const c of Q.CLIENTS) if (h.rep[c.id] === undefined) h.rep[c.id] = c.rep;
    // новые люди из справочника — в старые чаты (своих не трогаю)
    for (const s of Q.STAFF) if (!h.staff.some(x => x.id === s.id)) h.staff.push(seedStaff(s));
    return h;
}
const save = () => C.save();
export const staffById = (id) => (id === 'hedy' ? { ...Q.HEDY, flags: [], st: 'free', fat: 0, mor: 80, unit: 0 } : H().staff.find(s => s.id === id) || null);
export const missionById = (id) => H().missions.find(m => m.id === id) || null;
export const contractById = (id) => H().contracts.find(c => c.id === id) || null;
export const patentById = (id) => H().patents.find(p => p.id === id) || null;
const has = (s, f) => arr(s?.flags).includes(f);
const shortName = (n) => str(n).replace(/^Группа\s+/, '').split(' ')[0].replace(/[«»]/g, '');

export function ledger(t, sum, cat = 'other', d = today()) {
    const h = H();
    h.cash = Math.round(num(h.cash) + num(sum));
    h.ledger.unshift({ id: uid('l'), d, t: C.cut(t, 140), sum: Math.round(num(sum)), cat });
    h.ledger = h.ledger.slice(0, 160);
}
function news(t, cls = '') {
    const h = H();
    h.news.unshift({ t: C.cut(t, 220), d: today(), cls });
    h.news = h.news.slice(0, 40);
    try { C.feed(t, cls === 'bad' ? 'warn' : 'sys'); } catch { /* */ }
}
function alert(a) {
    const h = H();
    h.alerts.unshift({ id: uid('a'), d: today(), ...a });
    h.alerts = h.alerts.slice(0, 20);
}
export const alerts = () => H().alerts.filter(a => !a.done);

// ───────────── миссии ─────────────

/** Миссия из шаблона (своя, прямой заказ или часть контракта). */
export function missionFrom(tpl, { client = null, contract = null, deadline = '', d = today(), reward = null } = {}) {
    const K = Q.kindOf(tpl.kind);
    const cl = client ? Q.clientById(client) : (tpl.clients?.length && !tpl.own ? Q.clientById(pick(tpl.clients)) : null);
    const rw = reward != null ? reward : contract ? 0 : cl ? Math.round(rint(...tpl.reward) * 1000 * (cl.pay || 1) / 1000) * 1000 : 0;
    return {
        id: uid('m'), tpl: tpl.id || '', kind: tpl.kind, name: tpl.name, goal: tpl.goal, where: Array.isArray(tpl.where) ? pick(tpl.where) : str(tpl.where),
        diff: clampN(Array.isArray(tpl.diff) ? rint(...tpl.diff) : tpl.diff, 1, 5), days: clampN(Array.isArray(tpl.days) ? rint(...tpl.days) : tpl.days, 1, 30),
        cost: Math.round((Array.isArray(tpl.cost) ? rint(...tpl.cost) : num(tpl.cost)) * 1000), reward: rw, risk: clampN(tpl.risk || 2, 1, 5),
        size: clampN(tpl.size ?? 1, 0, 6), need: [...(tpl.need || K.need)], hedy: tpl.hedy === 1 || tpl.hedy === true || (num(tpl.hedy) > 0 && Math.random() < num(tpl.hedy)),
        client: cl?.id || '', contract: contract || '', deadline, status: 'board', team: [], start: '', end: '', date: '', time: '', at: d, src: tpl.src || 'tpl',
        perk: tpl.perk || '', mod: 0, snag: null, roll: null, out: '', line: '', report: '', log: [],
    };
}
export function addMission(m) { H().missions.unshift(m); return m; }
function mlog(m, t) { m.log.unshift({ t: C.cut(t, 200), d: today() }); m.log = m.log.slice(0, 30); }

/** Умение человека для миссии: группы «Альфа» и «Браво» +1 к полю и бою, пока Рамлоу их гоняет. */
export function skillOf(s, sk) {
    let v = num(s.sk?.[sk], 0);
    if (['alpha', 'bravo'].includes(s.id) && ['field', 'fight'].includes(sk)) {
        const r = H().staff.find(x => x.id === 'rumlow');
        if (r && r.st !== 'hurt') v += 1;
    }
    return Math.min(6, v);
}
const travels = (s) => !has(s, 'remote');
const ESCORTS = ['jack', 'elena', 'alpha', 'bravo'];

/** Поправки состава к кубику: [{ t, v }] и итог (потолок ±8), плюс предупреждения. */
export function teamMods(m, ids) {
    const team = ids.map(staffById).filter(Boolean);
    const mods = [];
    const warn = [];
    for (const sk of m.need) {
        const best = team.length ? Math.max(...team.map(s => skillOf(s, sk))) : 0;
        const second = team.filter(s => skillOf(s, sk) >= 3).length >= 2 ? 1 : 0;
        mods.push({ t: `${Q.skillIco(sk)} ${Q.skillName(sk)}: ${best} против ${m.diff}${second ? ', двое сильных' : ''}`, v: best - m.diff + second });
    }
    const out = team.filter(travels).length;
    if (m.size && out < m.size) mods.push({ t: `мало людей в поле (${out} из ${m.size})`, v: -2 * (m.size - out) });
    for (const s of team) if (num(s.fat) >= 70) mods.push({ t: `${shortName(s.name)} вымотан`, v: -1 });
    if (team.length && team.reduce((a, s) => a + num(s.mor, 70), 0) / team.length < 35) mods.push({ t: 'боевой дух на нуле', v: -1 });
    if (ids.includes('zemo') && !ids.some(x => ESCORTS.includes(x))) { mods.push({ t: 'Земо без сопровождения', v: -2 }); warn.push('Земо вне базы без сопровождения — трекер Ваканды заметит'); }
    if (ids.includes('iris') && m.risk >= 4) warn.push('Айрис — туда, где стреляют: Хеди это не понравится');
    if (ids.includes('oberin') && m.need.includes('sci')) mods.push({ t: 'Оберин (но на 1–4 — «бабах»)', v: 2 });
    if (ids.includes('jack') && m.diff >= 4) mods.push({ t: 'Джек расписал план по минутам', v: 1 });
    if (ids.includes('zemo') && ['talks', 'profile'].includes(m.kind)) mods.push({ t: 'Земо читает людей', v: 1 });
    const c = m.contract ? contractById(m.contract) : null;
    if (c?.strings?.includes('observer')) mods.push({ t: 'наблюдатель заказчика', v: -1 });
    if (m.mod) mods.push({ t: 'осложнение в пути', v: m.mod });
    if (m.intel) mods.push({ t: 'разведка с радара', v: 1 });
    const raw = mods.reduce((a, x) => a + x.v, 0);
    return { mods, total: Math.max(-8, Math.min(8, raw)), warn };
}
/** Шансы на d20 с поправкой mod: { great, ok, part, fail, cata } в процентах. */
export function odds(mod) {
    const o = { great: 0, ok: 0, part: 0, fail: 0, cata: 0 };
    for (let r = 1; r <= 20; r++) o[Q.outOf(r, r + mod)] += 5;
    return o;
}

/** Отправить людей. → { ok, why } */
export function startMission(m, ids, d = today()) {
    if (!d) return { ok: false, why: 'Нет даты истории — Horae ещё не знает, какой сегодня день' };
    if (m.status !== 'board') return { ok: false, why: 'Миссия уже не на доске' };
    if (m.hedy) return { ok: false, why: 'Это — только директор лично: назначь дату' };
    ids = [...new Set(ids)].filter(Boolean);
    if (!ids.length) return { ok: false, why: 'Выбери, кто поедет' };
    const c = m.contract ? contractById(m.contract) : null;
    for (const id of ids) {
        const s = staffById(id);
        if (!s || id === 'hedy') return { ok: false, why: 'Хеди едет только как «директор лично»' };
        if (s.st !== 'free') return { ok: false, why: `${s.name}: ${stName(s)}` };
        if (has(s, 'base')) return { ok: false, why: `${s.name} в поле не ездит` };
        if (id === 'zemo' && c?.strings?.includes('nozemo')) return { ok: false, why: 'По контракту Земо к операции не допускают' };
    }
    m.team = ids;
    m.status = 'live';
    m.start = d;
    m.end = addDays(d, m.days);
    if (m.cost) ledger(`Подготовка: «${m.name}»`, -m.cost, 'mission', d);
    for (const id of ids) { const s = staffById(id); s.st = 'mission'; s.until = m.end; s.mid = m.id; }
    mlog(m, `Ушли: ${ids.map(x => shortName(staffById(x)?.name)).join(', ')} — до ${dm(m.end)}`);
    save();
    return { ok: true };
}

export function stName(s) {
    if (!s) return '';
    if (s.st === 'mission') { const m = missionById(s.mid); return `в поле${m ? ` (${m.where})` : ''} до ${dm(s.until)}`; }
    if (s.st === 'hurt') return `ранен до ${dm(s.until)}`;
    if (s.st === 'leave') return `в отпуске до ${dm(s.until)}`;
    return has(s, 'base') ? 'на базе' : 'свободен';
}

/** Решить миссию кубиком (или готовым исходом set — «сыграно»). → исход */
export function resolve(m, d = today(), set = '') {
    const h = H();
    const ids = m.team.length ? m.team : ['hedy'];
    const tm = teamMods(m, ids);
    const r = d20();
    const out = set && Q.OUTS[set] ? set : Q.outOf(r, r + tm.total);
    m.roll = set ? { set: true } : { r, mod: tm.total, total: r + tm.total, mods: tm.mods };
    m.out = out;
    m.status = ['fail', 'cata'].includes(out) ? 'fail' : 'done';
    m.ended = d;
    const O = Q.OUTS[out];
    const team = ids.map(staffById).filter(Boolean);
    const names = team.map(s => (s.id === 'hedy' ? 'Хеди' : shortName(s.name))).join(', ') || 'Группа';
    m.line = pick(Q.OUT_LINES[out]).replace('{team}', names).replace('{where}', m.where || 'на месте');
    // деньги и доверие
    if (m.reward && !m.contract) { const pay = Math.round(m.reward * O.pay); if (pay) ledger(`Оплата: «${m.name}» (${Q.clientById(m.client)?.name || 'заказчик'})`, pay, 'income', d); }
    if (m.client) h.rep[m.client] = clampN(num(h.rep[m.client], 50) + O.rep, 0, 100);
    // раны: чем хуже исход и выше риск, тем вероятнее; врач в составе — легче
    const medic = team.some(s => has(s, 'medic'));
    const pHurt = (out === 'cata' ? 0.14 : out === 'fail' ? 0.07 : out === 'part' ? 0.03 : 0) * m.risk * (medic ? 0.5 : 1);
    const hurt = [];
    for (const s of team) {
        if (s.id === 'hedy' || !travels(s) || Math.random() >= pHurt) continue;
        const daysOff = rint(5, out === 'cata' ? 24 : 14) * (medic ? 0.6 : 1);
        s.st = 'hurt'; s.until = addDays(d, Math.max(2, Math.round(daysOff))); s.mid = '';
        hurt.push(s);
        if (!s.unit) { try { C.M().patients.unshift({ id: uid('p'), era: 'aim', name: s.name, state: 'hurt', note: `«${m.name}», ${m.where}: ранен в поле`, at: C.clock().date, src: 'hq' }); } catch { /* */ } }
    }
    // «бабах» Оберина
    if (team.some(s => s.id === 'oberin') && m.roll.r && m.roll.r <= 4) {
        ledger('Оберин: «бабах» в полевой лаборатории', -rint(60, 220) * 1000, 'mission', d);
        m.line += ' Оберин опять что-то взорвал — «это было ПРЕКРАСНО».';
    }
    // усталость, дух, опыт
    for (const s of team) {
        if (s.id === 'hedy') continue;
        s.fat = clampN(num(s.fat) + m.days * (travels(s) ? 6 : 3), 0, 100);
        s.mor = clampN(num(s.mor, 70) + { great: 8, ok: 4, part: 0, fail: -6, cata: -12 }[out], 0, 100);
        s.xp = num(s.xp) + O.xp;
        s.done = num(s.done) + 1;
        if (s.xp >= 4) {
            s.xp -= 4;
            const sk = m.need.filter(x => num(s.sk[x]) < 5).sort((a, b) => num(s.sk[a]) - num(s.sk[b]))[0];
            if (sk) { s.sk[sk] = num(s.sk[sk]) + 1; s.log.unshift({ t: `Рост: ${Q.skillName(sk)} → ${s.sk[sk]}`, d }); news(`${shortName(s.name)} вырос: ${Q.skillName(sk)} ${s.sk[sk]}`, 'ok'); }
        }
        s.log.unshift({ t: `«${m.name}» — ${O.name.toLowerCase()}`, d });
        s.log = s.log.slice(0, 20);
        if (s.st === 'mission') { s.st = 'free'; s.until = ''; s.mid = ''; }
    }
    // бонус «Пеппер: бюджет»
    if (m.perk === 'si' && ['great', 'ok'].includes(out)) {
        const f = h.flows.find(x => x.id === 'si');
        if (f) { const k = out === 'great' ? 1.2 : 1.1; f.sum = Math.round(f.sum * k); news(`Пеппер подняла долю Stark Industries: теперь ${money(f.sum)} в месяц`, 'ok'); }
    }
    mlog(m, `${O.name}${m.roll.r ? ` (кубик ${m.roll.r}${m.roll.mod >= 0 ? '+' : ''}${m.roll.mod} = ${m.roll.total})` : ' — сыграно'}${hurt.length ? `; ранены: ${hurt.map(s => shortName(s.name)).join(', ')}` : ''}`);
    news(`«${m.name}» — ${O.name.toLowerCase()}. ${m.line}${hurt.length ? ` Ранены: ${hurt.map(s => shortName(s.name)).join(', ')}.` : ''}`, O.cls);
    h.fresh = [...arr(h.fresh), `«${m.name}» (${m.where}) — ${O.name.toLowerCase()}${hurt.length ? `, ранены: ${hurt.map(s => s.name).join(', ')}` : ''}`].slice(-6);
    if (m.contract) checkContract(contractById(m.contract), d);
    save();
    return out;
}

/** Отозвать группу (или сорвать миссию на осложнении). */
export function abort(m, d = today()) {
    for (const id of m.team) { const s = staffById(id); if (s && s.mid === m.id) { s.st = 'free'; s.until = ''; s.mid = ''; } }
    m.status = 'fail';
    m.out = 'fail';
    m.line = 'Группу отозвали.';
    m.ended = d;
    mlog(m, 'Отозвали');
    if (m.client) H().rep[m.client] = clampN(num(H().rep[m.client], 50) - 3, 0, 100);
    if (m.contract) checkContract(contractById(m.contract), d);
    save();
}

// ───────────── «только директор» ─────────────

/** Назначить дату сцены директора. */
export function setHedy(m, date, time = '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str(date))) return { ok: false, why: 'Дата — в виде 2024-12-21' };
    m.team = m.status === 'live' || m.status === 'set' ? ['hedy', ...m.team.filter(x => x !== 'hedy')] : ['hedy'];
    m.hedy = true;
    m.status = 'set';
    m.date = str(date);
    m.time = /^\d{1,2}:\d{2}$/.test(str(time)) ? str(time) : '';
    mlog(m, `Директор лично: ${dm(m.date)}${m.time ? `, ${m.time}` : ''}`);
    save();
    return { ok: true };
}

// ───────────── осложнения ─────────────

function rollSnag(m, d) {
    const pool = Q.SNAGS.filter(s => !s.need || m.team.includes(s.need));
    const s = pick(pool);
    m.snag = { id: s.id, t: s.t, d };
    alert({ kind: 'snag', mid: m.id, t: `«${m.name}», ${m.where}: ${s.t}` });
    news(`⚠ «${m.name}»: ${s.t}`, 'warn');
}
/** Ответ директора на осложнение. key — ключ варианта. */
export function answerSnag(m, key, d = today()) {
    const s = Q.SNAGS.find(x => x.id === m.snag?.id);
    if (!s) return '';
    const o = s.opts.find(x => x[0] === key) || s.opts[0];
    const [k, label, mod, costK, rep] = o;
    m.snag = null;
    for (const a of H().alerts) if (a.mid === m.id && a.kind === 'snag') a.done = true;
    if (k === 'pull') { abort(m, d); return `«${m.name}»: отозвали`; }
    if (k === 'hedy') {
        m.mod = num(m.mod) + num(mod);
        const r = setHedy(m, d, '');
        if (r.ok) mlog(m, 'Хеди летит сама — группа ждёт её на месте');
        return `«${m.name}»: Хеди летит сама`;
    }
    if (costK) ledger(`«${m.name}»: ${label}`, -costK * 1000, 'mission', d);
    if (rep && typeof rep === 'object') for (const [c, v] of Object.entries(rep)) H().rep[c] = clampN(num(H().rep[c], 50) + v, 0, 100);
    if (k === 'take') m.end = addDays(m.end, 1);
    if (mod != null) m.mod = num(m.mod) + num(mod);
    mlog(m, `Осложнение: ${s.t} → ${label}`);
    save();
    return `«${m.name}»: ${label.toLowerCase()}`;
}

// ───────────── контракты ─────────────

const STR_BY_CLIENT = { state: ['observer', 'report', 'refund'], cia: ['black', 'nozemo', 'rush'], un: ['report', 'noenh', 'observer'], dod: ['ownership', 'rush'], fbi: ['observer'], sword: ['ownership'], dc: ['ownership'], mi6: ['black'], interpol: ['report'], wakanda: [], si: [] };
/** Предложение контракта (без модели): заказчик, 1–3 миссии, сумма, аванс, условия, срок. */
export function offerFrom(clientId = '', d = today()) {
    const cl = Q.clientById(clientId) || pick(Q.CLIENTS.filter(c => c.id !== 'si'));
    const tpls = Q.MISSIONS.filter(t => !t.own && t.hedy !== 1 && (t.clients || []).includes(cl.id));
    const pool = tpls.length ? tpls : Q.MISSIONS.filter(t => !t.own && t.hedy !== 1);
    const n = Math.min(pool.length, rint(1, cl.id === 'wakanda' ? 2 : 3));
    const chosen = [...pool].sort(() => Math.random() - 0.5).slice(0, n);
    const specs = chosen.map(t => ({ tpl: t.id, kind: t.kind, name: t.name, goal: t.goal, where: pick(t.where), diff: rint(...t.diff), days: rint(...t.days), cost: rint(...t.cost), risk: t.risk, size: t.size }));
    const base = chosen.reduce((a, t) => a + rint(...t.reward), 0) * 1000;
    const sum = Math.round(base * (cl.pay || 1) * 1.35 / 10000) * 10000;
    const strings = [...(STR_BY_CLIENT[cl.id] || [])].sort(() => Math.random() - 0.5).slice(0, Math.min(cl.strings, (STR_BY_CLIENT[cl.id] || []).length));
    const rush = strings.includes('rush');
    const longest = Math.max(...specs.map(s => s.days));
    return {
        id: uid('c'), client: cl.id, title: specs.length > 1 ? `${specs[0].name} и ещё ${specs.length - 1}` : specs[0].name,
        pitch: `${cl.who}: ${specs.map(s => s.goal).join(' ')}`.slice(0, 600),
        sum: rush ? Math.round(sum * 1.2) : sum, adv: pick([0.25, 0.3, 0.35, 0.4]), strings, specs,
        due: addDays(d, Math.round((longest * specs.length + 10) * (rush ? 0.67 : 1))), until: addDays(d, 10), status: 'offer', missions: [], paid: 0, at: d, src: 'tpl', log: [],
    };
}
export function addOffer(c) { H().contracts.unshift(c); return c; }
function clog(c, t) { c.log.unshift({ t: C.cut(t, 200), d: today() }); c.log = c.log.slice(0, 30); }

export function sign(c, d = today()) {
    if (c.status !== 'offer') return { ok: false, why: 'Уже не предложение' };
    if (!d) return { ok: false, why: 'Нет даты истории' };
    c.status = 'active';
    c.signed = d;
    const adv = Math.round(c.sum * c.adv);
    c.paid = adv;
    ledger(`Аванс: ${Q.clientById(c.client)?.name} — «${c.title}»`, adv, 'income', d);
    for (const sp of c.specs) {
        const m = missionFrom({ ...sp, need: Q.kindOf(sp.kind).need, cost: sp.cost, reward: [0, 0], where: sp.where }, { client: c.client, contract: c.id, deadline: c.due, d, reward: 0 });
        m.cost = Math.round(num(sp.cost) * 1000);
        if (sp.hedy) m.hedy = true;
        c.missions.push(m.id);
        addMission(m);
    }
    H().rep[c.client] = clampN(num(H().rep[c.client], 50) + 2, 0, 100);
    clog(c, `Подписан. Аванс ${money(adv)}, срок до ${dm(c.due)}`);
    news(`Подписан контракт: ${Q.clientById(c.client)?.name} — «${c.title}»`, 'ok');
    save();
    return { ok: true };
}
export function decline(c) {
    c.status = 'declined';
    H().rep[c.client] = clampN(num(H().rep[c.client], 50) - (c.client === 'state' ? 3 : 1), 0, 100);
    clog(c, 'Отказ');
    save();
}
/** Торг: Джек и юристы. → текст исхода */
export function haggle(c) {
    if (c.status !== 'offer') return '';
    if (c.haggled) return 'Второй раз торговаться не будут';
    c.haggled = true;
    const h = H();
    const jack = staffById('jack');
    const r = d20();
    const mod = (jack && jack.st === 'free' ? 2 : 0) + 1 + Math.floor((num(h.rep[c.client], 50) - 50) / 15);
    const t = r + mod;
    let res;
    if (r === 1) { c.status = 'withdrawn'; h.rep[c.client] = clampN(num(h.rep[c.client]) - 6, 0, 100); res = `Кубик 1: заказчик обиделся и отозвал предложение`; }
    else if (t >= 20 && c.strings.length) { c.sum = Math.round(c.sum * 1.15); const gone = c.strings.shift(); res = `Кубик ${r}+${mod}: +15% и снято условие «${Q.STRINGS[gone]?.t || gone}»`; }
    else if (t >= 15) { c.sum = Math.round(c.sum * 1.15); res = `Кубик ${r}+${mod}: выбили +15% — теперь ${money(c.sum)}`; }
    else if (t >= 8) res = `Кубик ${r}+${mod}: не уступили ни цента`;
    else { h.rep[c.client] = clampN(num(h.rep[c.client]) - 4, 0, 100); res = `Кубик ${r}+${mod}: торг их разозлил (доверие −4)`; }
    clog(c, res);
    save();
    return res;
}
/** Все миссии контракта решены — расчёт; провалили — штраф. */
export function checkContract(c, d = today()) {
    if (!c || c.status !== 'active') return;
    const ms = c.missions.map(missionById).filter(Boolean);
    if (ms.some(m => !['done', 'fail'].includes(m.status))) return;
    const h = H();
    const bad = ms.filter(m => m.status === 'fail');
    const cl = Q.clientById(c.client);
    if (bad.length) {
        c.status = 'fail';
        if (c.strings.includes('refund')) ledger(`Возврат аванса: ${cl?.name} — «${c.title}»`, -c.paid, 'penalty', d);
        h.rep[c.client] = clampN(num(h.rep[c.client], 50) - 8, 0, 100);
        clog(c, `Провален: ${bad.map(m => m.name).join(', ')}`);
        news(`Контракт провален: ${cl?.name} — «${c.title}»${c.strings.includes('refund') ? ', аванс вернули' : ''}`, 'bad');
    } else {
        const q = ms.reduce((a, m) => a + Q.OUTS[m.out].pay, 0) / ms.length;
        const rest = Math.max(0, Math.round((c.sum - c.paid) * Math.min(1.1, q)));
        if (rest) ledger(`Расчёт: ${cl?.name} — «${c.title}»`, rest, 'income', d);
        c.paid += rest;
        c.status = 'done';
        h.rep[c.client] = clampN(num(h.rep[c.client], 50) + 5, 0, 100);
        clog(c, `Закрыт. Получено всего ${money(c.paid)}`);
        news(`Контракт закрыт: ${cl?.name} заплатили ${money(rest)}`, 'ok');
    }
    save();
}

// ───────────── казна: первое число ─────────────

export const payroll = () => H().staff.reduce((a, s) => a + num(s.sal), 0);
export function monthPlan() {
    const h = H();
    const ppl = h.staff.reduce((a, s) => a + (s.unit || 1), 0);
    const lines = [{ t: `Зарплаты (${ppl} ${plural(ppl, 'человек', 'человека', 'человек')})`, sum: -payroll(), cat: 'payroll' }];
    for (const f of h.flows) if (f.on) lines.push({ t: f.t + (f.dice ? ' · кубик' : ''), sum: f.sum, cat: f.kind });
    for (const p of h.patents) if (p.lic && p.roy) lines.push({ t: `Роялти: ${p.name}`, sum: p.roy, cat: 'royalty' });
    return { lines, net: lines.reduce((a, x) => a + x.sum, 0) };
}
function payday(d) {
    const h = H();
    const before = h.cash;
    ledger(`Зарплаты: ${h.staff.length} строк ведомости`, -payroll(), 'payroll', d);
    for (const f of h.flows) {
        if (!f.on) continue;
        if (f.dice) {
            const r = d20();
            const row = Q.BLACK_ROLL.find(x => r <= x[0]) || Q.BLACK_ROLL[Q.BLACK_ROLL.length - 1];
            ledger(`${f.t}: ${row[2]} (кубик ${r})`, Math.round(f.sum * row[1]), 'black', d);
            if (row[3] === 'bad') { news(`Чёрный бюджет: ${row[2]}`, 'bad'); const raf = h.staff.find(s => s.id === 'raf'); if (raf) raf.mor = clampN(num(raf.mor) - 15, 0, 100); }
        } else ledger(f.t, f.sum, f.kind, d);
    }
    for (const p of h.patents) if (p.lic && p.roy) ledger(`Роялти: ${p.name}`, p.roy, 'royalty', d);
    news(`Первое число: зарплаты и счета. Касса: ${money(before)} → ${money(h.cash)}`, h.cash < 0 ? 'bad' : '');
    if (h.cash < 0) {
        for (const s of h.staff) s.mor = clampN(num(s.mor, 70) - 10, 0, 100);
        alert({ kind: 'cash', t: `Кассовый разрыв: ${money(h.cash)}. Люди нервничают — нужен контракт, лицензия или разговор с Пеппер.` });
        h.fresh = [...arr(h.fresh), `в кассе А.И.М. дыра (${money(h.cash)}) — зарплату задержали, люди нервничают`];
    }
}

// ───────────── патенты Stark Industries ─────────────

export function addPatent({ name, field = 'tech', inv = ['Хеди Барлоу'], src = 'me' } = {}) {
    const n = str(name);
    if (!n) return null;
    if (H().patents.some(p => C.norm(p.name) === C.norm(n))) return null;
    const p = { id: uid('t'), name: C.cut(n, 90), field: Q.PFIELDS[field] ? field : 'tech', inv: arr(inv).map(str).filter(Boolean), src, stage: 0, st: 'draft', next: '', roy: 0, lic: false, split: 60, rival: '', log: [], at: today() };
    H().patents.unshift(p);
    plog(p, 'Черновик заявки');
    save();
    return p;
}
function plog(p, t) { p.log.unshift({ t: C.cut(t, 200), d: today() }); p.log = p.log.slice(0, 30); }
export function filePatent(p, d = today()) {
    if (!d) return { ok: false, why: 'Нет даты истории' };
    if (p.st !== 'draft' && p.st !== 'denied') return { ok: false, why: 'Уже подано' };
    ledger(`Патентная пошлина и юристы: ${p.name}`, -Q.FILE_FEE, 'patent', d);
    p.stage = 1; p.st = 'filed'; p.next = addDays(d, Q.EXAM_DAYS);
    plog(p, `Заявка подана, экспертиза с ${dm(p.next)}`);
    save();
    return { ok: true };
}
function examRoll(p, d) {
    const F = Q.PFIELDS[p.field] || Q.PFIELDS.tech;
    const legal = H().staff.some(s => has(s, 'legal') && s.st !== 'hurt') ? 1 : 0;
    const tony = p.inv.some(n => /тони|tony|старк(?!.*хеди)/i.test(n) && !/хеди|hedy/i.test(n)) ? 2 : 0;
    const r = d20();
    const t = r + F.nov + legal + tony;
    if (t >= 14) {
        if (Math.random() < F.secret) {
            p.st = 'secret'; p.stage = 3;
            plog(p, `Кубик ${r}: Пентагон наложил секретный режим — продать можно только им`);
            const c = offerFrom('dod', d);
            c.title = `Выкуп: ${p.name}`;
            c.pitch = `Пентагон закрыл патент «${p.name}» секретным режимом и готов выкупить разработку.`;
            c.specs = [{ tpl: '', kind: 'science', name: `Передача: ${p.name}`, goal: 'Передать документацию и прототип, обучить людей заказчика.', where: 'Вашингтон', diff: 2, days: 3, cost: 20, risk: 1, size: 1 }];
            c.sum = Math.round(rint(...F.roy) * 1000 * 30 / 10000) * 10000;
            c.strings = ['ownership'];
            addOffer(c);
            news(`Патент «${p.name}» засекречен — у Пентагона предложение`, 'warn');
        } else { p.st = 'granted'; p.stage = 3; plog(p, `Кубик ${r}: патент выдан`); news(`Патент выдан: «${p.name}»`, 'ok'); }
    } else if (t >= 8) { p.st = 'exam'; p.next = addDays(d, Q.RULE_DAYS); p.nov = 1; plog(p, `Кубик ${r}: экспертиза просит доработать — ещё ${Q.RULE_DAYS} дней`); }
    else if (t >= 4) { p.st = 'dispute'; p.rival = pick(Q.RIVALS); plog(p, `Кубик ${r}: ${p.rival} оспаривает приоритет`); alert({ kind: 'patent', pid: p.id, t: `${p.rival} оспаривает патент «${p.name}» — нужен суд` }); }
    else { p.st = 'denied'; p.stage = 1; plog(p, `Кубик ${r}: отказ — можно подать апелляцию`); news(`Отказ по патенту «${p.name}»`, 'bad'); }
}
/** Суд с конкурентом: Джек и юристы против их юристов. */
export function suePatent(p, d = today()) {
    if (p.st !== 'dispute') return '';
    ledger(`Суд с ${p.rival}: ${p.name}`, -rint(40, 120) * 1000, 'patent', d);
    const r = d20();
    const mod = (staffById('jack')?.st === 'free' ? 2 : 0) + (H().staff.some(s => s.id === 'admin' && s.st !== 'hurt') ? 2 : 0);
    const t = r + mod;
    for (const a of H().alerts) if (a.pid === p.id) a.done = true;
    if (t >= 12) { p.st = 'granted'; p.stage = 3; plog(p, `Суд выигран (кубик ${r}+${mod}): патент выдан`); news(`Суд выигран у ${p.rival}: «${p.name}» наш`, 'ok'); save(); return `Выиграли (кубик ${r}+${mod})`; }
    p.st = 'denied'; p.stage = 1; plog(p, `Суд проигран (кубик ${r}+${mod})`); news(`Суд проигран: ${p.rival} забрал «${p.name}»`, 'bad'); save(); return `Проиграли (кубик ${r}+${mod})`;
}
/** Лицензия Stark Industries: решает Пеппер. */
export function licensePatent(p) {
    if (p.st !== 'granted' || p.lic) return '';
    const h = H();
    const r = d20();
    const ober = p.inv.some(n => /оберин/i.test(n)) ? -4 : 0;
    const mod = Math.floor((num(h.rep.si, 80) - 50) / 10) + ober;
    if (r + mod >= 8) {
        const F = Q.PFIELDS[p.field] || Q.PFIELDS.tech;
        const total = rint(...F.roy) * 1000;
        p.lic = true;
        p.roy = Math.round(total * p.split / 100);
        plog(p, `Пеппер подписала лицензию (кубик ${r}${mod >= 0 ? '+' : ''}${mod}): роялти ${money(total)} в месяц, доля Хеди ${p.split}% → в казну А.И.М.`);
        news(`Лицензия Stark Industries: «${p.name}» — ${money(p.roy)} в месяц в казну`, 'ok');
        save();
        return `Подписано: ${money(p.roy)} в месяц`;
    }
    plog(p, `Пеппер отказала (кубик ${r}${mod >= 0 ? '+' : ''}${mod})${ober ? ' — Оберин в авторах, Экстремис она не забыла' : ''}`);
    save();
    return `Пеппер: нет${ober ? ' — из-за Оберина' : ''}`;
}

// ───────────── тик по дням истории ─────────────

const NO_TICK = ['swipe', 'regenerate', 'continue', 'quiet', 'impersonate'];
/** Прогнать дни с прошлого тика до сегодня (не больше 120). type — тип генерации (свайп и перегенерация не двигают время). */
export function tick(type = '') {
    if (NO_TICK.includes(type)) return 0;
    let e;
    try { e = C.era(); } catch { return 0; }
    if (e.id !== 'aim') return 0;
    const d = today();
    if (!d) return 0;
    const h = H();
    if (!h.seeded) seed(d);
    if (!h.t) { h.t = d; save(); return 0; }
    let n = daysBetween(h.t, d);
    if (n <= 0) return 0;
    n = Math.min(n, 120);
    const from = h.t;
    for (let k = 1; k <= n; k++) day(addDays(from, k));
    h.t = d;
    save();
    return n;
}
function day(d) {
    const h = H();
    // люди: раны заживают, отпуск кончается, отдых снимает усталость
    for (const s of h.staff) {
        if ((s.st === 'hurt' || s.st === 'leave') && s.until && d >= s.until) { const rest = s.st === 'leave'; s.st = 'free'; s.until = ''; s.mor = clampN(num(s.mor) + (rest ? 10 : 0), 0, 100); }
        if (s.st === 'free' || s.st === 'leave') s.fat = clampN(num(s.fat) - 7, 0, 100);
    }
    // миссии в поле: осложнения и финиш
    for (const m of h.missions.filter(x => x.status === 'live')) {
        if (!m.snag && d < m.end && Math.random() < m.risk * 0.025) rollSnag(m, d);
        if (d >= m.end) {
            if (m.snag) { answerSnag(m, Q.SNAGS.find(x => x.id === m.snag.id)?.opts[0][0] || 'wait', d); news(`«${m.name}»: ответа не было — работали как есть`, 'warn'); }
            if (m.status === 'live') resolve(m, d);
        }
    }
    // директор: пропустила день сцены
    for (const m of h.missions.filter(x => x.status === 'set' && x.date && d > addDays(x.date, 1))) {
        alert({ kind: 'missed', mid: m.id, t: `«${m.name}» (${dm(m.date)}) прошла без директора. Если её сыграли — отметь, как вышло; нет — провал.` });
        m.status = 'wait';
    }
    // контракты: срок вышел
    for (const c of h.contracts.filter(x => x.status === 'active' && x.due && d > x.due)) {
        for (const m of c.missions.map(missionById).filter(x => x && ['board', 'set', 'wait'].includes(x.status))) { m.status = 'fail'; m.out = 'fail'; m.line = 'Не успели к сроку.'; m.ended = d; }
        checkContract(c, d);
    }
    for (const c of h.contracts.filter(x => x.status === 'offer' && x.until && d > x.until)) { c.status = 'expired'; }
    // патенты
    for (const p of h.patents) {
        if (p.st === 'filed' && p.next && d >= p.next) { p.st = 'exam'; p.stage = 2; p.next = addDays(d, Q.RULE_DAYS); plog(p, 'Экспертиза началась'); }
        else if (p.st === 'exam' && p.next && d >= p.next) examRoll(p, d);
    }
    // первое число — зарплаты и счета
    if (d.slice(8, 10) === '01') payday(d);
    // работа не кончается: раз в неделю — новая миссия на доску, раз в 10 дней — предложение контракта
    if (!h.board || daysBetween(h.board, d) >= 7) {
        h.board = d;
        if (h.missions.filter(x => x.status === 'board' && !x.contract).length < 6) addMission(missionFrom(pick(Q.MISSIONS.filter(t => t.hedy !== 1)), { d }));
        if (Math.random() < 0.35) addMission(missionFrom(pick(Q.MISSIONS.filter(t => t.hedy === 1)), { d }));
    }
    if (!h.offers || daysBetween(h.offers, d) >= 10) {
        h.offers = d;
        if (h.contracts.filter(x => x.status === 'offer').length < 3) { const c = addOffer(offerFrom('', d)); news(`Новое предложение: ${Q.clientById(c.client)?.name} — «${c.title}»`, ''); }
    }
}
/** Первый раз в чате: доска и пара предложений, чтобы было с чего начать. */
function seed(d) {
    const h = H();
    h.seeded = true;
    const own = Q.MISSIONS.filter(t => t.hedy !== 1 && t.own);
    const paid = Q.MISSIONS.filter(t => t.hedy !== 1 && !t.own);
    addMission(missionFrom(pick(own), { d }));
    addMission(missionFrom(pick(paid), { d }));
    addMission(missionFrom(pick(paid.filter(t => t.kind !== 'extract')), { d }));
    addMission(missionFrom(Q.tplById('pepper'), { d }));
    addOffer(offerFrom('state', d));
    addOffer(offerFrom(pick(['sword', 'mi6', 'dc', 'wakanda']), d));
    h.board = d;
    h.offers = d;
}

// ───────────── модель: заметка и предложения от Арта ─────────────

/** Заметка модели: кто в разъездах, кто ранен, что сегодня у директора; разово — новости за прошедшие дни. */
export function notes(e) {
    if (e?.id !== 'aim') return [];
    let h;
    try { h = H(); } catch { return []; }
    if (!h.seeded) return [];
    const d = today();
    const out = [];
    const away = h.staff.filter(s => s.st === 'mission').map(s => `${s.name} (${missionById(s.mid)?.where || 'операция'}, до ${dm(s.until)})`);
    const hurt = h.staff.filter(s => s.st === 'hurt' && !s.unit).map(s => `${s.name} (до ${dm(s.until)})`);
    const leave = h.staff.filter(s => s.st === 'leave' && !s.unit).map(s => s.name);
    const bits = [];
    if (away.length) bits.push(`в разъездах — ${away.join('; ')}: на базе и в сценах их нет, только связь`);
    if (hurt.length) bits.push(`ранены — ${hurt.join('; ')}`);
    if (leave.length) bits.push(`в отпуске — ${leave.join(', ')}`);
    if (h.cash < 0) bits.push(`касса в минусе (${money(h.cash)}): зарплаты задержаны, люди нервничают`);
    if (bits.length) out.push(`[Штаб А.И.М. (фон, не пересказывать): ${bits.join('; ')}.]`);
    const mine = h.missions.filter(m => m.status === 'set' && m.date && (m.date === d || m.date === addDays(d, 1)));
    for (const m of mine) out.push(`[${m.date === d ? 'Сегодня' : 'Завтра'} директора лично ждут: «${m.name}» — ${m.where}${m.time ? `, ${m.time}` : ''}. ${m.goal} Если сцена туда идёт — играй; исход не решай за Хеди.]`);
    if (arr(h.fresh).length) {
        out.push(`[Штаб, новости за прошедшие дни (Арт доложит, если к месту; персонажи узнают по связи): ${h.fresh.join('; ')}.]`);
        h.fresh = [];
        save();
    }
    return out;
}

/** События в календарь Life: сцены директора, возвращения групп, сроки контрактов, первое число. */
export function calEvents(from, to) {
    let h;
    try { if (C.era().id !== 'aim') return []; h = H(); } catch { return []; }
    const out = [];
    const inR = (d) => d && d >= from && d <= to;
    for (const m of h.missions) {
        if (m.status === 'set' && inR(m.date)) out.push({ key: `hq-${m.id}`, d: m.date, title: `А.И.М.: ${m.name}`, kind: 'meeting', who: [C.userName()], time: m.time || '' });
        if (m.status === 'live' && inR(m.end)) out.push({ key: `hq-end-${m.id}`, d: m.end, title: `Возвращаются: ${m.name}`, kind: 'mission', who: [] });
    }
    for (const c of h.contracts) if (c.status === 'active' && inR(c.due)) out.push({ key: `hq-due-${c.id}`, d: c.due, title: `Срок контракта: ${c.title}`, kind: 'deadline', who: [] });
    const t = today();
    if (t) { const pd = nextFirst(t); if (inR(pd)) out.push({ key: `hq-pay-${pd}`, d: pd, title: `А.И.М.: зарплаты (${money(payroll())})`, kind: 'work', who: [] }); }
    return out;
}

/** Арт придумывает предложения и миссии под историю (модель Летописца). → сколько добавлено */
export async function aiOffers() {
    const A = C.A;
    if (!A?.askJson) throw new Error('Нужен Life: Арт говорит через его Летописца');
    const h = H();
    const k = C.clock();
    let ev = [];
    try { ev = (A.horaeEvents?.() || []).slice(-14).map(e => `${e.timestamp?.story_date || ''} — ${e.event?.summary || ''}`); } catch { /* */ }
    const have = [...h.missions.filter(m => ['board', 'live', 'set'].includes(m.status)).map(m => m.name), ...h.contracts.filter(c => ['offer', 'active'].includes(c.status)).map(c => c.title)];
    const sys = `Ты — А.Р.Т.У.Р., ИИ Хеди Барлоу, ведёшь штаб А.И.М. Придумай рабочую неделю организации: 2 предложения контрактов от правительств и структур и 2 своих задачи на доску. Канон MCU и лор держи (сейчас конец 2024-го: после «Сокола и Зимнего Солдата», мир после Скачка). Не трогай главные сюжетные линии истории и людей из прошлого Хеди — это фоновая работа агентства: разведка, эвакуации, экспертизы, переговоры. Не повторяй то, что уже есть. Иногда (не всегда) задача требует директора лично (hedy: true) — переговоры на высшем уровне, допуск, где без неё не пустят.
Заказчики (id): ${Q.CLIENTS.map(c => `${c.id} — ${c.name} (${c.who})`).join('; ')}.
Виды задач: ${Object.entries(Q.MKINDS).map(([id, x]) => `${id} — ${x.name}`).join(', ')}.
Условия контрактов (strings): ${Object.entries(Q.STRINGS).map(([id, x]) => `${id} — ${x.t}`).join('; ')}.
Ответ — только JSON: {"offers":[{"client":"id","title":"3–6 слов","pitch":"1–2 предложения: чего хотят и почему А.И.М.","sum":2.5,"strings":["id"],"missions":[{"kind":"id","name":"3–6 слов","goal":"1–2 предложения","where":"город/место","diff":3,"days":4,"risk":3,"hedy":false}]}],"board":[{"kind":"id","name":"","goal":"","where":"","diff":2,"days":3,"risk":2,"hedy":false}]}
sum — миллионы долларов (0.3–12). diff и risk 1–5, days 1–10.`;
    const usr = `Дата истории: ${k.date || '—'}. ${C.eraLore()}\nКасса: ${money(h.cash)}; доверие: ${Q.CLIENTS.map(c => `${c.id} ${h.rep[c.id]}`).join(', ')}.\nУже есть: ${have.join('; ') || 'ничего'}\nНедавние события: ${ev.join(' | ') || '—'}`;
    const j = await C.stay(A.askJson([{ role: 'system', content: sys }, { role: 'user', content: usr }], 2200, { what: 'Штаб: предложения', check: (x) => Array.isArray(x?.offers) || Array.isArray(x?.board) }));
    let n = 0;
    const d = today() || '';
    const mk = (x) => {
        const kind = Q.MKINDS[str(x?.kind)] ? str(x.kind) : 'intel';
        return { kind, name: C.cut(str(x?.name) || Q.MKINDS[kind].name, 70), goal: C.cut(str(x?.goal), 400), where: C.cut(str(x?.where), 60) || '—', diff: clampN(x?.diff || 3, 1, 5), days: clampN(x?.days || 3, 1, 10), risk: clampN(x?.risk || 2, 1, 5), size: kind === 'talks' ? 0 : 1, cost: rint(40, 160), hedy: !!x?.hedy, src: 'ai' };
    };
    for (const x of arr(j.offers).slice(0, 3)) {
        const cl = Q.clientById(str(x?.client)) || pick(Q.CLIENTS);
        const specs = arr(x?.missions).slice(0, 3).map(mk);
        if (!specs.length) continue;
        const sum = Math.round(clampN(num(x?.sum, 2) * 100, 30, 1200) / 100 * 1e6);
        const strings = arr(x?.strings).map(str).filter(s => Q.STRINGS[s]).slice(0, 3);
        addOffer({ id: uid('c'), client: cl.id, title: C.cut(str(x?.title) || specs[0].name, 70), pitch: C.cut(str(x?.pitch), 600), sum, adv: pick([0.25, 0.3, 0.35]), strings, specs, due: addDays(d || today() || '2024-12-01', Math.max(...specs.map(s => s.days)) * specs.length + 10), until: addDays(d || today() || '2024-12-01', 10), status: 'offer', missions: [], paid: 0, at: d, src: 'ai', log: [] });
        n++;
    }
    for (const x of arr(j.board).slice(0, 3)) {
        const t = mk(x);
        addMission(missionFrom({ ...t, need: Q.kindOf(t.kind).need, reward: [0, 0], where: t.where }, { d, reward: 0 }));
        n++;
    }
    save();
    return n;
}

/** Отчёт Арта по итогам миссии (модель Летописца). */
export async function report(m) {
    if (!C.A?.askModel) throw new Error('Нужен Life');
    const team = (m.hedy ? ['Хеди Барлоу'] : m.team.map(id => staffById(id)?.name)).filter(Boolean).join(', ');
    const sys = `Ты — А.Р.Т.У.Р., ИИ Хеди Барлоу. Напиши отчёт по итогам операции А.И.М. по-русски: что было, итог, потери и раненые, что узнали, хвосты. 70–140 слов, сухо, в конце одна ремарка Арта в его характере. Исход уже решён кубиком — не меняй его. Канон держи, ничего не решай за героев.\n${C.voice()}`;
    const usr = `Операция: ${m.name} (${Q.kindOf(m.kind).name}), ${m.where}. Цель: ${m.goal}\nСостав: ${team}\nИсход: ${Q.OUTS[m.out]?.name}${m.roll?.r ? ` (кубик ${m.roll.r}, поправки: ${m.roll.mods.map(x => `${x.t} ${x.v >= 0 ? '+' : ''}${x.v}`).join('; ')})` : ''}\nЖурнал: ${m.log.map(l => `${dm(l.d)} ${l.t}`).join(' | ')}`;
    m.report = C.cut(str(await C.A.askModel([{ role: 'system', content: sys }, { role: 'user', content: usr }], 600)), 1600);
    save();
    return m.report;
}

// ───────────── экран ─────────────

const V = { tab: 'home', id: null, pick: [], mf: 'board', cf: 'offer' };
export const view = () => V;
export function go(tab, id = null) { V.tab = tab; V.id = id; if (tab === 'm' && id) { const m = missionById(id); V.pick = m?.status === 'board' ? [...(m.team || [])] : []; } }

const TABS = [['home', 'Обзор'], ['ms', 'Миссии'], ['cs', 'Контракты'], ['ppl', 'Люди'], ['cash', 'Казна'], ['pat', 'Патенты']];
const pips = (n, max = 5) => `<span class="hq-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const stCls = (st) => ({ live: 'warn', set: 'warn', wait: 'bad', done: 'ok', fail: 'bad', board: '', offer: '', active: 'warn', declined: 'mute', expired: 'mute', withdrawn: 'mute' }[st] || '');
const ST_NAME = { board: 'на доске', live: 'в поле', set: 'директор лично', wait: 'ждёт отметки', done: 'готово', fail: 'провал', offer: 'предложение', active: 'идёт', declined: 'отказ', expired: 'истекло', withdrawn: 'отозвано' };
const clientChip = (id) => { const c = Q.clientById(id); return c ? `<span class="ar-chip">${c.ico} ${esc(c.name)}</span>` : '<span class="ar-chip mute">своя</span>'; };

function oddsBar(mod) {
    const o = odds(mod);
    const seg = [['great', 'g'], ['ok', 'o'], ['part', 'p'], ['fail', 'f'], ['cata', 'c']];
    return `<div class="hq-odds">${seg.map(([k, c]) => (o[k] ? `<i class="${c}" style="width:${o[k]}%"></i>` : '')).join('')}</div>
        <div class="hq-odds-l"><span class="ok">успех ${o.great + o.ok}%</span><span class="warn">частично ${o.part}%</span><span class="bad">провал ${o.fail + o.cata}%</span></div>`;
}
function missionCard(m) {
    const K = Q.kindOf(m.kind);
    const prog = m.status === 'live' ? Math.round(100 * Math.min(1, Math.max(0, daysBetween(m.start, today() || m.start) / Math.max(1, m.days)))) : 0;
    const sub = m.status === 'live' ? `${m.team.map(x => shortName(staffById(x)?.name)).join(', ')} · до ${dm(m.end)}` : m.status === 'set' ? `директор · ${dLong(m.date)}${m.time ? `, ${m.time}` : ''}` : m.status === 'board' ? `${m.days} дн · ${m.cost ? money(m.cost) : 'бесплатно'}${m.reward ? ` → ${money(m.reward)}` : ''}${m.deadline ? ` · до ${dm(m.deadline)}` : ''}` : (m.line || '');
    return `<button class="ar-card hq-m ${m.snag ? 'snag' : ''}" data-aact="hqGo" data-v="m" data-id="${esc(m.id)}">
        <div class="ar-card-h"><span class="hq-k">${K.ico}</span><b>${esc(m.name)}</b>${m.hedy && m.status === 'board' ? '<span class="ar-chip warn">👑 директор</span>' : ''}<span class="ar-chip ${stCls(m.status)}">${esc(m.out && ['done', 'fail'].includes(m.status) ? Q.OUTS[m.out].name : ST_NAME[m.status] || m.status)}</span></div>
        <div class="ar-card-s">${esc(m.where)} · ${pips(m.diff)} ${clientChip(m.client)}</div>
        ${m.status === 'live' ? `<div class="ar-bar"><i style="width:${prog}%"></i></div>` : ''}
        <div class="ar-card-s">${esc(sub)}${m.snag ? ' · ⚠ нужна директор' : ''}</div></button>`;
}
function contractCard(c) {
    const cl = Q.clientById(c.client);
    const done = c.missions.map(missionById).filter(m => m && ['done', 'fail'].includes(m.status)).length;
    return `<button class="ar-card" data-aact="hqGo" data-v="c" data-id="${esc(c.id)}">
        <div class="ar-card-h"><span class="hq-k">${cl?.ico || '📄'}</span><b>${esc(c.title)}</b><span class="ar-chip ${stCls(c.status)}">${esc(ST_NAME[c.status] || c.status)}</span></div>
        <div class="ar-card-s">${esc(cl?.name || '')} · <b class="hq-sum">${money(c.sum)}</b> · аванс ${Math.round(c.adv * 100)}%${c.status === 'offer' ? ` · ждут до ${dm(c.until)}` : c.status === 'active' ? ` · ${done}/${c.missions.length} · срок ${dm(c.due)}` : ''}</div>
        ${c.strings.length ? `<div class="ar-card-s">${c.strings.map(s => `⛓ ${esc(Q.STRINGS[s]?.t || s)}`).join(' · ')}</div>` : ''}</button>`;
}
function staffRow(s, sel = false, m = null) {
    const busy = s.st !== 'free' || has(s, 'base');
    const best = m ? Math.max(...m.need.map(k => skillOf(s, k))) : null;
    return `<button class="hq-p${sel ? ' on' : ''}${busy ? ' busy' : ''}" data-aact="${m ? 'hqPick' : 'hqGo'}" ${m ? '' : 'data-v="p"'} data-id="${esc(s.id)}" ${m && busy ? 'disabled' : ''}>
        <span class="hq-p-n"><b>${esc(s.name)}</b><small>${esc(s.unit ? `${s.post} · ${s.unit} чел.` : s.post)}</small></span>
        ${m ? `<span class="hq-p-s">${m.need.map(k => `<i title="${esc(Q.skillName(k))}">${Q.skillIco(k)}${skillOf(s, k)}</i>`).join('')}</span>` : `<span class="hq-p-s"><i class="${s.st === 'hurt' ? 'bad' : s.st === 'mission' ? 'warn' : ''}">${esc(stName(s))}</i></span>`}
        ${m && best != null ? '' : `<span class="hq-p-b"><em>усталость</em>${barMini(s.fat, s.fat >= 70 ? 'bad' : '')}<em>дух</em>${barMini(s.mor, s.mor < 35 ? 'bad' : '')}</span>`}
    </button>`;
}
const barMini = (v, cls = '') => `<span class="hq-mini ${cls}"><i style="width:${clampN(v, 0, 100)}%"></i></span>`;

export function html(e, h) {
    if (e.id !== 'aim') return `${h.head('Штаб')}${h.empty('Штаб А.И.М. — с октября 2023-го.')}`;
    try { tick('open'); } catch (err) { console.warn('[АРТУР] Штаб: тик', err); }
    const s = H();
    const top = `<div class="ar-seg hq-tabs">${TABS.map(([v, l]) => `<button class="${(V.tab === v || (V.tab === 'm' && v === 'ms') || (V.tab === 'c' && v === 'cs') || (V.tab === 'p' && v === 'ppl') || (V.tab === 't' && v === 'pat')) ? 'on' : ''}" data-aact="hqTab" data-v="${v}">${l}</button>`).join('')}</div>`;
    const body = V.tab === 'm' ? missionView(h) : V.tab === 'c' ? contractView(h) : V.tab === 'p' ? personView(h) : V.tab === 't' ? patentView(h)
        : V.tab === 'ms' ? missionsTab(h) : V.tab === 'cs' ? contractsTab(h) : V.tab === 'ppl' ? peopleTab(h) : V.tab === 'cash' ? cashTab(h) : V.tab === 'pat' ? patentsTab(h) : homeTab(h);
    // своя шапка: одна стрелка — из карточки назад в раздел, из раздела — на рабочий стол
    const sub = ['m', 'c', 'p', 't'].includes(V.tab);
    const head = `<div class="ar-apphead"><button class="ar-back" data-aact="${sub ? 'hqBack' : 'home'}">${h.ic('left')}</button><h2>Штаб А.И.М.</h2><div class="ar-apphead-r"></div></div>`;
    return `${head}${today() ? '' : '<div class="ar-memo"><p>Horae ещё не знает дату истории — Штаб ждёт первого дня.</p></div>'}${top}<div class="hq">${body || ''}</div>${s.t ? `<p class="ar-mute small hq-foot">Штаб живёт по дням истории · последний день: ${dLong(s.t)}</p>` : ''}`;
}

function homeTab(h) {
    const s = H();
    const plan = monthPlan();
    const d = today();
    const live = s.missions.filter(m => m.status === 'live');
    const mine = s.missions.filter(m => ['set', 'wait'].includes(m.status) || (m.status === 'board' && m.hedy));
    const board = s.missions.filter(m => m.status === 'board' && !m.hedy).slice(0, 4);
    const offers = s.contracts.filter(c => c.status === 'offer');
    const al = alerts();
    return `<div class="ar-panel hq-cash${s.cash < 0 ? ' bad' : ''}">
            <span>Казна А.И.М.</span><b>${money(s.cash)}</b>
            <em>за месяц: <i class="${plan.net < 0 ? 'bad' : 'ok'}">${money(plan.net, true)}</i>${d ? ` · первое число — ${dLong(nextFirst(d))}` : ''}</em>
        </div>
        ${al.length ? `${h.sec('Нужна директор', String(al.length))}<div class="ar-list">${al.slice(0, 5).map(a => alertCard(a, h)).join('')}</div>` : ''}
        ${mine.length ? `${h.sec('👑 Директор лично', String(mine.length))}<div class="ar-list">${mine.slice(0, 4).map(missionCard).join('')}</div>` : ''}
        ${h.sec('В поле', String(live.length))}${live.length ? `<div class="ar-list">${live.map(missionCard).join('')}</div>` : h.empty('Никто не уехал. Доска ждёт.')}
        ${h.sec('На доске', `<button class="ar-link" data-aact="hqTab" data-v="ms">все</button>`)}${board.length ? `<div class="ar-list">${board.map(missionCard).join('')}</div>` : h.empty('Доска пуста.')}
        ${h.sec('Предложения', `<button class="ar-link" data-aact="hqTab" data-v="cs">все</button>`)}${offers.length ? `<div class="ar-list">${offers.slice(0, 2).map(contractCard).join('')}</div>` : h.empty('Пока никто не звонил.')}
        <div class="ar-row wrap">${h.btn('hqAI', `${h.ic('sparkles')} Арт: работа на неделю`, '', 'wide')}${h.btn('hqNew', `${h.ic('plus')} Своя задача`, '', 'ghost')}</div>
        ${s.news.length ? `${h.sec('Сводка')}<div class="ar-feed">${s.news.slice(0, 6).map(n => `<div class="ar-fd ${n.cls === 'bad' ? 'warn' : n.cls === 'warn' ? 'init' : 'sys'}"><span>${esc(dLong(n.d))}</span><p>${esc(n.t)}</p></div>`).join('')}</div>` : ''}`;
}
function alertCard(a, h) {
    const m = a.mid ? missionById(a.mid) : null;
    if (a.kind === 'snag' && m?.snag) {
        const s = Q.SNAGS.find(x => x.id === m.snag.id);
        return `<div class="ar-card hq-alert"><p>⚠ ${esc(a.t)}</p><div class="ar-row wrap">${(s?.opts || []).map(o => h.btn('hqSnag', esc(o[1]), `data-id="${esc(m.id)}" data-v="${esc(o[0])}"`, `sm ${o[0] === 'wait' ? 'ghost' : ''}`)).join('')}</div></div>`;
    }
    if (a.kind === 'missed' && m) return `<div class="ar-card hq-alert"><p>👑 ${esc(a.t)}</p><div class="ar-row wrap">${['great', 'ok', 'part', 'fail'].map(o => h.btn('hqPlayed', Q.OUTS[o].name, `data-id="${esc(m.id)}" data-v="${o}"`, 'sm')).join('')}${h.btn('hqDice', '🎲 за кадром', `data-id="${esc(m.id)}"`, 'sm ghost')}</div></div>`;
    return `<div class="ar-card hq-alert"><p>${a.kind === 'cash' ? '💸' : a.kind === 'patent' ? '⚖' : '⚠'} ${esc(a.t)}</p><div class="ar-row">${a.pid ? h.btn('hqGo', 'Открыть', `data-v="t" data-id="${esc(a.pid)}"`, 'sm') : ''}${h.btn('hqAlertOk', 'Понятно', `data-id="${esc(a.id)}"`, 'sm ghost')}</div></div>`;
}

function missionsTab(h) {
    const s = H();
    const f = V.mf;
    const list = s.missions.filter(m => (f === 'board' ? m.status === 'board' && !m.hedy : f === 'live' ? m.status === 'live' : f === 'hedy' ? (m.hedy && ['board', 'set', 'wait'].includes(m.status)) : ['done', 'fail'].includes(m.status)));
    return `<div class="ar-seg">${[['board', 'Доска'], ['live', 'В поле'], ['hedy', '👑 Директор'], ['arch', 'Архив']].map(([v, l]) => `<button class="${f === v ? 'on' : ''}" data-aact="hqMf" data-v="${v}">${l}</button>`).join('')}</div>
        ${list.length ? `<div class="ar-list">${list.slice(0, 40).map(missionCard).join('')}</div>` : h.empty(f === 'board' ? 'Пусто — Арт подкинет работу, или «Своя задача».' : 'Пусто.')}
        <div class="ar-row wrap">${h.btn('hqAI', `${h.ic('sparkles')} Арт: работа на неделю`, '', 'wide')}${h.btn('hqNew', `${h.ic('plus')} Своя`, '', 'ghost')}</div>`;
}

function missionView(h) {
    const m = missionById(V.id);
    if (!m) return h.empty('Миссии нет.');
    const K = Q.kindOf(m.kind);
    const s = H();
    const c = m.contract ? contractById(m.contract) : null;
    let act = '';
    if (m.status === 'board' && !m.hedy) {
        const avail = s.staff.filter(x => !has(x, 'base'));
        const tm = teamMods(m, V.pick);
        act = `${h.sec('Кто поедет', `${V.pick.length} выбрано`)}
            <div class="hq-team">${avail.map(x => staffRow(x, V.pick.includes(x.id), m)).join('')}</div>
            ${V.pick.length ? `${h.sec('Шансы')}${oddsBar(tm.total)}<div class="hq-mods">${tm.mods.map(x => `<span class="${x.v > 0 ? 'ok' : x.v < 0 ? 'bad' : ''}">${esc(x.t)} <b>${x.v >= 0 ? '+' : ''}${x.v}</b></span>`).join('')}<span><b>итого ${tm.total >= 0 ? '+' : ''}${tm.total}</b> к d20</span></div>${tm.warn.map(w => `<p class="hq-warn">⚠ ${esc(w)}</p>`).join('')}` : ''}
            <div class="ar-row wrap">${h.btn('hqStart', `🚀 Отправить${m.cost ? ` (${money(m.cost)})` : ''}`, `data-id="${esc(m.id)}"`, 'primary wide')}${c?.strings?.includes('noenh') ? '' : h.btn('hqHedy', '👑 Хеди лично', `data-id="${esc(m.id)}"`, 'ghost')}</div>
            <div class="ar-row">${h.btn('hqDrop', 'Убрать с доски', `data-id="${esc(m.id)}"`, 'sm ghost danger')}</div>`;
    } else if (m.status === 'board' && m.hedy) {
        act = `<p class="hq-warn">👑 Без директора тут не обойдутся: это сцена для чата. Назначь день — он встанет в календарь Life, и модель будет знать, что Хеди ждут.</p>
            <div class="ar-row wrap">${h.btn('hqHedy', '📅 Назначить день', `data-id="${esc(m.id)}"`, 'primary wide')}${h.btn('hqDice', '🎲 Отыграть за кадром', `data-id="${esc(m.id)}"`, 'ghost')}</div>
            <div class="ar-row">${h.btn('hqDrop', 'Отказаться', `data-id="${esc(m.id)}"`, 'sm ghost danger')}</div>`;
    } else if (m.status === 'set' || m.status === 'wait') {
        act = `<div class="ar-panel"><p>👑 ${esc(dLong(m.date))}${m.time ? `, ${esc(m.time)}` : ''} — ${esc(m.where)}</p><p class="ar-mute small">Сыграй это в чате. Как вышло — отметь здесь (или кубик за кадром).</p></div>
            <div class="ar-row wrap">${['great', 'ok', 'part', 'fail'].map(o => h.btn('hqPlayed', Q.OUTS[o].name, `data-id="${esc(m.id)}" data-v="${o}"`, 'sm')).join('')}</div>
            <div class="ar-row wrap">${h.btn('hqDice', '🎲 За кадром', `data-id="${esc(m.id)}"`, 'ghost')}${h.btn('hqHedy', '📅 Другой день', `data-id="${esc(m.id)}"`, 'ghost')}</div>`;
    } else if (m.status === 'live') {
        const sn = m.snag ? Q.SNAGS.find(x => x.id === m.snag.id) : null;
        act = `<div class="ar-panel"><p>${m.team.map(x => esc(staffById(x)?.name)).join(', ')}</p><p class="ar-mute small">ушли ${dLong(m.start)} · вернутся ${dLong(m.end)}</p>${oddsBar(teamMods(m, m.team).total)}</div>
            ${sn ? `<div class="ar-card hq-alert"><p>⚠ ${esc(sn.t)}</p><div class="ar-row wrap">${sn.opts.map(o => h.btn('hqSnag', esc(o[1]), `data-id="${esc(m.id)}" data-v="${esc(o[0])}"`, 'sm')).join('')}</div></div>` : ''}
            <div class="ar-row">${h.btn('hqAbort', 'Отозвать группу', `data-id="${esc(m.id)}"`, 'sm ghost danger')}</div>`;
    } else {
        const O = Q.OUTS[m.out] || Q.OUTS.fail;
        act = `<div class="ar-panel hq-out ${O.cls}"><b>${esc(O.name)}</b>${m.roll?.r ? `<span>кубик ${m.roll.r} ${m.roll.mod >= 0 ? '+' : '−'} ${Math.abs(m.roll.mod)} = ${m.roll.total}</span>` : '<span>сыграно в чате</span>'}<p>${esc(m.line || '')}</p></div>
            ${m.roll?.mods ? `<div class="hq-mods">${m.roll.mods.map(x => `<span class="${x.v > 0 ? 'ok' : x.v < 0 ? 'bad' : ''}">${esc(x.t)} <b>${x.v >= 0 ? '+' : ''}${x.v}</b></span>`).join('')}</div>` : ''}
            ${m.report ? `<div class="ar-panel"><p>${esc(m.report)}</p></div>` : ''}
            <div class="ar-row wrap">${h.btn('hqReport', `${h.ic('sparkles')} ${m.report ? 'Отчёт заново' : 'Отчёт Арта'}`, `data-id="${esc(m.id)}"`, '')}${h.btn('hqScene', `${h.ic('message')} В сцену`, `data-id="${esc(m.id)}"`, 'ghost')}</div>`;
    }
    return `<div class="ar-panel hq-mhead"><div class="ar-card-h"><span class="hq-k big">${K.ico}</span><b>${esc(m.name)}</b><span class="ar-chip ${stCls(m.status)}">${esc(ST_NAME[m.status] || m.status)}</span></div>
            <p>${esc(m.goal)}</p>
            <div class="hq-facts"><span>📍 ${esc(m.where)}</span><span>${K.ico} ${esc(K.name)}</span><span>сложность ${pips(m.diff)}</span><span>риск ${pips(m.risk)}</span><span>⏱ ${m.days} дн</span>${m.cost ? `<span>💸 ${money(m.cost)}</span>` : ''}${m.reward ? `<span>💰 ${money(m.reward)}</span>` : ''}${m.deadline ? `<span>⌛ до ${dm(m.deadline)}</span>` : ''}${m.size ? `<span>👥 от ${m.size}</span>` : ''}</div>
            <div class="hq-need">нужно: ${m.need.map(k => `<span>${Q.skillIco(k)} ${esc(Q.skillName(k))}</span>`).join('')}</div>
            <div class="ar-card-s">${clientChip(m.client)}${c ? ` · контракт «${esc(c.title)}»` : ''}</div></div>
        ${act}
        ${m.log.length ? `${h.sec('Журнал')}<div class="ar-log">${m.log.slice(0, 8).map(l => `<div class="ar-lg"><span>${esc(dLong(l.d))}</span><p>${esc(l.t)}</p></div>`).join('')}</div>` : ''}`;
}

function contractsTab(h) {
    const s = H();
    const f = V.cf;
    const list = s.contracts.filter(c => (f === 'offer' ? c.status === 'offer' : f === 'active' ? c.status === 'active' : !['offer', 'active'].includes(c.status)));
    const rep = Q.CLIENTS.map(c => `<span class="hq-rep"><b>${c.ico}</b>${esc(c.name.split(' ')[0])}${barMini(s.rep[c.id], s.rep[c.id] < 30 ? 'bad' : '')}<i>${s.rep[c.id]}</i></span>`).join('');
    return `<div class="ar-seg">${[['offer', 'Предложения'], ['active', 'Идут'], ['arch', 'Архив']].map(([v, l]) => `<button class="${f === v ? 'on' : ''}" data-aact="hqCf" data-v="${v}">${l}</button>`).join('')}</div>
        ${list.length ? `<div class="ar-list">${list.slice(0, 30).map(contractCard).join('')}</div>` : h.empty(f === 'offer' ? 'Новых предложений нет — раз в десять дней кто-нибудь звонит, или «Арт: работа на неделю».' : 'Пусто.')}
        ${h.sec('Доверие заказчиков')}<div class="hq-reps">${rep}</div>`;
}
function contractView(h) {
    const c = contractById(V.id);
    if (!c) return h.empty('Контракта нет.');
    const cl = Q.clientById(c.client);
    const ms = c.missions.map(missionById).filter(Boolean);
    return `<div class="ar-panel"><div class="ar-card-h"><span class="hq-k big">${cl?.ico || '📄'}</span><b>${esc(c.title)}</b><span class="ar-chip ${stCls(c.status)}">${esc(ST_NAME[c.status] || c.status)}</span></div>
            <div class="ar-card-s">${esc(cl?.name || '')} · ${esc(cl?.who || '')}${cl?.note ? ` · ${esc(cl.note)}` : ''}</div>
            <p>${esc(c.pitch)}</p>
            <div class="hq-facts"><span>💰 <b>${money(c.sum)}</b></span><span>аванс ${Math.round(c.adv * 100)}% = ${money(c.sum * c.adv)}</span><span>⌛ срок ${dLong(c.due)}</span>${c.status === 'offer' ? `<span>ждут ответа до ${dLong(c.until)}</span>` : ''}${c.paid ? `<span>получено ${money(c.paid)}</span>` : ''}</div></div>
        ${c.strings.length ? `${h.sec('Условия')}<div class="ar-list">${c.strings.map(s => `<div class="ar-fd init"><span>${esc(Q.STRINGS[s]?.fx || '')}</span><p>⛓ ${esc(Q.STRINGS[s]?.t || s)}</p></div>`).join('')}</div>` : ''}
        ${h.sec('Задачи')}${ms.length ? `<div class="ar-list">${ms.map(missionCard).join('')}</div>` : `<div class="ar-list">${c.specs.map(sp => `<div class="ar-card"><div class="ar-card-h"><span class="hq-k">${Q.kindOf(sp.kind).ico}</span><b>${esc(sp.name)}</b>${sp.hedy ? '<span class="ar-chip warn">👑</span>' : ''}</div><div class="ar-card-s">${esc(sp.where)} · ${pips(sp.diff)} · ${sp.days} дн · риск ${sp.risk}</div><p>${esc(sp.goal)}</p></div>`).join('')}</div>`}
        ${c.status === 'offer' ? `<div class="ar-row wrap">${h.btn('hqSign', '✍ Подписать', `data-id="${esc(c.id)}"`, 'primary wide')}${c.haggled ? '' : h.btn('hqHaggle', '🎲 Торговаться', `data-id="${esc(c.id)}"`, '')}${h.btn('hqDecline', 'Отказать', `data-id="${esc(c.id)}"`, 'ghost danger')}</div><p class="ar-mute small">Торг — кубик: Джек и юристы против заказчика; выйдет +15% или снимут условие, может и разозлить.</p>` : ''}
        ${c.log.length ? `${h.sec('Журнал')}<div class="ar-log">${c.log.slice(0, 8).map(l => `<div class="ar-lg"><span>${esc(dLong(l.d))}</span><p>${esc(l.t)}</p></div>`).join('')}</div>` : ''}`;
}

function peopleTab(h) {
    const s = H();
    const named = s.staff.filter(x => !x.unit);
    const units = s.staff.filter(x => x.unit);
    const ppl = s.staff.reduce((a, x) => a + (x.unit || 1), 0);
    return `<div class="ar-panel hq-cash"><span>Ведомость</span><b>${money(payroll())}</b><em>в месяц · ${ppl} ${plural(ppl, 'человек', 'человека', 'человек')}</em></div>
        ${h.sec('Ядро')}<div class="hq-team">${[Q.HEDY].map(x => `<div class="hq-p hedy"><span class="hq-p-n"><b>👑 ${esc(x.name)}</b><small>${esc(x.note)}</small></span></div>`).join('')}${named.map(x => staffRow(x)).join('')}</div>
        ${h.sec('Группы')}<div class="hq-team">${units.map(x => staffRow(x)).join('')}</div>`;
}
function personView(h) {
    const x = staffById(V.id);
    if (!x || x.id === 'hedy') return h.empty('Нет такого.');
    return `<div class="ar-panel"><div class="ar-card-h"><b>${esc(x.name)}</b><span class="ar-chip ${x.st === 'hurt' ? 'bad' : x.st === 'mission' ? 'warn' : 'ok'}">${esc(stName(x))}</span></div>
            <div class="ar-card-s">${esc(x.post)}${x.unit ? ` · ${x.unit} чел.` : ''}</div>${x.note ? `<p>${esc(x.note)}</p>` : ''}
            <div class="hq-skills">${Q.SKILLS.map(([k, n, i]) => `<span><em>${i} ${esc(n)}</em>${barMini(skillOf(x, k) * 20)}<b>${skillOf(x, k)}</b></span>`).join('')}</div>
            <div class="hq-skills"><span><em>усталость</em>${barMini(x.fat, x.fat >= 70 ? 'bad' : '')}<b>${x.fat}</b></span><span><em>боевой дух</em>${barMini(x.mor, x.mor < 35 ? 'bad' : '')}<b>${x.mor}</b></span><span><em>опыт</em>${barMini(x.xp * 25)}<b>${x.xp}/4</b></span></div>
            <div class="hq-facts"><span>💵 ${money(x.sal)} в месяц</span><span>операций: ${x.done}</span></div></div>
        <div class="ar-row wrap">${h.btn('hqBonus', '🎁 Премия', `data-id="${esc(x.id)}"`, '')}${x.st === 'free' && !has(x, 'base') ? h.btn('hqLeave', '🏖 Отпуск 7 дней', `data-id="${esc(x.id)}"`, '') : ''}${h.btn('hqSal', '✎ Зарплата', `data-id="${esc(x.id)}"`, 'ghost')}</div>
        ${x.log.length ? `${h.sec('Послужной')}<div class="ar-log">${x.log.slice(0, 10).map(l => `<div class="ar-lg"><span>${esc(dLong(l.d))}</span><p>${esc(l.t)}</p></div>`).join('')}</div>` : ''}`;
}

function cashTab(h) {
    const s = H();
    const plan = monthPlan();
    return `<div class="ar-panel hq-cash${s.cash < 0 ? ' bad' : ''}"><span>Казна А.И.М.</span><b>${money(s.cash)}</b><em>первое число: <i class="${plan.net < 0 ? 'bad' : 'ok'}">${money(plan.net, true)}</i></em></div>
        ${h.sec('Каждый месяц')}<div class="hq-lines">${plan.lines.map((l, i) => `<div class="${l.sum < 0 ? 'out' : 'in'}"><span>${esc(l.t)}</span><b>${money(l.sum, true)}</b>${i > 0 && s.flows.find(f => f.t + (f.dice ? ' · кубик' : '') === l.t) ? `<button class="ar-link" data-aact="hqFlow" data-v="${esc(s.flows.find(f => f.t + (f.dice ? ' · кубик' : '') === l.t).id)}">✎</button>` : ''}</div>`).join('')}
            <div class="sum"><span>Итого за месяц</span><b>${money(plan.net, true)}</b></div></div>
        <div class="ar-row wrap">${h.btn('hqMoney', '＋ Доход / расход', '', '')}${h.btn('hqCashSet', '✎ Касса', '', 'ghost')}</div>
        ${h.sec('Движение денег')}${s.ledger.length ? `<div class="hq-ledger">${s.ledger.slice(0, 40).map(l => `<div><span>${esc(dm(l.d))}</span><p>${esc(l.t)}</p><b class="${l.sum < 0 ? 'bad' : 'ok'}">${money(l.sum, true)}</b></div>`).join('')}</div>` : h.empty('Пока пусто. Первое число — зарплаты и счета.')}`;
}

function patentsTab(h) {
    const s = H();
    let lab = [];
    try { lab = C.labList().filter(p => p.stage >= 4 && !p.dead && !s.patents.some(x => C.norm(x.name) === C.norm(p.name))); } catch { /* */ }
    const royalty = s.patents.filter(p => p.lic).reduce((a, p) => a + num(p.roy), 0);
    return `<div class="ar-panel hq-cash"><span>Патенты · Stark Industries</span><b>${s.patents.filter(p => ['granted', 'secret'].includes(p.st)).length} / ${s.patents.length}</b><em>роялти в казну: ${money(royalty)} в месяц</em></div>
        ${s.patents.length ? `<div class="ar-list">${s.patents.map(p => `<button class="ar-card" data-aact="hqGo" data-v="t" data-id="${esc(p.id)}"><div class="ar-card-h"><b>${esc(p.name)}</b><span class="ar-chip ${p.st === 'granted' ? 'ok' : p.st === 'dispute' || p.st === 'denied' ? 'bad' : p.st === 'secret' ? 'warn' : ''}">${esc(PST_NAME[p.st] || p.st)}</span></div><div class="ar-steps">${Q.PSTAGES.map((n, i) => `<span class="${i < p.stage ? 'done' : i === p.stage ? 'cur' : ''}"><b></b>${esc(n)}</span>`).join('')}</div><div class="ar-card-s">${esc(Q.PFIELDS[p.field]?.name || '')} · ${esc(p.inv.join(', '))}${p.next && ['filed', 'exam'].includes(p.st) ? ` · дальше ${dm(p.next)}` : ''}${p.lic ? ` · ${money(p.roy)}/мес` : ''}</div></button>`).join('')}</div>` : h.empty('Патентов пока нет. Готовые изобретения из лабы — в заявки.')}
        ${lab.length ? `${h.sec('Готово в лабе — можно патентовать')}<div class="ar-row wrap">${lab.slice(0, 12).map(p => `<button class="ar-chip" data-aact="hqPatLab" data-v="${esc(p.name)}" data-f="${esc(p.field || '')}">＋ ${esc(p.name)}</button>`).join('')}</div>` : ''}
        <div class="ar-row">${h.btn('hqPatNew', '＋ Своё изобретение', '', 'ghost')}</div>
        <p class="ar-mute small">Заявка → через ${Q.EXAM_DAYS} дней экспертиза → через ${Q.RULE_DAYS} — решение (кубик: новизна поля, юристы, Тони в соавторах +2). Бывает спор с конкурентом (суд), отказ (апелляция) и секретный режим (тогда выкупает Пентагон). Лицензию Stark Industries подписывает Пеппер.</p>`;
}
const PST_NAME = { draft: 'черновик', filed: 'заявка', exam: 'экспертиза', granted: 'выдан', denied: 'отказ', dispute: 'спор', secret: 'секретный' };
function patentView(h) {
    const p = patentById(V.id);
    if (!p) return h.empty('Патента нет.');
    return `<div class="ar-panel"><div class="ar-card-h"><b>${esc(p.name)}</b><span class="ar-chip">${esc(PST_NAME[p.st] || p.st)}</span></div>
            <div class="ar-steps">${Q.PSTAGES.map((n, i) => `<span class="${i < p.stage ? 'done' : i === p.stage ? 'cur' : ''}"><b></b>${esc(n)}</span>`).join('')}</div>
            <div class="hq-facts"><span>${esc(Q.PFIELDS[p.field]?.name || '')}</span><span>авторы: ${esc(p.inv.join(', '))}</span><span>доля Хеди ${p.split}% / SI ${100 - p.split}%</span>${p.next && ['filed', 'exam'].includes(p.st) ? `<span>следующий шаг ${dLong(p.next)}</span>` : ''}${p.lic ? `<span>💰 ${money(p.roy)} в месяц</span>` : ''}${p.rival ? `<span>⚖ ${esc(p.rival)}</span>` : ''}</div></div>
        <div class="ar-row wrap">
            ${['draft', 'denied'].includes(p.st) ? h.btn('hqPatFile', `📨 ${p.st === 'denied' ? 'Апелляция' : 'Подать'} (${money(Q.FILE_FEE)})`, `data-id="${esc(p.id)}"`, 'primary wide') : ''}
            ${p.st === 'dispute' ? h.btn('hqPatSue', '⚖ Суд', `data-id="${esc(p.id)}"`, 'primary wide') : ''}
            ${p.st === 'granted' && !p.lic ? h.btn('hqPatLic', '✍ Лицензия Stark Industries', `data-id="${esc(p.id)}"`, 'primary wide') : ''}
            ${h.btn('hqPatEdit', '✎ Авторы и доля', `data-id="${esc(p.id)}"`, 'ghost')}${['draft', 'denied'].includes(p.st) ? h.btn('hqPatDel', 'Удалить', `data-id="${esc(p.id)}"`, 'ghost danger') : ''}
        </div>
        ${p.log.length ? `${h.sec('Журнал')}<div class="ar-log">${p.log.slice(0, 10).map(l => `<div class="ar-lg"><span>${esc(dLong(l.d))}</span><p>${esc(l.t)}</p></div>`).join('')}</div>` : ''}`;
}

// ───────────── тапы ─────────────

/** name — data-aact (hq…); ctx: { after, form, run }. true — обработано. */
export async function act(name, el, { after, form, run }) {
    const id = el.dataset.id;
    const v = el.dataset.v;
    const d = today();
    const toast = (k, t) => C.toast(k, esc(t));
    switch (name) {
        case 'hqTab': go(v); after(); return true;
        case 'hqBack': { const t = V.tab; go(t === 'm' ? 'ms' : t === 'c' ? 'cs' : t === 'p' ? 'ppl' : t === 't' ? 'pat' : 'home'); after(); return true; }
        case 'hqGo': go(v, id); after(); return true;
        case 'hqMf': V.mf = v; after(); return true;
        case 'hqCf': V.cf = v; after(); return true;
        case 'hqPick': { V.pick = V.pick.includes(id) ? V.pick.filter(x => x !== id) : [...V.pick, id]; after(); return true; }
        case 'hqStart': {
            const m = missionById(id);
            if (!m) return true;
            const r = startMission(m, V.pick, d);
            if (!r.ok) { toast('warning', r.why); return true; }
            toast('success', `«${m.name}»: ушли — вернутся ${dLong(m.end)}`);
            V.pick = [];
            after();
            return true;
        }
        case 'hqHedy': {
            const m = missionById(id);
            if (!m) return true;
            form('👑 Директор лично', [{ k: 'date', label: 'Когда (ГГГГ-ММ-ДД)', value: m.date || d }, { k: 'time', label: 'Во сколько (необязательно)', value: m.time || '', ph: '10:00' }], (vals) => {
                const r = setHedy(m, vals.date, vals.time);
                if (!r.ok) { toast('warning', r.why); return false; }
                toast('success', `«${m.name}» — ${dLong(m.date)}: в календаре Life, модель будет знать`);
                after();
                return true;
            });
            return true;
        }
        case 'hqPlayed': { const m = missionById(id); if (!m) return true; for (const a of H().alerts) if (a.mid === m.id) a.done = true; resolve(m, d || m.date, v); toast('success', `«${m.name}»: ${Q.OUTS[v].name.toLowerCase()}`); after(); return true; }
        case 'hqDice': { const m = missionById(id); if (!m) return true; m.hedy = true; for (const a of H().alerts) if (a.mid === m.id) a.done = true; const o = resolve(m, d || m.date || ''); toast(Q.OUTS[o].cls === 'bad' ? 'warning' : 'success', `«${m.name}»: ${Q.OUTS[o].name.toLowerCase()} (кубик ${m.roll.r})`); go('m', m.id); after(); return true; }
        case 'hqDrop': { const m = missionById(id); if (!m) return true; if (m.contract && !confirm('Это задача контракта — без неё контракт провалится. Убрать?')) return true; m.status = 'fail'; m.out = 'fail'; m.line = 'Отказались.'; m.ended = d; if (m.contract) checkContract(contractById(m.contract), d); go('ms'); after(); return true; }
        case 'hqAbort': { const m = missionById(id); if (!m || !confirm(`Отозвать группу с «${m.name}»? Миссия будет провалена.`)) return true; abort(m, d); after(); return true; }
        case 'hqSnag': { const m = missionById(id); if (!m) return true; const t = answerSnag(m, v, d); if (t) toast('info', t); after(); return true; }
        case 'hqAlertOk': { const a = H().alerts.find(x => x.id === id); if (a) a.done = true; after(); return true; }
        case 'hqReport': { const m = missionById(id); if (!m) return true; await run(`hqr:${id}`, () => report(m)); after(); return true; }
        case 'hqScene': {
            const m = missionById(id);
            if (!m) return true;
            C.arm('hq', `[Штаб А.И.М.: по связи — итоги «${m.name}» (${m.where}): ${Q.OUTS[m.out]?.name.toLowerCase()}. ${m.report || m.line} Пусть это всплывёт в сцене к месту — докладом Арта или звонком.]`);
            toast('success', 'Уйдёт в следующий ответ');
            after();
            return true;
        }
        case 'hqAI': { await run('hqai', async () => { const n = await aiOffers(); toast('success', n ? `Арт принёс работу: ${n}` : 'Арт ничего не придумал'); }); after(); return true; }
        case 'hqNew': {
            form('Своя задача', [
                { k: 'name', label: 'Название', ph: 'Проверить склад в Ред-Хуке' },
                { k: 'goal', label: 'Что нужно', type: 'area', ph: '' },
                { k: 'where', label: 'Где', ph: 'Бруклин' },
                { k: 'kind', label: 'Вид', type: 'select', value: 'intel', opts: Object.entries(Q.MKINDS).map(([k, x]) => [k, `${x.ico} ${x.name}`]) },
                { k: 'diff', label: 'Сложность 1–5', value: '3' },
                { k: 'days', label: 'Дней', value: '3' },
                { k: 'risk', label: 'Риск 1–5', value: '2' },
                { k: 'hedy', label: 'Только директор лично?', type: 'select', value: 'no', opts: [['no', 'нет — может группа'], ['yes', 'да — сцена Хеди']] },
            ], (vals) => {
                if (!str(vals.name)) return false;
                const kind = Q.MKINDS[vals.kind] ? vals.kind : 'intel';
                const m = missionFrom({ kind, name: vals.name, goal: vals.goal, where: vals.where || '—', diff: Number(vals.diff) || 3, days: Number(vals.days) || 3, risk: Number(vals.risk) || 2, size: kind === 'talks' ? 0 : 1, cost: 0, reward: [0, 0], need: Q.kindOf(kind).need, hedy: vals.hedy === 'yes', src: 'me' }, { d, reward: 0 });
                addMission(m);
                save();
                go('m', m.id);
                after();
                return true;
            });
            return true;
        }
        case 'hqSign': { const c = contractById(id); if (!c) return true; const r = sign(c, d); if (!r.ok) { toast('warning', r.why); return true; } toast('success', `Подписано: аванс ${money(c.paid)} в казне`); after(); return true; }
        case 'hqHaggle': { const c = contractById(id); if (!c) return true; toast('info', haggle(c)); after(); return true; }
        case 'hqDecline': { const c = contractById(id); if (!c) return true; decline(c); go('cs'); after(); return true; }
        case 'hqBonus': {
            const x = staffById(id);
            if (!x) return true;
            form(`Премия: ${x.name}`, [{ k: 'sum', label: 'Сколько, $', value: x.unit ? '30000' : '5000' }], (vals) => {
                const sum = Math.round(Math.abs(Number(String(vals.sum).replace(/[^\d.]/g, '')) || 0));
                if (!sum) return false;
                ledger(`Премия: ${x.name}`, -sum, 'payroll', d);
                x.mor = clampN(num(x.mor) + Math.min(25, 8 + Math.round(sum / (x.unit ? 6000 : 1500))), 0, 100);
                x.log.unshift({ t: `Премия ${money(sum)}`, d });
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqLeave': { const x = staffById(id); if (!x || x.st !== 'free') return true; x.st = 'leave'; x.until = addDays(d || today(), 7); x.mor = clampN(num(x.mor) + 6, 0, 100); x.log.unshift({ t: 'Отпуск на неделю', d }); save(); after(); return true; }
        case 'hqSal': {
            const x = staffById(id);
            if (!x) return true;
            form(`Зарплата: ${x.name}`, [{ k: 'sal', label: '$ в месяц', value: String(x.sal) }], (vals) => {
                const sal = Math.round(Math.abs(Number(String(vals.sal).replace(/[^\d.]/g, '')) || 0));
                const up = sal > x.sal;
                x.sal = sal;
                x.mor = clampN(num(x.mor) + (up ? 6 : -10), 0, 100);
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqMoney': {
            form('Доход или расход', [{ k: 't', label: 'Что', ph: 'Ремонт квинджета' }, { k: 'sum', label: 'Сумма, $ (расход — с минусом)', ph: '-250000' }], (vals) => {
                const sum = Math.round(Number(String(vals.sum).replace(/[^\d.-]/g, '')) || 0);
                if (!sum || !str(vals.t)) return false;
                ledger(vals.t, sum, sum < 0 ? 'other' : 'income', d);
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqCashSet': {
            form('Касса А.И.М.', [{ k: 'cash', label: 'Сейчас в казне, $', value: String(H().cash) }], (vals) => {
                const cash = Math.round(Number(String(vals.cash).replace(/[^\d.-]/g, '')));
                if (!Number.isFinite(cash)) return false;
                ledger('Касса — пересчёт руками', cash - H().cash, 'other', d);
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqFlow': {
            const f = H().flows.find(x => x.id === v);
            if (!f) return true;
            form(f.t, [{ k: 'sum', label: '$ в месяц (расход — с минусом)', value: String(f.sum) }, { k: 'on', label: 'Идёт?', type: 'select', value: f.on ? 'yes' : 'no', opts: [['yes', 'да'], ['no', 'нет, остановлено']] }], (vals) => {
                const sum = Math.round(Number(String(vals.sum).replace(/[^\d.-]/g, '')));
                if (Number.isFinite(sum)) f.sum = sum;
                f.on = vals.on !== 'no';
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqPatLab': { const p = addPatent({ name: v, field: Q.PFIELD_OF[el.dataset.f] || 'tech', src: 'lab' }); if (p) { go('t', p.id); toast('success', 'Черновик заявки'); } after(); return true; }
        case 'hqPatNew': {
            form('Своё изобретение', [{ k: 'name', label: 'Название', ph: 'Компактный конденсатор «Банка»' }, { k: 'field', label: 'Область', type: 'select', value: 'tech', opts: Object.entries(Q.PFIELDS).map(([k, x]) => [k, x.name]) }, { k: 'inv', label: 'Авторы (через запятую)', value: 'Хеди Барлоу' }], (vals) => {
                const p = addPatent({ name: vals.name, field: vals.field, inv: String(vals.inv || '').split(',').map(x => x.trim()).filter(Boolean), src: 'me' });
                if (!p) return false;
                go('t', p.id); after();
                return true;
            });
            return true;
        }
        case 'hqPatFile': { const p = patentById(id); if (!p) return true; const r = filePatent(p, d); toast(r.ok ? 'success' : 'warning', r.ok ? `Подано: экспертиза с ${dLong(p.next)}` : r.why); after(); return true; }
        case 'hqPatSue': { const p = patentById(id); if (!p) return true; toast('info', suePatent(p, d)); after(); return true; }
        case 'hqPatLic': { const p = patentById(id); if (!p) return true; toast('info', licensePatent(p)); after(); return true; }
        case 'hqPatEdit': {
            const p = patentById(id);
            if (!p) return true;
            form(p.name, [{ k: 'inv', label: 'Авторы (через запятую)', value: p.inv.join(', ') }, { k: 'split', label: 'Доля Хеди, % (остальное — Stark Industries)', value: String(p.split) }], (vals) => {
                p.inv = String(vals.inv || '').split(',').map(x => x.trim()).filter(Boolean);
                p.split = clampN(vals.split, 0, 100);
                save(); after();
                return true;
            });
            return true;
        }
        case 'hqPatDel': { const p = patentById(id); if (!p || !confirm(`Удалить «${p.name}»?`)) return true; H().patents = H().patents.filter(x => x !== p); go('pat'); after(); return true; }
        default: return false;
    }
}

/** Подпись плитки на рабочем столе. */
export function tileSub() {
    try {
        const s = H();
        if (!s.seeded) return 'миссии, контракты, казна';
        const live = s.missions.filter(m => m.status === 'live').length;
        const al = alerts().length;
        return `${money(s.cash)}${live ? ` · в поле ${live}` : ''}${al ? ` · ⚠ ${al}` : ''}`;
    } catch { return ''; }
}
