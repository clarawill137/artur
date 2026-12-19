// 0.8 — Штаб А.И.М.: доска, отправка и кубик, осложнения, «директор лично», контракты, зарплаты первого числа,
// патенты Stark Industries, заметка модели, календарь Life, дедуп операций. node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

let date = '21.12.2024';
const ctx = { chat: [], chatMetadata: {}, extensionSettings: {}, name1: 'Hedy Barlow', saveMetadataDebounced() {}, saveSettingsDebounced() {} };
globalThis.SillyTavern = { getContext: () => ctx };
globalThis.window = {};
globalThis.toastr = { info() {}, success() {}, warning() {}, error() {} };
const C = await import('../core.js');
const Q = await import('../hqdata.js');
const HQ = await import('../hq.js');
let model = null;
C.setApi({
    worldState: () => ({ timestamp: { story_date: date, story_time: '10:00' }, scene: { location: 'Манхэттен' } }),
    parseDate: (s) => { const m = String(s).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; },
    lastAiIndex: () => 5, canonName: (n) => n, sameName: (a, b) => a === b, hasChat: () => true, updatePrompt() {},
    askJson: async () => model, askModel: async () => 'Отчёт Арта.', horaeEvents: () => [],
});
const set = (d) => { const [y, m, dd] = d.split('-'); date = `${dd}.${m}.${y}`; };
const reset = () => { ctx.chatMetadata = {}; set('2024-12-21'); };

test('эпоха А.И.М., первый день: доска, предложения, ведомость', () => {
    reset();
    assert.equal(C.era().id, 'aim');
    assert.equal(HQ.tick('normal'), 0);
    const h = HQ.H();
    assert.ok(h.seeded);
    assert.ok(h.missions.length >= 4, 'на доске есть работа');
    assert.ok(h.missions.some(m => m.hedy && m.tpl === 'pepper'), 'встреча с Пеппер — только директор');
    assert.equal(h.contracts.filter(c => c.status === 'offer').length, 2);
    assert.equal(h.cash, Q.START_CASH);
    assert.ok(HQ.payroll() > 1e6 && HQ.payroll() < 2e6, `ведомость ${HQ.payroll()}`);
    assert.ok(HQ.monthPlan().net < 0, 'без контрактов А.И.М. в минусе — нужна работа');
    assert.equal(HQ.money(14800000), '$14,8 млн');
    assert.equal(HQ.money(100000000), '$100 млн');
    assert.equal(HQ.money(2000000), '$2 млн');
    assert.equal(HQ.money(-820000, true), '−$820 тыс.');
});

test('отправка: состав, шансы, проверки, кубик в конце срока, люди возвращаются', () => {
    reset();
    HQ.tick('normal');
    const m = HQ.addMission(HQ.missionFrom(Q.tplById('chitauri'), { client: 'dc', d: HQ.today() }));
    m.diff = 3; m.days = 3; m.risk = 1;
    let r = HQ.startMission(m, ['guard'], HQ.today());
    assert.equal(r.ok, false, 'охрана баз в поле не ездит');
    r = HQ.startMission(m, ['hedy'], HQ.today());
    assert.equal(r.ok, false);
    const tm = HQ.teamMods(m, ['elena', 'cyberteam']);
    assert.ok(tm.mods.some(x => /Поле: 5 против 3/.test(x.t)));
    const o = HQ.odds(tm.total);
    assert.equal(o.great + o.ok + o.part + o.fail + o.cata, 100);
    const cash = HQ.H().cash;
    r = HQ.startMission(m, ['elena', 'cyberteam'], HQ.today());
    assert.ok(r.ok);
    assert.equal(HQ.H().cash, cash - m.cost);
    assert.equal(HQ.staffById('elena').st, 'mission');
    assert.equal(HQ.startMission(HQ.addMission(HQ.missionFrom(Q.tplById('server'), { d: HQ.today() })), ['elena'], HQ.today()).ok, false, 'занятого не отправить');
    const notes = HQ.notes(C.era()).join('\n');
    assert.match(notes, /Элена Каррера/);
    assert.match(notes, /на базе и в сценах их нет/);
    // свайп не двигает время
    set('2024-12-25');
    assert.equal(HQ.tick('swipe'), 0);
    assert.equal(m.status, 'live');
    // осложнение — отвечаем; не ответила к сроку — «пусть справляются»
    m.snag = null;
    HQ.tick('normal');
    if (m.status === 'live') HQ.resolve(m);
    assert.ok(['done', 'fail'].includes(m.status));
    assert.ok(m.out && Q.OUTS[m.out]);
    assert.ok(['free', 'hurt'].includes(HQ.staffById('elena').st));
    assert.ok(HQ.staffById('elena').fat > 10, 'устала');
    assert.ok(m.line.length > 5);
});

