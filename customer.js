{
const P = new URLSearchParams(location.search), T = P.get('t'), K = P.get('k');
const tabs = [['menu','เมนูอาหาร','menu'],['orders','รายการที่สั่ง','list'],['staff','เรียกพนักงาน','bell'],['bill','เช็คบิล','bill'],['survey','แบบสอบถาม','chat']];
const asks = ['ขอช้อนเพิ่ม','ขอส้อมเพิ่ม','ขอจานเพิ่ม','ขอน้ำจิ้มเพิ่ม','ขอแก้วน้ำแข็ง'];
const topics = [['overall','ความพึงพอใจโดยรวม'],['taste','รสชาติอาหาร'],['speed','ความเร็วในการบริการ']];
let cats = [], menu = [], byId = {}, busy = false, qrFor = '';
let S = { tab: 'menu', cat: null, q: '', cart: {}, rates: {}, state: { orders: [], calls: [], bill_asked: false, paid_claim: false } };

// cart survives a refresh on this phone; storage may be unavailable (private mode)
const cartKey = 'cart-' + (BRANCH || 'banchang') + '-' + T;
try { S.cart = JSON.parse(localStorage.getItem(cartKey)) || {}; } catch {}
const saveCart = () => { try { localStorage.setItem(cartKey, JSON.stringify(S.cart)); } catch {} };

const cartN = () => Object.values(S.cart).reduce((a, b) => a + b, 0);
const cartSum = () => Object.entries(S.cart).reduce((a, [id, n]) => a + (byId[id]?.price || 0) * n, 0);
const qtyCtl = (id, n) => n
  ? `<span class="qty"><button data-dec="${id}" aria-label="ลด">−</button><b>${n}</b><button data-inc="${id}" aria-label="เพิ่ม">+</button></span>`
  : `<button class="add" data-inc="${id}">หยิบใส่ตะกร้า</button>`;

function draw() {
  for (const [k] of tabs) $('v-' + k).classList.toggle('on', S.tab === k);
  $('nav').innerHTML = tabs.map(([k, l, i]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-tab="${k}" aria-current="${S.tab === k}">${ico[i]}${l}</button>`).join('');

  // menu
  $('cats').innerHTML = cats.map(c => `<button class="${!S.q && S.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${ico.bowl}${esc(c.name)}</button>`).join('');
  const q = S.q.trim();
  if (menu.length) {
    const list = q ? menu.filter(m => m.name.includes(q)) : menu.filter(m => m.category_id === S.cat);
    $('items').innerHTML = list.length ? list.map(m => `<div class="item${m.available ? '' : ' off'}"><div class="pic">${pic(m)}</div><div><h3>${esc(m.name)}</h3><div class="row"><span class="price">${baht(m.price)}</span>${m.available ? qtyCtl(m.id, S.cart[m.id] || 0) : '<span class="note">หมด</span>'}</div></div></div>`).join('') : '<p class="empty">ไม่พบเมนู</p>';
  }
  const n = cartN();
  $('bar').classList.toggle('on', S.tab === 'menu' && n > 0);
  $('barTxt').textContent = `${n} รายการ · ${baht(cartSum())}`;
  $('cartList').innerHTML = Object.entries(S.cart).map(([id, n]) => `<div class="line"><span class="n">${esc(byId[id].name)}<br><small>${baht(byId[id].price * n)}</small></span>${qtyCtl(id, n)}</div>`).join('') || '<p class="empty">ยังไม่มีรายการ</p>';
  $('cartSum').textContent = baht(cartSum());
  $('confirm').disabled = !n || busy;

  // orders (from the server)
  const st = S.state;
  $('orders').innerHTML = st.orders.length ? st.orders.map((o, i) => `<div class="box"><h2>การสั่งครั้งที่ ${i + 1} · ${hm(o.created_at)}</h2>${o.items.map(it => `<div class="line"><span class="n">${esc(it.name)}<br><small>จำนวน ${Number(it.qty)} · ${baht(it.price * it.qty)}</small></span><span class="status ${ST[o.status] ? o.status : ''}">${ST[o.status] || ''}</span></div>`).join('')}</div>`).reverse().join('') : '<p class="empty">ยังไม่ได้สั่งอาหาร ไปที่แท็บเมนูอาหารเพื่อเริ่มสั่ง</p>';

  // staff
  $('asks').innerHTML = asks.map(a => `<div class="line"><span class="n">${a}</span><button class="ghost" data-call="${a}">เรียกบริการ</button></div>`).join('');
  $('calls').innerHTML = st.calls.map(c => `<div class="line"><span class="n">${esc(c.text)}</span><small>${c.done ? 'รับทราบแล้ว · ' : ''}${hm(c.created_at)}</small></div>`).reverse().join('') || '<p class="empty">ยังไม่มีคำขอ</p>';

  // bill: same dish at the same price is merged
  const all = {};
  for (const o of st.orders) for (const it of o.items) { const k = it.id + '@' + it.price; (all[k] ??= { ...it, qty: 0 }).qty += Number(it.qty); }
  const rows = Object.values(all), total = st.orders.reduce((a, o) => a + Number(o.total), 0);
  $('billHead').textContent = `สรุปรายการอาหาร (${rows.reduce((a, r) => a + r.qty, 0)} รายการ)`;
  $('bill').innerHTML = rows.length ? rows.map(r => `<div class="line"><span>${r.qty} ×</span><span class="n">${esc(r.name)}</span><span>${(r.price * r.qty).toFixed(2)}</span></div>`).join('') + `<div class="total"><span>รวมทั้งหมด</span><span>${baht(total)}</span></div>` : '<p class="empty">ยังไม่มีรายการ</p>';
  $('askBill').disabled = !rows.length || st.bill_asked || busy;
  $('askBill').textContent = st.bill_asked ? 'แจ้งเช็คบิลแล้ว' : 'ขอเช็คบิล';
  $('billNote').textContent = st.bill_asked ? 'สแกนจ่ายด้านล่าง หรือรอพนักงานนำบิลมาที่โต๊ะ' : '';
  $('payBox').hidden = !(rows.length && st.bill_asked);
  if (!$('payBox').hidden && qrFor !== String(total)) {
    try { $('qr').innerHTML = qrSvg(payQR(CONFIG.promptpayQR, total)); qrFor = String(total); }
    catch { $('qr').textContent = 'โหลด QR ไม่ได้ แจ้งพนักงานเพื่อชำระเงิน'; }
  }
  $('payInfo').innerHTML = `<b>${baht(total)}</b>ชื่อบัญชี: ${esc(CONFIG.payName)}<small>ก่อนกดโอน ตรวจว่าชื่อในแอปธนาคารตรงกับชื่อนี้ ถ้าไม่ตรงอย่าโอน แจ้งพนักงาน</small>`;
  $('claimPaid').disabled = st.paid_claim || busy;
  $('claimPaid').textContent = st.paid_claim ? 'แจ้งร้านแล้ว รอพนักงานตรวจยอด' : 'โอนแล้ว แจ้งร้าน';

  // survey
  $('rates').innerHTML = topics.map(([k, t]) => `<div class="box"><h2>${t}</h2><div class="rate">${[['down','ปรับปรุง'],['star','ดี'],['up','ยอดเยี่ยม']].map(([ic, l], v) => `<button class="${S.rates[k] === v ? 'on' : ''}" data-rate="${k}" data-v="${v}" aria-pressed="${S.rates[k] === v}">${ico[ic]}${l}</button>`).join('')}</div></div>`).join('');
  $('sendSurvey').disabled = Object.keys(S.rates).length < topics.length || busy;
}

async function refresh() {
  const { data, error } = await sb.rpc('table_state', { p_table: T, p_token: K });
  if (error) { if (error.code === '28000') return block(error.message); return; }
  S.state = data; draw();
}
// a bad or replaced QR stops polling, so old QR codes don't keep hitting the database every 5 s
let blocked = false;
function block(msg) { blocked = true; $('app').hidden = true; $('gate').hidden = false; $('gateMsg').textContent = msg; }

// every write goes through a server function that checks this table's QR token
async function rpc(name, args, ok) {
  if (busy) return false;
  busy = true; draw();
  const { error } = await sb.rpc(name, { p_table: T, p_token: K, ...args });
  busy = false;
  if (error) toast(errMsg(error)); else if (ok) toast(ok);
  await refresh(); draw();
  return !error;
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { S.tab = d.tab; $('dim').classList.remove('on'); scrollTo(0, 0); }
  else if (d.cat) { S.cat = +d.cat; S.q = ''; $('q').value = ''; }
  else if (d.inc) { S.cart[d.inc] = (S.cart[d.inc] || 0) + 1; saveCart(); }
  else if (d.dec) { if (--S.cart[d.dec] <= 0) delete S.cart[d.dec]; saveCart(); }
  else if (d.call) return rpc('call_staff', { p_text: d.call }, 'แจ้งพนักงานแล้ว: ' + d.call);
  else if (d.rate) S.rates[d.rate] = +d.v;
  else if (b.id === 'openCart') $('dim').classList.add('on');
  else if (b.id === 'closeCart') $('dim').classList.remove('on');
  else if (b.id === 'confirm') {
    const items = Object.entries(S.cart).map(([id, qty]) => ({ id: +id, qty }));
    if (await rpc('place_order', { p_items: items }, 'ส่งรายการเข้าครัวแล้ว')) { S.cart = {}; saveCart(); $('dim').classList.remove('on'); }
  }
  else if (b.id === 'sendOther') {
    const t = $('other').value.trim(); if (!t) return toast('พิมพ์สิ่งที่ต้องการก่อน');
    if (await rpc('call_staff', { p_text: t }, 'ส่งคำขอแล้ว')) $('other').value = '';
  }
  else if (b.id === 'askBill') return rpc('ask_bill', { p_paid: false }, 'แจ้งเช็คบิลแล้ว');
  else if (b.id === 'claimPaid') return rpc('ask_bill', { p_paid: true }, 'แจ้งร้านแล้ว');
  else if (b.id === 'sendSurvey') {
    const r = S.rates;
    if (await rpc('submit_survey', { p_overall: r.overall, p_taste: r.taste, p_speed: r.speed, p_note: $('note').value.trim() }, 'ขอบคุณสำหรับความคิดเห็น')) { S.rates = {}; $('note').value = ''; }
  }
  else return;
  draw();
});
$('dim').addEventListener('click', e => { if (e.target.id === 'dim') $('dim').classList.remove('on'); });
addEventListener('keydown', e => { if (e.key === 'Escape') $('dim').classList.remove('on'); });
$('q').addEventListener('input', e => { S.q = e.target.value; draw(); });

async function start() {
  if (!/^\d{1,3}$/.test(T || '') || !K) return block('ลิงก์นี้ไม่มีเลขโต๊ะ กรุณาสแกน QR ที่ติดอยู่บนโต๊ะอีกครั้ง');
  if (!sb) return block(CONFIG.shopName + ' ยังไม่เปิดให้สั่งผ่าน QR กรุณาสั่งกับพนักงาน');
  $('app').hidden = false; $('tno').textContent = T; $('branchName').textContent = CONFIG.branch; document.title = CONFIG.shopName + ' · โต๊ะ ' + T;
  draw();
  const [c, m] = await Promise.all([
    sb.from('categories').select('id,name').order('sort'),
    sb.from('menu_items').select('id,category_id,name,price,image_url,available').order('sort').order('id')
  ]);
  if (c.error || m.error) { $('items').innerHTML = '<p class="empty">โหลดเมนูไม่ได้ ลองรีเฟรชหน้า</p>'; return; }
  cats = c.data; menu = m.data.map(x => ({ ...x, price: Number(x.price) }));
  byId = Object.fromEntries(menu.map(x => [x.id, x]));
  S.cat = cats[0]?.id ?? null;
  for (const id in S.cart) if (!byId[id]?.available) delete S.cart[id];
  saveCart(); draw();
  await refresh();
  // shortcut: customers poll every 5 s instead of realtime (they cannot read tables directly); fine for one shop
  setInterval(() => { if (!document.hidden && !blocked) refresh(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !blocked) refresh(); });
}
start();
}
