// แถบเชื่อมระบบด้านบนสุด ใช้ร่วมกันทุกหน้า
// ระบบอื่นที่อยู่คนละเว็บ เพิ่มใน systems-config.js: window.HMRO_SYSTEMS = [{ name, url }]
(() => {
  const bar = document.getElementById('sysbar');
  if (!bar) return;
  const systems = [
    { name: 'แผน 5 ปี', url: 'index.html' },
    { name: 'เป้าหมายประจำปี', url: 'annual-goals.html' },
    ...(Array.isArray(window.HMRO_SYSTEMS) ? window.HMRO_SYSTEMS : []),
  ].filter((item) => item?.name && /^(https:\/\/|[\w./-]+(#|\?|$))/.test(item.url || ''));
  // เว็บบางแห่งตัด .html ออก และหน้าแรกเป็น / เฉย ๆ
  const page = (path) => path.split('/').pop().replace(/\.html$/, '') || 'index';

  const links = document.createElement('div');
  links.className = 'sysbar-links';
  links.setAttribute('role', 'navigation');
  links.setAttribute('aria-label', 'ระบบทั้งหมด');
  systems.forEach(({ name, url }) => {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = name;
    if (link.origin === location.origin && page(link.pathname) === page(location.pathname)) link.setAttribute('aria-current', 'page');
    links.append(link);
  });
  const title = document.createElement('strong');
  title.textContent = 'HMRO PLAN MONITORING SYSTEM: HMPMS';
  const inner = document.createElement('div');
  inner.className = 'wrap sysbar-inner';
  inner.append(title, links);
  bar.append(inner);
})();