test('Земо без сопровождения и Айрис на риск — поправки и предупреждения', () => {
    reset();
    HQ.tick('normal');
    const m = HQ.missionFrom(Q.tplById('defector'), { d: HQ.today() });
    m.risk = 4;
    const a = HQ.teamMods(m, ['zemo', 'iris']);
    assert.ok(a.mods.some(x => /Земо без сопровождения/.test(x.t) && x.v === -2));
    assert.ok(a.warn.some(w => /Айрис/.test(w)));
    const b = HQ.teamMods(m, ['zemo', 'jack']);
    assert.ok(!b.mods.some(x => /без сопровождения/.test(x.t)));
    // Рамлоу гоняет «Альфу»: +1 к полю и бою
    assert.equal(HQ.skillOf(HQ.staffById('alpha'), 'field'), 5);
    HQ.staffById('rumlow').st = 'hurt';
    assert.equal(HQ.skillOf(HQ.staffById('alpha'), 'field'), 4);
});

test('осложнение: ответ меняет поправку и деньги; «Хеди лично» превращает в сцену', () => {
    reset();
    HQ.tick('normal');
    const m = HQ.addMission(HQ.missionFrom(Q.tplById('server'), { d: HQ.today() }));
    HQ.startMission(m, ['elena', 'alpha'], HQ.today());
    m.snag = { id: 'intel', t: 'x', d: HQ.today() };
    const cash = HQ.H().cash;
    HQ.answerSnag(m, 'send');
    assert.equal(m.mod, 1);
    assert.equal(HQ.H().cash, cash - 180000);
    m.snag = { id: 'intel', t: 'x', d: HQ.today() };
    HQ.answerSnag(m, 'hedy');
    assert.equal(m.status, 'set');
    assert.equal(m.team[0], 'hedy');
    assert.ok(m.team.includes('elena'), 'группа ждёт её на месте');
    HQ.resolve(m, HQ.today(), 'ok');
    assert.equal(m.status, 'done');
    assert.equal(HQ.staffById('elena').st === 'mission', false, 'группа вернулась вместе с ней');
});

test('директор лично: дата в календаре, заметка «сегодня», сыграно; пропустила — ждёт отметки', () => {
    reset();
    HQ.tick('normal');
    const m = HQ.H().missions.find(x => x.tpl === 'pepper');
    assert.equal(HQ.startMission(m, ['jack'], HQ.today()).ok, false, 'только директор');
    assert.equal(HQ.setHedy(m, '2024-12-23', '11:00').ok, true);
    const ev = HQ.calEvents('2024-12-20', '2025-01-05');
    assert.ok(ev.some(e => e.d === '2024-12-23' && /Пеппер/.test(e.title) && e.time === '11:00'));
    assert.ok(ev.some(e => e.d === '2025-01-01' && /зарплаты/.test(e.title)));
    set('2024-12-22');
    HQ.tick('normal');
    assert.match(HQ.notes(C.era()).join('\n'), /Завтра директора лично ждут: «Пеппер: бюджет на год»/);
    set('2024-12-23');
    HQ.tick('normal');
    assert.match(HQ.notes(C.era()).join('\n'), /Сегодня директора лично ждут/);
    const before = HQ.H().flows.find(f => f.id === 'si').sum;
    HQ.resolve(m, HQ.today(), 'great');
    assert.equal(m.status, 'done');
    assert.ok(HQ.H().flows.find(f => f.id === 'si').sum > before, 'Пеппер подняла долю');
    const m2 = HQ.addMission(HQ.missionFrom(Q.tplById('ross'), { d: HQ.today() }));
    HQ.setHedy(m2, '2024-12-24');
    set('2024-12-27');
    HQ.tick('normal');
    assert.equal(m2.status, 'wait');
    assert.ok(HQ.alerts().some(a => a.kind === 'missed' && a.mid === m2.id));
});

