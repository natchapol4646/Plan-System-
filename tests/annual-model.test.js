const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/annual-model.js');

test('ธันวาคมเสนอปีถัดไป เดือนอื่นเสนอปีปัจจุบัน', () => {
  assert.equal(M.suggestedYear(new Date(2026, 11, 29)), 2570);
  assert.equal(M.suggestedYear(new Date(2027, 0, 1)), 2570);
});

test('แทนค่าปีและวันที่ในข้อความประกาศ', () => {
  const entry = M.newYear(2570);
  assert.equal(M.fill('พ.ศ. {ปี} ณ วันที่ {วันที่}', entry), 'พ.ศ. 2570 ณ วันที่ 1 มกราคม พ.ศ. 2570');
});

test('สรุปผลไม่นับแถวว่าง และข้อที่ไม่สำเร็จกลายเป็นเรื่องค้างที่ยังไม่ตัดสินใจ', () => {
  const entry = M.newYear(2569);
  entry.goals = [
    M.newGoal({ text: 'ก', status: 'done' }),
    M.newGoal({ text: 'ข', status: 'fail' }),
    M.newGoal({ text: ' ' }),
  ];
  assert.deepEqual(M.summarize(entry), { total: 2, done: 1, percent: 50 });
  assert.deepEqual(M.unfinishedAsLeftovers(entry).map((i) => [i.text, i.decision]), [['ข', '']]);
});

test('เรื่องหลักขึ้นก่อน และบันทึกปิดปี/รายเดือนไม่หายเมื่อผ่านการบันทึก', () => {
  const entry = M.newYear(2570, null, 1);
  entry.goals = [M.newGoal({ text: 'ก' }), M.newGoal({ text: 'ข', main: true, area: 'body' })];
  entry.reset.good = 'ดี';
  entry.reset.leftovers = [M.newLeftover({ text: 'ค', decision: 'date', date: '2027-02-01' })];
  entry.rhythm.habitDays = [3, 1, 3, 99];
  entry.rhythm.monthly[1] = 'กุมภา';
  assert.deepEqual(M.orderedGoals(entry).map((g) => g.text), ['ข', 'ก']);
  const saved = M.normalizeState(JSON.parse(JSON.stringify({ years: { 2570: entry } }))).years[2570];
  assert.equal(saved.reset.good, 'ดี');
  assert.equal(saved.reset.leftovers[0].date, '2027-02-01');
  assert.deepEqual(saved.rhythm.habitDays, [1, 3]);
  assert.equal(saved.rhythm.monthly[1], 'กุมภา');
  assert.equal(saved.goals[1].area, 'body');
});

test('รวมข้อมูลรายปี: ฝั่งที่แก้ล่าสุดชนะ และการลบไม่ย้อนกลับมา', () => {
  const local = M.normalizeState({ years: { 2567: M.newYear(2567, null, 10), 2570: M.newYear(2570, null, 50) } });
  const remote = M.normalizeState({
    years: { 2567: { deleted: true, updatedAt: 20 }, 2570: M.newYear(2570, null, 40), 2571: M.newYear(2571, null, 5) },
  });
  const { state, localChanged, remoteBehind } = M.mergeStates(local, remote);
  assert.deepEqual(M.activeYears(state).map((y) => y.year), [2570, 2571]);
  assert.equal(state.years[2570].updatedAt, 50);
  assert.ok(localChanged && remoteBehind);
  const again = M.mergeStates(state, state);
  assert.ok(!again.localChanged && !again.remoteBehind);
});

test('ข้อมูลนำเข้าที่ผิดรูปถูกทำให้ปลอดภัย', () => {
  const state = M.normalizeState({
    years: { 2570: { goals: [{ text: 5, status: 'toString', quarter: 9 }, null] }, abc: {} },
    settings: { signatures: { main: 'https://example.com/x.png' } },
  });
  assert.deepEqual(Object.keys(state.years), ['2570']);
  assert.equal(state.years[2570].goals[0].status, 'todo');
  assert.equal(state.years[2570].goals[0].quarter, 0);
  assert.equal(state.settings.signatures.main, '');
  assert.deepEqual(M.normalizeState(null).years, {});
});

