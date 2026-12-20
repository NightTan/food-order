// the store page must never be shown inside another site's frame (clickjacking)
if (window.top !== window.self) document.documentElement.style.display = 'none';
{
let O = [], C = [], TB = [], sales = { n: 0, sum: 0 }, cats = [], menu = [], SV = [];
let sTab = 'orders', confirmKey = '', started = false, chan = null, audio = null;
const tabsDef = () => {
  const kit = O.filter(o => o.status !== 'served').length, asks = TB.filter(t => t.bill_asked).length;
  return [['orders','ออเดอร์เข้าครัว',kit],['calls','คำขอจากโต๊ะ',C.length],['tables','โต๊ะ / เช็คบิล',asks],['menu','แก้เมนู',0],['qr','QR โต๊ะ',0],['surveys','ความเห็นลูกค้า',0]];
};
// tap once to arm, tap again to do it (for things that are hard to undo)
const armed = k => confirmKey === k;
const arm = (k, b) => { confirmKey = k; const old = b.textContent; b.textContent = 'แตะอีกครั้งเพื่อยืนยัน'; setTimeout(() => { if (confirmKey === k) { confirmKey = ''; b.textContent = old; } }, 4000); };

function beep() {
  try { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .25); } catch {}
}

// ---------- voice alerts: the browser's own text-to-speech, no paid service ----------
// Clearest first: Edge "Natural" (neural, needs internet), Google, Apple Premium/Enhanced. The built-in offline Windows Thai voice is the robotic one.
let voiceOn = true, pick = '';
try { voiceOn = localStorage.getItem('voice') !== 'off'; pick = localStorage.getItem('voiceName') || ''; } catch {}
const canSpeak = 'speechSynthesis' in window;
const rank = v => (/natural|neural/i.test(v.name) ? 8 : 0) + (/online|google/i.test(v.name) ? 4 : 0) + (/premium|enhanced/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
const voicesFor = lang => canSpeak ? speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => rank(b) - rank(a)) : [];
const thVoice = () => { const th = voicesFor('th'); return th.find(v => v.name === pick) || th[0]; };
// "โต๊ะ 3 สั่ง Coke จำนวน 2" -> ["โต๊ะ 3 สั่ง ", "Coke", " จำนวน 2"], so English words get an English voice
const parts = text => String(text).match(/[A-Za-z][A-Za-z'&.\-]*(?:\s+[A-Za-z][A-Za-z'&.\-]*)*|[^A-Za-z]+/g) || [];
console.assert(JSON.stringify(parts('โต๊ะ 3 สั่ง Coke Zero จำนวน 2')) === JSON.stringify(['โต๊ะ 3 สั่ง ', 'Coke Zero', ' จำนวน 2']), 'parts self-check failed');
function say(text, force) {
  beep();
  if (!(voiceOn || force) || !canSpeak) return;
  const th = thVoice(), en = voicesFor('en')[0];
  text = String(text).slice(0, 200);
  for (const p of en ? parts(text) : [text]) {
    if (!/[\p{L}\p{N}]/u.test(p)) continue;  // skip bits that are only commas or spaces
    const isEn = en && /[A-Za-z]/.test(p);
    const u = new SpeechSynthesisUtterance(p.trim());
    u.lang = isEn ? en.lang : 'th-TH'; u.rate = isEn ? 1 : .9;
    if (isEn ? en : th) u.voice = isEn ? en : th;
    speechSynthesis.speak(u);  // queued, so parts and alerts play one after another
  }
}
function drawVoicePick() {
  const th = voicesFor('th'), cur = thVoice();
  $('voicePick').hidden = th.length < 2;
  $('voicePick').innerHTML = th.map(v => `<option value="${esc(v.name)}"${v === cur ? ' selected' : ''}>${esc(v.name.replace(/^Microsoft /, '').replace(/ - Thai.*$/, ''))}${rank(v) >= 4 ? ' (ชัด)' : ''}</option>`).join('');
}
if (canSpeak) { speechSynthesis.addEventListener('voiceschanged', drawVoicePick); drawVoicePick(); }
const voiceSample = 'โต๊ะ 5 สั่งอาหาร ข้าวผัดปู จำนวน 2, Coke จำนวน 1';
$('voicePick').addEventListener('change', e => { pick = e.target.value; try { localStorage.setItem('voiceName', pick); } catch {} say(voiceSample, true); });
const tno = id => 'โต๊ะ ' + Number(id);  // "โต๊ะ 5", not "ศูนย์ห้า"
function drawVoice() {
  $('voice').textContent = canSpeak ? (voiceOn ? 'เสียงพูด: เปิด' : 'เสียงพูด: ปิด') : 'เครื่องนี้พูดไม่ได้';
  $('voice').setAttribute('aria-pressed', voiceOn);
}
// what has already been announced; null = first load, which is never announced
let seenO = null, seenC = null, seenT = null;

