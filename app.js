/* ArusKas - aplikasi web. Semua kredensial ada di config.js (tidak ditanam di sini). */
(function () {
'use strict';
const CFG = Object.assign({ API_URL: '', PIN_SALT: '', LOCK_TIMEOUT_MENIT: 10, NAMA_APP: 'ArusKas' }, window.APP_CONFIG || {});
const DEMO = !CFG.API_URL;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KAT = { MASUK: ['Bulanan', 'Harian', 'Bebas'], KELUAR: ['Wajib', 'Jajan', 'Bayar Hutang', 'Bayar Target', 'Pinjamkan/Traktir'], INVESTASI: ['Tabungan', 'Skill', 'Cadangan'] };
const INV = ['Tabungan', 'Skill', 'Cadangan'];
const POS = ['Pokok', 'Bensin', 'Jajan'];
const TIPE_LABEL = { MASUK: 'Masuk', KELUAR: 'Keluar', INVESTASI: 'Investasi', TRANSFER: 'Transfer', HUTANG: 'Hutang', MUTASI: 'Mutasi' };
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SUMBER_AUTO = ['auto_15_10_5', 'rebalance'];

const S = {
  token: sessionStorage.getItem('ak_token') || '', data: null, loading: false,
  prefs: Object.assign({ theme: '', hide: false, mode: '', hari: 0 }, JSON.parse(localStorage.getItem('ak_prefs') || '{}')),
  period: { mode: 'bulan', key: '', year: '' }, page: 1, q: '', fTipe: '', fKat: '', fReview: false, charts: {}, lockTimer: null, tutupSudah: false
};

/* ---------- util ---------- */
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const rp = (n, force) => (S.prefs.hide && !force) ? 'Rp •••••' : (n < 0 ? '-' : '') + 'Rp ' + nf.format(Math.abs(Math.round((n || 0) * 100) / 100));
const rpPlain = n => nf.format(n || 0);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
function parseNum(s) {
  s = String(s == null ? '' : s).replace(/Rp|\s/gi, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = parseFloat(s); return isNaN(v) ? 0 : v;
}
const cfgv = (k, d) => { const c = S.data && S.data.config; return c && c[k] !== undefined && c[k] !== '' ? c[k] : d; };
const cfgn = (k, d) => { const v = Number(cfgv(k, d)); return isNaN(v) ? d : v; };
const cfgb = (k, d) => { const v = cfgv(k, d); return v === true || String(v).toUpperCase() === 'TRUE'; };
const dompetMap = () => { const m = {}; (S.data.dompet || []).forEach(d => m[d.id] = d); return m; };
const dompetNama = id => { const d = dompetMap()[id]; return d ? d.nama : (id || ''); };
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 3600); }
function savePrefs() { localStorage.setItem('ak_prefs', JSON.stringify(S.prefs)); }

/* ---------- SHA-256 (WebCrypto, dengan cadangan murni JS) ---------- */
async function sha256(str) {
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  return sha256js(str);
}
function sha256js(ascii) {
  const r = (v, a) => (v >>> a) | (v << (32 - a)); const bytes = Array.from(new TextEncoder().encode(ascii));
  const K = [], H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; let pr = 0;
  for (let c = 2; pr < 64; c++) { let p = true; for (let i = 2; i * i <= c; i++) if (c % i === 0) { p = false; break; } if (p) K[pr++] = (Math.pow(c, 1 / 3) * 4294967296) | 0; }
  const l = bytes.length * 8; bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (l >>> (i * 8)) & 255);
  for (let o = 0; o < bytes.length; o += 64) {
    const w = []; for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/* ---------- API ---------- */
async function apiRead(action) {
  if (DEMO) return demoData();
  const res = await fetch(CFG.API_URL + '?action=' + encodeURIComponent(action) + '&token=' + encodeURIComponent(S.token));
  const j = await res.json(); if (!j.ok) { const e = new Error(j.error || 'Gagal'); e.auth = j.auth === false; throw e; } return j.data;
}
async function apiWrite(action, payload) {
  if (DEMO) { toast('Mode demo: perubahan tidak disimpan. Isi API_URL di config.js.', true); throw new Error('demo'); }
  const res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, token: S.token }, payload)) });
  const j = await res.json(); if (!j.ok) { const e = new Error(j.error || 'Gagal'); e.auth = j.auth === false; throw e; } return j.data;
}
async function muat(silent) {
  S.loading = true; if (!silent) $('#app').classList.add('loading');
  try { S.data = await apiRead('bootstrap'); }
  finally { S.loading = false; $('#app').classList.remove('loading'); }
  if (!(DEMO && S.prefs.modeSet)) { S.prefs.mode = String(cfgv('mode_bulan', 'KALENDER')).toUpperCase(); S.prefs.hari = cfgn('hari_awal_siklus', 25); }
  if (!S.period.key) { S.period.key = keyOf(today()); S.period.year = S.period.key.slice(0, 4); }
  render();
}
async function aksi(action, payload, okMsg) {
  try { const r = await apiWrite(action, payload); await muat(true); if (okMsg) toast(okMsg); return r; }
  catch (e) { if (e.message !== 'demo') { if (e.auth) { kunci(); } toast(e.message, true); } throw e; }
}

/* ---------- periode ---------- */
function keyOf(d) {
  if (!d) return ''; const p = d.split('-').map(Number); let y = p[0], m = p[1];
  if (S.prefs.mode === 'SIKLUS' && p[2] < S.prefs.hari) { m--; if (m === 0) { m = 12; y--; } }
  return y + '-' + pad(m);
}
function keyLabel(k) {
  const [y, m] = k.split('-').map(Number);
  if (S.prefs.mode === 'SIKLUS') { const h = S.prefs.hari; const n = m === 12 ? 1 : m + 1; return h + ' ' + BLN[m - 1] + ' – ' + (h - 1) + ' ' + BLN[n - 1] + ' ' + (m === 12 ? y + 1 : y); }
  return BLN[m - 1] + ' ' + y;
}
function inPeriod(t) {
  if (S.period.mode === 'semua') return true; if (!t.tanggal) return false;
  const k = keyOf(t.tanggal); return S.period.mode === 'bulan' ? k === S.period.key : k.slice(0, 4) === S.period.year;
}
function semuaKey() {
  const s = new Set((S.data.transaksi || []).filter(t => t.tanggal).map(t => keyOf(t.tanggal))); s.add(keyOf(today())); s.add(S.period.key);
  return Array.from(s).sort().reverse();
}

/* ---------- metrik ---------- */
function metrik(list) {
  const m = { masuk: 0, masukBase: 0, bebas: 0, keluar: 0, diskon: 0, inv: { Tabungan: 0, Skill: 0, Cadangan: 0 }, invTotal: 0, byKat: {}, byBulan: {} };
  list.forEach(t => {
    const k = t.tanggal ? keyOf(t.tanggal) : null; const b = k ? (m.byBulan[k] = m.byBulan[k] || { masuk: 0, keluar: 0 }) : null;
    if (t.tipe === 'MASUK') { m.masuk += t.nominal; if (t.kategori === 'Bebas') m.bebas += t.nominal; else m.masukBase += t.nominal; if (b) b.masuk += t.nominal; }
    else if (t.tipe === 'KELUAR') { const net = t.nominal - (t.diskon || 0); m.keluar += net; m.diskon += t.diskon || 0; m.byKat[t.kategori] = (m.byKat[t.kategori] || 0) + net; if (b) b.keluar += net; }
    else if (t.tipe === 'INVESTASI') { if (m.inv[t.kategori] !== undefined) m.inv[t.kategori] += t.nominal; m.invTotal += t.nominal; }
  });
  return m;
}
function saldoDompet() {
  const cut = String(cfgv('tanggal_saldo_awal', '0000-00-00')).slice(0, 10); const s = {};
  (S.data.dompet || []).forEach(d => s[d.id] = Number(d.saldo_awal) || 0);
  (S.data.transaksi || []).forEach(t => {
    if (t.sumber === 'susulan') { if (t.dompet_tujuan && s[t.dompet_tujuan] !== undefined) s[t.dompet_tujuan] += t.nominal; return; }   // penyesuaian historis: selalu menambah modal tujuan, tidak memotong dompet
    if (!t.tanggal || t.tanggal < cut) return;
    if (t.dompet_asal && s[t.dompet_asal] !== undefined) s[t.dompet_asal] -= t.nominal - (t.tipe === 'KELUAR' ? (t.diskon || 0) : 0);
    if (t.dompet_tujuan && s[t.dompet_tujuan] !== undefined) s[t.dompet_tujuan] += t.nominal;
  });
  return s;
}
function paramAlokasi() {
  return { persen: cfgn('alokasi_investasi', 0.3), unit: cfgn('pembulatan', 1000), mode: String(cfgv('pembulatan_mode', 'NEAREST')).toUpperCase(),
    rasio: { Tabungan: cfgn('rasio_tabungan', 0.15), Skill: cfgn('rasio_skill', 0.10), Cadangan: cfgn('rasio_cadangan', 0.05) } };
}
/* sama persis dengan hitungAlokasi() di Code.gs */
function hitungAlokasi(nominal, p, aktual, baseKum, rebalance) {
  const unit = p.unit > 0 ? p.unit : 1; const bulat = x => p.mode === 'FLOOR' ? Math.floor(x + 1e-9) : p.mode === 'CEIL' ? Math.ceil(x - 1e-9) : Math.round(x + 1e-9);
  const totalUnit = Math.max(0, bulat(nominal * p.persen / unit)); const hasil = { Tabungan: 0, Skill: 0, Cadangan: 0 };
  if (!totalUnit) return { total: 0, alok: hasil };
  const total = totalUnit * unit; const sumR = INV.reduce((s, k) => s + p.rasio[k], 0); const jumlah = {}, def = {}; let sumDef = 0;
  if (rebalance) { const base = baseKum + nominal; INV.forEach(k => { def[k] = Math.max(0, p.rasio[k] * base - (aktual[k] || 0)); sumDef += def[k]; }); }
  INV.forEach(k => { jumlah[k] = (rebalance && sumDef > 0) ? (sumDef >= total ? total * def[k] / sumDef : def[k] + (total - sumDef) * p.rasio[k] / sumR) : total * p.rasio[k] / sumR; });
  const lantai = {}; let pakai = 0; const sisa = [];
  INV.forEach(k => { const u = jumlah[k] / unit; lantai[k] = Math.floor(u + 1e-9); pakai += lantai[k]; sisa.push({ k, f: u - lantai[k] }); });
  sisa.sort((a, b) => b.f - a.f); for (let i = 0; i < totalUnit - pakai; i++) lantai[sisa[i % 3].k]++;
  INV.forEach(k => hasil[k] = Math.round(lantai[k] * unit * 100) / 100); return { total, alok: hasil };
}
function keadaanRasio(kecualiId) {
  const mulai = String(cfgv('tanggal_mulai_rasio', '2000-01-01')).slice(0, 10); const aktual = { Tabungan: 0, Skill: 0, Cadangan: 0 }; let base = 0;
  (S.data.transaksi || []).forEach(t => {
    if (!t.tanggal || t.tanggal < mulai) return; if (kecualiId && (t.id === kecualiId || t.parent_id === kecualiId)) return;
    if (t.tipe === 'MASUK' && t.kategori !== 'Bebas') base += t.nominal; if (t.tipe === 'INVESTASI' && aktual[t.kategori] !== undefined) aktual[t.kategori] += t.nominal;
  });
  return { aktual, base };
}
function hutangRingkas() {
  const tx = S.data.transaksi || []; const out = [];
  (S.data.hutang || []).forEach(h => {
    const pokok = tx.filter(t => t.tipe === 'HUTANG' && t.hutang_id === h.id).reduce((a, t) => a + t.nominal, 0);
    const bayar = tx.filter(t => t.tipe === 'KELUAR' && t.kategori === 'Bayar Hutang' && t.hutang_id === h.id).reduce((a, t) => a + t.nominal - (t.diskon || 0), 0);
    const lunas = h.status === 'LUNAS'; out.push(Object.assign({}, h, { pokok, bayar, sisa: lunas ? 0 : Math.max(0, pokok - bayar), lunas }));
  }); return out.sort((a, b) => (b.id === 'ht_defisit') - (a.id === 'ht_defisit'));
}
/* Sisa bulanan seperti kolom "Sisa" Excel: Masuk(Bulanan+Harian) - (Keluar bersih + Investasi). Bayar Hutang, investasi susulan & Bebas dikecualikan. */
function defisitInfo(key) {
  let masuk = 0, keluar = 0, inv = 0;
  (S.data.transaksi || []).forEach(t => {
    if (!t.tanggal || keyOf(t.tanggal) !== key) return;
    if (t.tipe === 'MASUK' && t.kategori !== 'Bebas') masuk += t.nominal;
    else if (t.tipe === 'KELUAR' && t.kategori !== 'Bayar Hutang') keluar += t.nominal - (t.diskon || 0);
    else if (t.tipe === 'INVESTASI' && t.sumber !== 'susulan') inv += t.nominal;
  });
  return { masuk, keluar, inv, sisa: masuk - (keluar + inv) };
}
function piutangRingkas() {
  const tx = S.data.transaksi || [];
  return (S.data.piutang || []).map(p => {
    const bayar = tx.filter(t => t.tipe === 'MASUK' && t.piutang_id === p.id).reduce((a, t) => a + t.nominal, 0);
    const sisaRaw = Math.max(0, p.nominal - bayar);
    return Object.assign({}, p, { bayar, sisaRaw, sisa: p.status === 'AKTIF' ? sisaRaw : 0 });
  });
}
function targetStatus() {
  const tx = S.data.transaksi || []; const t0 = today();
  return (S.data.target || []).filter(t => t.aktif).map(t => {
    const kumpul = tx.filter(x => x.tipe === 'KELUAR' && x.target_id === t.id).reduce((a, x) => a + x.nominal - (x.diskon || 0), 0);
    const sisa = Math.max(0, t.nominal - kumpul); const st = sisa <= 0 ? 'Lunas' : (t.jatuh_tempo && t.jatuh_tempo < t0 ? 'Lewat Jatuh Tempo' : 'Belum Lunas');
    return Object.assign({}, t, { kumpul, sisa, status: st });
  });
}