test('ตัดบรรทัด: ไม่เกินกว้าง ไม่หาย ไม่แยก พ.ศ. หรือสระวรรณยุกต์', () => {
  const measure = (text) => [...text].length;
  const text = 'เก็บเงินให้ได้ 10,000 บาทต่อเดือน และสิ้นปี พ.ศ.2570 โปรดเกล้าฯ ให้ประกาศว่าต้องมีเงินรวม 120,000 บาท';
  for (let width = 12; width < 60; width += 1) {
    const lines = M.wrapText(text, width, measure);
    assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    lines.forEach((line) => {
      assert.ok(measure(line) <= width, `${width}: ${line}`);
      assert.doesNotMatch(line, /^[ฯๆ.ั-ฺ็-๎]/);
    });
    assert.ok(lines.some((line) => line.includes('พ.ศ.2570')), `width ${width}`);
  }
  const phrase = 'ยินดีที่ได้ประกาศเป้าหมาย พ.ศ. 2570 แห่งราชอาณาจักร';
  for (let width = 14; width < 50; width += 1) {
    const joined = M.wrapText(phrase, width, measure).join('|');
    ['เป้าหมาย', 'พ.ศ. 2570', 'ราชอาณาจักร'].forEach((word) => assert.ok(joined.includes(word), joined));
  }
  const url = `https://example.com/${'a'.repeat(50)}`;
  assert.equal(M.wrapText(url, 20, measure).join(''), url);
});

test('แผน/ผลรายไตรมาส: สะสม ค่าล่าสุด ไม่เกิน และช่องว่างไม่ใช่ศูนย์', () => {
  const totals = (fields) => M.yearTotals(M.newIndicator(fields));
  assert.deepEqual(totals({ targets: ['30,000', '30000', '30000', '30000'], actuals: ['30000', '0'] }),
    { target: 120000, actual: 30000, percent: 25, over: false });
  assert.deepEqual(totals({ mode: 'last', targets: ['65', '63', '61', '60'], actuals: ['66', '64'] }),
    { target: 60, actual: 64, percent: null, over: false });
  assert.deepEqual(totals({}), { target: null, actual: null, percent: null, over: false });
  assert.equal(totals({ mode: 'cap', targets: ['100', '100'], actuals: ['100', '100'] }).over, false);
  assert.equal(totals({ mode: 'cap', targets: ['100', '100'], actuals: ['100', '101'] }).over, true);
  assert.equal(totals({ mode: 'cap', targets: ['100', '100', '100', '100'], actuals: ['150'] }).over, true);
  assert.equal(M.toNumber('abc'), null);
});

test('ข้อมูลรุ่นแรกที่มีตัวชี้วัดเดียวไม่หายเมื่อเปลี่ยนเป็นหลายตัว', () => {
  const old = { years: { 2570: { goals: [{ id: 'g1', text: 'ออม', indicator: 'เงิน', unit: 'บาท', mode: 'last', targets: ['1'], actuals: ['2'] }] } } };
  const goal = M.normalizeState(old).years[2570].goals[0];
  assert.equal(goal.indicators.length, 1);
  const { name, unit, mode, targets, actuals } = goal.indicators[0];
  assert.deepEqual([name, unit, mode, targets[0], actuals[0]], ['เงิน', 'บาท', 'last', '1', '2']);
  goal.indicators.push(M.newIndicator({ name: 'สอง' }));
  const again = M.normalizeState(JSON.parse(JSON.stringify({ years: { 2570: { goals: [goal] } } }))).years[2570].goals[0];
  assert.deepEqual(again, goal);
});

test('บัญชีทรัพย์สิน: มูลค่าสุทธิ รายการใหม่กลางปี และงวดที่กรอกไม่ครบ', () => {
  const entry = M.newYear(2570);
  entry.assets = [
    M.newAsset({ name: 'เงินฝาก', type: 'deposit', values: ['10,000', '15000', '20000'] }),
    M.newAsset({ name: 'กองทุน', type: 'invest', values: ['', '', '5000.50'] }),
    M.newAsset({ name: 'หนี้', type: 'bankloan', values: ['3000', '2000', '1000'] }),
    M.newAsset({ values: ['999'] }),
  ];
  const [opening, q1, q2, q3] = M.assetSummary(entry);
  assert.deepEqual([opening.net, q1.net, q1.change], [7000, 13000, 6000]);
  assert.deepEqual([q2.byType.deposit, q2.byType.invest, q2.asset, q2.debt, q2.net, q2.change], [20000, 5000.5, 25000.5, 1000, 24000.5, 11000.5]);
  assert.deepEqual(q3, { recorded: false, missing: 0, change: null });
  entry.assets[0].values[3] = '21000';
  assert.deepEqual(M.assetSummary(entry)[3], { recorded: false, missing: 2, change: null });
  entry.assets.push(M.newAsset({ name: 'ลืมกรอก' }));
  assert.equal(M.assetSummary(entry)[3].missing, 3);
  assert.equal(M.assetSummary(entry)[1].recorded, true);
});