// ---------- data ----------
async function loadOrders() {
  const { data, error } = await sb.from('orders').select('*').eq('paid', false).neq('status', 'cancelled').order('created_at');
  if (error) return toast(errMsg(error));
  if (seenO) for (const o of data) if (!seenO.has(o.id)) say(`${tno(o.table_id)} สั่งอาหาร ${o.items.map(i => i.name + ' จำนวน ' + i.qty).join(', ')}`);
  seenO = new Set(data.map(o => o.id));
  O = data; render('orders', 'tables');
}
async function loadCalls() {
  const { data, error } = await sb.from('calls').select('*').eq('done', false).order('created_at');
  if (error) return toast(errMsg(error));
  if (seenC) for (const c of data) if (!seenC.has(c.id)) say(`${tno(c.table_id)} ${c.text}`);
  seenC = new Set(data.map(c => c.id));
  C = data; render('calls');
}
async function loadTables() {
  const { data, error } = await sb.from('dining_tables').select('*').order('id');
  if (error) return toast(errMsg(error));
  if (seenT) for (const t of data) {
    const p = seenT[t.id];
    if (t.paid_claim && !p?.paid_claim) say(`${tno(t.id)} แจ้งว่าโอนเงินแล้ว`);
    else if (t.bill_asked && !p?.bill_asked) say(`${tno(t.id)} ขอเช็คบิล`);
  }
  seenT = Object.fromEntries(data.map(t => [t.id, t]));
  TB = data.sort((a, b) => a.id - b.id); render('tables', 'qr');
}
async function loadSales() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const { data, error } = await sb.from('orders').select('total').eq('paid', true).gte('paid_at', d.toISOString());
  if (error) return;
  sales = { n: data.length, sum: data.reduce((a, o) => a + Number(o.total), 0) }; render('tables');
}
async function loadMenu() {
  const [c, m] = await Promise.all([sb.from('categories').select('*').order('sort').order('id'), sb.from('menu_items').select('*').order('sort').order('id')]);
  if (c.error || m.error) return toast(errMsg(c.error || m.error));
  cats = c.data; menu = m.data; render('menu');
}
async function loadSurveys() {
  const { data, error } = await sb.from('surveys').select('*').order('created_at', { ascending: false }).limit(100);
  if (!error) { SV = data; render('surveys'); }
}
const loadAll = () => Promise.all([loadOrders(), loadCalls(), loadTables(), loadSales()]);