/* ---------- tema, kunci ---------- */
function setTheme(t) { S.prefs.theme = t; document.documentElement.dataset.theme = t; savePrefs(); if (S.data) renderCharts(); }
function initTheme() { if (!S.prefs.theme) S.prefs.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; document.documentElement.dataset.theme = S.prefs.theme; }
function kunci() { S.token = ''; sessionStorage.removeItem('ak_token'); S.data = null; S.tutupSudah = false; $('#lock').classList.remove('hidden'); $('#app').classList.add('hidden'); $('#pinInfo').textContent = ''; pin = ''; renderDots(); closeModal(); }
function resetIdle() {
  clearTimeout(S.lockTimer); const m = Number(CFG.LOCK_TIMEOUT_MENIT); if (!m || !S.token) return;
  S.lockTimer = setTimeout(() => { kunci(); }, m * 60000);
}
let pin = '';
function renderDots() { $$('#dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length)); }
async function tekan(k) {
  if (k === 'x') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; renderDots();
  if (pin.length === 6) {
    $('#pinInfo').textContent = 'Memeriksa…';
    try {
      S.token = await sha256(pin + ':' + CFG.PIN_SALT);
      await muat(); sessionStorage.setItem('ak_token', S.token);
      $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden'); resetIdle(); pin = ''; renderDots(); jalankanTutup();
    } catch (e) {
      S.token = ''; pin = ''; renderDots(); $('#pinInfo').textContent = e.message === 'Failed to fetch' ? 'Tidak bisa menghubungi server. Cek API_URL.' : e.message; $('#dots').classList.add('shake'); setTimeout(() => $('#dots').classList.remove('shake'), 400);
    }
  }
}

/* ---------- render utama ---------- */
function render() {
  $('#demoBadge').classList.toggle('hidden', !DEMO);
  renderPeriodBar(); renderKPI(); renderRasio(); renderWallets(); renderBudget(); renderTargets(); renderHutang(); renderPiutang(); renderHistory(); renderCharts();
}
function renderPeriodBar() {
  $$('#segMode button').forEach(b => b.classList.toggle('on', b.dataset.m === S.period.mode));
  const sel = $('#selPeriode'); sel.classList.toggle('hidden', S.period.mode === 'semua');
  if (S.period.mode === 'bulan') sel.innerHTML = semuaKey().map(k => `<option value="${k}" ${k === S.period.key ? 'selected' : ''}>${keyLabel(k)}</option>`).join('');
  else if (S.period.mode === 'tahun') { const ys = Array.from(new Set(semuaKey().map(k => k.slice(0, 4)))); sel.innerHTML = ys.map(y => `<option ${y === S.period.year ? 'selected' : ''}>${y}</option>`).join(''); }
  $('#modeInfo').textContent = S.prefs.mode === 'SIKLUS' ? 'Siklus gaji' : 'Kalender';
  $('#eye').textContent = S.prefs.hide ? 'Tampilkan' : 'Sembunyikan'; $('#eye').dataset.hide = S.prefs.hide;
}
function periodeText() { return S.period.mode === 'semua' ? 'Keseluruhan' : S.period.mode === 'tahun' ? 'Tahun ' + S.period.year : keyLabel(S.period.key); }
function renderKPI() {
  const list = S.data.transaksi.filter(inPeriod); const m = metrik(list); const net = m.masuk - m.keluar;
  const sisaH = hutangRingkas().reduce((a, h) => a + h.sisa, 0);
  const base = m.masukBase; const pct = x => base > 0 ? (x / base * 100) : 0; const tol = cfgn('toleransi_rasio', 0.005) * 100;
  const chips = INV.map(k => { const tgt = cfgn('rasio_' + k.toLowerCase(), 0) * 100; const a = pct(m.inv[k]); const d = a - tgt; const st = base <= 0 ? 'mute' : Math.abs(d) <= tol ? 'ok' : d < 0 ? 'low' : 'high';
    return `<span class="chip ${st}" title="Target ${tgt.toFixed(0)}%">${k} ${a.toFixed(1)}% <small>/ ${tgt.toFixed(0)}%</small></span>`; }).join('');
  $('#kpi').innerHTML = `
    <div class="k"><span class="kl">Uang Masuk</span><b class="kv masuk">${rp(m.masuk)}</b><span class="ks">${m.bebas ? 'termasuk Bebas ' + rp(m.bebas) : 'Bulanan + Harian + Bebas'}</span></div>
    <div class="k"><span class="kl">Uang Keluar (bersih)</span><b class="kv keluar">${rp(m.keluar)}</b><span class="ks">${m.diskon ? 'sudah dikurangi diskon ' + rp(m.diskon) : 'setelah diskon'}</span></div>
    <div class="k"><span class="kl">Net Cashflow</span><b class="kv ${net < 0 ? 'keluar' : 'masuk'}">${rp(net)}</b><span class="ks">setelah investasi: ${rp(net - m.invTotal)}</span></div>
    <div class="k"><span class="kl">Akumulasi Investasi</span><b class="kv invest">${rp(m.invTotal)}</b><span class="ks chips">${chips}</span></div>
    <div class="k"><span class="kl">Sisa Hutang</span><b class="kv ${sisaH > 0 ? 'keluar' : ''}">${rp(sisaH)}</b><span class="ks">${sisaH > 0 ? 'hutang aktif' : 'tidak ada hutang aktif'}</span></div>`;
  $('#kpiTitle').textContent = periodeText();
  // status periode (Kerja/Libur)
  const box = $('#statusPeriode'); box.innerHTML = '';
  if (S.period.mode === 'bulan' && cfgb('tampilkan_periode', true)) {
    const p = (S.data.periode || []).find(x => x.bulan === S.period.key);
    if (p && (p.mode_kerja || p.tinggal) && base > 0) {
      const kerja = p.mode_kerja === 'Kerja'; const r = m.keluar / base; const ri = m.invTotal / base;
      const a = kerja ? [cfgn('ambang_kerja_ideal', 0.75), cfgn('ambang_kerja_hampir', 0.85)] : [cfgn('ambang_libur_ideal', 0.70), cfgn('ambang_libur_hampir', 0.80)];
      const imin = kerja ? cfgn('investasi_kerja_min', 0.10) : cfgn('investasi_libur_min', 0.25), imax = kerja ? cfgn('investasi_kerja_maks', 0.20) : cfgn('investasi_libur_maks', 0.35);
      const s1 = r <= a[0] ? ['ok', 'Pengeluaran ideal'] : r <= a[1] ? ['mid', 'Hampir boros'] : ['bad', 'Terlalu boros'];
      const s2 = ri < imin ? ['bad', 'Investasi kurang'] : ri <= imax ? ['ok', 'Investasi ideal'] : ['ok', 'Melebihi target'];
      box.innerHTML = `<span class="tag">${esc(p.mode_kerja || '-')} · ${esc(p.tinggal || '-')}</span><span class="chip ${s1[0]}">${s1[1]} (${(r * 100).toFixed(0)}% dari masuk)</span><span class="chip ${s2[0]}">${s2[1]} (${(ri * 100).toFixed(0)}%)</span>`;
    }
  }
}
function renderRasio() {
  const list = S.data.transaksi.filter(inPeriod); const m = metrik(list); const p = paramAlokasi(); const sumR = INV.reduce((s, k) => s + p.rasio[k], 0);
  const seg = (vals, cls) => INV.map((k, i) => `<i class="s s${i}" style="flex:${Math.max(vals[k], 0.0001)}" title="${k}"></i>`).join('');
  const tgt = {}; INV.forEach(k => tgt[k] = p.rasio[k] / sumR); const act = {}; INV.forEach(k => act[k] = m.invTotal > 0 ? m.inv[k] / m.invTotal : 0);
  const kum = keadaanRasio(); const rows = INV.map(k => { const req = p.rasio[k] * kum.base; const d = req - kum.aktual[k]; return { k, d }; });
  const kurang = rows.filter(r => r.d > 0.5).map(r => `${r.k} kurang ${rp(r.d)}`); const lebih = rows.filter(r => r.d < -0.5).map(r => `${r.k} lebih ${rp(-r.d)}`);
  $('#rasio').innerHTML = `
    <div class="gauge"><span class="gl">Target 15-10-5</span><div class="bar">${seg(tgt)}</div></div>
    <div class="gauge"><span class="gl">Aktual (${esc(periodeText())})</span><div class="bar ${m.invTotal ? '' : 'empty'}">${m.invTotal ? seg(act) : ''}</div></div>
    <div class="legend">${INV.map((k, i) => `<span><i class="s s${i}"></i>${k} ${(tgt[k] * p.persen * 100).toFixed(0)}%</span>`).join('')}<span class="muted">dari total Masuk Bulanan + Harian</span></div>
    <p class="note">${kum.base > 0 ? (kurang.length || lebih.length ? '<b>Kumulatif sejak ' + esc(String(cfgv('tanggal_mulai_rasio', '')).slice(0, 10)) + ':</b> ' + kurang.concat(lebih).join(', ') + '. Aktifkan “Penyeimbang rasio” saat input pemasukan berikutnya.' : 'Rasio kumulatif sudah sesuai target.') : 'Belum ada pemasukan sejak tanggal mulai rasio.'}</p>`;
}
function renderWallets() {
  const sal = saldoDompet(); const grup = { BANK: 'Bank', EWALLET: 'E-Wallet', TUNAI: 'Tunai', INVESTASI: 'Investasi' }; let html = ''; let totalLikuid = 0;
  const ds = (S.data.dompet || []).filter(d => d.aktif).sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
  Object.keys(grup).forEach(j => {
    const arr = ds.filter(d => d.jenis === j); if (!arr.length) return;
    html += `<div class="wg"><h4>${grup[j]}</h4>` + arr.map(d => {
      const v = sal[d.id] || 0; if (j !== 'INVESTASI') totalLikuid += v;
      let extra = '';
      if (j === 'INVESTASI' && d.nilai_pasar) { const pl = d.nilai_pasar - v; const pc = v ? pl / v * 100 : 0; extra = `<span class="pl ${pl >= 0 ? 'masuk' : 'keluar'}">Nilai pasar ${rp(d.nilai_pasar)} · ${pl >= 0 ? '+' : ''}${rp(pl)} (${pc.toFixed(1)}%)</span>`; }
      return `<div class="w"><span>${esc(d.nama)}${j === 'INVESTASI' ? '<small> modal</small>' : ''}</span><b class="${v < 0 ? 'keluar' : ''}">${rp(v)}</b>${extra}</div>`;
    }).join('') + '</div>';
  });
  $('#wallets').innerHTML = html || '<p class="muted">Belum ada dompet.</p>';
  $('#totalLikuid').textContent = rp(totalLikuid);
  const inv = ds.filter(d => d.jenis === 'INVESTASI'); const modal = inv.reduce((a, d) => a + (sal[d.id] || 0), 0);
  const mp = inv.filter(d => d.nilai_pasar).reduce((a, d) => a + d.nilai_pasar - (sal[d.id] || 0), 0);
  $('#plRingkas').innerHTML = inv.some(d => d.nilai_pasar) ? `Floating P/L investasi: <b class="${mp >= 0 ? 'masuk' : 'keluar'}">${mp >= 0 ? '+' : ''}${rp(mp)}</b> <span class="muted">(terpisah dari arus kas)</span>` : `<span class="muted">Isi “Nilai Pasar” di Kelola › Dompet untuk melihat untung/rugi Bibit.</span>`;
  $('#modalInv').textContent = rp(modal);
}
function renderBudget() {
  const key = S.period.mode === 'bulan' ? S.period.key : keyOf(today());
  const list = S.data.transaksi.filter(t => t.tipe === 'KELUAR' && t.tanggal && keyOf(t.tanggal) === key);
  $('#budgetTitle').textContent = keyLabel(key);
  const rows = POS.map(p => {
    const a = (S.data.anggaran || []).find(x => x.bulan === key && x.pos === p); const alok = a ? a.nominal : 0;
    const pakai = list.filter(t => t.pos_anggaran === p).reduce((s, t) => s + t.nominal - (t.diskon || 0), 0); const pc = alok > 0 ? pakai / alok * 100 : 0;
    return `<div class="bd"><div class="bh"><b>${p}</b><span>${rp(pakai)} / ${alok ? rp(alok) : 'belum diatur'}</span></div><div class="track"><i class="${pc > 100 ? 'over' : pc > 80 ? 'warn' : ''}" style="width:${Math.min(pc, 100)}%"></i></div><small class="${alok - pakai < 0 ? 'keluar' : 'muted'}">${alok ? (alok - pakai >= 0 ? 'Sisa ' + rp(alok - pakai) : 'Melebihi ' + rp(pakai - alok)) + ' · ' + pc.toFixed(0) + '%' : 'Atur alokasi di Kelola › Anggaran'}</small></div>`;
  }).join('');
  $('#budget').innerHTML = rows;
}
function renderTargets() {
  const t0 = targetStatus(); const key = S.period.mode === 'bulan' ? S.period.key : null;
  let arr = t0.filter(t => t.status !== 'Lunas' || (key && t.jatuh_tempo && keyOf(t.jatuh_tempo) === key));
  arr.sort((a, b) => (a.jatuh_tempo || '9').localeCompare(b.jatuh_tempo || '9')); arr = arr.slice(0, 12);
  $('#targets').innerHTML = arr.length ? arr.map(t => {
    const sisaHari = t.jatuh_tempo ? Math.round((new Date(t.jatuh_tempo) - new Date(today())) / 86400000) : null;
    const cls = t.status === 'Lunas' ? 'ok' : t.status === 'Lewat Jatuh Tempo' ? 'bad' : 'mid';
    return `<div class="tg"><div><b>${esc(t.nama)}</b><small>${esc(t.tipe || '')}${t.jatuh_tempo ? ' · jatuh tempo ' + t.jatuh_tempo + (t.status !== 'Lunas' && sisaHari !== null ? (sisaHari >= 0 ? ' (' + sisaHari + ' hari lagi)' : ' (lewat ' + (-sisaHari) + ' hari)') : '') : ''}</small></div><div class="tr"><b>${rp(t.nominal)}</b><span class="chip ${cls}">${t.status}${t.status === 'Belum Lunas' && t.kumpul ? ' · sisa ' + rp(t.sisa) : ''}</span></div></div>`;
  }).join('') : '<p class="muted">Semua target lunas, atau belum ada target aktif.</p>';
}
function renderHutang() {
  const arr = hutangRingkas(); const def = arr.find(h => h.id === 'ht_defisit'); const lain = arr.filter(h => h.id !== 'ht_defisit' && !h.lunas && h.sisa > 0);
  const cur = keyOf(today()); const di = defisitInfo(cur);
  const rinci = (S.data.transaksi || []).filter(t => t.tipe === 'HUTANG' && t.hutang_id === 'ht_defisit').sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '')).slice(0, 5);
  let html = '';
  if (def) {
    html += `<div class="dfs"><div class="dfh"><span>Akumulasi Hutang Defisit</span><b class="${def.sisa > 0 ? 'keluar' : 'masuk'}">${rp(def.sisa)}</b></div>
      <small>Terkumpul ${rp(def.pokok)} · sudah dibayar ${rp(def.bayar)}. Tidak memengaruhi saldo dompet sampai Anda membayarnya.</small>
      <div class="dfa"><button class="btn sm" id="btnBayarDef">Bayar hutang defisit</button></div>
      ${rinci.length ? '<div class="dfr">' + rinci.map(t => `<div><span>${t.tanggal ? t.tanggal.slice(0, 7) : '—'} · ${t.sumber === 'defisit_awal' ? 'saldo awal (2026)' : t.sumber === 'defisit_auto' ? 'otomatis' : 'manual'}</span><b>${rp(t.nominal)}</b></div>`).join('') + '</div>' : ''}</div>`;
    const lbl = keyLabel(cur);
    html += `<p class="note">${di.masuk <= 0 ? `<b>${lbl}:</b> belum ada pemasukan Bulanan/Harian.` : di.sisa >= 0 ? `<b>${lbl}:</b> sisa jatah ${rp(di.sisa)} — aman, tidak menambah hutang.` : `<b>${lbl}:</b> defisit sementara <b class="keluar">${rp(-di.sisa)}</b>. Masuk ke Akumulasi Hutang Defisit setelah bulan ditutup; saldo dompet tidak berubah.`}</p>`;
  }
  html += lain.map(h => `<div class="tg"><div><b>${esc(h.pemberi)}</b><small>${h.jatuh_tempo ? 'jatuh tempo ' + h.jatuh_tempo : 'tanpa jatuh tempo'} · terbayar ${rp(h.bayar)}</small></div><div class="tr"><b class="keluar">${rp(h.sisa)}</b><span class="muted">dari ${rp(h.pokok)}</span></div></div>`).join('');
  if (!def && !lain.length) html = '<p class="muted">Tidak ada hutang aktif.</p>';
  $('#hutang').innerHTML = html;
  const b = $('#btnBayarDef'); if (b) b.onclick = () => bukaForm('KELUAR', null, { kat: 'Bayar Hutang', hutang: 'ht_defisit' });
}
function renderPiutang() {
  const arr = piutangRingkas().filter(p => p.status !== 'DIBATALKAN'); const aktif = arr.filter(p => p.status === 'AKTIF' && p.sisa > 0.004).sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
  const sum = f => arr.reduce((a, p) => a + f(p), 0); const totalSisa = aktif.reduce((a, p) => a + p.sisa, 0);
  const tidak = sum(p => p.status === 'TIDAK_KEMBALI' ? p.sisaRaw : 0);
  $('#piutang').innerHTML = `<div class="dfh"><span>Total piutang aktif</span><b class="masuk">${rp(totalSisa)}</b></div>
    <small class="muted">Pernah dipinjamkan ${rp(sum(p => p.nominal))} · sudah kembali ${rp(sum(p => p.bayar))}${tidak ? ' · tidak kembali ' + rp(tidak) : ''}</small>` +
    (aktif.length ? aktif.map(p => `<div class="tg" data-id="${esc(p.id)}"><div><b>${esc(p.peminjam)}</b><small>${p.tanggal || ''} · dipinjam ${rp(p.nominal)}${p.bayar ? ' · kembali ' + rp(p.bayar) : ''}</small></div><div class="tr"><b>${rp(p.sisa)}</b><button class="btn sm" data-act="terima">Terima pengembalian</button></div></div>`).join('') : '<p class="muted">Tidak ada piutang aktif. Catat lewat Keluar › Pinjamkan/Traktir, centang “Catat sebagai Piutang”.</p>');
  $('#piutang').onclick = e => { const b = e.target.closest('[data-act="terima"]'); if (b) terimaForm(arr.find(p => p.id === b.closest('.tg').dataset.id)); };
}

