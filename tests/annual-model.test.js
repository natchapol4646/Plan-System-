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

test('แผน/ผลรายไตรมาส: สะสม ค่าล่าสุด และช่องว่างไม่ใช่ศูนย์', () => {
  const saving = M.newGoal({ text: 'ออม', targets: ['30,000', '30000', '30000', '30000'], actuals: ['30000', '0'] });
  assert.deepEqual(M.yearTotals(saving), { target: 120000, actual: 30000, percent: 25 });
  const weight = M.newGoal({ text: 'น้ำหนัก', mode: 'last', targets: ['65', '63', '61', '60'], actuals: ['66', '64'] });
  assert.deepEqual(M.yearTotals(weight), { target: 60, actual: 64, percent: null });
  assert.deepEqual(M.yearTotals(M.newGoal({ text: 'ว่าง' })), { target: null, actual: null, percent: null });
  assert.equal(M.toNumber('abc'), null);
});

test('รายการค้างบันทึกเตือนเฉพาะไตรมาสและเดือนที่จบแล้ว', () => {
  const entry = M.newYear(2570);
  const texts = (date) => M.reminders(entry, date).map((item) => item.text);
  assert.deepEqual(texts(new Date(2026, 11, 29)), ['ยังไม่ได้ตั้งเป้าหมาย']);
  entry.goals = [M.newGoal({ text: 'ก', main: true, targets: ['1', '1'] })];
  assert.deepEqual(texts(new Date(2027, 0, 5)), []);
  entry.rhythm.monthly[0] = 'x';
  assert.deepEqual(texts(new Date(2027, 3, 1)), ['ไตรมาส 1 ยังไม่ได้บันทึกผล 1 ข้อ', 'ยังไม่ได้ทบทวนเดือนกุมภาพันธ์ มีนาคม']);
  entry.goals[0].actuals[0] = '0';
  assert.deepEqual(texts(new Date(2028, 0, 1)), ['ไตรมาส 2 ยังไม่ได้บันทึกผล 1 ข้อ']);
});