test('หมวดบัญชีรุ่นแรกย้ายมาหมวดใหม่ครบ และหนี้ยังเป็นหนี้', () => {
  const types = ['cash', 'bond', 'fund', 'stock', 'gold', 'pension', 'other', 'debt', 'constructor'].map((type) => M.newAsset({ type }).type);
  assert.deepEqual(types, ['deposit', 'invest', 'invest', 'invest', 'other', 'invest', 'other', 'debtother', 'other']);
  assert.deepEqual(M.ASSET_GROUPS.map(([kind, , list]) => [kind, list.length]), [['asset', 9], ['debt', 4]]);
});

test('ยกบัญชีไปปีใหม่ใช้ยอดล่าสุด และไม่ยกรายการที่ปิดแล้ว', () => {
  const entry = M.newYear(2570);
  entry.assets = [
    M.newAsset({ name: 'ก', type: 'land', place: 'ที่ตั้ง', acquired: '2568', values: ['1', '2', '3'] }),
    M.newAsset({ name: 'ปิดแล้ว', values: ['5', '0'] }),
  ];
  assert.deepEqual(M.carryAssets(entry).map((item) => [item.name, item.type, item.place, item.acquired, item.values]), [['ก', 'land', 'ที่ตั้ง', '2568', ['3', '', '', '', '']]]);
});

test('ไฟล์ชุดเป้าหมายเพิ่มเฉพาะข้อใหม่ และไม่ทำให้เรื่องหลักเกิน 3', () => {
  const entry = M.newYear(2570);
  entry.goals = [M.newGoal({ text: 'ก', main: true, result: 'เดิม' }), M.newGoal({ text: 'ข', main: true })];
  const added = M.mergeGoals(entry, ['ก', 'ค', 'ง'].map((text) => M.newGoal({ text, main: true })));
  assert.equal(added, 2);
  assert.deepEqual(entry.goals.map((goal) => [goal.text, goal.main]), [['ก', true], ['ข', true], ['ค', true], ['ง', false]]);
  assert.equal(entry.goals[0].result, 'เดิม');
});

test('รายการค้างบันทึกเตือนเฉพาะไตรมาสและเดือนที่จบแล้ว', () => {
  const entry = M.newYear(2570);
  const texts = (date) => M.reminders(entry, date).map((item) => item.text);
  assert.deepEqual(texts(new Date(2026, 11, 29)), ['ยังไม่ได้ตั้งเป้าหมาย']);
  entry.goals = [M.newGoal({ text: 'ก', main: true, targets: ['1', '1'] })];
  assert.deepEqual(texts(new Date(2027, 0, 5)), []);
  entry.rhythm.monthly[0] = 'x';
  assert.deepEqual(texts(new Date(2027, 3, 1)), [
    'ไตรมาส 1 ยังไม่ได้บันทึกผล 1 ตัวชี้วัด', 'ไตรมาส 1 ยังบันทึกบัญชีทรัพย์สินไม่ครบ', 'ยังไม่ได้ทบทวนเดือนกุมภาพันธ์ มีนาคม']);
  entry.assets = [M.newAsset({ name: 'เงินฝาก', values: ['', '1'] })];
  entry.goals[0].indicators[0].actuals[0] = '0';
  assert.deepEqual(texts(new Date(2027, 3, 1)), ['ยังไม่ได้ทบทวนเดือนกุมภาพันธ์ มีนาคม']);
  assert.deepEqual(texts(new Date(2028, 0, 1)), ['ไตรมาส 2 ยังไม่ได้บันทึกผล 1 ตัวชี้วัด']);
});

