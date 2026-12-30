/* หน้าเป้าหมายประจำปี: แสดงผล บันทึก ซิงค์ และส่งออก */
(() => {
  const M = AnnualModel;
  const STORE = 'hmro-annual-goals';
  const $ = (id) => document.getElementById(id);
  const AREA_HINTS = {
    body: 'นอนให้เป็นเวลา ออกกำลังกายสัปดาห์ละ 2–3 ครั้ง ถ้าไม่รู้จะเริ่มตรงไหน เริ่มด้านนี้ก่อน',
    work: 'เรื่องเดียวที่อยากให้คนนึกถึงเรา',
    self: 'ทักษะเดียวที่มีเส้นชัยชัดเจน มีวันสอบหรือวันส่งจริง',
    life: 'กันเวลาให้คนสำคัญและการพักไว้ก่อนงานจะเต็ม',
  };

  const VIEWS = [
    ['close', 'ปิดปีเก่า', '3 คำถาม และตัดสินใจเรื่องที่ค้าง'],
    ['goals', 'บันทึกเป้าหมาย', 'เลือกเรื่องหลัก 2–3 เรื่อง และบันทึกสถานะ'],
    ['quarters', 'แผน/ผลรายไตรมาส', 'ตัวชี้วัด หน่วยนับ แผนและผลไตรมาส 1–4'],
    ['assets', 'บัญชีทรัพย์สิน', 'บัญชีแสดงรายการทรัพย์สินและหนี้สิน ทุก 3 เดือน'],
    ['rhythm', 'ทบทวนรายเดือน', 'นิสัยเดียวของมกราคม และบันทึกเดือนละครั้ง'],
    ['decree', 'ร่างพระบรมราชโองการ', 'แก้ข้อความประกาศและลงลายเซ็น'],
    ['export', 'ออกเอกสาร PDF', 'ฉบับประกาศ หรือฉบับแสดงผลการดำเนินงาน'],
    ['data', 'ข้อมูลสำรอง', 'บันทึก นำเข้า หรือลบข้อมูล'],
  ];

  let state = load();
  let current = null;
  let view = 'menu';
  let plan = { themes: {}, goals: [] };
  let cloudRef = null;
  let cloudReady = false; // ห้ามเขียนขึ้นคลาวด์จนกว่าจะอ่านของเดิมมารวมก่อน
  let pushTimer = null;

  function load() {
    try {
      return M.normalizeState(JSON.parse(localStorage.getItem(STORE)));
    } catch {
      return M.normalizeState(null);
    }
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (key === 'data') Object.assign(node.dataset, value);
      else if (key.includes('-')) node.setAttribute(key, value);
      else node[key] = value;
    });
    node.append(...children);
    return node;
  }

  function options(select, entries, value) {
    entries.forEach(([key, label]) => select.append(new Option(label, key, false, key === String(value))));
    return select;
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
  }

  // ---------- บันทึก ----------
  function persist() {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      toast('พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็ม บันทึกไม่สำเร็จ กรุณาบันทึกไฟล์สำรอง');
      return;
    }
    if (cloudRef) {
      $('sync').textContent = 'กำลังซิงค์…';
      clearTimeout(pushTimer);
      pushTimer = setTimeout(push, 1000);
    } else {
      const time = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      $('sync').textContent = `บันทึกในเครื่องนี้แล้ว ${time} น.`;
    }
  }

  function touch() {
    entry().updatedAt = Date.now();
    persist();
    renderHeader();
  }

  function touchSettings() {
    state.settings.updatedAt = Date.now();
    persist();
  }

  const entry = () => state.years[current];

  function addYear(year) {
    state.years[year] = M.newYear(year, state.settings.template);
    persist();
  }

  const hashFor = (year, name) => `#${year}${name === 'menu' ? '' : `/${name}`}`;

  function show(year, name = view) {
    current = String(year);
    view = VIEWS.some(([id]) => id === name) ? name : 'menu';
    const hash = hashFor(current, view);
    if (location.hash !== hash) history.replaceState(null, '', hash);
    render();
  }

  // ---------- หัวหน้าเว็บและปี ----------
  function renderHeader() {
    const total = M.summarize(entry());
    const theme = plan.themes[current]?.theme;
    $('year-summary').textContent = [
      theme && `แผน 5 ปี: ${theme}`,
      total.total ? `สำเร็จ ${total.done} จาก ${total.total} ข้อ` : 'ยังไม่ได้ตั้งเป้าหมาย',
    ].filter(Boolean).join(' · ');
    const select = $('year-select');
    select.replaceChildren();
    options(select, [
      ...M.activeYears(state).reverse().map((item) => [String(item.year), String(item.year)]),
      ['add', 'เพิ่มปี…'],
    ], current);
    select.value = current;
    const todo = M.reminders(entry());
    $('reminders').replaceChildren(...(todo.length
      ? todo.map((item) => el('li', {}, el('a', { href: hashFor(current, item.view), textContent: item.text })))
      : [el('li', { className: 'hint', textContent: 'ไม่มีรายการค้าง' })]));
  }

  function renderView() {
    const label = VIEWS.find(([id]) => id === view)?.[1];
    document.querySelectorAll('main > section').forEach((section) => { section.hidden = section.id !== view; });
    $('home').href = hashFor(current, 'menu');
    $('crumb').replaceChildren(...(label
      ? [el('a', { href: hashFor(current, 'menu'), textContent: 'เมนู' }), ` / ${label}`]
      : ['เมนู']));
    $('menu-grid').replaceChildren(...VIEWS.map(([id, title, hint]) => el('a', { href: hashFor(current, id) },
      el('strong', { textContent: title }), el('small', { textContent: hint }))));
    document.querySelectorAll('.goal-line textarea, .month textarea').forEach(grow);
  }

  // ---------- แผน/ผลรายไตรมาส ----------
  const number = (value) => (value === null ? '–' : value.toLocaleString('th-TH', { maximumFractionDigits: 2 }));

  function numberInput(list, index, label, after) {
    const input = el('input', {
      value: list[index], inputMode: 'decimal', className: 'number', 'aria-label': label,
      oninput: () => { list[index] = input.value.trim(); check(); touch(); after(); },
    });
    const check = () => {
      const bad = Boolean(input.value.trim()) && M.toNumber(input.value) === null;
      input.setAttribute('aria-invalid', String(bad));
      input.title = bad ? 'ใส่เฉพาะตัวเลข' : '';
    };
    check();
    return input;
  }

  function renderQuarters() {
    const goals = M.orderedGoals(entry());
    const head = el('thead', {},
      el('tr', {},
        ...[['ที่', 'n'], ['เป้าหมาย', 'name'], ['ตัวชี้วัด', 'text'], ['หน่วยนับ', 'unit'], ['วิธีรวม', 'mode']]
          .map(([text, className]) => el('th', { textContent: text, rowSpan: 2, className })),
        ...[1, 2, 3, 4].map((quarter) => el('th', { textContent: `ไตรมาส ${quarter}`, colSpan: 2 })),
        el('th', { textContent: 'ทั้งปี', colSpan: 3 })),
      el('tr', {}, ...[1, 2, 3, 4, 5].flatMap(() => ['แผน', 'ผล']).concat('ร้อยละ').map((text) => el('th', { textContent: text }))));
    const body = el('tbody', {}, ...goals.flatMap((goal, index) => goal.indicators.map((item, order) => {
      const place = `ข้อ ${index + 1}${goal.indicators.length > 1 ? `.${order + 1}` : ''}`;
      const totals = ['target', 'actual', 'percent'].map((key) => el('td', { className: 'total', data: { key } }));
      const refresh = () => {
        const sum = M.yearTotals(item);
        totals.forEach((cell) => {
          cell.textContent = number(sum[cell.dataset.key]);
          cell.classList.toggle('is-over', sum.over && cell.dataset.key !== 'target');
        });
      };
      const text = (field, label, tag = 'input') => el(tag, {
        value: item[field], title: item[field], 'aria-label': `${label} ${place}`,
        oninput: (event) => { item[field] = event.target.value; event.target.title = item[field]; touch(); },
      });
      const cell = (list, label, quarter) => el('td', { className: list === 'actuals' ? 'actual' : '' },
        numberInput(item[list], quarter, `${label}ไตรมาส ${quarter + 1} ${place}`, refresh));
      refresh();
      const span = goal.indicators.length;
      return el('tr', {},
        ...(order ? [] : [
          el('td', { textContent: String(index + 1), className: 'n', rowSpan: span }),
          el('td', { className: 'name', rowSpan: span }, `${goal.main ? '★ ' : ''}${goal.text}`, el('button', {
            type: 'button', className: 'small', textContent: '+ ตัวชี้วัด', 'aria-label': `เพิ่มตัวชี้วัด ข้อ ${index + 1}`,
            onclick: () => { goal.indicators.push(M.newIndicator()); touch(); renderQuarters(); },
          })),
        ]),
        el('td', {}, el('div', { className: 'with-remove' }, text('name', 'ตัวชี้วัด', 'textarea'), ...(span > 1 ? [el('button', {
          type: 'button', className: 'icon', textContent: '✕', 'aria-label': `ลบตัวชี้วัด ${place}`,
          onclick: () => {
            const used = item.name.trim() || [...item.targets, ...item.actuals].some(Boolean);
            if (used && !confirm(`ลบตัวชี้วัด “${item.name.trim() || place}”?`)) return;
            goal.indicators.splice(order, 1);
            touch();
            renderQuarters();
          },
        })] : []))),
        el('td', {}, text('unit', 'หน่วยนับ')),
        el('td', {}, options(el('select', {
          'aria-label': `วิธีรวม ${place}`,
          onchange: (event) => { item.mode = event.target.value; touch(); refresh(); },
        }), Object.entries(M.MODES), item.mode)),
        ...[0, 1, 2, 3].flatMap((quarter) => [cell('targets', 'แผน', quarter), cell('actuals', 'ผล', quarter)]),
        ...totals);
    })));
    if (!goals.length) {
      body.append(el('tr', {}, el('td', { colSpan: 16 },
        el('a', { href: hashFor(current, 'goals'), textContent: 'ยังไม่มีเป้าหมาย ไปบันทึกเป้าหมายก่อน' }))));
    }
    $('quarter-table').replaceChildren(head, body);
  }

  // ---------- บัญชีทรัพย์สิน ----------
  const SLOTS = ['ยอดยกมา', 'สิ้น มี.ค.', 'สิ้น มิ.ย.', 'สิ้น ก.ย.', 'สิ้น ธ.ค.'];

  function renderAssets() {
    const { assets } = entry();
    const year = Number(current);
    const cells = []; // [ช่อง, งวด, วิธีอ่านค่า]
    const refresh = () => {
      const periods = M.assetSummary(entry());
      cells.forEach(([cell, slot, read]) => {
        const value = periods[slot].recorded ? read(periods[slot]) : null;
        cell.textContent = number(value);
      });
      $('asset-missing').textContent = periods.map((period, slot) => (period.missing ? `${SLOTS[slot]} ยังไม่ได้กรอก ${period.missing} รายการ` : ''))
        .filter(Boolean).join(' · ');
    };
    const totals = (read) => SLOTS.map((_, slot) => {
      const cell = el('td', { className: 'total' });
      cells.push([cell, slot, read]);
      return cell;
    });
    const itemRow = (item, order, hint) => {
      const place = `${item.name.trim() || 'รายการใหม่'}`;
      const pulled = Boolean(item.src); // จาก HMRO Wealth: แก้ที่ต้นทางที่เดียว
      const field = (key, label, placeholder = '') => (pulled ? el('td', { className: 'locked', textContent: item[key] }) : el('td', {}, el('input', {
        value: item[key], 'aria-label': `${label} ${place}`, placeholder, data: { field: key },
        oninput: (event) => { item[key] = event.target.value; touch(); refresh(); },
      })));
      return el('tr', { data: { id: item.id } },
        el('td', { className: 'n', textContent: order }),
        field('name', 'รายการ'), field('place', 'รายละเอียด', hint), field('acquired', 'วันที่ได้มา'),
        ...SLOTS.map((label, slot) => (item.locked.includes(slot)
          ? el('td', { className: 'locked amount', textContent: number(M.toNumber(item.values[slot])) })
          : el('td', {}, numberInput(item.values, slot, `${label} ${place}`, refresh)))),
        field('note', 'หลักฐาน/หมายเหตุ'),
        pulled ? el('td', { className: 'n', title: 'ล็อก: ดึงจาก Invest App แก้ที่นี่ไม่ได้', textContent: '🔒' }) : el('td', {}, el('button', {
          type: 'button', className: 'icon', textContent: '✕', 'aria-label': `ลบ ${place}`,
          onclick: () => {
            if ((item.name.trim() || item.values.some(Boolean)) && !confirm(`ลบ “${place}” ออกจากบัญชีปี ${year}?`)) return;
            assets.splice(assets.indexOf(item), 1);
            touch();
            renderAssets();
          },
        })));
    };
    const bodies = M.ASSET_GROUPS.map(([kind, title, types]) => el('tbody', {},
      el('tr', { className: 'part' }, el('th', { colSpan: 11, textContent: title })),
      ...types.flatMap(([type, label, hint], index) => [
        el('tr', { className: 'kind' },
          el('th', { colSpan: 4 }, el('div', {}, `${index + 1}. ${label}`, el('button', {
            type: 'button', className: 'small', textContent: '+ เพิ่ม', 'aria-label': `เพิ่มรายการ ${label}`,
            onclick: () => {
              const item = M.newAsset({ type });
              assets.push(item);
              touch();
              renderAssets();
              $('asset-table').querySelector(`[data-id="${item.id}"] input`).focus();
            },
          }))),
          ...totals((period) => period.byType[type]), el('td', { colSpan: 2 })),
        ...assets.filter((item) => item.type === type).map((item, order) => itemRow(item, `${index + 1}.${order + 1}`, hint)),
      ]),
      el('tr', { className: 'sum' }, el('th', { colSpan: 4, textContent: `รวม${title}` }),
        ...totals((period) => period[kind]), el('td', { colSpan: 2 }))));
    $('asset-table').replaceChildren(
      el('thead', {}, el('tr', {},
        ...[['ที่', 'n'], ['รายการ', 'name'], ['รายละเอียด', 'text'], ['วันที่ได้มา', 'date'], ...SLOTS.map((label) => [label, '']), ['หลักฐาน/หมายเหตุ', 'text'], ['', 'n']]
          .map(([text, className]) => el('th', { textContent: text, className })))),
      ...bodies,
      el('tfoot', {},
        el('tr', { className: 'net' }, el('th', { colSpan: 4, textContent: 'ทรัพย์สินสุทธิ (ทรัพย์สิน − หนี้สิน)' }),
          ...totals((period) => period.net), el('td', { colSpan: 2 })),
        el('tr', {}, el('th', { colSpan: 4, textContent: 'เพิ่ม/ลดจากงวดก่อน' }),
          ...totals((period) => period.change), el('td', { colSpan: 2 }))));
    refresh();

    const previous = state.years[year - 1];
    const known = new Set(assets.map((item) => `${item.type} ${item.name.trim()}`));
    const pullable = previous && !previous.deleted ? M.carryAssets(previous).filter((item) => !known.has(`${item.type} ${item.name.trim()}`)) : [];
    $('pull-assets').hidden = !pullable.length;
    $('pull-assets').textContent = `ยกรายการและยอดล่าสุดมาจากปี ${year - 1} (${pullable.length} รายการ)`;
    $('pull-assets').onclick = () => { assets.push(...pullable); touch(); renderAssets(); };
    $('wealth-preview').hidden = true;
  }

  const doubleCount = (types) => {
    const names = entry().assets.filter((asset) => !asset.src && asset.name.trim() && types.has(asset.type)).map((asset) => asset.name.trim());
    return names.length ? [`มีรายการที่กรอกเองในหมวดเดียวกัน (${names.join(', ')}) ถ้าเป็นเงินก้อนเดียวกันให้ลบออก ไม่อย่างนั้นยอดจะนับซ้ำ`] : [];
  };

  // กดปุ่มเดียว: ดึงยอดที่ HMRO Wealth ส่งขึ้นคลาวด์ แล้วลงทุกงวดที่มีของปีนี้
  async function pullWealth() {
    if (!cloudRef) { toast('ยังไม่ได้เปิดซิงค์คลาวด์ เปิดที่หน้าแผน 5 ปีก่อน แล้วลองใหม่'); return; }
    if (!cloudReady) { toast('กำลังซิงค์ข้อมูล รอสักครู่แล้วกดอีกครั้ง'); return; }
    const year = current;
    $('wealth-pull').disabled = true;
    let cloud;
    try {
      cloud = (await cloudRef.parent.doc('hmroWealth').get({ source: 'server' })).data();
    } catch (error) {
      console.error(error);
      toast('ดึงยอดไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
      return;
    } finally {
      $('wealth-pull').disabled = false;
    }
    if (current !== year) return;
    if (!cloud) { toast('ยังไม่มียอดส่งมา เปิดส่งอัตโนมัติใน HMRO Wealth แท็บความมั่งคั่งก่อน'); return; }
    const periods = M.wealthPeriods(cloud, Number(year));
    if (!periods.length) { toast(`HMRO Wealth ยังไม่มียอดของปี ${year}`); return; }
    periods.forEach(({ items, slot }) => M.importWealth(entry(), items, slot));
    touch();
    renderAssets();
    const last = periods[periods.length - 1];
    $('wealth-preview').replaceChildren(
      el('h2', { textContent: 'ลงยอดจาก HMRO Wealth แล้ว' }),
      el('dl', {}, ...periods.flatMap(({ slot, asOf }) => [el('dt', { textContent: SLOTS[slot] }), el('dd', { textContent: `ยอด ณ ${M.thaiDate(asOf)}` })])),
      ...[...last.notes, ...doubleCount(new Set(periods.flatMap(({ items }) => items.filter((item) => item.value).map((item) => item.type))))]
        .map((text) => el('p', { className: 'hint', textContent: text })));
    $('wealth-preview').hidden = false;
    toast('ลงยอดจาก HMRO Wealth แล้ว');
  }

  // ตรวจยอดจากไฟล์ก่อนลงบัญชี
  function previewWealth({ asOf, items, notes }) {
    const target = entry();
    const near = M.nearestSlot(asOf, Number(current));
    const shown = items.filter((item) => item.value || target.assets.some((asset) => asset.src === `wealth:${item.key}`));
    notes = [...notes, ...doubleCount(new Set(shown.map((item) => item.type)))];
    if (near === null) notes = [...notes, `วันที่ในไฟล์ไม่ตรงกับงวดใดของปี ${current} ตรวจว่าเปิดถูกปี`];
    const select = options(el('select', { 'aria-label': 'ลงยอดในงวด' }), [['', 'เลือกงวด'], ...SLOTS.map((label, slot) => [String(slot), label])], near ?? '');
    const apply = el('button', {
      type: 'button', className: 'button primary', textContent: 'ลงยอดในบัญชี', disabled: near === null || !shown.length,
      onclick: () => {
        const { added, updated } = M.importWealth(entry(), shown, Number(select.value));
        touch();
        renderAssets();
        toast(`ลงยอด ${SLOTS[select.value]} แล้ว เพิ่ม ${added} อัปเดต ${updated} รายการ`);
      },
    });
    select.onchange = () => { apply.disabled = !select.value || !shown.length; };
    $('wealth-preview').replaceChildren(
      el('h2', { textContent: `ยอดจาก HMRO Wealth ณ ${M.thaiDate(asOf)}` }),
      el('dl', {}, ...shown.flatMap((item) => [el('dt', { textContent: item.name }), el('dd', { textContent: number(item.value) })])),
      ...(shown.length ? notes : ['ไฟล์นี้ไม่มียอด']).map((text) => el('p', { className: 'hint', textContent: text })),
      el('div', { className: 'row' }, select, apply, el('button', {
        type: 'button', className: 'button', textContent: 'ยกเลิก', onclick: () => { $('wealth-preview').hidden = true; },
      })));
    $('wealth-preview').hidden = false;
    $('wealth-preview').scrollIntoView({ block: 'nearest' });
  }

  function askYear() {
    const years = M.activeYears(state);
    const input = prompt('เพิ่มปี พ.ศ. ใด', String(years[years.length - 1].year + 1));
    if (input === null) return;
    const year = input.trim();
    if (!M.isYear(year)) { toast('กรุณาใส่ปี พ.ศ. 4 หลัก เช่น 2571'); return; }
    if (!state.years[year] || state.years[year].deleted) addYear(year);
    show(year);
  }

  // ---------- ปิดปีเก่า ----------
  function renderReset() {
    const { reset } = entry();
    document.querySelectorAll('[data-reset]').forEach((field) => { field.value = reset[field.dataset.reset]; });
    $('leftovers').replaceChildren(...reset.leftovers.map(leftoverRow));
    const previous = state.years[Number(current) - 1];
    const known = new Set(reset.leftovers.map((item) => item.text.trim()));
    const pullable = previous && !previous.deleted
      ? M.unfinishedAsLeftovers(previous).filter((item) => !known.has(item.text.trim())) : [];
    $('pull-leftovers').hidden = !pullable.length;
    $('pull-leftovers').textContent = `ดึงข้อที่ยังไม่สำเร็จของปี ${Number(current) - 1} (${pullable.length} ข้อ)`;
    $('pull-leftovers').onclick = () => {
      reset.leftovers.push(...pullable);
      touch();
      renderReset();
    };
    $('clear').replaceChildren(
      $('clear').querySelector('legend'),
      ...Object.entries(M.CLEAR_ITEMS).map(([key, label]) => el('label', {}, el('input', {
        type: 'checkbox',
        checked: reset.clear[key],
        onchange: (event) => { reset.clear[key] = event.target.checked; touch(); },
      }), label)),
    );
  }

  function leftoverRow(item) {
    const { reset, goals } = entry();
    const date = el('input', {
      type: 'date', value: item.date, 'aria-label': 'กำหนดวันที่',
      onchange: (event) => { item.date = event.target.value; touch(); },
    });
    date.style.visibility = item.decision === 'date' ? '' : 'hidden';
    const asGoal = el('button', {
      type: 'button', className: 'small', textContent: 'ตั้งเป็นเป้าหมาย',
      onclick: () => {
        goals.push(M.newGoal({ text: item.text }));
        touch();
        renderGoals();
        toast('เพิ่มในรายการเป้าหมายแล้ว');
      },
    });
    asGoal.style.visibility = ['finish', 'date'].includes(item.decision) ? '' : 'hidden';
    return el('div', { className: `leftover${item.decision === 'drop' ? ' is-drop' : ''}` },
      el('input', {
        value: item.text, 'aria-label': 'เรื่องที่ค้าง', placeholder: 'เรื่องที่ค้าง', data: { field: 'text' },
        oninput: (event) => { item.text = event.target.value; touch(); },
      }),
      options(el('select', {
        'aria-label': 'จะทำอย่างไร',
        onchange: (event) => { item.decision = event.target.value; touch(); renderReset(); },
      }), [['', 'เลือก…'], ...Object.entries(M.DECISIONS)], item.decision),
      date,
      asGoal,
      el('button', {
        type: 'button', className: 'icon', textContent: '✕', 'aria-label': 'ลบเรื่องนี้',
        onclick: () => { reset.leftovers.splice(reset.leftovers.indexOf(item), 1); touch(); renderReset(); },
      }));
  }

  // ---------- เป้าหมาย ----------
  const openGoals = new Set();

  function grow(area) {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  }

  function renderGoals() {
    const { goals } = entry();
    $('areas').replaceChildren(...Object.entries(M.AREAS).map(([key, label]) => el('div', {
      className: goals.some((goal) => goal.main && goal.area === key) ? 'has-main' : '',
    }, el('strong', { textContent: label }), el('small', { textContent: AREA_HINTS[key] }))));
    const ordered = [...goals.filter((goal) => goal.main), ...goals.filter((goal) => !goal.main)];
    $('goal-list').replaceChildren(...ordered.map((goal, index) => goalRow(goal, index, ordered)));
    document.querySelectorAll('.goal-line textarea').forEach(grow);
  }

  function goalRow(goal, index, ordered) {
    const { goals } = entry();
    const isOpen = openGoals.has(goal.id);
    const bind = (field) => (event) => { goal[field] = event.target.value; touch(); };
    const move = (step) => {
      const other = ordered[index + step];
      const from = goals.indexOf(goal);
      const to = goals.indexOf(other);
      [goals[from], goals[to]] = [goals[to], goals[from]];
      touch();
      renderGoals();
    };
    const canMove = (step) => ordered[index + step] && ordered[index + step].main === goal.main;
    const card = el('div', { className: `goal${goal.main ? ' is-main' : ''}`, data: { status: goal.status, id: goal.id } });
    const line = el('div', { className: 'goal-line' },
      el('button', {
        type: 'button', className: 'icon star', textContent: goal.main ? '★' : '☆',
        'aria-pressed': String(goal.main), 'aria-label': 'เรื่องหลัก', title: 'เรื่องหลัก',
        onclick: () => {
          if (!goal.main && goals.filter((item) => item.main).length >= M.MAX_MAIN) {
            toast(`เรื่องหลักครบ ${M.MAX_MAIN} เรื่องแล้ว เอาดาวออกจากเรื่องอื่นก่อน`);
            return;
          }
          goal.main = !goal.main;
          if (goal.main && !goal.area) openGoals.add(goal.id);
          touch();
          renderGoals();
        },
      }),
      el('span', { className: 'goal-number', textContent: `${index + 1}.` }),
      el('textarea', {
        value: goal.text, rows: 1, placeholder: 'เป้าหมาย', 'aria-label': `เป้าหมายข้อ ${index + 1}`,
        oninput: (event) => { goal.text = event.target.value.replace(/\n/g, ' '); grow(event.target); touch(); },
      }),
      options(el('select', {
        'aria-label': 'สถานะ', data: { field: 'status' },
        onchange: (event) => { goal.status = event.target.value; card.dataset.status = goal.status; touch(); },
      }), Object.entries(M.STATUSES), goal.status),
      el('div', { className: 'goal-tools' },
        el('button', {
          type: 'button', className: 'small', textContent: isOpen ? 'ย่อ' : 'รายละเอียด', 'aria-expanded': String(isOpen),
          onclick: () => { if (isOpen) openGoals.delete(goal.id); else openGoals.add(goal.id); renderGoals(); },
        }),
        el('button', {
          type: 'button', className: 'icon', textContent: '↑', 'aria-label': 'เลื่อนขึ้น', disabled: !canMove(-1), onclick: () => move(-1),
        }),
        el('button', {
          type: 'button', className: 'icon', textContent: '↓', 'aria-label': 'เลื่อนลง', disabled: !canMove(1), onclick: () => move(1),
        }),
        el('button', {
          type: 'button', className: 'icon', textContent: '✕', 'aria-label': 'ลบเป้าหมาย',
          onclick: () => {
            if (goal.text.trim() && !confirm(`ลบเป้าหมาย “${goal.text.trim()}”?`)) return;
            goals.splice(goals.indexOf(goal), 1);
            touch();
            renderGoals();
          },
        })));
    card.append(line);
    if (isOpen) {
      card.append(el('div', { className: 'goal-more' },
        el('label', {}, 'ด้าน', options(el('select', {
          onchange: (event) => { goal.area = event.target.value; touch(); renderGoals(); },
        }), [['', 'ไม่ระบุ'], ...Object.entries(M.AREAS)], goal.area)),
        el('label', {}, 'กำหนด', options(el('select', {
          onchange: (event) => { goal.quarter = Number(event.target.value); touch(); },
        }), ['ตลอดปี', 'ไตรมาส 1 (ม.ค.–มี.ค.)', 'ไตรมาส 2 (เม.ย.–มิ.ย.)', 'ไตรมาส 3 (ก.ค.–ก.ย.)', 'ไตรมาส 4 (ต.ค.–ธ.ค.)']
          .map((label, quarter) => [String(quarter), label]), goal.quarter)),
        el('label', {}, 'อยู่ใต้เป้าหมาย 5 ปี', options(el('select', { onchange: bind('plan') }), [
          ['', 'ไม่ระบุ'],
          ...plan.goals.map((item) => [item.number, `${item.number}. ${item.title}`]),
          ...(goal.plan && !plan.goals.some((item) => item.number === goal.plan) ? [[goal.plan, `ข้อ ${goal.plan}`]] : []),
        ], goal.plan)),
        el('label', { className: 'wide' }, 'ผลที่เกิดขึ้น', el('input', { value: goal.result, oninput: bind('result') })),
        el('label', { className: 'wide' }, 'รายละเอียดเพิ่มเติม (ขึ้นหน้ารายละเอียดใน PDF)',
          el('textarea', { value: goal.detail, rows: 4, oninput: bind('detail') }))));
    }
    return card;
  }

  function addGoal(fields = {}) {
    const goal = M.newGoal(fields);
    entry().goals.push(goal);
    touch();
    renderGoals();
    document.querySelector(`[data-id="${goal.id}"] textarea`).focus();
  }

  function renderPlan() {
    $('plan').hidden = !plan.goals.length;
    const theme = plan.themes[current];
    $('plan-theme').textContent = theme ? `ปี ${current} — ${theme.theme}: ${theme.mission}` : `ปี ${current} อยู่นอกช่วงแผน 5 ปี`;
    $('plan-goals').replaceChildren(...plan.goals.map((item) => el('li', {},
      el('span', { textContent: `${item.number}. ${item.target}` }),
      el('button', {
        type: 'button', className: 'small', textContent: 'เพิ่ม',
        onclick: () => addGoal({ text: item.target, plan: item.number }),
      }))));
  }

  // ---------- นิสัยและทบทวนรายเดือน ----------
  function renderRhythm() {
    const { rhythm } = entry();
    $('habit').value = rhythm.habit;
    $('habit-count').textContent = `ทำได้ ${rhythm.habitDays.length} วัน · ถ้าหลุดก็เริ่มใหม่วันถัดไป`;
    $('days').replaceChildren(...Array.from({ length: 31 }, (_, index) => index + 1).map((day) => el('button', {
      type: 'button', textContent: String(day), 'aria-pressed': String(rhythm.habitDays.includes(day)),
      onclick: () => {
        rhythm.habitDays = rhythm.habitDays.includes(day)
          ? rhythm.habitDays.filter((value) => value !== day)
          : [...rhythm.habitDays, day].sort((a, b) => a - b);
        touch();
        renderRhythm();
        $('days').children[day - 1].focus();
      },
    })));
    $('monthly').replaceChildren(...M.MONTHS.map((month, index) => el('label', { className: 'month' },
      el('span', { textContent: month }),
      el('textarea', {
        rows: 1, value: rhythm.monthly[index],
        oninput: (event) => { rhythm.monthly[index] = event.target.value; grow(event.target); touch(); },
      }))));
    document.querySelectorAll('.month textarea').forEach(grow);
  }

  // ---------- ประกาศ ----------
  function renderDoc() {
    $('date').value = entry().date;
    document.querySelectorAll('[data-doc]').forEach((field) => { field.value = entry().doc[field.dataset.doc]; });
  }

  function trimmedPng(source, width, height) {
    // ตัดขอบว่างรอบลายเซ็น และทำพื้นขาวให้โปร่งใส
    const canvas = el('canvas', { width, height });
    const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const { data } = pixels;
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let index = 0; index < data.length; index += 4) {
      const light = (data[index] + data[index + 1] + data[index + 2]) / 3;
      if (light > 200) data[index + 3] = 0;
      if (data[index + 3] > 20) {
        const x = (index / 4) % width;
        const y = Math.floor(index / 4 / width);
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    if (right < 0) return '';
    context.putImageData(pixels, 0, 0);
    const out = el('canvas', { width: right - left + 1, height: bottom - top + 1 });
    out.getContext('2d').drawImage(canvas, -left, -top);
    return out.toDataURL('image/png');
  }

  function renderSignature(box) {
    const slot = box.dataset.signature;
    const saved = state.settings.signatures[slot];
    const save = (value) => {
      state.settings.signatures[slot] = value;
      touchSettings();
      renderSignature(box);
    };
    if (saved) {
      box.replaceChildren(
        el('img', { src: saved, alt: 'ลายเซ็นที่บันทึกไว้' }),
        el('div', { className: 'row' }, el('button', {
          type: 'button', className: 'small', textContent: 'เปลี่ยนลายเซ็น', onclick: () => save(''),
        })),
      );
      return;
    }
    const canvas = el('canvas', { width: 900, height: 330, 'aria-label': 'ช่องเซ็นชื่อ' });
    const context = canvas.getContext('2d');
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const point = (event) => {
      const rect = canvas.getBoundingClientRect();
      return [(event.clientX - rect.left) * (canvas.width / rect.width), (event.clientY - rect.top) * (canvas.height / rect.height)];
    };
    let drawing = false;
    canvas.onpointerdown = (event) => {
      drawing = true;
      canvas.setPointerCapture(event.pointerId);
      context.beginPath();
      context.moveTo(...point(event));
    };
    canvas.onpointermove = (event) => {
      if (!drawing) return;
      context.lineTo(...point(event));
      context.stroke();
    };
    canvas.onpointerup = () => { drawing = false; };
    canvas.onpointercancel = canvas.onpointerup;
    const file = el('input', {
      type: 'file', accept: 'image/*',
      onchange: async () => {
        try {
          const bitmap = await createImageBitmap(file.files[0]);
          const scale = Math.min(1, 900 / bitmap.width);
          const result = trimmedPng(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
          if (result) save(result); else toast('ไม่พบลายเซ็นในรูปนี้');
        } catch {
          toast('เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ PNG หรือ JPG');
        }
      },
    });
    box.replaceChildren(canvas, el('div', { className: 'row' },
      el('button', {
        type: 'button', className: 'small', textContent: 'ใช้ลายเซ็นนี้',
        onclick: () => {
          const result = trimmedPng(canvas, canvas.width, canvas.height);
          if (result) save(result); else toast('เซ็นในช่องก่อน');
        },
      }),
      el('button', { type: 'button', className: 'small', textContent: 'เซ็นใหม่', onclick: () => renderSignature(box) }),
      el('label', { className: 'small' }, 'เลือกจากรูป', file)));
  }

  const renderSignatures = () => document.querySelectorAll('[data-signature]').forEach(renderSignature);

  function render() {
    document.querySelectorAll('[data-year]').forEach((node) => { node.textContent = current; });
    document.querySelectorAll('[data-prev-year]').forEach((node) => { node.textContent = Number(current) - 1; });
    renderHeader();
    renderReset();
    renderGoals();
    renderPlan();
    renderRhythm();
    renderDoc();
    renderSignatures();
    renderQuarters();
    renderAssets();
    renderView();
  }

  // ---------- เหตุการณ์คงที่ ----------
  $('year-select').addEventListener('change', (event) => {
    if (event.target.value === 'add') { event.target.value = current; askYear(); } else show(event.target.value);
  });
  addEventListener('hashchange', () => { start(); scrollTo(0, 0); });
  document.querySelectorAll('[data-reset]').forEach((field) => {
    field.addEventListener('input', () => { entry().reset[field.dataset.reset] = field.value; touch(); });
  });
  document.querySelectorAll('[data-doc]').forEach((field) => {
    field.addEventListener('input', () => { entry().doc[field.dataset.doc] = field.value; touch(); });
  });
  $('date').addEventListener('change', () => {
    if ($('date').value) { entry().date = $('date').value; touch(); } else renderDoc();
  });
  $('habit').addEventListener('input', () => { entry().rhythm.habit = $('habit').value; touch(); });
  $('add-goal').addEventListener('click', () => addGoal());
  $('add-leftover').addEventListener('click', () => {
    entry().reset.leftovers.push(M.newLeftover());
    touch();
    renderReset();
    $('leftovers').lastElementChild.querySelector('input').focus();
  });
  $('save-template').addEventListener('click', () => {
    state.settings.template = { ...entry().doc };
    touchSettings();
    toast('ปีที่สร้างใหม่จะใช้ข้อความนี้');
  });
  $('reset-doc').addEventListener('click', () => {
    if (!confirm(`แทนข้อความประกาศของปี ${current} ด้วยข้อความมาตรฐาน?`)) return;
    entry().doc = M.normalizeDoc(null);
    touch();
    renderDoc();
  });
  $('delete-year').addEventListener('click', () => {
    if (!confirm(`ลบข้อมูลปี ${current} ทั้งหมด? การลบจะมีผลกับทุกเครื่องที่ซิงค์`)) return;
    state.years[current] = { year: Number(current), deleted: true, updatedAt: Date.now() };
    persist();
    history.replaceState(null, '', '#');
    start();
  });
  $('logout').addEventListener('click', () => {
    if (confirm('ต้องการออกจากระบบหรือไม่? ข้อมูลที่บันทึกไว้จะไม่ถูกลบ')) logout();
  });

  // ---------- ส่งออก ----------
  function saveBlob(blob, name) {
    const link = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  async function exportPdf(deliver) {
    const buttons = [$('download'), $('open')];
    buttons.forEach((button) => { button.disabled = true; });
    $('export-status').textContent = 'กำลังสร้าง PDF…';
    try {
      const blob = await AnnualPdf.build(entry(), state.settings.signatures, {
        showResults: $('opt-results').checked,
        signEveryPage: $('opt-sign').checked,
        includeQuarters: $('opt-quarters').checked,
        includeAssets: $('opt-assets').checked,
        includeJournal: $('opt-journal').checked,
      });
      deliver(blob);
      $('export-status').textContent = 'สร้าง PDF แล้ว';
      return true;
    } catch (error) {
      console.error(error);
      $('export-status').textContent = `สร้าง PDF ไม่สำเร็จ: ${error.message}`;
      return false;
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  $('download').addEventListener('click', () => exportPdf((blob) => saveBlob(blob, `เป้าหมาย พ.ศ. ${current}.pdf`)));
  $('open').addEventListener('click', async () => {
    const tab = window.open('', '_blank'); // เปิดก่อน เพราะ Safari บล็อกแท็บที่เปิดหลังรอ
    const ok = await exportPdf((blob) => {
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url; else location.href = url;
    });
    if (!ok && tab) tab.close();
  });
  $('backup').addEventListener('click', () => {
    saveBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'เป้าหมายประจำปี-สำรอง.json');
  });
  $('wealth-pull').addEventListener('click', pullWealth);
  $('wealth-file').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    let data = null;
    try { data = M.readWealth(JSON.parse(await file.text())); } catch { /* แจ้งด้านล่าง */ }
    if (data) previewWealth(data); else toast('ไฟล์นี้ไม่ใช่ไฟล์ส่งออกจาก HMRO Wealth');
  });
  $('restore').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    let incoming;
    let goalsOnly = false;
    try {
      const raw = JSON.parse(await file.text());
      goalsOnly = raw?.kind === 'goals';
      incoming = M.normalizeState(raw);
    } catch {
      toast('ไฟล์นี้ไม่ใช่ไฟล์สำรองของระบบ');
      return;
    }
    const years = M.activeYears(incoming).map((item) => item.year);
    if (!years.length) { toast('ไม่พบข้อมูลปีใดในไฟล์นี้'); return; }
    if (goalsOnly) {
      const added = years.reduce((sum, year) => {
        if (!state.years[year] || state.years[year].deleted) state.years[year] = M.newYear(year, state.settings.template);
        const count = M.mergeGoals(state.years[year], incoming.years[year].goals);
        if (count) state.years[year].updatedAt = Date.now();
        return sum + count;
      }, 0);
      persist();
      show(years[years.length - 1], 'goals');
      toast(added ? `เพิ่มเป้าหมาย ${added} ข้อแล้ว ข้อมูลเดิมไม่เปลี่ยน` : 'มีเป้าหมายชุดนี้ครบอยู่แล้ว');
      return;
    }
    const replaced = years.filter((year) => state.years[year] && !state.years[year].deleted);
    if (replaced.length && !confirm(`ไฟล์นี้จะเขียนทับปี ${replaced.join(', ')} ที่มีอยู่ ดำเนินการต่อ?`)) return;
    const now = Date.now();
    years.forEach((year) => { state.years[year] = { ...incoming.years[year], updatedAt: now }; });
    const { signatures } = state.settings;
    ['main', 'counter'].forEach((slot) => {
      if (!signatures[slot] && incoming.settings.signatures[slot]) {
        signatures[slot] = incoming.settings.signatures[slot];
        state.settings.updatedAt = now;
      }
    });
    if (!state.settings.template && incoming.settings.template) {
      state.settings.template = incoming.settings.template;
      state.settings.updatedAt = now;
    }
    persist();
    show(years[years.length - 1]);
    toast(`นำเข้าปี ${years.join(', ')} แล้ว`);
  });

  // ---------- เข้าสู่ระบบร่วมกับหน้าแผน ----------
  function logout() {
    sessionStorage.removeItem('hmro-5y-authenticated');
    localStorage.removeItem('hmro-sso-session');
    location.replace('index.html');
  }
  let idleTimer;
  const active = () => { clearTimeout(idleTimer); idleTimer = setTimeout(logout, 30 * 60 * 1000); };
  ['click', 'keydown', 'mousemove', 'touchstart'].forEach((name) => document.addEventListener(name, active, { passive: true }));
  active();

  // ---------- คลาวด์: ใช้บัญชีเดียวกับหน้าแผน 5 ปี ----------
  function push() {
    if (!cloudRef || !cloudReady) return;
    cloudRef.set({
      payload: JSON.stringify(state),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    }).then(() => { $('sync').textContent = 'ซิงค์คลาวด์แล้ว'; }).catch(cloudError);
  }

  function cloudError(error) {
    console.error(error);
    $('sync').textContent = 'ซิงค์คลาวด์ไม่สำเร็จ ข้อมูลยังอยู่ในเครื่องนี้';
  }

  function receive(snapshot) {
    if (snapshot.metadata.hasPendingWrites || (snapshot.metadata.fromCache && !snapshot.exists)) return;
    let remote = M.normalizeState(null);
    try {
      if (snapshot.exists) remote = M.normalizeState(JSON.parse(snapshot.data().payload));
    } catch (error) {
      cloudError(error);
      return;
    }
    cloudReady = true;
    const merged = M.mergeStates(state, remote);
    if (merged.localChanged) {
      state = merged.state;
      localStorage.setItem(STORE, JSON.stringify(state));
      if (!entry() || entry().deleted) start(); else render();
    }
    if (merged.remoteBehind) push(); else $('sync').textContent = 'ซิงค์คลาวด์แล้ว';
  }

  function startCloud() {
    if (typeof firebase === 'undefined' || !window.HMRO_FIREBASE_CONFIG) return;
    firebase.initializeApp(window.HMRO_FIREBASE_CONFIG);
    let stop = null;
    firebase.auth().onAuthStateChanged((user) => {
      if (stop) stop();
      stop = null;
      cloudRef = null;
      cloudReady = false;
      if (!user) {
        $('sync').textContent = 'บันทึกในเครื่องนี้ · เปิดซิงค์ได้ที่หน้าแผน 5 ปี';
        return;
      }
      cloudRef = firebase.firestore().collection('users').doc(user.uid).collection('fiveYearPlanData').doc('annualGoals');
      stop = cloudRef.onSnapshot(receive, cloudError);
    });
  }

  // ---------- เริ่ม ----------
  function start() {
    const suggested = String(M.suggestedYear());
    const [wanted, name = 'menu'] = location.hash.slice(1).split('/');
    const exists = (year) => state.years[year] && !state.years[year].deleted;
    if (exists(wanted)) { show(wanted, name); return; }
    // ลิงก์จากการ์ดปีในแผน 5 ปี: ยังไม่มีปีนั้นก็สร้างให้ เว้นแต่เพิ่งถูกลบ
    if (M.isYear(wanted) && !state.years[wanted]) { openBlank(wanted, name); return; }
    if (exists(suggested)) { show(suggested); return; }
    const years = M.activeYears(state);
    if (years.length) show(years[years.length - 1].year); else openBlank(suggested);
  }

  // ปีเปล่าใช้ updatedAt = 0 เพื่อไม่ให้ทับข้อมูลจริงที่อยู่บนคลาวด์ ยกเว้นปีที่เพิ่งลบ ซึ่งต้องใหม่กว่าการลบ
  function openBlank(year, name) {
    state.years[year] = M.newYear(year, state.settings.template, state.years[year] ? Date.now() : 0);
    show(year, name);
  }

  start();
  startCloud();
  fetch('index.html')
    .then((response) => (response.ok ? response.text() : Promise.reject(new Error(response.status))))
    .then((html) => {
      plan = M.readPlan(new DOMParser().parseFromString(html, 'text/html'));
      renderHeader();
      renderGoals();
      renderPlan();
    })
    .catch((error) => console.warn('อ่านแผน 5 ปีไม่ได้', error));
})();