/* ---------- grafik ---------- */
function cv(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
function renderCharts() {
  if (!window.Chart || !S.data) return;
  const ink = cv('--ink'), mute = cv('--muted'), line = cv('--line');
  Chart.defaults.font.family = cv('--font-body'); Chart.defaults.color = mute;
  const all = metrik(S.data.transaksi.filter(t => t.tanggal));
  let keys = Object.keys(all.byBulan).sort();
  if (S.period.mode === 'tahun') keys = keys.filter(k => k.slice(0, 4) === S.period.year);
  else if (S.period.mode === 'bulan') { const i = keys.indexOf(S.period.key); keys = i >= 0 ? keys.slice(Math.max(0, i - 5), i + 1) : keys.slice(-6); } else keys = keys.slice(-12);
  S.charts.t && S.charts.t.destroy();
  S.charts.t = new Chart($('#cTren'), { type: 'bar', data: { labels: keys.map(k => { const [y, m] = k.split('-'); return BLN[+m - 1] + ' ' + y.slice(2); }),
    datasets: [{ label: 'Masuk', data: keys.map(k => all.byBulan[k].masuk), backgroundColor: cv('--masuk'), borderRadius: 4 }, { label: 'Keluar', data: keys.map(k => all.byBulan[k].keluar), backgroundColor: cv('--keluar'), borderRadius: 4 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } }, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + rp(c.parsed.y) } } },
      scales: { x: { grid: { display: false } }, y: { grid: { color: line }, ticks: { callback: v => S.prefs.hide ? '' : (v >= 1e6 ? (v / 1e6) + ' jt' : v >= 1e3 ? (v / 1e3) + ' rb' : v) } } } } });
  const m = metrik(S.data.transaksi.filter(inPeriod)); const ks = Object.keys(m.byKat).filter(k => m.byKat[k] > 0);
  const warna = [cv('--keluar'), cv('--invest'), cv('--gold'), cv('--masuk'), '#8a8f98'];
  S.charts.d && S.charts.d.destroy();
  S.charts.d = new Chart($('#cDonut'), { type: 'doughnut', data: { labels: ks, datasets: [{ data: ks.map(k => m.byKat[k]), backgroundColor: ks.map((k, i) => warna[i % warna.length]), borderColor: cv('--surface'), borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true } }, tooltip: { callbacks: { label: c => c.label + ': ' + rp(c.parsed) + ' (' + (c.parsed / (m.keluar || 1) * 100).toFixed(0) + '%)' } } } } });
  $('#donutEmpty').classList.toggle('hidden', ks.length > 0);
}