// ---------- render ----------
// only the open tab is redrawn, and the menu editor only when asked, so typing is never wiped by live updates
function render(...only) {
  const tabs = tabsDef();
  $('stabs').innerHTML = tabs.map(([k, l, n]) => `<button class="${sTab === k ? 'on' : ''}" data-stab="${k}">${l}${n ? `<span class="badge">${n}</span>` : ''}</button>`).join('');
  const waiting = tabs[0][2] + tabs[1][2];
  document.title = (waiting ? `(${waiting}) ` : '') + 'ร้าน ' + CONFIG.shopName;
  if (only.length && !only.includes(sTab)) return;
  if (sTab === 'menu' && only.length && !only.includes('menu')) return;
  $('sbody').innerHTML = views[sTab]();
}
const itemLines = items => items.map(it => `<div class="line"><b>${Number(it.qty)}×</b><span class="n">${esc(it.name)}</span></div>`).join('');
const views = {
  orders() {
    const kit = O.filter(o => o.status !== 'served');
    return kit.length ? `<div class="grid">${kit.map(o => `<div class="box ticket ${o.status === 'cooking' ? 'cooking' : 'new'}"><h2>โต๊ะ ${esc(o.table_id)} · ${hm(o.created_at)} · ${ST[o.status] || ''}</h2>${itemLines(o.items)}<div class="acts">${o.status === 'cooking'
      ? `<button class="big" data-st="${o.id}" data-to="served">เสิร์ฟแล้ว</button>`
      : `<button class="big" data-st="${o.id}" data-to="cooking">รับออเดอร์ เริ่มทำ</button>`}<button class="ghost" data-cancel="${o.id}">${armed('c' + o.id) ? 'ยืนยันยกเลิก' : 'ยกเลิก'}</button></div></div>`).join('')}</div>` : '<p class="empty">ไม่มีออเดอร์ค้าง</p>';
  },
  calls() {
    return C.length ? `<div class="grid">${C.map(c => `<div class="box"><h2>โต๊ะ ${esc(c.table_id)} · ${hm(c.created_at)}</h2><div class="line"><span class="n">${esc(c.text)}</span><button class="ghost" data-done="${c.id}">รับทราบ</button></div></div>`).join('')}</div>` : '<p class="empty">ไม่มีคำขอ</p>';
  },
  tables() {
    const open = TB.filter(t => t.bill_asked || O.some(o => o.table_id === t.id));
    const head = `<div class="pad"><div class="box"><div class="line"><span class="n">ยอดขายวันนี้ (ชำระแล้ว ${sales.n} ออเดอร์)</span><span class="stat">${baht(sales.sum)}</span></div></div></div>`;
    return head + (open.length ? `<div class="grid">${open.map(t => {
      const os = O.filter(o => o.table_id === t.id), sum = os.reduce((a, o) => a + Number(o.total), 0);
      const merged = {}; for (const o of os) for (const it of o.items) (merged[it.id + '@' + it.price] ??= { ...it, qty: 0 }).qty += Number(it.qty);
      return `<div class="box"><h2>โต๊ะ ${esc(t.id)}${t.paid_claim ? '<span class="pill">แจ้งโอนแล้ว ตรวจยอดในแอพธนาคาร</span>' : t.bill_asked ? '<span class="pill">ขอเช็คบิล</span>' : ''}</h2>
        <details><summary class="line"><span class="n">${os.length} รอบ · ${Object.values(merged).reduce((a, i) => a + i.qty, 0)} รายการ</span><b>${baht(sum)}</b></summary>${Object.values(merged).map(i => `<div class="line"><span>${i.qty}×</span><span class="n">${esc(i.name)}</span><span>${(i.price * i.qty).toFixed(2)}</span></div>`).join('')}</details>
        <div class="acts"><button class="big" data-close="${esc(t.id)}">${armed('t' + t.id) ? 'ยืนยันรับเงิน ' + baht(sum) : 'รับเงิน ปิดโต๊ะ'}</button></div></div>`;
    }).join('')}</div>` : '<p class="empty">ไม่มีโต๊ะที่เปิดอยู่</p>');
  },
  menu() {
    const catOpts = sel => `<option value="">ไม่มีหมวด</option>` + cats.map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    return `<div class="pad">
      <div class="box"><h2>หมวดอาหาร</h2>${cats.map(c => `<div class="line"><input id="cn${c.id}" value="${esc(c.name)}" aria-label="ชื่อหมวด" class="n"><input id="cs${c.id}" type="number" value="${c.sort}" style="width:80px" aria-label="ลำดับ"><button class="add" data-savecat="${c.id}">บันทึก</button><button class="ghost" data-delcat="${c.id}">${armed('k' + c.id) ? 'ยืนยันลบ' : 'ลบ'}</button></div>`).join('')}
        <form class="line" id="addCat"><input id="newCat" class="n" placeholder="ชื่อหมวดใหม่" required maxlength="60"><button class="add">เพิ่มหมวด</button></form></div>
      <div class="box"><h2>เพิ่มเมนู</h2><form class="mrow" id="addItem"><span></span><input id="niName" placeholder="ชื่อเมนู" required maxlength="100"><input id="niPrice" type="number" min="0" step="0.01" placeholder="ราคา" required><select id="niCat">${catOpts(cats[0]?.id)}</select><button class="add">เพิ่ม</button></form></div>
      <div class="box"><h2>เมนูทั้งหมด (${menu.length})</h2>${menu.map(m => `<div class="mrow"><div class="pic">${pic(m)}</div>
        <input id="mn${m.id}" value="${esc(m.name)}" aria-label="ชื่อเมนู" maxlength="100">
        <input id="mp${m.id}" type="number" min="0" step="0.01" value="${Number(m.price)}" aria-label="ราคา">
        <select id="mc${m.id}" aria-label="หมวด">${catOpts(m.category_id)}</select>
        <div class="tools"><label class="tick"><input id="ma${m.id}" type="checkbox"${m.available ? ' checked' : ''}>มีขาย</label><button data-saveitem="${m.id}">บันทึก</button><label class="file">รูป<input type="file" accept="image/*" data-photo="${m.id}"></label><button data-delitem="${m.id}">${armed('m' + m.id) ? 'ยืนยันลบ' : 'ลบ'}</button></div></div>`).join('')}</div>
    </div>`;
  },
  qr() {
    const base = new URL('./', location.href).href;
    return `<div class="pad noprint"><div class="box"><form class="line" id="addTable"><span class="n">เพิ่มโต๊ะ</span><input id="newTable" inputmode="numeric" pattern="[0-9]{1,3}" placeholder="เลขโต๊ะ" required style="width:110px"><button class="add">เพิ่ม</button><button type="button" class="add" id="print">พิมพ์ QR ทั้งหมด</button></form>
      <p class="note" style="padding:0 14px 12px">ติด QR ของแต่ละโต๊ะไว้บนโต๊ะ ลูกค้าสแกนแล้วสั่งได้เลย ถ้าสงสัยว่ามีคนเอา QR ออกไปใช้ข้างนอก กด "เปลี่ยนรหัส" แล้วพิมพ์ใหม่ (QR เก่าจะใช้ไม่ได้)</p></div></div>
      <div class="qrs">${TB.map(t => { const url = `${base}?b=${BRANCH}&t=${encodeURIComponent(t.id)}&k=${encodeURIComponent(t.token)}`; let svg = ''; try { svg = qrSvg(url); } catch { svg = '<p>โหลดตัวสร้าง QR ไม่ได้</p>'; }
        return `<div class="qrcard"><img src="mark.png" alt=""><h3>โต๊ะ ${esc(t.id)}</h3>${svg}<p>${esc(CONFIG.shopName)} · สแกนเพื่อสั่งอาหาร</p><div class="tools"><a href="${esc(url)}" target="_blank" rel="noopener">เปิดดู</a><button data-rotate="${esc(t.id)}">${armed('r' + t.id) ? 'ยืนยันเปลี่ยนรหัส' : 'เปลี่ยนรหัส'}</button></div></div>`; }).join('')}</div>`;
  },
  surveys() {
    if (!SV.length) return '<p class="empty">ยังไม่มีความเห็น</p>';
    const avg = k => { const v = SV.filter(s => s[k] != null); return v.length ? Math.round(v.reduce((a, s) => a + s[k], 0) / v.length / 2 * 100) : 0; };
    const lbl = ['ปรับปรุง', 'ดี', 'ยอดเยี่ยม'];
    return `<div class="pad"><div class="box"><h2>คะแนนเฉลี่ยจาก ${SV.length} ความเห็นล่าสุด (100 = ยอดเยี่ยมทุกคน)</h2>${[['overall','โดยรวม'],['taste','รสชาติ'],['speed','ความเร็ว']].map(([k, l]) => `<div class="line"><span class="n">${l}</span><span class="stat">${avg(k)}</span></div>`).join('')}</div>
      <div class="box"><h2>ข้อเสนอแนะ</h2>${SV.filter(s => s.note).map(s => `<div class="line"><span class="n">${esc(s.note)}</span><small>โต๊ะ ${esc(s.table_id)} · ${new Date(s.created_at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })} · ${lbl[s.overall] || ''}</small></div>`).join('') || '<p class="empty">ยังไม่มีข้อเสนอแนะ</p>'}</div></div>`;
  }
};