test('контракт: торг, подпись — аванс и задачи; расчёт по итогам; провал с возвратом аванса', () => {
    reset();
    HQ.tick('normal');
    const c = HQ.addOffer(HQ.offerFrom('state', HQ.today()));
    c.strings = ['refund', 'observer'];
    const sum0 = c.sum;
    const res = HQ.haggle(c);
    assert.ok(res.length > 5);
    if (c.status === 'withdrawn') { assert.match(res, /отозвал/); return; }
    assert.equal(HQ.haggle(c), 'Второй раз торговаться не будут');
    const cash = HQ.H().cash;
    assert.ok(HQ.sign(c, HQ.today()).ok);
    assert.equal(HQ.H().cash, cash + Math.round(c.sum * c.adv));
    assert.ok(c.sum >= sum0);
    const ms = c.missions.map(HQ.missionById);
    assert.equal(ms.length, c.specs.length);
    assert.ok(ms.every(m => m.contract === c.id && m.deadline === c.due));
    assert.ok(HQ.teamMods(ms[0], ['jack']).mods.some(x => /наблюдатель/.test(x.t)));
    // все задачи — успех → расчёт
    for (const m of ms) HQ.resolve(m, HQ.today(), 'ok');
    assert.equal(c.status, 'done');
    assert.equal(c.paid, c.sum);
    // второй — провал → возврат аванса
    const c2 = HQ.addOffer(HQ.offerFrom('state', HQ.today()));
    c2.strings = ['refund'];
    HQ.sign(c2, HQ.today());
    const afterSign = HQ.H().cash;
    for (const m of c2.missions.map(HQ.missionById)) HQ.resolve(m, HQ.today(), 'fail');
    assert.equal(c2.status, 'fail');
    assert.equal(HQ.H().cash, afterSign - c2.paid);
});

test('срок контракта вышел — недоделанное проваливается', () => {
    reset();
    HQ.tick('normal');
    const c = HQ.addOffer(HQ.offerFrom('mi6', HQ.today()));
    HQ.sign(c, HQ.today());
    set(HQ.addDays(c.due, 2));
    HQ.tick('normal');
    assert.equal(c.status, 'fail');
});

test('первое число: зарплаты, базы, дивиденды, чёрный бюджет кубиком; минус — кассовый разрыв', () => {
    reset();
    HQ.tick('normal');
    const cash = HQ.H().cash;
    set('2025-01-02');
    HQ.tick('normal');
    const pay = HQ.H().ledger.filter(l => l.d === '2025-01-01');
    assert.ok(pay.some(l => l.cat === 'payroll' && l.sum === -HQ.payroll()));
    assert.ok(pay.some(l => l.cat === 'black' && /кубик/.test(l.t)));
    assert.ok(pay.some(l => /Дивиденды/.test(l.t)));
    assert.ok(HQ.H().cash !== cash);
    HQ.H().cash = -100;
    set('2025-02-01');
    HQ.H().cash = -5e6;
    HQ.tick('normal');
    assert.ok(HQ.alerts().some(a => a.kind === 'cash'));
    assert.match(HQ.notes(C.era()).join('\n'), /касса в минусе/);
});

test('работа идёт сама: раз в неделю — новая задача, раз в 10 дней — предложение', () => {
    reset();
    HQ.tick('normal');
    const n0 = HQ.H().missions.length;
    const c0 = HQ.H().contracts.length;
    set('2025-01-12');
    HQ.tick('normal');
    assert.ok(HQ.H().missions.length > n0);
    assert.ok(HQ.H().contracts.length >= c0);
});