/* ---------- riwayat ---------- */
function filtered() {
  const q = S.q.trim().toLowerCase();
  let a = S.data.transaksi.filter(t => (S.fReview ? t.review : inPeriod(t) || (!t.tanggal && S.period.mode === 'semua')));
  if (S.fTipe) a = a.filter(t => t.tipe === S.fTipe); if (S.fKat) a = a.filter(t => t.kategori === S.fKat);
  if (q) a = a.filter(t => (t.keterangan + ' ' + t.kategori + ' ' + dompetNama(t.dompet_asal) + ' ' + dompetNama(t.dompet_tujuan)).toLowerCase().indexOf(q) >= 0);
  return a.sort((x, y) => (y.tanggal || '9999').localeCompare(x.tanggal || '9999') || String(y.id).localeCompare(String(x.id)));
}
function renderHistory() {
  const sel = $('#fKat'); const kats = Array.from(new Set([].concat(KAT.MASUK, KAT.KELUAR, KAT.INVESTASI))); const cur = S.fKat;
  sel.innerHTML = '<option value="">Semua kategori</option>' + kats.map(k => `<option ${k === cur ? 'selected' : ''}>${k}</option>`).join('');
  $('#fTipe').value = S.fTipe; $('#fReview').checked = S.fReview; $('#q').value = S.q;
  const a = filtered(); const per = 20; const pages = Math.max(1, Math.ceil(a.length / per)); if (S.page > pages) S.page = pages;
  const rows = a.slice((S.page - 1) * per, S.page * per);
  const nReview = S.data.transaksi.filter(t => t.review).length; $('#reviewCount').textContent = nReview ? '(' + nReview + ')' : '';
  $('#hist').innerHTML = rows.length ? rows.map(t => {
    const sign = t.tipe === 'MASUK' ? '+' : t.tipe === 'KELUAR' ? '−' : ''; const cls = t.tipe === 'MASUK' ? 'masuk' : t.tipe === 'KELUAR' ? 'keluar' : t.tipe === 'INVESTASI' ? 'invest' : 'netral';
    const net = t.tipe === 'KELUAR' ? t.nominal - (t.diskon || 0) : t.nominal;
    let dm = ''; if (t.dompet_asal && t.dompet_tujuan) dm = dompetNama(t.dompet_asal) + ' → ' + dompetNama(t.dompet_tujuan); else dm = dompetNama(t.dompet_asal || t.dompet_tujuan);
    const SB = { piutang: 'pengembalian piutang', susulan: 'susulan', defisit_auto: 'defisit otomatis', defisit_awal: 'saldo awal defisit', defisit_manual: 'defisit (diubah)' };
    const auto = t.parent_id && SUMBER_AUTO.indexOf(t.sumber) >= 0 ? '<em class="bdg">otomatis</em>' : t.sumber === 'override' ? '<em class="bdg">manual</em>' : SB[t.sumber] ? `<em class="bdg">${SB[t.sumber]}</em>` : '';
    return `<div class="r ${t.review ? 'rv' : ''}" data-id="${esc(t.id)}"><span class="rd">${t.tanggal ? t.tanggal.slice(8, 10) + ' ' + BLN[+t.tanggal.slice(5, 7) - 1] + ' ' + t.tanggal.slice(2, 4) : '<em class="bdg warn">tanpa tanggal</em>'}</span>
      <span class="rk"><b>${esc(t.keterangan || '(tanpa keterangan)')}</b>${auto}${t.review ? '<em class="bdg warn">perlu cek</em>' : ''}<small>${esc(dm)}${t.pos_anggaran ? ' · Pos ' + esc(t.pos_anggaran) : ''}${t.diskon ? ' · diskon ' + rp(t.diskon) : ''}</small></span>
      <span class="rt"><i class="dot ${cls}"></i>${TIPE_LABEL[t.tipe]}${t.kategori ? ' · ' + esc(t.kategori) : ''}</span>
      <b class="ra ${cls}">${sign}${rp(net)}</b><span class="rx"><button class="ib" data-act="edit" aria-label="Edit">Edit</button><button class="ib del" data-act="del" aria-label="Hapus">Hapus</button></span></div>`;
  }).join('') : '<p class="muted pad">Tidak ada transaksi pada filter ini.</p>';
  $('#pgInfo').textContent = a.length + ' transaksi · halaman ' + S.page + '/' + pages;
  $('#pgPrev').disabled = S.page <= 1; $('#pgNext').disabled = S.page >= pages;
}

