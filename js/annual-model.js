/* โครงข้อมูลเป้าหมายประจำปี — ไม่แตะ DOM จึงทดสอบด้วย node ได้ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AnnualModel = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

  const STATUSES = {
    todo: 'ยังไม่เริ่ม',
    doing: 'กำลังทำ',
    done: 'สำเร็จ',
    defer: 'เลื่อน / ปรับแผน',
    fail: 'ไม่สำเร็จ',
  };

  const QUARTERS = [
    'ตลอดปี',
    'ไตรมาสที่ 1 คือ ช่วงเดือนมกราคม – มีนาคม',
    'ไตรมาสที่ 2 คือ ช่วงเดือนเมษายน – มิถุนายน',
    'ไตรมาสที่ 3 คือ ช่วงเดือนกรกฎาคม – กันยายน',
    'ไตรมาสที่ 4 คือ ช่วงเดือนตุลาคม – ธันวาคม',
  ];

  const AREAS = {
    body: 'ร่างกาย',
    work: 'งาน',
    self: 'พัฒนาตัวเอง',
    life: 'ชีวิต',
  };

  const DECISIONS = {
    finish: 'ทำให้จบ',
    date: 'กำหนดวัน',
    drop: 'เลิกไปเลย',
  };

  const CLEAR_ITEMS = { desk: 'โต๊ะ', room: 'ห้อง', files: 'ไฟล์', apps: 'แอปที่ไม่ได้ใช้' };

  const MAX_MAIN = 3;

  // {ปี} และ {วันที่} ถูกแทนค่าตอนแสดงผล ข้อความเดียวจึงใช้ได้ทุกปี
  const DEFAULT_DOC = {
    coverTitle: 'เป้าหมาย\nพ.ศ. {ปี}',
    heading: 'พระบรมราชโองการ\nประกาศ',
    subject: 'เรื่อง เป้าหมาย พ.ศ. {ปี}',
    issuer: 'สมเด็จพระอัครมหาราชาญาลอล',
    body: [
      'มีพระบรมราชโองการโปรดเกล้าฯ ให้ประกาศว่า',
      'นิรันดรศักราช ภูมินทร์กูร กษัตริย์ญาลอล ทรงพระเจริญเอกภาพ ทรงเป็นแทนข้าพระองค์อันเป็นประทานทั้งปวง ทรงราชนาธิบดีแห่งราชอาณาจักร เพื่อปกป้อง ร่วมรักษา และพัฒนาทรัพยากรธรรมชาติแห่งนี้เป็นที่ระลึก จึงมีความยินดีที่ได้ประกาศเป้าหมาย พ.ศ. {ปี} ดังนี้',
      'พระองค์ทรงเชิญชวนทุกส่วนราชการและประชาชนร่วมมือร่วมใจในการสร้างความเจริญรุ่งเรืองและความเป็นเลิศของราชอาณาจักร ณ ที่นี้และต่อไป',
    ].join('\n'),
    closing: 'ประกาศ ณ วันที่ {วันที่}',
    signer: 'สมเด็จพระอัครมหาราชาญาลอล',
    counterLabel: 'ผู้รับสนองพระบรมราชโองการ',
    counterSigner: '',
  };

  const str = (value) => (typeof value === 'string' ? value : '');
  const isYear = (value) => /^2[4-9]\d\d$/.test(String(value));
  const isDate = (value) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);
  const four = (list) => [0, 1, 2, 3].map((index) => str(list?.[index]));
  const newId = () => Math.random().toString(36).slice(2, 10);

  function normalizeDoc(raw, base = DEFAULT_DOC) {
    const doc = {};
    Object.keys(DEFAULT_DOC).forEach((key) => {
      doc[key] = raw && typeof raw[key] === 'string' ? raw[key] : base[key];
    });
    return doc;
  }

  function newGoal(fields = {}) {
    const quarter = Number(fields.quarter);
    return {
      id: str(fields.id) || newId(),
      text: str(fields.text),
      quarter: [1, 2, 3, 4].includes(quarter) ? quarter : 0,
      main: fields.main === true,
      area: Object.hasOwn(AREAS, fields.area) ? fields.area : '',
      plan: /^[1-9]$/.test(String(fields.plan)) ? String(fields.plan) : '',
      status: Object.hasOwn(STATUSES, fields.status) ? fields.status : 'todo',
      result: str(fields.result),
      detail: str(fields.detail),
      indicator: str(fields.indicator),
      unit: str(fields.unit),
      mode: fields.mode === 'last' ? 'last' : 'sum',
      targets: four(fields.targets),
      actuals: four(fields.actuals),
    };
  }

  function newLeftover(fields = {}) {
    return {
      id: str(fields.id) || newId(),
      text: str(fields.text),
      decision: Object.hasOwn(DECISIONS, fields.decision) ? fields.decision : '',
      date: isDate(fields.date) ? fields.date : '',
    };
  }

  // ปิดปีเก่า: เก็บไว้กับปีใหม่ เพราะเป็นขั้นแรกของการตั้งปีนั้น
  function normalizeReset(raw) {
    const reset = raw || {};
    return {
      good: str(reset.good),
      drain: str(reset.drain),
      pending: str(reset.pending),
      leftovers: (Array.isArray(reset.leftovers) ? reset.leftovers : []).map((item) => newLeftover(item || {})),
      clear: Object.fromEntries(Object.keys(CLEAR_ITEMS).map((key) => [key, reset.clear?.[key] === true])),
    };
  }

  function normalizeRhythm(raw) {
    const rhythm = raw || {};
    return {
      habit: str(rhythm.habit),
      habitDays: [...new Set(Array.isArray(rhythm.habitDays) ? rhythm.habitDays : [])]
        .filter((day) => Number.isInteger(day) && day >= 1 && day <= 31)
        .sort((a, b) => a - b),
      monthly: MONTHS.map((_, index) => str(rhythm.monthly?.[index])),
    };
  }

  function newYear(year, template, now = Date.now()) {
    return {
      year: Number(year),
      date: `${Number(year) - 543}-01-01`,
      reset: normalizeReset(),
      goals: [],
      rhythm: normalizeRhythm(),
      doc: normalizeDoc(template),
      updatedAt: now,
    };
  }

  function normalizeYear(raw, year) {
    const updatedAt = Number(raw.updatedAt) || 0;
    if (raw.deleted) return { year: Number(year), deleted: true, updatedAt };
    return {
      year: Number(year),
      date: isDate(raw.date) ? raw.date : `${Number(year) - 543}-01-01`,
      reset: normalizeReset(raw.reset),
      rhythm: normalizeRhythm(raw.rhythm),
      goals: (Array.isArray(raw.goals) ? raw.goals : []).map((goal) => newGoal(goal || {})),
      doc: normalizeDoc(raw.doc),
      updatedAt,
    };
  }

  const png = (value) => (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '');

  // รับข้อมูลจากที่ใดก็ได้ (เครื่องนี้ คลาวด์ ไฟล์สำรอง) แล้วคืนรูปแบบที่ปลอดภัยเสมอ
  function normalizeState(raw) {
    const state = { years: {}, settings: { template: null, signatures: { main: '', counter: '' }, updatedAt: 0 } };
    if (!raw || typeof raw !== 'object') return state;
    Object.entries(raw.years || {}).forEach(([year, value]) => {
      if (isYear(year) && value && typeof value === 'object') state.years[year] = normalizeYear(value, year);
    });
    const settings = raw.settings || {};
    state.settings.template = settings.template ? normalizeDoc(settings.template) : null;
    state.settings.signatures.main = png(settings.signatures?.main);
    state.settings.signatures.counter = png(settings.signatures?.counter);
    state.settings.updatedAt = Number(settings.updatedAt) || 0;
    return state;
  }

  // รวมข้อมูลสองฝั่งแบบรายปี: ปีไหนแก้ล่าสุดใช้ฝั่งนั้น
  function mergeStates(local, remote) {
    const merged = { years: {}, settings: local.settings };
    let localChanged = false;
    let remoteBehind = false;
    new Set([...Object.keys(local.years), ...Object.keys(remote.years)]).forEach((year) => {
      const mine = local.years[year];
      const theirs = remote.years[year];
      const mineAt = mine ? mine.updatedAt : -1;
      const theirsAt = theirs ? theirs.updatedAt : -1;
      merged.years[year] = theirsAt > mineAt ? theirs : mine;
      if (theirsAt > mineAt) localChanged = true;
      if (mineAt > theirsAt) remoteBehind = true;
    });
    if (remote.settings.updatedAt > local.settings.updatedAt) {
      merged.settings = remote.settings;
      localChanged = true;
    } else if (local.settings.updatedAt > remote.settings.updatedAt) remoteBehind = true;
    return { state: merged, localChanged, remoteBehind };
  }

  const activeYears = (state) => Object.values(state.years)
    .filter((entry) => !entry.deleted)
    .sort((a, b) => a.year - b.year);

  function summarize(entry) {
    const goals = entry.goals.filter((goal) => goal.text.trim());
    const done = goals.filter((goal) => goal.status === 'done').length;
    return { total: goals.length, done, percent: goals.length ? Math.round((done / goals.length) * 100) : 0 };
  }

  // '' = ยังไม่กรอก ซึ่งต่างจาก 0
  function toNumber(text) {
    const clean = text.replace(/[,\s]/g, '');
    return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
  }

  // แผน/ผลทั้งปี: แบบสะสมรวมทุกไตรมาส แบบค่าล่าสุดใช้ไตรมาสสุดท้ายที่กรอก และไม่คิดร้อยละ
  function yearTotals(goal) {
    const total = (list) => {
      const values = list.map(toNumber).filter((value) => value !== null);
      if (!values.length) return null;
      return goal.mode === 'last' ? values[values.length - 1]
        : Number(values.reduce((sum, value) => sum + value, 0).toFixed(6));
    };
    const target = total(goal.targets);
    const actual = total(goal.actuals);
    const percent = goal.mode === 'sum' && target > 0 && actual !== null ? Math.round((actual / target) * 1000) / 10 : null;
    return { target, actual, percent };
  }

  // สิ่งที่ค้างบันทึก แสดงในหน้าเมนู
  function reminders(entry, today = new Date()) {
    const list = [];
    const add = (view, text) => list.push({ view, text });
    const goals = entry.goals.filter((goal) => goal.text.trim());
    const thisYear = today.getFullYear() + 543;
    const isPast = thisYear > entry.year;
    const month = isPast ? 12 : thisYear === entry.year ? today.getMonth() : 0; // จำนวนเดือนที่จบแล้ว
    if (!isPast) {
      const undecided = entry.reset.leftovers.filter((item) => item.text.trim() && !item.decision).length;
      if (undecided) add('close', `เรื่องค้างที่ยังไม่ตัดสินใจ ${undecided} เรื่อง`);
      if (!goals.length) add('goals', 'ยังไม่ได้ตั้งเป้าหมาย');
      else if (!goals.some((goal) => goal.main)) add('goals', 'ยังไม่ได้เลือกเรื่องหลัก');
      const unplanned = goals.filter((goal) => goal.targets.every((value) => toNumber(value) === null)).length;
      if (unplanned) add('quarters', `ยังไม่มีแผนรายไตรมาส ${unplanned} ข้อ`);
    }
    for (let quarter = 0; quarter < Math.floor(month / 3); quarter += 1) {
      const missing = goals.filter((goal) => toNumber(goal.targets[quarter]) !== null && toNumber(goal.actuals[quarter]) === null).length;
      if (missing) add('quarters', `ไตรมาส ${quarter + 1} ยังไม่ได้บันทึกผล ${missing} ข้อ`);
    }
    if (!isPast) {
      const unreviewed = MONTHS.slice(0, month).filter((_, index) => !entry.rhythm.monthly[index].trim());
      if (unreviewed.length) add('rhythm', `ยังไม่ได้ทบทวนเดือน${unreviewed.join(' ')}`);
    }
    return list;
  }

  // เป้าหมายที่ไม่สำเร็จของปีก่อน กลายเป็น "เรื่องค้าง" ให้ตัดสินใจ ไม่ใช่เป้าหมายใหม่ทันที
  function unfinishedAsLeftovers(entry) {
    return entry.goals
      .filter((goal) => goal.text.trim() && goal.status !== 'done')
      .map((goal) => newLeftover({ text: goal.text }));
  }

  // เรื่องหลักขึ้นก่อน ลำดับที่เหลือคงเดิม
  const orderedGoals = (entry) => {
    const goals = entry.goals.filter((goal) => goal.text.trim());
    return [...goals.filter((goal) => goal.main), ...goals.filter((goal) => !goal.main)];
  };

  // เดือนธันวาคมเป็นช่วงตั้งเป้าของปีถัดไป
  function suggestedYear(date = new Date()) {
    return date.getFullYear() + 543 + (date.getMonth() === 11 ? 1 : 0);
  }

  function thaiDate(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return `${day} ${MONTHS[month - 1]} พ.ศ. ${year + 543}`;
  }

  function fill(text, entry) {
    return text.replaceAll('{ปี}', String(entry.year)).replaceAll('{วันที่}', thaiDate(entry.date));
  }

  // คำที่ตัวตัดคำของเบราว์เซอร์มักแยกผิด
  const WHOLE_WORDS = /(เป้าหมาย|พระบรมราชโองการ|พระบรมราชนาม|ราชโองการ|ราชนาธิบดี|ราชอาณาจักร|มหาราชา|ญาลอล|มกุฎราชกุมาร|พัฒนา|ออกกำลังกาย|ตัวเอง|รัฐวิสาหกิจ)/;

  const THAI_MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;

  function segments(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
      return text.split(WHOLE_WORDS).flatMap((part, index) => (
        index % 2 ? [part] : [...segmenter.segment(part)].map((piece) => piece.segment)
      ));
    }
    return text.match(/\s+|\S+/g) || [];
  }

  function clusters(text) {
    return [...text].reduce((list, char) => {
      if (list.length && THAI_MARK.test(char)) list[list.length - 1] += char;
      else list.push(char);
      return list;
    }, []);
  }

  // ตัดบรรทัดภาษาไทยตามคำ ไม่ให้ พ.ศ. / ฯ / ๆ / วงเล็บ หลุดบรรทัด
  function wrapText(text, maxWidth, measure) {
    const units = [];
    segments(text).forEach((segment) => {
      const previous = units[units.length - 1];
      const glue = previous !== undefined && !/\s$/.test(previous)
        && (/^[\s.,:;!?)\]}”"ๆฯ%/–-]/.test(segment) || /[.([{“"/]$/.test(previous) || THAI_MARK.test(segment[0]));
      if (glue || (previous !== undefined && /พ\.ศ\.\s*$/.test(previous))) units[units.length - 1] += segment;
      else if (previous !== undefined && /^\s+$/.test(segment)) units[units.length - 1] += segment;
      else units.push(segment);
    });
    const lines = [];
    let line = '';
    const push = (unit) => {
      if (line && measure((line + unit).trimEnd()) > maxWidth) {
        lines.push(line.trimEnd());
        line = '';
      }
      line += unit;
    };
    units.forEach((unit) => {
      if (measure(unit.trimEnd()) > maxWidth) clusters(unit).forEach(push);
      else push(unit);
    });
    if (line.trim() || !lines.length) lines.push(line.trimEnd());
    return lines;
  }

  // อ่านแผน 5 ปีจากหน้า index.html โดยตรง แผนจึงมีต้นฉบับเดียว
  function readPlan(doc) {
    const clean = (node) => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');
    const themes = {};
    doc.querySelectorAll('.timeline .year').forEach((card) => {
      const year = clean(card.querySelector('strong')).match(/\d{4}/)?.[0];
      if (year) themes[year] = { theme: clean(card.querySelector('h3')), mission: clean(card.querySelector('p')) };
    });
    const goals = [...doc.querySelectorAll('#goals .goal')].map((card, index) => ({
      number: String(index + 1),
      title: clean(card.querySelector('h3')).replace(/^เป้าหมายที่\s*\d+\s*·\s*/, ''),
      target: clean(card.querySelector('b')),
    }));
    return { themes, goals };
  }

  return {
    MONTHS, STATUSES, QUARTERS, AREAS, DECISIONS, CLEAR_ITEMS, MAX_MAIN, DEFAULT_DOC, isYear, newGoal, newYear, normalizeState, normalizeDoc, mergeStates,
    activeYears, summarize, toNumber, yearTotals, reminders, newLeftover, unfinishedAsLeftovers, orderedGoals, suggestedYear, thaiDate, fill, wrapText, readPlan,
  };
});