test('патенты: черновик → заявка → экспертиза → решение; суд; лицензия Пеппер; роялти первого числа', () => {
    reset();
    HQ.tick('normal');
    const p = HQ.addPatent({ name: 'Банка для лишнего', field: 'energy', inv: ['Хеди Барлоу', 'Тони Старк'] });
    assert.equal(HQ.addPatent({ name: 'банка для лишнего' }), null, 'дубль');
    const cash = HQ.H().cash;
    assert.ok(HQ.filePatent(p, HQ.today()).ok);
    assert.equal(HQ.H().cash, cash - Q.FILE_FEE);
    set(HQ.addDays('2024-12-21', Q.EXAM_DAYS + 1));
    HQ.tick('normal');
    assert.equal(p.st, 'exam');
    set(HQ.addDays('2024-12-21', Q.EXAM_DAYS + Q.RULE_DAYS + 2));
    HQ.tick('normal');
    assert.ok(['granted', 'secret', 'exam', 'dispute', 'denied'].includes(p.st));
    if (p.st === 'dispute') { HQ.suePatent(p); assert.ok(['granted', 'denied'].includes(p.st)); }
    p.st = 'granted'; p.lic = false;
    let t = '';
    for (let k = 0; k < 6 && !p.lic; k++) t = HQ.licensePatent(p) || t;
    assert.ok(p.lic, `Пеппер так и не подписала: ${t}`);
    assert.ok(p.roy > 0);
    assert.ok(HQ.monthPlan().lines.some(l => /Роялти/.test(l.t)));
    const o = HQ.addPatent({ name: 'Регенерация хрящей', field: 'bio', inv: ['Феликс Оберин'] });
    o.st = 'granted';
    const r = HQ.licensePatent(o);
    assert.match(r + o.log.map(l => l.t).join(' '), /Оберин|Подписано/);
});

test('Арт: работа на неделю от модели — предложения и задачи, мусор отброшен', async () => {
    reset();
    HQ.tick('normal');
    model = { offers: [{ client: 'sword', title: 'Сигнал из-за Луны', pitch: 'М.Е.Ч. просит разобрать сигнал.', sum: 3.2, strings: ['ownership', 'нет-такого'], missions: [{ kind: 'anomaly', name: 'Сигнал', goal: 'Разобрать', where: 'Аляска', diff: 3, days: 4, risk: 2 }] }, { client: 'xxx', title: 'пусто', missions: [] }], board: [{ kind: 'talks', name: 'Ужин с послом', goal: 'Поговорить', where: 'Вена', diff: 2, days: 1, risk: 1, hedy: true }] };
    const n = await HQ.aiOffers();
    assert.equal(n, 2);
    const c = HQ.H().contracts.find(x => x.title === 'Сигнал из-за Луны');
    assert.equal(c.sum, 3.2e6);
    assert.deepEqual(c.strings, ['ownership']);
    assert.ok(HQ.H().missions.some(m => m.name === 'Ужин с послом' && m.hedy));
});

test('дедуп операций: Амстердам под разными названиями — одна операция', () => {
    reset();
    const a = C.addOp({ name: 'Амстердам: насосная станция', where: 'Амстердам' });
    assert.equal(C.sameOp(a, { name: 'Операция в Амстердаме' }), true);
    assert.equal(C.sameOp(a, { name: 'Насосная станция', where: 'Амстердам' }), true);
    assert.equal(C.sameOp(a, { name: 'Слежка в Бруклине', where: 'Бруклин' }), false);
    C.afterPost(10, { art: { newop: { name: 'Операция в Амстердаме', goal: 'проверить герметичность коллектора' } } });
    assert.equal(C.ops().length, 1, 'вторая не завелась');
    assert.match(a.log[0].t, /коллектора/);
});

test('вне эпохи А.И.М. Штаб молчит', () => {
    reset();
    set('2017-03-01');
    assert.notEqual(C.era().id, 'aim');
    assert.equal(HQ.tick('normal'), 0);
    assert.deepEqual(HQ.notes(C.era()), []);
    assert.deepEqual(HQ.calEvents('2017-01-01', '2017-12-31'), []);
});