// ---------- actions ----------
async function save(p, ok) { const { error } = await p; if (error) { toast(errMsg(error)); return false; } if (ok) toast(ok); return true; }
const randToken = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, '0')).join('');

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !$('store').contains(b)) return; const d = b.dataset;
  if (d.stab) { sTab = d.stab; confirmKey = ''; if (sTab === 'menu') loadMenu(); if (sTab === 'surveys') loadSurveys(); return render(); }
  if (d.st) { if (await save(sb.from('orders').update({ status: d.to }).eq('id', d.st))) loadOrders(); return; }
  if (d.cancel) { if (!armed('c' + d.cancel)) return arm('c' + d.cancel, b); confirmKey = ''; if (await save(sb.from('orders').update({ status: 'cancelled' }).eq('id', d.cancel), 'ยกเลิกออเดอร์แล้ว')) loadOrders(); return; }
  if (d.done) { if (await save(sb.from('calls').update({ done: true }).eq('id', d.done))) loadCalls(); return; }
  if (d.close) { if (!armed('t' + d.close)) return arm('t' + d.close, b); confirmKey = ''; b.disabled = true; if (await save(sb.rpc('close_table', { p_table: d.close }), 'ปิดโต๊ะ ' + d.close + ' แล้ว')) loadAll(); return; }
  if (d.rotate) { if (!armed('r' + d.rotate)) return arm('r' + d.rotate, b); confirmKey = ''; if (await save(sb.from('dining_tables').update({ token: randToken() }).eq('id', d.rotate), 'เปลี่ยนรหัสแล้ว พิมพ์ QR ใหม่')) loadTables(); return; }
  if (d.savecat) { const id = d.savecat; if (await save(sb.from('categories').update({ name: $('cn' + id).value.trim(), sort: +$('cs' + id).value || 0 }).eq('id', id), 'บันทึกแล้ว')) loadMenu(); return; }
  if (d.delcat) { if (!armed('k' + d.delcat)) return arm('k' + d.delcat, b); confirmKey = ''; if (await save(sb.from('categories').delete().eq('id', d.delcat), 'ลบหมวดแล้ว')) loadMenu(); return; }
  if (d.saveitem) {
    const id = d.saveitem, price = Number($('mp' + id).value);
    if (!$('mn' + id).value.trim() || !(price >= 0)) return toast('กรอกชื่อและราคาให้ถูกต้อง');
    if (await save(sb.from('menu_items').update({ name: $('mn' + id).value.trim(), price, category_id: +$('mc' + id).value || null, available: $('ma' + id).checked }).eq('id', id), 'บันทึกแล้ว')) loadMenu();
    return;
  }
  // past orders keep their own copy of name and price, so deleting a dish never changes old bills
  if (d.delitem) { if (!armed('m' + d.delitem)) return arm('m' + d.delitem, b); confirmKey = ''; if (await save(sb.from('menu_items').delete().eq('id', d.delitem), 'ลบเมนูแล้ว')) loadMenu(); return; }
  if (b.id === 'print') return print();
  if (b.id === 'voiceTest') {
    if (!audio) try { audio = new AudioContext(); } catch {}
    if (!canSpeak) return toast('เครื่องนี้พูดไม่ได้');
    say(voiceSample, true);
    const th = thVoice();
    if (!th) toast('เครื่องนี้ไม่มีเสียงภาษาไทย แนะนำเปิดหน้าร้านด้วย Microsoft Edge หรือ Chrome บนมือถือ Android');
    else if (rank(th) < 4) toast('เสียงไทยของเครื่องนี้ไม่ค่อยชัด เปิดหน้าร้านด้วย Microsoft Edge จะได้เสียงที่ชัดกว่า');
    return;
  }
  if (b.id === 'voice') {
    voiceOn = !voiceOn; try { localStorage.setItem('voice', voiceOn ? 'on' : 'off'); } catch {}
    if (!audio) try { audio = new AudioContext(); } catch {}
    drawVoice(); if (voiceOn) say('เปิดเสียงแจ้งเตือนแล้ว');  // also unlocks speech on iPad/iPhone
    if (voiceOn && canSpeak && !speechSynthesis.getVoices().some(v => /^th/i.test(v.lang)))
      toast('เครื่องนี้ไม่มีเสียงภาษาไทย ดูวิธีติดตั้งใน README หรือใช้แท็บเล็ต/มือถือแทน');
    return;
  }
  if (b.id === 'logout') { await sb.auth.signOut(); location.reload(); }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'loginForm') {
    $('loginBtn').disabled = true; $('loginMsg').textContent = '';
    try { audio = new AudioContext(); } catch {}  // unlocked by this click, used for new-order beeps
    const { error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('pw').value });
    $('loginBtn').disabled = false;
    if (error) $('loginMsg').textContent = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
    return;
  }
  if (f.id === 'addCat') { if (await save(sb.from('categories').insert({ name: $('newCat').value.trim(), sort: cats.length + 1 }), 'เพิ่มหมวดแล้ว')) loadMenu(); }
  if (f.id === 'addItem') {
    const price = Number($('niPrice').value);
    if (await save(sb.from('menu_items').insert({ name: $('niName').value.trim(), price, category_id: +$('niCat').value || null, sort: menu.length + 1 }), 'เพิ่มเมนูแล้ว')) loadMenu();
  }
  if (f.id === 'addTable') {
    const id = $('newTable').value.trim().padStart(2, '0');
    if (!/^\d{1,3}$/.test(id)) return toast('เลขโต๊ะเป็นตัวเลข 1-3 หลัก');
    if (await save(sb.from('dining_tables').insert({ id }), 'เพิ่มโต๊ะ ' + id + ' แล้ว')) loadTables();
  }
});