/* ---------- modal ---------- */
function openModal(html, cls) { const m = $('#modal'); m.innerHTML = `<div class="sheet ${cls || ''}" role="dialog" aria-modal="true">${html}</div>`; m.classList.remove('hidden'); document.body.classList.add('noscroll'); const f = $('input,select', m); return m; }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; document.body.classList.remove('noscroll'); }
function confirmBox(msg, onYes) {
  openModal(`<h3>Konfirmasi</h3><p>${msg}</p><div class="actions"><button class="btn ghost" data-x>Batal</button><button class="btn danger" id="yes">Ya, lanjutkan</button></div>`, 'small');
  $('#yes').onclick = async () => { await onYes(); }; $('[data-x]').onclick = closeModal;
}
const opt = (arr, sel, blank) => (blank ? `<option value="">${blank}</option>` : '') + arr.map(a => { const v = typeof a === 'object' ? a.v : a, l = typeof a === 'object' ? a.l : a; return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
const dompetOpts = (jenisIn, jenisOut, sel, blank) => opt((S.data.dompet || []).filter(d => d.aktif && (!jenisIn || jenisIn.indexOf(d.jenis) >= 0) && (!jenisOut || jenisOut.indexOf(d.jenis) < 0)).sort((a, b) => a.urutan - b.urutan).map(d => ({ v: d.id, l: d.nama })), sel, blank);

/* ---------- auto-suggest kategori ---------- */
function bersihKata(s) { return String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean); }
function saran(ket, tipe) {
  const k = String(ket || '').toLowerCase().trim(); if (k.length < 3) return null; let hasil = null;
  const rules = (S.data.aturan_saran || []).filter(r => r.kata_kunci && k.indexOf(String(r.kata_kunci).toLowerCase()) >= 0 && (!r.tipe || r.tipe === tipe)).sort((a, b) => b.kata_kunci.length - a.kata_kunci.length);
  if (rules.length) {
    const r = rules[0]; hasil = { kategori: r.kategori, pos: r.pos_anggaran || '', target_id: '', dari: 'aturan “' + r.kata_kunci + '”' };
    if (r.target_nama) { const t = targetStatus().filter(x => x.status !== 'Lunas' && x.nama.toLowerCase().indexOf(String(r.target_nama).toLowerCase()) >= 0).sort((a, b) => (a.jatuh_tempo || '9').localeCompare(b.jatuh_tempo || '9'))[0]; if (t) hasil.target_id = t.id; }
    return hasil;
  }
  const w = bersihKata(k)[0]; if (!w || w.length < 3) return null;
  const hist = S.data.transaksi.filter(t => t.tipe === tipe && t.kategori && bersihKata(t.keterangan)[0] === w);
  if (hist.length >= 2) {
    const c = {}; hist.forEach(t => { const key = t.kategori + '|' + (t.pos_anggaran || ''); c[key] = (c[key] || 0) + 1; });
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (top[1] / hist.length >= 0.6) { const [kat, pos] = top[0].split('|'); return { kategori: kat, pos, target_id: '', dari: 'riwayat ' + hist.length + '× “' + w + '”' }; }
  }
  return null;
}

/* ---------- form transaksi ---------- */
let FM = null;
function bukaForm(tipe, edit, preset) {
  FM = { tipe: tipe || 'KELUAR', edit: edit || null, sentuh: {}, invMode: 'auto', rebalance: true, preset: preset || {} };
  if (edit) {
    FM.tipe = edit.tipe;
    const anak = (S.data.transaksi || []).filter(t => t.parent_id === edit.id && t.tipe === 'INVESTASI');
    const auto = anak.filter(t => SUMBER_AUTO.indexOf(t.sumber) >= 0);
    FM.invMode = auto.length ? 'auto' : anak.length ? 'manual' : 'none'; FM.rebalance = auto.length ? auto[0].sumber === 'rebalance' : true; FM.hadChildren = anak.length > 0;
    FM.alok = {}; anak.forEach(t => FM.alok[t.kategori] = t.nominal);
    if (!anak.length && edit.tipe === 'MASUK' && edit.kategori === 'Bebas') FM.invMode = 'auto';
    { const pt = (S.data.piutang || []).find(p => p.transaksi_id === edit.id && p.status !== 'DIBATALKAN'); FM.piutOn = !!pt; FM.piutNama = pt ? pt.peminjam : ''; }
    FM.tujuan = anak.length ? anak[0].dompet_tujuan : cfgv('dompet_investasi_default', 'BIBIT'); FM.potong = anak.length ? !!anak[0].dompet_asal : cfgb('investasi_potong_dompet', true);
  } else { FM.tujuan = cfgv('dompet_investasi_default', 'BIBIT'); FM.potong = cfgb('investasi_potong_dompet', true); FM.alok = {}; }
  renderForm();
}
function renderForm() {
  const e = FM.edit || {}; const t = FM.tipe; const dom = S.data.dompet || [];
  const tabs = ['MASUK', 'KELUAR', 'INVESTASI', 'HUTANG', 'TRANSFER'].concat(FM.edit && FM.edit.tipe === 'MUTASI' ? ['MUTASI'] : []).map(x => `<button type="button" class="tab ${x === t ? 'on' : ''}" data-tipe="${x}">${TIPE_LABEL[x]}</button>`).join('');
  const defDompet = cfgv('dompet_default', 'TUNAI');
  const kp = FM.keep || {}; FM.keep = null;
  let f = `<label>Tanggal<input type="date" id="fTgl" value="${esc(kp.tgl || e.tanggal || today())}" required></label>`;
  f += `<label class="wide">Keterangan<input type="text" id="fKet" autocomplete="off" value="${esc(kp.ket !== undefined ? kp.ket : (e.keterangan || ''))}" placeholder="${t === 'MASUK' ? 'mis. Gaji Bulanan' : t === 'KELUAR' ? 'mis. bensin, laundry, BPJS' : t === 'HUTANG' ? 'Nama pemberi hutang' : 'Catatan'}"></label><div class="wide sug hidden" id="sug"></div>`;
  const chips = (arr, sel, id) => `<div class="chips wide" id="${id}">${arr.map(k => `<button type="button" class="cp ${k === sel ? 'on' : ''}" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>`;
  const nominal = `<label>Nominal (Rp)<input type="text" id="fNom" inputmode="decimal" value="${kp.nom !== undefined ? esc(kp.nom) : (e.nominal ? esc(String(e.nominal).replace('.', ',')) : '')}" placeholder="0" required></label>`;
  if (t === 'MASUK') {
    FM.kat = FM.kat && KAT.MASUK.indexOf(FM.kat) >= 0 ? FM.kat : (e.kategori && KAT.MASUK.indexOf(e.kategori) >= 0 ? e.kategori : 'Harian');
    f += `<div class="wide fl">Jenis pemasukan</div>` + chips(KAT.MASUK, FM.kat, 'katChips') + nominal +
      `<label>Masuk ke dompet<select id="fTuj">${dompetOpts(['BANK', 'EWALLET', 'TUNAI'], null, e.dompet_tujuan || defDompet)}</select></label>` +
      `<div class="wide inv" id="invBox"></div>`;
  } else if (t === 'KELUAR') {
    FM.kat = FM.kat && KAT.KELUAR.indexOf(FM.kat) >= 0 ? FM.kat : (e.kategori && KAT.KELUAR.indexOf(e.kategori) >= 0 ? e.kategori : (FM.preset.kat || 'Wajib'));
    f += `<div class="wide fl">Kategori</div>` + chips(KAT.KELUAR, FM.kat, 'katChips') + nominal + `<label>Diskon (Rp)<input type="text" id="fDis" inputmode="decimal" value="${e.diskon ? esc(String(e.diskon).replace('.', ',')) : ''}" placeholder="0"></label>` +
      `<label>Dibayar dari<select id="fAsal">${dompetOpts(['BANK', 'EWALLET', 'TUNAI'], null, e.dompet_asal || defDompet)}</select></label>` +
      `<label>Pos Anggaran (opsional)<select id="fPos">${opt(POS, e.pos_anggaran || '', '— tidak ada —')}</select></label>` +
      `<label class="wide hidden" id="lTarget">Item Tagihan Target<select id="fTarget"></select></label><label class="wide hidden" id="lHutang">Hutang yang dibayar<select id="fHutang"></select></label>` +
      `<div class="wide hidden piut" id="lPiut"><label class="chk"><input type="checkbox" id="fPiut" ${FM.piutOn ? 'checked' : ''}> Catat sebagai Piutang (bisa ditagih)</label><label class="${FM.piutOn ? '' : 'hidden'}" id="lPem">Nama peminjam<input type="text" id="fPem" value="${esc(FM.piutNama || '')}" placeholder="mis. Budi"></label></div>`;
  } else if (t === 'INVESTASI') {
    FM.kat = FM.kat && KAT.INVESTASI.indexOf(FM.kat) >= 0 ? FM.kat : (e.kategori && KAT.INVESTASI.indexOf(e.kategori) >= 0 ? e.kategori : 'Tabungan');
    f += `<div class="wide fl">Pos investasi</div>` + chips(KAT.INVESTASI, FM.kat, 'katChips') + nominal +
      `<label>Ke dompet investasi<select id="fTuj">${dompetOpts(['INVESTASI'], null, e.dompet_tujuan || cfgv('dompet_investasi_default', 'BIBIT'))}</select></label>` +
      `<label>Diambil dari (opsional)<select id="fAsal">${dompetOpts(['BANK', 'EWALLET', 'TUNAI'], null, e.dompet_asal || '', '— tidak mengurangi dompet —')}</select></label>` +
      `<label class="chk wide"><input type="checkbox" id="fSus" ${e.sumber === 'susulan' ? 'checked' : ''}> Investasi Susulan / Penyesuaian Historis (jangan potong saldo dompet saat ini)</label><div class="wide sug hidden" id="susInfo"></div>`;
  } else if (t === 'HUTANG') {
    FM.kat = 'Hutang Baru'; f += nominal + `<label>Jatuh tempo (opsional)<input type="date" id="fJt"></label><label>Uang diterima di (opsional)<select id="fTuj">${dompetOpts(['BANK', 'EWALLET', 'TUNAI'], null, e.dompet_tujuan || '', '— tidak masuk dompet —')}</select></label>`;
  } else if (t === 'TRANSFER') {
    FM.kat = ''; f += nominal + `<label>Biaya admin (opsional)<input type="text" id="fAdm" inputmode="decimal" placeholder="0"></label>` +
      `<label>Dari<select id="fAsal">${dompetOpts(null, null, e.dompet_asal || 'BPD')}</select></label><label>Ke<select id="fTuj">${dompetOpts(null, null, e.dompet_tujuan || 'TUNAI')}</select></label>` +
      `<p class="wide note">Tarik tunai, setor tunai, dan top-up e-wallet dicatat sebagai Transfer. Transfer <b>tidak</b> memicu investasi 30%.</p>`;
  } else if (t === 'MUTASI') {
    FM.kat = ''; f += nominal + `<label>Dari<select id="fAsal">${dompetOpts(null, null, e.dompet_asal || '', '—')}</select></label><label>Ke<select id="fTuj">${dompetOpts(null, null, e.dompet_tujuan || '', '—')}</select></label><p class="wide note">Baris lama tanpa kategori. Ubah jenisnya lewat tab di atas agar masuk ke perhitungan.</p>`;
  }
  openModal(`<div class="mh"><h3>${FM.edit ? 'Edit transaksi' : 'Tambah transaksi'}</h3><button class="x" data-x aria-label="Tutup">✕</button></div><div class="tabs">${tabs}</div><form id="frm" class="grid">${f}<div class="actions wide"><button type="button" class="btn ghost" data-x>Batal</button><button type="submit" class="btn pri" id="btnSimpan">${FM.edit ? 'Simpan perubahan' : 'Simpan'}</button></div></form>`);
  bindForm();
}
function bindForm() {
  const m = $('#modal'); $$('[data-x]', m).forEach(b => b.onclick = closeModal);
  $$('.tab', m).forEach(b => b.onclick = () => { FM.tipe = b.dataset.tipe; FM.kat = null; syncMemory(); renderForm(); });
  const kc = $('#katChips'); if (kc) kc.onclick = ev => { const b = ev.target.closest('.cp'); if (!b) return; FM.kat = b.dataset.v; FM.sentuh.kat = true; $$('.cp', kc).forEach(x => x.classList.toggle('on', x === b)); afterKat(); if ($('#fSus')) updateSus(); };
  const ket = $('#fKet'); if (ket && (FM.tipe === 'KELUAR' || FM.tipe === 'MASUK')) {
    ket.oninput = () => { clearTimeout(bindForm.t); bindForm.t = setTimeout(applySaran, 250); };
    ['fPos', 'fTarget', 'fAsal', 'fTuj'].forEach(id => { const el = $('#' + id); if (el) el.addEventListener('change', () => FM.sentuh[id] = true); });
  }
  const nom = $('#fNom'); if (nom) nom.oninput = () => { if (FM.tipe === 'MASUK') renderInv(); if (FM.tipe === 'INVESTASI') updateSus(); };
  const fp = $('#fPiut'); if (fp) fp.onchange = () => { FM.piutOn = fp.checked; $('#lPem').classList.toggle('hidden', !fp.checked); if (fp.checked) $('#fPem').focus(); };
  const fs = $('#fSus'); if (fs) { fs.onchange = updateSus; const tj = $('#fTuj'); if (tj) tj.onchange = updateSus; updateSus(); }
  afterKat(); $('#frm').onsubmit = ev => { ev.preventDefault(); simpan(); };
}
function updateSus() {
  const on = $('#fSus').checked, asal = $('#fAsal'), box = $('#susInfo'); asal.disabled = on; if (on) asal.value = '';
  if (!on) { box.classList.add('hidden'); return; }
  const tj = $('#fTuj').value, nom = parseNum($('#fNom').value); const sal = saldoDompet(); let now = sal[tj] || 0; if (FM.edit && FM.edit.sumber === 'susulan' && FM.edit.dompet_tujuan === tj) now -= FM.edit.nominal;
  box.classList.remove('hidden'); box.innerHTML = `Hanya menambah akumulasi <b>${esc(FM.kat)}</b> (untuk rasio 15-10-5) dan modal <b>${esc(dompetNama(tj))}</b>: ${rp(now, true)} → <b>${rp(now + nom, true)}</b>. Saldo bank/e-wallet harian tidak berubah. Isi tanggal sesuai waktu setoran sebenarnya.`;
}
function syncMemory() { const g = id => { const e = $('#' + id); return e ? e.value : ''; }; FM.keep = { tgl: g('fTgl'), ket: g('fKet'), nom: g('fNom') }; }
function afterKat() {
  if (FM.tipe === 'KELUAR') {
    $('#lPiut').classList.toggle('hidden', FM.kat !== 'Pinjamkan/Traktir');
    const bt = FM.kat === 'Bayar Target', bh = FM.kat === 'Bayar Hutang'; $('#lTarget').classList.toggle('hidden', !bt); $('#lHutang').classList.toggle('hidden', !bh);
    if (bt) { const cur = (FM.edit && FM.edit.target_id) || FM.target_id || ''; const arr = targetStatus().filter(t => t.aktif && (t.status !== 'Lunas' || t.id === cur)).sort((a, b) => (a.jatuh_tempo || '9').localeCompare(b.jatuh_tempo || '9'));
      $('#fTarget').innerHTML = opt(arr.map(t => ({ v: t.id, l: t.nama + ' · ' + rpPlain(t.nominal) + (t.jatuh_tempo ? ' · ' + t.jatuh_tempo : '') + ' · ' + t.status })), cur, '— pilih item tagihan —'); }
    if (bh) { const cur = (FM.edit && FM.edit.hutang_id) || FM.preset.hutang || ''; $('#fHutang').innerHTML = opt(hutangRingkas().filter(h => !h.lunas || h.id === cur).map(h => ({ v: h.id, l: h.pemberi + ' · sisa ' + rpPlain(h.sisa) })), cur, '— pilih hutang —'); }
  }
  if (FM.tipe === 'MASUK') renderInv();
}
function applySaran() {
  const ket = $('#fKet'); if (!ket) return; const s = saran(ket.value, FM.tipe); const box = $('#sug');
  if (!s) { box.classList.add('hidden'); return; }
  if (!FM.sentuh.kat && s.kategori && KAT[FM.tipe].indexOf(s.kategori) >= 0) { FM.kat = s.kategori; $$('#katChips .cp').forEach(x => x.classList.toggle('on', x.dataset.v === s.kategori)); afterKat(); }
  if (FM.tipe === 'KELUAR') {
    if (!FM.sentuh.fPos && s.pos && $('#fPos')) $('#fPos').value = s.pos;
    if (s.target_id && !FM.sentuh.fTarget && FM.kat === 'Bayar Target' && $('#fTarget')) $('#fTarget').value = s.target_id;
  }
  box.classList.remove('hidden'); box.innerHTML = `Disarankan dari ${esc(s.dari)}: <b>${esc(s.kategori || '')}</b>${s.pos ? ' · Pos ' + esc(s.pos) : ''}${s.target_id ? ' · target terpilih otomatis' : ''}. Ubah jika kurang tepat.`;
}
function renderInv() {
  const box = $('#invBox'); if (!box) return;
  if (FM.kat === 'Bebas') { box.innerHTML = '<div class="invin"><b>Pemasukan Bebas</b> (mis. bunga bank, uang tak terduga, diskon): 100% masuk dana siap pakai, <b>tidak</b> memicu investasi 30%.</div>'; return; }
  const nom = parseNum(($('#fNom') || {}).value); const p = paramAlokasi(); const kum = keadaanRasio(FM.edit ? FM.edit.id : null);
  const auto = hitungAlokasi(nom, p, kum.aktual, kum.base, FM.rebalance); const pakai = nom - auto.total;
  const manual = FM.alok || {}; const val = k => manual[k] !== undefined ? manual[k] : auto.alok[k];
  const modeBtn = (v, l) => `<button type="button" class="cp ${FM.invMode === v ? 'on' : ''}" data-m="${v}">${l}</button>`;
  const rowsHtml = INV.map(k => `<div class="ir"><span>${k}</span>${FM.invMode === 'manual' ? `<input type="text" inputmode="decimal" class="ia" data-k="${k}" value="${esc(String(val(k)).replace('.', ','))}">` : `<b>${FM.invMode === 'none' ? '—' : rp(auto.alok[k], true)}</b>`}</div>`).join('');
  const sumManual = INV.reduce((s, k) => s + (parseNum($(`.ia[data-k="${k}"]`) ? $(`.ia[data-k="${k}"]`).value : val(k)) || 0), 0);
  box.innerHTML = `<div class="invin"><div class="ih"><b>Alokasi 70 / 30 (15-10-5)</b><span>${nom > 0 ? 'Dipakai ' + rp(FM.invMode === 'none' ? nom : pakai, true) + ' · Investasi ' + rp(FM.invMode === 'none' ? 0 : (FM.invMode === 'manual' ? sumManual : auto.total), true) : 'Isi nominal untuk melihat pembagian'}</span></div>
    <div class="chips">${modeBtn('auto', 'Otomatis')}${modeBtn('manual', 'Atur manual (override)')}${modeBtn('none', 'Tanpa investasi')}</div>
    ${FM.invMode !== 'none' ? `<div class="irs">${rowsHtml}</div>
    <label class="chk"><input type="checkbox" id="fReb" ${FM.rebalance ? 'checked' : ''} ${FM.invMode === 'manual' ? 'disabled' : ''}> Penyeimbang rasio otomatis <small>(mengejar kekurangan 15-10-5 kumulatif)</small></label>
    <div class="two"><label>Ke dompet investasi<select id="fInvTuj">${dompetOpts(['INVESTASI'], null, FM.tujuan)}</select></label>
    <label class="chk"><input type="checkbox" id="fPot" ${FM.potong ? 'checked' : ''}> Kurangi saldo dompet pemasukan</label></div>` : ''}</div>`;
  $$('[data-m]', box).forEach(b => b.onclick = () => { FM.invMode = b.dataset.m; if (FM.invMode === 'manual') { FM.alok = Object.assign({}, auto.alok); } else if (FM.invMode === 'auto') { FM.alok = {}; } renderInv(); });
  const rb = $('#fReb'); if (rb) rb.onchange = () => { FM.rebalance = rb.checked; renderInv(); };
  const it = $('#fInvTuj'); if (it) it.onchange = () => FM.tujuan = it.value; const po = $('#fPot'); if (po) po.onchange = () => FM.potong = po.checked;
  $$('.ia', box).forEach(i => i.oninput = () => { FM.alok[i.dataset.k] = parseNum(i.value); const s = INV.reduce((a, k) => a + (FM.alok[k] || 0), 0); $('.ih span', box).textContent = 'Dipakai ' + rp(nom - s, true) + ' · Investasi ' + rp(s, true); });
}
async function simpan() {
  const v = id => { const e = $('#' + id); return e ? e.value : ''; };
  const p = { tipe: FM.tipe, kategori: FM.kat || '', tanggal: v('fTgl'), keterangan: v('fKet').trim(), nominal: parseNum(v('fNom')), diskon: parseNum(v('fDis')) };
  if (!(p.nominal > 0)) { toast('Nominal harus lebih dari 0.', true); return; }
  if (FM.tipe === 'MASUK') p.dompet_tujuan = v('fTuj');
  if (FM.tipe === 'KELUAR' && FM.kat === 'Pinjamkan/Traktir') { p.piutang = { aktif: $('#fPiut').checked, peminjam: v('fPem').trim() }; if (p.piutang.aktif && !p.piutang.peminjam) { toast('Isi nama peminjam untuk mencatat piutang.', true); return; } }
  if (FM.tipe === 'KELUAR') { p.dompet_asal = v('fAsal'); p.pos_anggaran = v('fPos'); p.target_id = FM.kat === 'Bayar Target' ? v('fTarget') : ''; p.hutang_id = FM.kat === 'Bayar Hutang' ? v('fHutang') : ''; }
  if (FM.tipe === 'INVESTASI') { p.dompet_tujuan = v('fTuj'); p.susulan = $('#fSus').checked; p.dompet_asal = p.susulan ? '' : v('fAsal'); }
  if (FM.tipe === 'HUTANG') { p.dompet_tujuan = v('fTuj'); p.jatuh_tempo = v('fJt'); p.pemberi = p.keterangan; }
  if (FM.tipe === 'TRANSFER') { p.dompet_asal = v('fAsal'); p.dompet_tujuan = v('fTuj'); p.biaya_admin = parseNum(v('fAdm')); }
  if (FM.tipe === 'MUTASI') { p.dompet_asal = v('fAsal'); p.dompet_tujuan = v('fTuj'); }
  if (FM.tipe === 'MASUK' && FM.kat !== 'Bebas') {
    const inv = { mode: FM.invMode, rebalance: FM.rebalance, tujuan: FM.tujuan, potong: FM.potong };
    if (FM.invMode === 'manual') inv.alok = FM.alok; if (!FM.edit || FM.invMode !== 'none' || FM.hadChildren) p.investasi = inv;
    if (FM.edit && FM.invMode === 'none' && FM.hadChildren) p.investasi = { mode: 'none' };
  }
  const btn = $('#btnSimpan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
  try {
    if (FM.edit) {
      await aksi('edit', Object.assign({ id: FM.edit.id }, p), 'Perubahan disimpan');
    } else await aksi('add', p, 'Transaksi disimpan');
    closeModal();
  } catch (e) { btn.disabled = false; btn.textContent = FM.edit ? 'Simpan perubahan' : 'Simpan'; }
}

/* ---------- kelola (master data) ---------- */
function formRecord(judul, kolom, row, onSave, opts) {
  opts = opts || {};
  const inp = c => { if (c.t === 'note') return `<p class="wide note">${c.l}</p>`; const v = row[c.k] !== undefined ? row[c.k] : (c.def !== undefined ? c.def : ''); const dis = c.ro && opts.edit ? 'disabled' : '';
    if (c.t === 'select') return `<label>${c.l}<select data-k="${c.k}" ${dis}>${opt(c.opts, v, c.blank)}</select></label>`;
    if (c.t === 'bool') return `<label class="chk"><input type="checkbox" data-k="${c.k}" ${v === true || v === 'TRUE' ? 'checked' : ''}> ${c.l}</label>`;
    return `<label>${c.l}<input type="${c.t === 'date' ? 'date' : 'text'}" data-k="${c.k}" data-t="${c.t || 'text'}" value="${esc(c.t === 'num' && v !== '' && v !== null ? String(v).replace('.', ',') : v)}" ${c.t === 'num' ? 'inputmode="decimal"' : ''} ${dis}></label>`; };
  openModal(`<div class="mh"><h3>${judul}</h3><button class="x" data-x>✕</button></div><form class="grid" id="rf">${kolom.map(inp).join('')}<div class="actions wide"><button type="button" class="btn ghost" data-x>Batal</button><button class="btn pri" type="submit">Simpan</button></div></form>`);
  $$('[data-x]').forEach(b => b.onclick = () => opts.back ? opts.back() : closeModal());
  $('#rf').onsubmit = async ev => { ev.preventDefault(); const out = {};
    $$('[data-k]', $('#rf')).forEach(e => { const k = e.dataset.k; out[k] = e.type === 'checkbox' ? e.checked : (e.dataset.t === 'num' ? (e.value === '' ? '' : parseNum(e.value)) : e.value.trim()); });
    try { await onSave(out); (opts.back || closeModal)(); } catch (e) { } };
}
function kelolaMenu() {
  openModal(`<div class="mh"><h3>Kelola</h3><button class="x" data-x>✕</button></div><div class="menu">
    <button data-k="dompet"><b>Dompet & saldo awal</b><small>Tambah akun, saldo awal, nilai pasar Bibit</small></button>
    <button data-k="anggaran"><b>Anggaran bulanan</b><small>Pokok, Bensin, Jajan</small></button>
    <button data-k="target"><b>Target & tagihan</b><small>BPJS, Dana Punia, langganan</small></button>
    <button data-k="hutang"><b>Hutang</b><small>Akumulasi Hutang Defisit & hutang lain</small></button>
    <button data-k="piutang"><b>Piutang</b><small>Riwayat pinjaman ke orang lain, terima pengembalian</small></button>
    <button data-k="tutup"><b>Hitung ulang defisit bulanan</b><small>Catat bulan yang sudah lewat ke Akumulasi Hutang Defisit</small></button>
    <button data-k="periode"><b>Penanda periode</b><small>Kerja/Libur, Keluarga/Sendiri</small></button>
    <button data-k="aturan"><b>Aturan saran kategori</b><small>Kata kunci → kategori / pos / target</small></button>
    <button data-k="setelan"><b>Pengaturan tampilan & aturan</b><small>Siklus bulan, rasio, pembulatan</small></button></div>`, 'small');
  $$('[data-x]').forEach(b => b.onclick = closeModal);
  $$('.menu button').forEach(b => b.onclick = () => ({ dompet: kDompet, anggaran: kAnggaran, target: kTarget, hutang: kHutang, piutang: kPiutang, tutup: tutupManual, periode: kPeriode, aturan: kAturan, setelan: kSetelan })[b.dataset.k]());
}
function daftar(judul, rowsHtml, tambahLabel, onTambah) {
  openModal(`<div class="mh"><h3>${judul}</h3><button class="x" data-x>✕</button></div><div class="lst">${rowsHtml || '<p class="muted">Belum ada data.</p>'}</div><div class="actions"><button class="btn ghost" id="bk">‹ Kembali</button>${tambahLabel ? `<button class="btn pri" id="tb">${tambahLabel}</button>` : ''}</div>`);
  $$('[data-x]').forEach(b => b.onclick = closeModal); $('#bk').onclick = kelolaMenu; if (onTambah) $('#tb').onclick = onTambah;
}
const JENIS = ['BANK', 'EWALLET', 'TUNAI', 'INVESTASI'];
function kDompet() {
  const sal = saldoDompet(); const rows = (S.data.dompet || []).sort((a, b) => a.urutan - b.urutan).map(d => `<div class="li" data-id="${esc(d.id)}"><div><b>${esc(d.nama)}${d.aktif ? '' : ' (nonaktif)'}</b><small>${d.jenis} · saldo awal ${rp(d.saldo_awal)} · saldo kini ${rp(sal[d.id] || 0)}${d.nilai_pasar ? ' · nilai pasar ' + rp(d.nilai_pasar) : ''}</small></div><button class="ib">Ubah</button></div>`).join('');
  daftar('Dompet & saldo awal', rows, '+ Dompet baru', () => dForm({}, false));
  $$('.li').forEach(li => li.querySelector('button').onclick = () => dForm((S.data.dompet || []).find(d => d.id === li.dataset.id), true));
}
function dForm(row, edit) {
  const cut = String(cfgv('tanggal_saldo_awal', '')).slice(0, 10);
  const kol = [{ k: 'id', l: 'Kode (huruf besar, tanpa spasi)', ro: true }, { k: 'nama', l: 'Nama' }, { k: 'jenis', l: 'Jenis', t: 'select', opts: JENIS, def: 'BANK' }, { k: 'saldo_awal', l: `Saldo awal (saldo sebelum ${cut || 'tanggal awal'}; boleh desimal)`, t: 'num', def: 0 }, { k: 'urutan', l: 'Urutan', t: 'num', def: 20 }, { k: 'aktif', l: 'Aktif', t: 'bool', def: true }];
  if (row.jenis === 'INVESTASI' || !edit) { kol.push({ k: 'nilai_pasar', l: 'Nilai pasar saat ini (opsional, khusus investasi)', t: 'num' }); kol.push({ k: 'nilai_pasar_tanggal', l: 'Tanggal nilai pasar', t: 'date', def: today() }); }
  formRecord(edit ? 'Ubah dompet' : 'Dompet baru', kol, row, async o => { if (!edit) o.id = (o.id || o.nama).toUpperCase().replace(/[^A-Z0-9]+/g, '_'); if (o.nilai_pasar === '' || o.nilai_pasar === undefined) { o.nilai_pasar = ''; o.nilai_pasar_tanggal = ''; } await aksi('upsert', { tabel: 'Dompet', row: o }, 'Dompet disimpan'); }, { edit, back: kDompet });
}
function kAnggaran() {
  const key = S.period.mode === 'bulan' ? S.period.key : keyOf(today());
  const ang = p => (S.data.anggaran || []).find(a => a.bulan === key && a.pos === p);
  openModal(`<div class="mh"><h3>Anggaran ${keyLabel(key)}</h3><button class="x" data-x>✕</button></div><form id="rf" class="grid">${POS.map(p => `<label>${p} (Rp)<input type="text" inputmode="decimal" data-p="${p}" value="${ang(p) ? String(ang(p).nominal).replace('.', ',') : ''}" placeholder="0"></label>`).join('')}<div class="actions wide"><button type="button" class="btn ghost" id="bk">‹ Kembali</button><button type="button" class="btn ghost" id="salin">Salin bulan lalu</button><button class="btn pri" type="submit">Simpan</button></div></form>`, 'small');
  $$('[data-x]').forEach(b => b.onclick = closeModal); $('#bk').onclick = kelolaMenu;
  $('#salin').onclick = () => { const [y, m] = key.split('-').map(Number); const pk = m === 1 ? (y - 1) + '-12' : y + '-' + pad(m - 1); POS.forEach(p => { const a = (S.data.anggaran || []).find(x => x.bulan === pk && x.pos === p); if (a) $(`[data-p="${p}"]`).value = String(a.nominal).replace('.', ','); }); };
  $('#rf').onsubmit = async ev => { ev.preventDefault(); try { for (const p of POS) { const val = parseNum($(`[data-p="${p}"]`).value); if (val > 0 || ang(p)) await apiWrite('upsert', { tabel: 'Anggaran', row: { bulan: key, pos: p, nominal: val } }); } await muat(true); toast('Anggaran disimpan'); closeModal(); } catch (e) { if (e.message !== 'demo') toast(e.message, true); } };
}
function kTarget() {
  const rows = targetStatus().concat((S.data.target || []).filter(t => !t.aktif).map(t => Object.assign({}, t, { status: 'nonaktif' }))).sort((a, b) => (b.jatuh_tempo || '').localeCompare(a.jatuh_tempo || '')).map(t => `<div class="li" data-id="${esc(t.id)}"><div><b>${esc(t.nama)}</b><small>${rp(t.nominal)} · ${t.jatuh_tempo || 'tanpa tanggal'} · ${t.status}</small></div><button class="ib" data-a="e">Ubah</button><button class="ib" data-a="c" title="Salin ke bulan berikut">Salin +1 bln</button></div>`).join('');
  daftar('Target & tagihan', rows, '+ Target baru', () => tForm({}, false));
  $$('.li').forEach(li => { const t = (S.data.target || []).find(x => x.id === li.dataset.id);
    li.querySelector('[data-a="e"]').onclick = () => tForm(t, true);
    li.querySelector('[data-a="c"]').onclick = async () => { const d = t.jatuh_tempo ? new Date(t.jatuh_tempo + 'T00:00:00') : new Date(); d.setMonth(d.getMonth() + 1); const n = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); try { await aksi('upsert', { tabel: 'Target', row: { nama: t.nama, tipe: t.tipe, nominal: t.nominal, jatuh_tempo: n, aktif: true } }, 'Target disalin ke ' + n); kTarget(); } catch (e) { } }; });
}
function tForm(row, edit) { formRecord(edit ? 'Ubah target' : 'Target baru', [{ k: 'nama', l: 'Nama tagihan' }, { k: 'tipe', l: 'Tipe', t: 'select', opts: ['Langganan', 'Wajib', 'Lainnya'], def: 'Langganan' }, { k: 'nominal', l: 'Nominal (Rp)', t: 'num' }, { k: 'jatuh_tempo', l: 'Jatuh tempo', t: 'date' }, { k: 'aktif', l: 'Aktif', t: 'bool', def: true }, { k: 'catatan', l: 'Catatan' }], row, async o => { if (edit) o.id = row.id; await aksi('upsert', { tabel: 'Target', row: o }, 'Target disimpan'); }, { edit, back: kTarget }); }
function kHutang() {
  const rows = hutangRingkas().map(h => `<div class="li" data-id="${esc(h.id)}"><div><b>${esc(h.pemberi)}</b><small>${h.lunas ? 'LUNAS' : 'sisa ' + rp(h.sisa)} · pokok ${rp(h.pokok)} · terbayar ${rp(h.bayar)}</small></div><button class="ib">Ubah</button></div>`).join('');
  daftar('Hutang', rows, null); $$('.li').forEach(li => li.querySelector('button').onclick = () => formRecord('Ubah hutang', [{ k: 'pemberi', l: 'Pemberi hutang' }, { k: 'jatuh_tempo', l: 'Jatuh tempo', t: 'date' }, { k: 'status', l: 'Status', t: 'select', opts: ['AKTIF', 'LUNAS'] }, { k: 'catatan', l: 'Catatan' }], (S.data.hutang || []).find(h => h.id === li.dataset.id), async o => { o.id = li.dataset.id; await aksi('upsert', { tabel: 'Hutang', row: o }, 'Hutang disimpan'); }, { edit: true, back: kHutang }));
  const note = document.createElement('p'); note.className = 'note'; note.textContent = 'Hutang pihak luar dicatat lewat Tambah › Hutang. Defisit bulanan masuk otomatis ke Akumulasi Hutang Defisit. Pembayaran lewat Keluar › Bayar Hutang (inilah satu-satunya yang mengurangi saldo dompet).'; $('.lst').after(note);
}
function terimaForm(p, back) {
  const dompet = (S.data.dompet || []).filter(d => d.aktif && d.jenis !== 'INVESTASI').sort((a, b) => a.urutan - b.urutan).map(d => ({ v: d.id, l: d.nama }));
  formRecord('Terima pengembalian · ' + p.peminjam, [
    { k: 'tanggal', l: 'Tanggal diterima', t: 'date', def: today() },
    { k: 'nominal', l: 'Nominal (sisa ' + rpPlain(p.sisaRaw) + ')', t: 'num', def: p.sisaRaw },
    { k: 'dompet_tujuan', l: 'Masuk ke dompet', t: 'select', opts: dompet, def: cfgv('dompet_default', 'TUNAI') },
    { k: 'keterangan', l: 'Keterangan', def: 'Pengembalian piutang - ' + p.peminjam },
    { t: 'note', l: 'Dicatat sebagai Uang Masuk › Bebas: tidak memicu investasi 30% dan mengurangi sisa piutang ' + esc(p.peminjam) + '.' }],
    {}, async o => { if (!(o.nominal > 0)) { toast('Nominal harus lebih dari 0.', true); throw new Error('x'); } await aksi('terima_piutang', Object.assign({ piutang_id: p.id }, o), 'Pengembalian dicatat'); }, { back: back || closeModal });
}
function kPiutang() {
  const order = { AKTIF: 0, TIDAK_KEMBALI: 1, LUNAS: 2, DIBATALKAN: 3 };
  const arr = piutangRingkas().sort((a, b) => order[a.status] - order[b.status] || (b.tanggal || '').localeCompare(a.tanggal || ''));
  const rows = arr.map(p => `<div class="li" data-id="${esc(p.id)}"><div><b>${esc(p.peminjam)} · ${rp(p.nominal)}</b><small>${p.status.replace('_', ' ')} · ${p.tanggal || ''} · kembali ${rp(p.bayar)}${p.status === 'AKTIF' ? ' · sisa ' + rp(p.sisaRaw) : p.status === 'TIDAK_KEMBALI' ? ' · tidak kembali ' + rp(p.sisaRaw) : ''}</small></div>${(p.status === 'AKTIF' || p.status === 'TIDAK_KEMBALI') && p.sisaRaw > 0 ? '<button class="ib" data-a="t">Terima</button>' : ''}<button class="ib" data-a="u">Ubah</button></div>`).join('');
  daftar('Piutang (riwayat lengkap)', rows, null);
  const note = document.createElement('p'); note.className = 'note'; note.textContent = 'Piutang dibuat lewat Keluar › Pinjamkan/Traktir dengan centang “Catat sebagai Piutang”. Status “Tidak kembali” menyimpan catatan total uang yang pernah dipinjamkan tanpa menagih lagi.'; $('.lst').after(note);
  $$('.li').forEach(li => { const p = arr.find(x => x.id === li.dataset.id);
    const bt = li.querySelector('[data-a="t"]'); if (bt) bt.onclick = () => terimaForm(p, kPiutang);
    li.querySelector('[data-a="u"]').onclick = () => formRecord('Ubah piutang', [{ k: 'peminjam', l: 'Nama peminjam' }].concat(p.status === 'AKTIF' || p.status === 'TIDAK_KEMBALI' ? [{ k: 'status', l: 'Status', t: 'select', opts: [{ v: 'AKTIF', l: 'Aktif (masih ditagih)' }, { v: 'TIDAK_KEMBALI', l: 'Tidak kembali (simpan sebagai riwayat)' }] }] : [], [{ k: 'catatan', l: 'Catatan' }]), p, async o => { o.id = p.id; await aksi('upsert', { tabel: 'Piutang', row: o }, 'Piutang disimpan'); }, { edit: true, back: kPiutang }); });
}
async function jalankanTutup(manual) {
  if (DEMO) { if (manual) toast('Mode demo: tidak ada server.', true); return; }
  if (!manual && S.tutupSudah) return; S.tutupSudah = true;
  try {
    const r = await apiWrite('tutup_bulan', {});
    if (r && (r.dibuat || r.diubah || r.dihapus)) { await muat(true); toast('Defisit bulan lalu dicatat: ' + r.detail.map(d => d.bulan + ' ' + rp(d.defisit, true)).join(', ')); }
    else if (manual) toast(r && r.nonaktif ? 'Defisit otomatis nonaktif di Config.' : 'Tidak ada bulan yang perlu diperbarui.');
  } catch (e) { if (manual) toast(e.message, true); }
}
function tutupManual() { closeModal(); jalankanTutup(true); }
function kPeriode() {
  const key = S.period.mode === 'bulan' ? S.period.key : keyOf(today()); const row = (S.data.periode || []).find(p => p.bulan === key) || { bulan: key };
  formRecord('Penanda ' + keyLabel(key), [{ k: 'mode_kerja', l: 'Mode', t: 'select', opts: ['Kerja', 'Libur'], blank: '—' }, { k: 'tinggal', l: 'Tinggal', t: 'select', opts: ['Keluarga', 'Sendiri'], blank: '—' }, { k: 'metode', l: 'Catatan metode alokasi' }], row, async o => { o.bulan = key; await aksi('upsert', { tabel: 'Periode', row: o }, 'Periode disimpan'); }, { edit: true, back: kelolaMenu });
}
function kAturan() {
  const rows = (S.data.aturan_saran || []).map(r => `<div class="li" data-k="${esc(r.kata_kunci)}"><div><b>“${esc(r.kata_kunci)}”</b><small>${esc(r.tipe || '')} · ${esc(r.kategori || '')}${r.pos_anggaran ? ' · Pos ' + esc(r.pos_anggaran) : ''}${r.target_nama ? ' · Target ~ ' + esc(r.target_nama) : ''}</small></div><button class="ib">Ubah</button><button class="ib del">Hapus</button></div>`).join('');
  daftar('Aturan saran kategori', rows, '+ Aturan baru', () => aForm({}, false));
  $$('.li').forEach(li => { const r = (S.data.aturan_saran || []).find(x => x.kata_kunci === li.dataset.k); const b = li.querySelectorAll('button'); b[0].onclick = () => aForm(r, true);
    b[1].onclick = async () => { try { await aksi('remove', { tabel: 'Aturan_Saran', row: { kata_kunci: r.kata_kunci } }, 'Aturan dihapus'); kAturan(); } catch (e) { } }; });
}
function aForm(row, edit) { formRecord(edit ? 'Ubah aturan' : 'Aturan baru', [{ k: 'kata_kunci', l: 'Kata kunci (huruf kecil)', ro: true }, { k: 'tipe', l: 'Jenis', t: 'select', opts: ['KELUAR', 'MASUK'], def: 'KELUAR' }, { k: 'kategori', l: 'Kategori', t: 'select', opts: [].concat(KAT.KELUAR, KAT.MASUK) }, { k: 'pos_anggaran', l: 'Pos anggaran', t: 'select', opts: POS, blank: '—' }, { k: 'target_nama', l: 'Cocokkan nama target (opsional)' }], row, async o => { o.kata_kunci = (o.kata_kunci || '').toLowerCase(); await aksi('upsert', { tabel: 'Aturan_Saran', row: o }, 'Aturan disimpan'); }, { edit, back: kAturan }); }
function kSetelan() {
  const cur = key => String(cfgv(key, ''));
  openModal(`<div class="mh"><h3>Pengaturan</h3><button class="x" data-x>✕</button></div><form id="rf" class="grid">
    <label>Filter bulan memakai<select id="sMode"><option value="KALENDER" ${S.prefs.mode === 'KALENDER' ? 'selected' : ''}>Tanggal kalender (1 – akhir bulan)</option><option value="SIKLUS" ${S.prefs.mode === 'SIKLUS' ? 'selected' : ''}>Siklus gaji</option></select></label>
    <label>Siklus dimulai tanggal<input type="text" id="sHari" inputmode="numeric" value="${S.prefs.hari}"></label>
    <p class="wide note">Tersimpan di Config (berlaku di semua perangkat, juga untuk penutupan defisit bulanan). Contoh siklus 25: 25 Jan – 24 Feb dihitung sebagai “Jan”.</p>
    <label>Pembulatan investasi (Rp)<input type="text" id="sRound" inputmode="decimal" value="${cur('pembulatan')}"></label>
    <label>Mode pembulatan<select id="sRM">${opt(['NEAREST', 'FLOOR', 'CEIL'], cur('pembulatan_mode') || 'NEAREST')}</select></label>
    <label>Saldo awal berlaku mulai<input type="date" id="sCut" value="${cur('tanggal_saldo_awal').slice(0, 10)}"></label>
    <label>Hitung rasio 15-10-5 sejak<input type="date" id="sMul" value="${cur('tanggal_mulai_rasio').slice(0, 10)}"></label>
    <div class="actions wide"><button type="button" class="btn ghost" id="bk">‹ Kembali</button><button class="btn pri" type="submit">Simpan</button></div></form>`, 'small');
  $$('[data-x]').forEach(b => b.onclick = closeModal); $('#bk').onclick = kelolaMenu;
  $('#rf').onsubmit = async ev => { ev.preventDefault();
    const modeBaru = $('#sMode').value, hariBaru = Math.min(28, Math.max(2, parseInt($('#sHari').value, 10) || 25));
    if (DEMO) { S.prefs.mode = modeBaru; S.prefs.hari = hariBaru; S.prefs.modeSet = true; S.period.key = keyOf(today()); S.period.year = S.period.key.slice(0, 4); }
    try { const set = { mode_bulan: modeBaru, hari_awal_siklus: hariBaru, pembulatan: parseNum($('#sRound').value) || 1000, pembulatan_mode: $('#sRM').value, tanggal_saldo_awal: $('#sCut').value, tanggal_mulai_rasio: $('#sMul').value };
      for (const k of Object.keys(set)) if (String(set[k]) !== cur(k)) await apiWrite('upsert', { tabel: 'Config', row: { kunci: k, nilai: set[k] } });
      S.period.key = ''; await muat(true); toast('Pengaturan disimpan'); closeModal(); } catch (e) { if (e.message !== 'demo') toast(e.message, true); else { render(); closeModal(); } } };
}

/* ---------- demo ---------- */
function demoData() {
  const d0 = new Date(); const tx = []; let n = 0; const mk = o => tx.push(Object.assign({ id: 'd' + (++n), diskon: 0, dompet_asal: '', dompet_tujuan: '', pos_anggaran: '', target_id: '', hutang_id: '', parent_id: '', sumber: 'manual', review: false, catatan: '' }, o));
  const dt = (mo, d) => { const x = new Date(d0.getFullYear(), d0.getMonth() - mo, d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
  for (let mo = 4; mo >= 0; mo--) {
    const id = 'g' + mo; mk({ id, tanggal: dt(mo, 1), keterangan: 'Gaji Bulanan', tipe: 'MASUK', kategori: 'Bulanan', nominal: 2300000, dompet_tujuan: 'BPD' });
    [['Tabungan', 345000], ['Skill', mo % 2 ? 207000 : 230000], ['Cadangan', mo % 2 ? 138000 : 115000]].forEach(a => mk({ tanggal: dt(mo, 1), keterangan: 'Investasi ' + a[0], tipe: 'INVESTASI', kategori: a[0], nominal: a[1], dompet_asal: 'BPD', dompet_tujuan: 'BIBIT', parent_id: id, sumber: 'auto_15_10_5' }));
    mk({ tanggal: dt(mo, 3), keterangan: 'Tarik tunai', tipe: 'TRANSFER', nominal: 500000, dompet_asal: 'BPD', dompet_tujuan: 'TUNAI' });
    mk({ tanggal: dt(mo, 5), keterangan: 'Harian dari bapak', tipe: 'MASUK', kategori: 'Harian', nominal: 50000, dompet_tujuan: 'TUNAI' });
    mk({ tanggal: dt(mo, 12), keterangan: 'Bunga bank SeaBank', tipe: 'MASUK', kategori: 'Bebas', nominal: 3120.45, dompet_tujuan: 'SEABANK' });
    ['bensin', 'nasi ayam', 'laundry', 'canang', 'air galon', 'bensin'].forEach((k, i) => mk({ tanggal: dt(mo, 6 + i * 3), keterangan: k, tipe: 'KELUAR', kategori: k === 'bensin' ? 'Wajib' : 'Jajan', nominal: 15000 + i * 9500 + mo * 1000, diskon: i === 1 ? 2000 : 0, dompet_asal: 'TUNAI', pos_anggaran: k === 'bensin' ? 'Bensin' : 'Jajan' }));
    mk({ tanggal: dt(mo, 9), keterangan: 'bpjs kesehatan', tipe: 'KELUAR', kategori: 'Bayar Target', nominal: 102500, dompet_asal: 'BPD', target_id: 'tg' + mo });
  }
  mk({ id: 'dpt1', tanggal: dt(1, 10), keterangan: 'pinjam budi', tipe: 'KELUAR', kategori: 'Pinjamkan/Traktir', nominal: 300000, dompet_asal: 'TUNAI', piutang_id: 'pt1' });
  mk({ tanggal: dt(0, 4), keterangan: 'Pengembalian piutang - Budi', tipe: 'MASUK', kategori: 'Bebas', nominal: 100000, dompet_tujuan: 'TUNAI', piutang_id: 'pt1', sumber: 'piutang' });
  mk({ tanggal: '2026-11-30', keterangan: 'Saldo awal Akumulasi Hutang Defisit (historis sheet 2026)', tipe: 'HUTANG', kategori: 'Hutang Baru', nominal: 2656383, hutang_id: 'ht_defisit', sumber: 'defisit_awal' });
  mk({ tanggal: dt(1, 28), keterangan: 'Defisit bulan lalu (otomatis)', tipe: 'HUTANG', kategori: 'Hutang Baru', nominal: 185000, hutang_id: 'ht_defisit', sumber: 'defisit_auto', catatan: 'periode:demo' });
  mk({ tanggal: '2025-09-15', keterangan: 'setor bibit susulan', tipe: 'INVESTASI', kategori: 'Skill', nominal: 500000, dompet_tujuan: 'BIBIT', sumber: 'susulan' });
  mk({ tanggal: '', keterangan: 'admin bpd', tipe: 'MUTASI', nominal: 10000, dompet_asal: 'BPD', review: true });
  const dm = [['TUNAI', 'Tunai / Cash', 'TUNAI', 350000], ['BANK_INDRA', 'Bank Indra', 'BANK', 0], ['BRI', 'BRI', 'BANK', 51983.44], ['BPD', 'BPD', 'BANK', 7430001.23], ['SEABANK', 'SeaBank', 'BANK', 674605], ['MANDIRI', 'Mandiri', 'BANK', 0], ['DANA', 'DANA', 'EWALLET', 0], ['OVO', 'OVO', 'EWALLET', 0], ['SHOPEEPAY', 'ShopeePay', 'EWALLET', 0], ['BIBIT', 'Bibit', 'INVESTASI', 4200000], ['INDRA_TABUNGAN', 'Bank Indra (Tabungan/Investasi)', 'INVESTASI', 0]];
  const tg = []; for (let mo = 4; mo >= 0; mo--) tg.push({ id: 'tg' + mo, nama: 'BPJS+admin', tipe: 'Langganan', nominal: 102500, jatuh_tempo: dt(mo, 9), aktif: true });
  tg.push({ id: 'tgx', nama: 'Dana Punia', tipe: 'Wajib', nominal: 20000, jatuh_tempo: dt(-1, 1), aktif: true });
  const key = (() => { const x = d0; return x.getFullYear() + '-' + pad(x.getMonth() + 1); })();
  return { tz: 'Asia/Makassar', transaksi: tx, dompet: dm.map((a, i) => ({ id: a[0], nama: a[1], jenis: a[2], saldo_awal: a[3], aktif: true, urutan: i + 1, nilai_pasar: a[0] === 'BIBIT' ? 7912000 : '', nilai_pasar_tanggal: '' })),
    anggaran: [{ bulan: key, pos: 'Pokok', nominal: 1015000 }, { bulan: key, pos: 'Bensin', nominal: 200000 }, { bulan: key, pos: 'Jajan', nominal: 500000 }], target: tg,
    hutang: [{ id: 'ht_defisit', pemberi: 'Akumulasi Hutang Defisit', tanggal: '2026-11-30', jatuh_tempo: '', status: 'AKTIF', catatan: '' }, { id: 'h1', pemberi: 'Contoh: Pinjam Ani', tanggal: dt(1, 3), jatuh_tempo: '', status: 'AKTIF', catatan: '' }], piutang: [{ id: 'pt1', peminjam: 'Budi', tanggal: dt(1, 10), nominal: 300000, transaksi_id: 'dpt1', status: 'AKTIF', catatan: '' }], periode: [{ bulan: key, mode_kerja: 'Kerja', tinggal: 'Sendiri', metode: '70/30' }],
    aturan_saran: [{ kata_kunci: 'bensin', tipe: 'KELUAR', kategori: 'Wajib', pos_anggaran: 'Bensin', target_nama: '' }, { kata_kunci: 'bpjs', tipe: 'KELUAR', kategori: 'Bayar Target', pos_anggaran: '', target_nama: 'BPJS' }, { kata_kunci: 'bunga', tipe: 'MASUK', kategori: 'Bebas', pos_anggaran: '', target_nama: '' }],
    config: { alokasi_investasi: 0.3, rasio_tabungan: 0.15, rasio_skill: 0.1, rasio_cadangan: 0.05, pembulatan: 1000, pembulatan_mode: 'NEAREST', toleransi_rasio: 0.005, dompet_default: 'TUNAI', dompet_investasi_default: 'BIBIT', investasi_potong_dompet: 'TRUE', tanggal_saldo_awal: dt(4, 1), tanggal_mulai_rasio: dt(4, 1), defisit_otomatis: 'TRUE', defisit_mulai_bulan: '2027-01', mode_bulan: 'KALENDER', hari_awal_siklus: 25, tampilkan_periode: 'TRUE' } };
}

/* ---------- event ---------- */
function init() {
  initTheme(); document.title = CFG.NAMA_APP; $$('.appname').forEach(e => e.textContent = CFG.NAMA_APP);
  $('#keypad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'x'].map(k => k === '' ? '<span></span>' : `<button type="button" data-k="${k}" aria-label="${k === 'x' ? 'Hapus' : k}">${k === 'x' ? '⌫' : k}</button>`).join('');
  $('#keypad').onclick = e => { const b = e.target.closest('button'); if (b) tekan(b.dataset.k); };
  document.addEventListener('keydown', e => { if (!$('#lock').classList.contains('hidden')) { if (/^\d$/.test(e.key)) tekan(e.key); else if (e.key === 'Backspace') tekan('x'); } else if (e.key === 'Escape') closeModal(); });
  $('#theme').onclick = () => setTheme(S.prefs.theme === 'dark' ? 'light' : 'dark');
  $('#eye').onclick = () => { S.prefs.hide = !S.prefs.hide; savePrefs(); render(); };
  $('#lockNow').onclick = kunci; $('#btnKelola').onclick = kelolaMenu; $('#btnAdd').onclick = () => bukaForm('KELUAR'); $('#fab').onclick = () => bukaForm('KELUAR'); $('#btnRefresh').onclick = () => muat().catch(e => toast(e.message, true));
  $('#segMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.period.mode = b.dataset.m; S.page = 1; render(); };
  $('#selPeriode').onchange = e => { if (S.period.mode === 'bulan') S.period.key = e.target.value; else S.period.year = e.target.value; S.page = 1; render(); };
  $('#q').oninput = e => { S.q = e.target.value; S.page = 1; renderHistory(); }; $('#fTipe').onchange = e => { S.fTipe = e.target.value; S.page = 1; renderHistory(); };
  $('#fKat').onchange = e => { S.fKat = e.target.value; S.page = 1; renderHistory(); }; $('#fReview').onchange = e => { S.fReview = e.target.checked; S.page = 1; renderHistory(); };
  $('#pgPrev').onclick = () => { S.page--; renderHistory(); }; $('#pgNext').onclick = () => { S.page++; renderHistory(); };
  $('#hist').onclick = e => { const b = e.target.closest('button[data-act]'); if (!b) return; const id = b.closest('.r').dataset.id; const t = S.data.transaksi.find(x => x.id === id); if (!t) return;
    if (b.dataset.act === 'edit') { if (t.parent_id && SUMBER_AUTO.indexOf(t.sumber) >= 0) { const p = S.data.transaksi.find(x => x.id === t.parent_id); if (p) { toast('Investasi otomatis diedit lewat transaksi Masuk induknya.'); bukaForm(p.tipe, p); return; } } bukaForm(t.tipe, t); }
    else { const anak = S.data.transaksi.filter(x => x.parent_id === id).length; confirmBox(`Hapus “${esc(t.keterangan || t.tipe)}” (${rp(t.nominal, true)})?${anak ? `<br><small>${anak} baris turunan (investasi otomatis / biaya admin) ikut dihapus.</small>` : ''}`, async () => { try { await aksi('delete', { id }, 'Transaksi dihapus'); closeModal(); } catch (er) { } }); } };
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, resetIdle, { passive: true }));
  if (S.token && !DEMO) { muat().then(() => { $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden'); resetIdle(); jalankanTutup(); }).catch(() => kunci()); }
  if (DEMO) $('#pinInfo').textContent = 'MODE DEMO: PIN bebas 6 digit (data contoh).';
}
document.addEventListener('DOMContentLoaded', init);
})();