test('นำเข้ายอดจาก HMRO Wealth: จับคู่ของเดิม ไม่เพิ่มซ้ำ ไม่แตะงวดอื่น', () => {
  const file = (values, asOf = '2027-03-31') => ({
    kind: 'hmpms-assets', version: 1, as_of: asOf, notes: ['หมายเหตุ'],
    items: [['deposit', 'deposit', 'เงินสดและเงินฝาก'], ['gold', 'other', 'ทองคำ'], ['debts', 'debtother', 'หนี้สินรวม']]
      .map(([key, type, name], index) => ({ key, type, name, value: values[index] })),
  });
  const entry = M.newYear(2570);
  entry.assets = [M.newAsset({ name: 'กรอกเอง', type: 'deposit', values: ['1', '2'] })];
  assert.deepEqual(M.importWealth(entry, M.readWealth(file([100.5, 0, 40])).items, 1), { added: 2, updated: 0 });
  assert.equal(M.assetSummary(entry)[1].net, 62.5);
  entry.assets[1].name = 'เปลี่ยนชื่อเอง';
  const saved = M.normalizeState(JSON.parse(JSON.stringify({ years: { 2570: entry } }))).years[2570];
  assert.deepEqual(M.importWealth(saved, M.readWealth(file([200, 50, 0], '2027-06-30')).items, 2), { added: 1, updated: 2 });
  assert.deepEqual(saved.assets.map((item) => [item.name, item.values.join()]), [
    ['กรอกเอง', '1,2,,,'], ['เปลี่ยนชื่อเอง', ',100.5,200,,'], ['หนี้สินรวม', ',40,0,,'], ['ทองคำ', ',,50,,']]);
  // ยกไปปีใหม่แล้วยังจับคู่ได้
  const next = M.newYear(2571);
  next.assets = M.carryAssets(saved);
  assert.deepEqual(M.importWealth(next, M.readWealth(file([300, 60, 0])).items, 1), { added: 0, updated: 2 });
});

test('ไฟล์ HMRO Wealth ที่ผิดรูปแบบถูกปฏิเสธ และเดางวดจากวันที่', () => {
  const good = { kind: 'hmpms-assets', version: 1, as_of: '2027-03-31', items: [{ key: 'a', type: 'deposit', name: 'ก', value: 1 }] };
  assert.ok(M.readWealth(good));
  const item = good.items[0];
  [null, [], {}, { ...good, kind: 'goals' }, { ...good, version: 2 }, { ...good, as_of: 'x' }, { ...good, items: null },
    { ...good, items: [{ ...item, value: '1' }] }, { ...good, items: [{ ...item, type: 'newdebt' }] }, { ...good, items: [null] }]
    .forEach((bad) => assert.equal(M.readWealth(bad), null));
  assert.deepEqual(['2026-12-29', '2027-01-05', '2027-03-31', '2027-04-02', '2027-06-30', '2027-09-30', '2027-12-31', '2028-06-30'].map((day) => M.nearestSlot(day, 2570)),
    [0, 0, 1, 1, 2, 3, 4, null]);
});

test('ยอดจากคลาวด์ลงตรงงวด: ยอดยกมาคือไตรมาส 4 ของปีก่อน', () => {
  const file = (asOf) => JSON.stringify({ kind: 'hmpms-assets', version: 1, as_of: asOf, items: [{ key: 'deposit', type: 'deposit', name: 'เงินฝาก', value: 5 }] });
  const cloud = { y2026q3: file('2026-09-30'), y2026q4: file('2026-12-31'), y2027q1: file('2027-03-31'), y2027q2: 'เสีย', y2027q4: file('2027-10-01') };
  assert.deepEqual(M.wealthPeriods(cloud, 2570).map(({ slot, asOf }) => [slot, asOf]), [[0, '2026-12-31'], [1, '2027-03-31'], [4, '2027-10-01']]);
  assert.deepEqual(M.wealthPeriods(cloud, 2569).map(({ slot }) => slot), [3, 4]);
  assert.deepEqual(M.wealthPeriods({}, 2570), []);
});

test('ยอดที่ดึงมาถูกล็อกเฉพาะงวดที่ดึง และล็อกต่อเมื่อโหลดใหม่หรือยกไปปีใหม่', () => {
  const entry = M.newYear(2570);
  entry.assets = [M.newAsset({ name: 'กรอกเอง', values: ['1'], locked: [0] })];
  const items = [{ key: 'deposit', type: 'deposit', name: 'เงินฝาก', value: 5 }];
  M.importWealth(entry, items, 1);
  M.importWealth(entry, items, 3);
  M.importWealth(entry, items, 3);
  const reload = (value) => M.normalizeState(JSON.parse(JSON.stringify({ years: { 2570: value } }))).years[2570];
  assert.deepEqual(reload(entry).assets.map((item) => item.locked), [[], [1, 3]]);
  assert.equal(entry.assets[1].note, 'ดึงจาก Invest App');
  entry.assets[1].values[2] = '4'; // งวดที่ดึงขาดไป กรอกเองได้และไม่ถูกล็อก
  assert.deepEqual(reload(entry).assets[1].locked, [1, 3]);
  assert.deepEqual(M.carryAssets(entry).map((item) => [item.values[0], item.locked]), [['1', []], ['5', [0]]]);
  // ข้อมูลที่ดึงไว้ก่อนมีการล็อก
  assert.deepEqual(M.newAsset({ name: 'เดิม', src: 'wealth:gold', values: ['1', '', '2'] }).locked, [0, 2]);
});