document.addEventListener('change', async e => {
  const id = e.target.dataset?.photo; if (!id) return;
  const file = e.target.files[0]; if (!file) return;
  if (!file.type.startsWith('image/')) return toast('เลือกไฟล์รูปภาพ');
  if (file.size > 3 * 1024 * 1024) return toast('รูปใหญ่เกิน 3 MB');
  toast('กำลังอัปโหลด…');
  const path = `${id}-${Date.now()}.${(file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const up = await sb.storage.from('menu').upload(path, file, { contentType: file.type });
  if (up.error) return toast(errMsg(up.error));
  const url = sb.storage.from('menu').getPublicUrl(path).data.publicUrl;
  if (await save(sb.from('menu_items').update({ image_url: url }).eq('id', id), 'เปลี่ยนรูปแล้ว')) loadMenu();
});

// ---------- session ----------
async function enter() {
  const { data: ok } = await sb.rpc('is_staff');
  if (!ok) { $('login').hidden = false; $('store').hidden = true; $('loginMsg').textContent = 'บัญชีนี้ยังไม่ได้เป็นพนักงาน ให้เจ้าของร้านเพิ่มก่อน'; await sb.auth.signOut(); return; }
  $('login').hidden = true; $('store').hidden = false;
  if (started) return;
  started = true; render(); drawVoice();
  await loadAll();
  chan = sb.channel('store')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { loadOrders(); loadSales(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, loadCalls)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dining_tables' }, loadTables)
    .subscribe(s => { $('live').textContent = s === 'SUBSCRIBED' ? 'ออนไลน์' : 'กำลังเชื่อมต่อ…'; if (s === 'SUBSCRIBED') loadAll(); });
  // safety net if a realtime message is missed
  setInterval(() => { if (!document.hidden) loadAll(); }, 30000);
}
if (!BRANCH || !sb) {
  // no branch in the link (or it has no database yet): pick a branch first
  $('login').hidden = false; $('loginForm').hidden = true; $('loginTitle').textContent = 'เลือกสาขา';
  $('branches').hidden = false;
  $('branches').innerHTML = Object.entries(BRANCHES).map(([k, v]) => v.supabaseUrl
    ? `<a href="?b=${k}">${esc(v.branch)}</a>` : `<a class="off" aria-disabled="true">${esc(v.branch)} (ยังไม่เปิดระบบ)</a>`).join('');
} else {
  $('loginTitle').textContent = 'หน้าจอร้าน ' + CONFIG.branch; $('branchName').textContent = 'หน้าจอร้าน · ' + CONFIG.branch;
  sb.auth.onAuthStateChange((ev, session) => {
    if (session) setTimeout(enter);  // don't call supabase inside the auth callback
    else { $('login').hidden = false; $('store').hidden = true; }
  });
}
}
