// แถบเชื่อมระบบด้านบนสุดและท้ายหน้า ใช้ร่วมกันทุกหน้า
// ระบบอื่นที่อยู่คนละเว็บ เพิ่มใน systems-config.js: window.HMRO_SYSTEMS = [{ name, url }]
window.HMPMS = (() => {
  const NAME = 'HMRO PLAN MONITORING SYSTEM';
  const FIRST_YEAR = 2026;
  const systems = [
    { name: 'แผน 5 ปี', url: 'index.html' },
    { name: 'เป้าหมายประจำปี', url: 'annual-goals.html' },
    ...(Array.isArray(window.HMRO_SYSTEMS) ? window.HMRO_SYSTEMS : []),
  ].filter((item) => item?.name && /^(https:\/\/|[\w./-]+(#|\?|$))/.test(item.url || ''));
  // เว็บบางแห่งตัด .html ออก และหน้าแรกเป็น / เฉย ๆ
  const page = (path) => path.split('/').pop().replace(/\.html$/, '') || 'index';

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  function links(className, label) {
    const box = el('div', className);
    box.setAttribute('role', 'navigation');
    box.setAttribute('aria-label', label);
    systems.forEach(({ name, url }) => {
      const link = el('a', '', name);
      link.href = url;
      if (link.origin === location.origin && page(link.pathname) === page(location.pathname)) link.setAttribute('aria-current', 'page');
      box.append(link);
    });
    return box;
  }

  function bar() {
    document.getElementById('sysbar').append(
      el('div', 'wrap sysbar-inner', el('strong', '', `${NAME}: HMPMS`), links('sysbar-links', 'ระบบทั้งหมด')));
  }

  // ข้อความเฉพาะของแต่ละหน้าเขียนไว้ใน <footer> ได้ จะถูกจัดไว้คอลัมน์ขวา
  function footer() {
    const foot = document.getElementById('sysfoot');
    const extra = [...foot.children];
    const crest = el('img');
    crest.src = 'assets/crest-arms.png';
    crest.alt = '';
    const year = new Date().getFullYear();
    const years = year > FIRST_YEAR ? `${FIRST_YEAR}–${year}` : FIRST_YEAR;
    foot.replaceChildren(
      el('div', 'wrap sysfoot-main',
        el('div', 'sysfoot-owner', crest, el('div', '',
          el('strong', '', 'HMPMS'), el('span', '', NAME),
          el('p', '', 'พัฒนาโดยสำนักงานดิจิทัลราชสำนัก', el('br'), 'Office of the Digital Affairs, HMRO'))),
        el('div', 'sysfoot-side', links('sysfoot-links', 'ระบบทั้งหมด (ท้ายหน้า)'), ...extra)),
      el('div', 'sysfoot-legal', el('div', 'wrap',
        el('span', '', `© ${years} HMRO. All rights reserved.`), el('span', '', 'สงวนลิขสิทธิ์'))));
  }

  bar();
  return { footer };
})();
