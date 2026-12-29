/* สร้าง PDF ประกาศเป้าหมายประจำปี (A4, TH Sarabun New) ในเบราว์เซอร์ */
const AnnualPdf = (() => {
  const M = AnnualModel;
  const PAGE = { width: 595.28, height: 841.89, top: 71, bottom: 71, left: 85, right: 57 };
  const WIDTH = PAGE.width - PAGE.left - PAGE.right;
  const RED = '#c00000';
  const LEADING = 1.32;

  let assetCache = null;

  async function load(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`โหลดไฟล์ ${path} ไม่สำเร็จ`);
    return response.arrayBuffer();
  }

  function loadAssets() {
    if (!assetCache) {
      assetCache = Promise.all([
        load('assets/fonts/THSarabunNew.ttf'),
        load('assets/fonts/THSarabunNew-Bold.ttf'),
        load('assets/crest-arms.png'),
        load('assets/crest-ongkarn.png'),
      ]).then(([regular, bold, arms, ongkarn]) => ({ regular, bold, arms, ongkarn }));
      assetCache.catch(() => { assetCache = null; });
    }
    return assetCache;
  }

  async function build(entry, signatures, options = {}) {
    const assets = await loadAssets();
    const pdf = new PDFDocument({
      size: 'A4',
      margin: 0,
      autoFirstPage: false,
      info: { Title: `เป้าหมาย พ.ศ. ${entry.year}` },
    });
    const chunks = [];
    pdf.on('data', (chunk) => chunks.push(chunk));
    const finished = new Promise((resolve, reject) => {
      pdf.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
      pdf.on('error', reject);
    });
    pdf.registerFont('regular', assets.regular);
    pdf.registerFont('bold', assets.bold);

    const fill = (text) => M.fill(text, entry);
    let y = PAGE.top;

    const newPage = () => { pdf.addPage(); y = PAGE.top; };
    const room = (height) => { if (y + height > PAGE.height - PAGE.bottom) newPage(); };
    const setFont = (size, bold, color = '#000') => pdf.font(bold ? 'bold' : 'regular').fontSize(size).fillColor(color);
    const measure = (text) => pdf.widthOfString(text);

    // วางข้อความหนึ่งย่อหน้า คืนตำแหน่งท้ายบรรทัดสุดท้ายไว้ต่อเครื่องหมายผล
    function paragraph(text, {
      size = 16, bold = false, align = 'left', indent = 0, left = 0, width = WIDTH - left, color = '#000', gap = 0,
    } = {}) {
      setFont(size, bold, color);
      const first = '\u0000';
      // ย่อหน้าแรกเยื้องเข้า: กันที่ไว้ด้วยตัวอักษรหลอกที่มีความกว้างเท่ากับ indent
      const widthOf = (value) => (value.startsWith(first) ? indent + measure(value.slice(1)) : measure(value));
      let end = { x: PAGE.left + left, y };
      text.split('\n').forEach((source) => {
        const lines = M.wrapText((indent ? first : '') + source.trim(), width, widthOf);
        lines.forEach((raw) => {
          const line = raw.replace(first, '');
          const offset = raw.startsWith(first) ? indent : 0;
          room(size * LEADING);
          setFont(size, bold, color);
          const lineWidth = measure(line);
          let x = PAGE.left + left + offset;
          if (align === 'center') x = PAGE.left + left + (width - lineWidth) / 2;
          if (line) pdf.text(line, x, y, { lineBreak: false });
          end = { x: x + lineWidth, y };
          y += size * LEADING;
        });
      });
      y += gap;
      return end;
    }

    function image(data, x, top, box) {
      pdf.image(data, x, top, { fit: box, align: 'center', valign: 'bottom' });
    }

    const { doc } = entry;
    const pageSignature = (doc.signer.trim() && signatures.main) || (doc.counterSigner.trim() && signatures.counter) || '';
    const cornerSignature = () => {
      if (!pageSignature || options.signEveryPage === false) return;
      // ขยับลงในขอบล่างได้ถ้าเนื้อหาเกือบเต็มหน้า จะได้ไม่มีหน้าที่มีแต่ลายเซ็น
      if (y + 64 > PAGE.height - 22) newPage();
      image(pageSignature, PAGE.width - PAGE.right - 125, Math.max(y + 2, PAGE.height - PAGE.bottom - 65), [110, 62]);
    };

    // ---------- หน้าปก ----------
    newPage();
    pdf.image(assets.arms, (PAGE.width - 145) / 2, 212, { width: 145 });
    y = 388;
    fill(doc.coverTitle).split('\n').forEach((line) => {
      setFont(28, true);
      pdf.text(line, (PAGE.width - measure(line)) / 2, y, { lineBreak: false });
      y += 60;
    });
    cornerSignature();

    // ---------- พระบรมราชโองการ ----------
    newPage();
    pdf.image(assets.ongkarn, PAGE.left + (WIDTH - 91) / 2, y, { width: 91 });
    y += 122;
    paragraph(fill(doc.heading), { size: 22, bold: true, align: 'center' });
    paragraph(fill(doc.subject), { size: 18, align: 'center' });
    y += 8;
    pdf.moveTo(PAGE.left + WIDTH / 2 - 54, y).lineTo(PAGE.left + WIDTH / 2 + 54, y).lineWidth(0.7).stroke('#000');
    y += 10;
    paragraph(fill(doc.issuer), { size: 20, align: 'center', gap: 4 });
    fill(doc.body).split('\n').filter((line) => line.trim())
      .forEach((line) => paragraph(line, { indent: 71, gap: 3 }));
    y += 4;
    paragraph(fill(doc.closing), { align: 'center' });

    const signer = fill(doc.signer).trim();
    const counter = fill(doc.counterSigner).trim();
    if (signer) {
      room(110);
      const half = WIDTH / 2 + 20;
      const left = WIDTH - half;
      if (signatures.main) image(signatures.main, PAGE.left + left + (half - 130) / 2, y + 4, [130, 62]);
      y += 72;
      paragraph(signer, { align: 'center', left, width: half });
    }
    if (counter) {
      room(110);
      y += 4;
      if (signatures.counter) image(signatures.counter, PAGE.left + 10, y, [120, 58]);
      y += 62;
      paragraph(fill(doc.counterLabel));
      paragraph(counter);
    }

    // ---------- บัญชีเป้าหมาย ----------
    const goals = M.orderedGoals(entry);
    const mark = (status, x, top) => {
      pdf.lineWidth(1.4).strokeColor(RED).lineCap('round').lineJoin('round');
      if (status === 'done') pdf.moveTo(x, top + 11).lineTo(x + 4, top + 17).lineTo(x + 15, top + 3).stroke();
      if (status === 'fail') {
        pdf.moveTo(x, top + 5).lineTo(x + 10, top + 16).moveTo(x + 10, top + 5).lineTo(x, top + 16).stroke();
      }
      if (status === 'defer' || status === 'doing') {
        pdf.moveTo(x, top + 11).lineTo(x + 14, top + 11).moveTo(x + 9, top + 7).lineTo(x + 14, top + 11)
          .lineTo(x + 9, top + 15).stroke();
      }
    };

    newPage();
    paragraph(fill(doc.coverTitle).replace(/\n/g, ' '), { size: 20, bold: true, align: 'center', gap: 6 });
    if (!goals.length) paragraph('(ยังไม่ได้บันทึกเป้าหมาย)', { align: 'center' });
    const mainCount = goals.filter((goal) => goal.main).length;
    goals.forEach((goal, index) => {
      if (mainCount && index === 0) paragraph('เรื่องหลักประจำปี', { size: 18, bold: true, gap: 2 });
      if (mainCount && index === mainCount) {
        y += 6;
        room(60);
        paragraph('เป้าหมายอื่น', { size: 18, bold: true, gap: 2 });
      }
      room(28);
      setFont(16, true);
      const numberTop = y;
      pdf.text(`${index + 1}.`, PAGE.left, numberTop, { lineBreak: false });
      const stars = goal.quarter ? ` ${'*'.repeat(goal.quarter)}` : '';
      const area = goal.main && goal.area ? `${M.AREAS[goal.area]}: ` : '';
      const end = paragraph(`${area}${goal.text.trim()}${stars}`, {
        bold: true, left: 26, width: WIDTH - 26 - (options.showResults ? 24 : 0), gap: 2,
      });
      if (options.showResults) {
        mark(goal.status, end.x + 6, end.y);
        const note = goal.result.trim() || (['defer', 'doing'].includes(goal.status) ? M.STATUSES[goal.status] : '');
        // ต่อท้ายบรรทัดเดียวกันเหมือนเขียนมือ ถ้าไม่พอค่อยขึ้นบรรทัดใหม่
        setFont(15, false, RED);
        const noteX = end.x + 28;
        if (note && noteX + measure(note) <= PAGE.width - PAGE.right) pdf.text(note, noteX, end.y + 1, { lineBreak: false });
        else if (note) paragraph(note, { size: 15, left: 26, color: RED, gap: 2 });
      }
    });
    const quarters = [1, 2, 3, 4].filter((quarter) => goals.some((goal) => goal.quarter === quarter));
    if (quarters.length) {
      y += 6;
      room(quarters.length * 21);
      quarters.forEach((quarter) => paragraph(`${'*'.repeat(quarter)} ${M.QUARTERS[quarter]}`, { size: 15, left: 26 }));
    }
    if (options.showResults && goals.length) {
      const total = M.summarize(entry);
      y += 6;
      paragraph(`ผลการดำเนินงาน: สำเร็จ ${total.done} จาก ${total.total} ข้อ (ร้อยละ ${total.percent})`, { bold: true, color: RED });
    }
    cornerSignature();

    // ---------- รายละเอียดเพิ่มเติม ----------
    if (goals.some((goal) => goal.detail.trim())) {
      newPage();
      paragraph('รายละเอียดเพิ่มเติม', { size: 18, bold: true, gap: 4 });
      goals.forEach((goal, index) => {
        if (!goal.detail.trim()) return;
        room(50);
        paragraph(`${index + 1}. ${goal.text.trim()}`, { bold: true });
        paragraph(goal.detail.trim(), { left: 18, gap: 6 });
      });
      cornerSignature();
    }

    // ---------- ตารางแนวนอน ----------
    const show = (value) => (value === null || value === undefined ? '–' : value.toLocaleString('th-TH', { maximumFractionDigits: 2 }));

    // numeric = คอลัมน์แรกที่เป็นตัวเลข (ชิดขวา)
    function wideTable({ title, columns, headers, numeric }) {
      const wide = { width: PAGE.height, height: PAGE.width, side: 25, top: 50, bottom: 40 };
      const lineHeight = 15;
      let top = 0;
      const row = (cells, { bold = false, center = false, fillColor = '', spans = [], last = numeric.last } = {}) => {
        setFont(12, bold);
        const starts = [];
        const widths = [];
        let at = 0;
        cells.forEach((_, index) => {
          const span = spans[index] || 1;
          starts.push(at);
          widths.push(columns.slice(at, at + span).reduce((sum, value) => sum + value, 0));
          at += span;
        });
        const isNumber = starts.map((start) => !center && start >= numeric.first && start <= last);
        const lines = cells.map((cell, index) => (isNumber[index] ? [cell] : M.wrapText(cell, widths[index] - 6, measure)));
        const height = Math.max(...lines.map((list) => list.length)) * lineHeight + 7;
        if (top + height > wide.height - wide.bottom) { header(); setFont(12, bold); }
        let x = wide.side;
        lines.forEach((list, index) => {
          const width = widths[index];
          if (fillColor) pdf.rect(x, top, width, height).fill(fillColor);
          pdf.rect(x, top, width, height).lineWidth(0.5).stroke('#7f8fa6');
          pdf.fillColor('#000').fontSize(12);
          list.forEach((line, order) => {
            // ตัวเลขห้ามขึ้นบรรทัดใหม่ ถ้ายาวเกินช่องให้ย่อขนาดแทน
            if (measure(line) > width - 5) pdf.fontSize(12 * ((width - 5) / measure(line)));
            let offset = 3;
            if (center) offset = (width - measure(line)) / 2;
            else if (isNumber[index]) offset = width - 3 - measure(line);
            pdf.text(line, x + offset, top + 2 + order * lineHeight, { lineBreak: false });
          });
          x += width;
        });
        top += height;
      };
      function header() {
        pdf.addPage({ size: 'A4', layout: 'landscape', margin: 0 });
        top = wide.top;
        setFont(18, true);
        pdf.text(title, (wide.width - measure(title)) / 2, top, { lineBreak: false });
        top += 32;
        headers.forEach(([cells, spans]) => row(cells, { bold: true, center: true, fillColor: '#e3eefb', spans }));
      }
      header();
      return row;
    }

    if (options.includeQuarters && goals.length) {
      const row = wideTable({
        title: `แผน/ผลการดำเนินงานรายไตรมาส พ.ศ. ${entry.year}`,
        columns: [22, 120, 82, 52, ...Array(8).fill(46), 54, 54, 40],
        numeric: { first: 4, last: 14 },
        headers: [
          [['', '', '', '', 'ไตรมาส 1', 'ไตรมาส 2', 'ไตรมาส 3', 'ไตรมาส 4', 'ทั้งปี'], [1, 1, 1, 1, 2, 2, 2, 2, 3]],
          [['ที่', 'เป้าหมาย', 'ตัวชี้วัด', 'หน่วยนับ', ...Array(5).fill(['แผน', 'ผล']).flat(), 'ร้อยละ']],
        ],
      });
      goals.forEach((goal, index) => goal.indicators.forEach((item, order) => {
        const sum = M.yearTotals(item);
        const limit = item.mode === 'cap' && item.name.trim() ? ' (ไม่เกิน)' : '';
        row([
          order ? '' : String(index + 1), order ? '' : goal.text.trim(), `${item.name.trim()}${limit}`, item.unit.trim(),
          ...[0, 1, 2, 3].flatMap((quarter) => [show(M.toNumber(item.targets[quarter])), show(M.toNumber(item.actuals[quarter]))]),
          show(sum.target), show(sum.actual), show(sum.percent),
        ]);
      }));
    }

    const holdings = entry.assets.filter((item) => item.name.trim());
    if (options.includeAssets && holdings.length) {
      const slots = ['ยอดยกมา', 'สิ้น มี.ค.', 'สิ้น มิ.ย.', 'สิ้น ก.ย.', 'สิ้น ธ.ค.'];
      const periods = M.assetSummary(entry);
      const sums = (read) => periods.map((period) => show(period.recorded ? read(period) : null));
      const title = `บัญชีแสดงรายการทรัพย์สินและหนี้สิน พ.ศ. ${entry.year}`;
      const summary = wideTable({
        title,
        columns: [32, 295, 93, 93, 93, 93, 93],
        numeric: { first: 2, last: 6 },
        headers: [[['ที่', 'รายการ (บาท)', ...slots]]],
      });
      const bold = (spans, fillColor = '') => ({ bold: true, spans, fillColor });
      M.ASSET_GROUPS.forEach(([kind, label, types]) => {
        summary([label], bold([7], '#e3eefb'));
        types.forEach(([type, name], index) => summary([String(index + 1), name, ...sums((period) => period.byType[type])]));
        summary([`รวม${label}`, ...sums((period) => period[kind])], bold([2]));
      });
      summary(['ทรัพย์สินสุทธิ (ทรัพย์สิน − หนี้สิน)', ...sums((period) => period.net)], bold([2], '#e3eefb'));
      summary(['เพิ่ม/ลดจากงวดก่อน', ...sums((period) => period.change)], bold([2]));

      const detail = wideTable({
        title: `รายละเอียดประกอบ${title}`,
        columns: [30, 132, 130, 64, 73, 73, 73, 73, 73, 71],
        numeric: { first: 4, last: 8 },
        headers: [[['ที่', 'รายการ', 'รายละเอียด', 'วันที่ได้มา', ...slots, 'หลักฐาน']]],
      });
      M.ASSET_GROUPS.forEach(([, label, types]) => types.forEach(([type, name], index) => {
        const items = holdings.filter((item) => item.type === type);
        if (!items.length) return;
        detail([`${label} ${index + 1}. ${name}`], bold([10], '#e3eefb'));
        items.forEach((item, order) => detail([
          `${index + 1}.${order + 1}`, item.name.trim(), item.place.trim(), item.acquired.trim(),
          ...item.values.map((value) => show(M.toNumber(value))), item.note.trim(),
        ]));
      }));
    }

    // ---------- บันทึกส่วนตัว (เลือกแนบ) ----------
    if (options.includeJournal) {
      const { reset, rhythm } = entry;
      const block = (title, text) => {
        if (!text.trim()) return;
        room(46);
        paragraph(title, { bold: true });
        paragraph(text.trim(), { left: 18, gap: 5 });
      };
      newPage();
      paragraph(`บันทึกปิดปี พ.ศ. ${entry.year - 1}`, { size: 20, bold: true, align: 'center', gap: 6 });
      block('อะไรดีและอยากทำต่อ', reset.good);
      block('อะไรกินพลัง', reset.drain);
      block('อะไรค้างคาใจ', reset.pending);
      block('เรื่องที่ค้าง', reset.leftovers.filter((item) => item.text.trim()).map((item) => {
        const date = item.decision === 'date' && item.date ? ` ${M.thaiDate(item.date)}` : '';
        return `– ${item.text.trim()} : ${item.decision ? M.DECISIONS[item.decision] : 'ยังไม่ตัดสินใจ'}${date}`;
      }).join('\n'));
      if (rhythm.habit.trim() || rhythm.monthly.some((note) => note.trim())) {
        y += 8;
        room(60);
        paragraph(`บันทึกระหว่างปี พ.ศ. ${entry.year}`, { size: 20, bold: true, align: 'center', gap: 6 });
        block('นิสัยเดียวของเดือนมกราคม', rhythm.habit.trim() && `${rhythm.habit.trim()} (ทำได้ ${rhythm.habitDays.length} จาก 31 วัน)`);
        rhythm.monthly.forEach((note, index) => block(M.MONTHS[index], note));
      }
    }

    pdf.end();
    return finished;
  }

  return { build };
})();
