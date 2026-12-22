// 0.8.2 — дом сверяется со сценой, Шарик заряжается по истории. node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
let time = '12:18', loc = 'Квартира над лавкой · Ванная', cast = ['Hedy Barlow'], date = '28.12.2024';
const ctx = { chat: [], chatMetadata: {}, extensionSettings: {}, name1: 'Hedy Barlow', saveMetadataDebounced() {}, saveSettingsDebounced() {} };
globalThis.SillyTavern = { getContext: () => ctx }; globalThis.window = {}; globalThis.toastr = { info() {}, success() {}, warning() {}, error() {} };
const C = await import('../core.js'); const HM = await import('../home.js');
C.setApi({ worldState: () => ({ timestamp: { story_date: date, story_time: time }, scene: { location: loc, characters_present: cast } }), parseDate: (s) => { const m = String(s).match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; },
    lastAiIndex: () => ctx.chat.length - 1, canonName: (n) => n, sameName: (a, b) => a === b, hasChat: () => true, updatePrompt() {}, horaeEvents: () => [] });
const fresh = () => { ctx.chatMetadata = {}; ctx.chat = []; time = '12:18'; loc = 'Квартира над лавкой · Ванная'; cast = ['Hedy Barlow']; date = '28.12.2024'; };

test('режим «Никого» и выключенный свет не уходят модели, когда дома люди', () => {
    fresh(); const h = HM.H(); assert.ok(HM.atHome(), 'квартира — дом');
    h.mode = 'away'; h.light = 'off';
    assert.equal(HM.promptLine(), ''); assert.equal(h.mode, 'home'); assert.equal(h.light, 'warm');
    assert.match(h.log[0].t, /режим «Никого» снят сам/);
});
test('ночной режим в полдень снимается сам, ночью — остаётся', () => {
    fresh(); const h = HM.H(); h.mode = 'night'; assert.equal(HM.promptLine(), ''); assert.equal(h.mode, 'home');
    h.mode = 'night'; time = '23:40'; assert.match(HM.promptLine(), /ночной режим/); assert.equal(h.mode, 'night');
});
test('осада и никого в сцене — как было', () => {
    fresh(); const h = HM.H(); h.mode = 'siege'; h.light = 'red'; assert.match(HM.promptLine(), /ОСАДА[\s\S]*красный аварийный свет/);
    h.mode = 'away'; cast = []; assert.match(HM.promptLine(), /никого дома/);
});
test('свет помнит свой день', () => {
    fresh(); const h = HM.H(); HM.promptLine(); h.light = 'candle'; assert.match(HM.promptLine(), /как от свечей/);
    date = '29.12.2024'; assert.equal(HM.promptLine(), '');
});
test('заряд: что говорит фраза', () => {
    const q = (t) => C.chargeOf(t);
    for (const [t, want] of [['Хеди перезарядила Шарика', 100], ['Поставили Шарика на зарядку', 100], ['Диод Шарика стал ровным зелёным', 100], ['Шарик взвыл задом наперёд, заряд 9%', 9], ['Разряжен до 9%, рванул назад', 9], ['Шарик почти сел и пищит', 6], ['Прошуршал в колпаке и уполз', null], ['Баки сел рядом с Шариком', null]]) assert.equal(q(t), want, t);
    assert.equal(C.chargeIn('Он молчал. Красный диод на боку Шарика проскакал через жёлтый к ровному зелёному. Она улыбнулась.'), 100);
});
test('в посте зарядили, Летописец промолчал — заряд полный; «заряд 9%» не заряжает', () => {
    fresh(); const s = C.M().sharik; s.v82 = true; s.charge = 4;
    ctx.chat = [{ is_user: true, mes: 'Она поставила Шарика на зарядку.' }, { is_user: false, mes: 'Он кивнул.' }];
    C.afterPost(1, { art: { sharik: '' } }); assert.equal(C.M().sharik.charge, 100);
    C.afterPost(1, { art: { sharik: 'врезался в лодыжку, заряд 9%' } }); assert.equal(C.M().sharik.charge, 9);
});
test('чат до обновления: Шарик «сел» по счёту, а его заряжали — догоняем один раз', () => {
    fresh(); const s = C.M().sharik; s.charge = 0;
    ctx.chat = [{ is_user: false, mes: 'Огонёк на Шарике стал зелёным: зарядили.' }, ...Array.from({ length: 10 }, () => ({ is_user: false, mes: 'Тишина.' }))];
    ctx.chat[0].mes = 'Диод Шарика загорелся ровным зелёным. <details>Шарик почти сел</details>';
    C.sharikCatchUp(); assert.ok(s.charge >= 80 && s.charge < 100, `заряд ${s.charge}`);
    s.charge = 0; C.sharikCatchUp(); assert.equal(s.charge, 0);
});
