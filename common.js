// shared by index.html (customer) and store.html (staff)
// null while a branch has no Supabase project yet; each page shows a "not open yet" message then
const sb = CONFIG.supabaseUrl ? supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const baht = n => Number(n).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' บาท';
const hm = t => new Date(t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
const errMsg = e => e?.message || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

function toast(t) {
  const e = $('toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200);
}

// placeholder dish drawing when a menu item has no photo
function plate(name) {
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `<svg viewBox="0 0 70 70" aria-hidden="true"><ellipse cx="35" cy="38" rx="33" ry="26" fill="#fff" stroke="#ddd"/><ellipse cx="35" cy="37" rx="22" ry="16" fill="hsl(${h} 60% 62%)"/><circle cx="27" cy="33" r="6" fill="hsl(${(h + 40) % 360} 55% 42%)"/><circle cx="42" cy="38" r="5" fill="hsl(${(h + 40) % 360} 55% 42%)"/><circle cx="36" cy="30" r="3" fill="#5a9e3a"/></svg>`;
}
const pic = m => m.image_url && String(m.image_url).startsWith('https://')
  ? `<img src="${esc(m.image_url)}" alt="" loading="lazy">` : plate(m.name);

// Thai QR PromptPay payload (EMVCo). Phone -> 0066 + 9 digits; 13-digit id as is.
function crc16(s) {
  let c = 0xFFFF;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xFFFF : c << 1 & 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
console.assert(crc16('123456789') === '29B1', 'crc16 self-check failed');
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
function promptpay(id, amount) {
  id = String(id).replace(/\D/g, '');
  const acc = id.length >= 13 ? tlv('02', id) : tlv('01', ('0000000000000' + id.replace(/^0/, '66')).slice(-13));
  const s = tlv('00', '01') + tlv('01', '12') + tlv('29', tlv('00', 'A000000677010111') + acc) + tlv('53', '764') + tlv('54', Number(amount).toFixed(2)) + tlv('58', 'TH') + '6304';
  return s + crc16(s);
}
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
}

const ico = {
  bowl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  bill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6M9 12h6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v11H9l-5 4Z"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4v10M7 14l4 6c1 1 3 0 3-1v-5h5a2 2 0 0 0 2-2l-2-7a2 2 0 0 0-2-1H7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 20V10M7 10l4-6c1-1 3 0 3 1v5h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1H7"/></svg>'
};
const ST = { new: 'รอรับออเดอร์', cooking: 'กำลังทำ', served: 'เสิร์ฟแล้ว', cancelled: 'ยกเลิก' };
