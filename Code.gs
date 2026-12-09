/**
 * ArusKas - Backend Google Apps Script (Code.gs)
 *
 * Pasang kode ini di Spreadsheet database Anda: Extensions > Apps Script.
 * Langkah lengkap ada di PANDUAN.md. Ringkas:
 *   1. Jalankan setup()        -> membuat tab & header yang belum ada
 *   2. Jalankan setPin('123456','garam-anda')  -> 'garam-anda' HARUS sama dengan PIN_SALT di config.js
 *   3. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
 *
 * Tidak ada API key / Spreadsheet ID yang ditanam: skrip ini terikat ke spreadsheet tempat ia dipasang.
 */

/* ============================ KONSTANTA ============================ */
const TABEL = {
  Transaksi: ['id','tanggal','keterangan','tipe','kategori','nominal','diskon','dompet_asal','dompet_tujuan','pos_anggaran','target_id','hutang_id','parent_id','sumber','sumber_asal','review','catatan','dibuat_pada','diubah_pada','dihapus'],
  Dompet: ['id','nama','jenis','saldo_awal','aktif','urutan','nilai_pasar','nilai_pasar_tanggal','catatan'],
  Anggaran: ['bulan','pos','nominal'],
  Target: ['id','nama','tipe','nominal','jatuh_tempo','aktif','catatan'],
  Hutang: ['id','pemberi','tanggal','jatuh_tempo','status','catatan'],
  Periode: ['bulan','mode_kerja','tinggal','metode','catatan'],
  Aturan_Saran: ['kata_kunci','tipe','kategori','pos_anggaran','target_nama'],
  Config: ['kunci','nilai','keterangan']
};
const KUNCI = { Dompet:['id'], Anggaran:['bulan','pos'], Target:['id'], Hutang:['id'], Periode:['bulan'], Aturan_Saran:['kata_kunci'], Config:['kunci'] };
const KOLOM_TANGGAL = ['tanggal','jatuh_tempo','nilai_pasar_tanggal'];
const KOLOM_WAKTU = ['dibuat_pada','diubah_pada'];
const KOLOM_ANGKA = ['nominal','diskon','saldo_awal','urutan','nilai_pasar'];
const KOLOM_BOOL = ['dihapus','aktif','review'];
const TIPE = ['MASUK','KELUAR','INVESTASI','TRANSFER','HUTANG','MUTASI'];
const KATEGORI = {
  MASUK: ['Bulanan','Harian','Bebas'],
  KELUAR: ['Wajib','Jajan','Bayar Hutang','Bayar Target','Pinjamkan/Traktir'],
  INVESTASI: ['Tabungan','Skill','Cadangan'],
  HUTANG: ['Hutang Baru'],
  TRANSFER: [''], MUTASI: ['']
};
const POS = ['Pokok','Bensin','Jajan'];
const INV_KAT = ['Tabungan','Skill','Cadangan'];
const SUMBER_AUTO = ['auto_15_10_5','rebalance'];
const DEFAULT_CONFIG = [
  ['alokasi_investasi',0.30,'Porsi investasi dari Masuk Bulanan & Harian'],['rasio_tabungan',0.15,''],['rasio_skill',0.10,''],['rasio_cadangan',0.05,''],
  ['pembulatan',1000,'Kelipatan pembulatan investasi'],['pembulatan_mode','NEAREST','NEAREST | FLOOR | CEIL'],['toleransi_rasio',0.005,''],
  ['dompet_default','TUNAI',''],['dompet_investasi_default','BIBIT',''],['investasi_potong_dompet','TRUE',''],
  ['tanggal_saldo_awal','2026-12-09',''],['tanggal_mulai_rasio','2026-01-01',''],['mode_bulan','KALENDER','KALENDER | SIKLUS'],['hari_awal_siklus',25,''],['tampilkan_periode','TRUE','']
];
const DEFAULT_DOMPET = [
  ['TUNAI','Tunai / Cash','TUNAI',0,true,1],['BANK_INDRA','Bank Indra','BANK',0,true,2],['BRI','BRI','BANK',0,true,3],['BPD','BPD','BANK',0,true,4],
  ['SEABANK','SeaBank','BANK',0,true,5],['MANDIRI','Mandiri','BANK',0,true,6],['DANA','DANA','EWALLET',0,true,7],['OVO','OVO','EWALLET',0,true,8],
  ['SHOPEEPAY','ShopeePay','EWALLET',0,true,9],['BIBIT','Bibit','INVESTASI',0,true,10],['INDRA_TABUNGAN','Bank Indra (Tabungan/Investasi)','INVESTASI',0,true,11]
];

/* ============================ SETUP (jalankan dari editor) ============================ */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABEL).forEach(function (nama) {
    let sh = ss.getSheetByName(nama);
    if (!sh) sh = ss.insertSheet(nama);
    const hdr = TABEL[nama];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, hdr.length).setValues([hdr]).setFontWeight('bold').setBackground('#1F4E78').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
    } else {
      // pastikan semua kolom wajib ada (tambahkan di kanan bila belum)
      const ada = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
      hdr.forEach(function (h) { if (ada.indexOf(h) < 0) { sh.getRange(1, sh.getLastColumn() + 1).setValue(h).setFontWeight('bold'); } });
    }
  });
  const cfg = ss.getSheetByName('Config');
  if (cfg.getLastRow() <= 1) cfg.getRange(2, 1, DEFAULT_CONFIG.length, 3).setValues(DEFAULT_CONFIG);
  const dm = ss.getSheetByName('Dompet');
  if (dm.getLastRow() <= 1) dm.getRange(2, 1, DEFAULT_DOMPET.length, 6).setValues(DEFAULT_DOMPET);
  Logger.log('Setup selesai. Isi saldo_awal di tab Dompet, lalu jalankan setPin().');
}

/** Simpan PIN (hash). Jalankan SEKALI dari editor, mis. setPin('123456','garam-anda'). Lalu HAPUS PIN dari editor. */
function setPin(pin, garam) {
  if (!/^\d{6}$/.test(String(pin))) throw new Error('PIN harus 6 digit angka.');
  if (!garam) throw new Error('Isi garam (harus sama dengan PIN_SALT di config.js).');
  PropertiesService.getScriptProperties().setProperty('PIN_TOKEN', sha256Hex(pin + ':' + garam));
  Logger.log('PIN tersimpan (hash). Jangan tinggalkan PIN asli di kode.');
}

/* ============================ ENTRY POINT ============================ */
function doGet(e) { return keluarkan(tangani((e && e.parameter) || {}, false)); }

function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return keluarkan({ ok: false, error: 'Body bukan JSON yang valid.' }); }
  return keluarkan(tangani(body, true));
}

function keluarkan(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function tangani(req, isPost) {
  try {
    const gagal = cekToken(req.token);
    if (gagal) return { ok: false, error: gagal, auth: false };
    const aksi = req.action || 'ping';
    // Aksi baca boleh lewat GET/POST. Aksi tulis HANYA lewat POST.
    if (aksi === 'ping') return { ok: true, data: 'pong' };
    if (aksi === 'bootstrap') return { ok: true, data: bootstrap() };
    if (!isPost) return { ok: false, error: 'Aksi tulis harus lewat POST.' };
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      let hasil;
      if (aksi === 'add') hasil = aksiTambah(req);
      else if (aksi === 'edit') hasil = aksiEdit(req);
      else if (aksi === 'delete') hasil = aksiHapus(req);
      else if (aksi === 'upsert') hasil = aksiUpsert(req);
      else if (aksi === 'remove') hasil = aksiRemove(req);
      else throw new Error('Aksi tidak dikenal: ' + aksi);
      SpreadsheetApp.flush();
      return { ok: true, data: hasil };
    } finally { lock.releaseLock(); }
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

/* ============================ KEAMANAN ============================ */
function cekToken(token) {
  const cache = CacheService.getScriptCache();
  const gagalKe = Number(cache.get('gagal') || 0);
  if (gagalKe >= 5) return 'Terlalu banyak percobaan salah. Coba lagi 10 menit lagi.';
  const simpan = PropertiesService.getScriptProperties().getProperty('PIN_TOKEN');
  if (!simpan) return 'PIN belum diatur. Jalankan setPin() di editor Apps Script.';
  if (!token || String(token).length !== simpan.length || !samaAman(String(token), simpan)) {
    cache.put('gagal', String(gagalKe + 1), 600);
    return 'PIN salah.';
  }
  if (gagalKe) cache.remove('gagal');
  return null;
}

function samaAman(a, b) { let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

function sha256Hex(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { const v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
}

/* ============================ AKSES SHEET ============================ */
function zona() { return Session.getScriptTimeZone(); }

function bacaTabel(nama) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama);
  if (!sh) throw new Error('Tab "' + nama + '" belum ada. Jalankan setup().');
  const nilai = sh.getDataRange().getValues();
  const hdr = nilai[0].map(String);
  const baris = [];
  for (let i = 1; i < nilai.length; i++) {
    const r = nilai[i];
    if (r.every(function (v) { return v === '' || v === null; })) continue;
    const o = { _row: i + 1 };
    hdr.forEach(function (h, c) { o[h] = dariSel(h, r[c]); });
    baris.push(o);
  }
  return { sh: sh, hdr: hdr, baris: baris };
}

function dariSel(h, v) {
  if (v instanceof Date) return Utilities.formatDate(v, zona(), KOLOM_WAKTU.indexOf(h) >= 0 ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  if (KOLOM_BOOL.indexOf(h) >= 0) return v === true || String(v).toUpperCase() === 'TRUE';
  if (KOLOM_ANGKA.indexOf(h) >= 0) return v === '' || v === null ? 0 : Number(v);
  if (h === 'bulan' && v !== '') return String(v);
  return v === null ? '' : v;
}

function keSel(h, v) {
  if (v === undefined || v === null || v === '') return '';
  if (KOLOM_TANGGAL.indexOf(h) >= 0) return parseTanggal(v);
  if (KOLOM_WAKTU.indexOf(h) >= 0) return v instanceof Date ? v : new Date(String(v).replace(' ', 'T'));
  if (KOLOM_ANGKA.indexOf(h) >= 0) return Number(v);
  return v;
}

function parseTanggal(s) {
  if (s instanceof Date) return s;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  if (!m) throw new Error('Format tanggal harus YYYY-MM-DD: ' + s);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function tulisBaru(tabel, daftarObj) {
  if (!daftarObj.length) return;
  const sh = tabel.sh;
  const data = daftarObj.map(function (o) { return tabel.hdr.map(function (h) { return keSel(h, o[h]); }); });
  const mulai = sh.getLastRow() + 1;
  sh.getRange(mulai, 1, data.length, tabel.hdr.length).setValues(data);
  tabel.hdr.forEach(function (h, c) {
    if (KOLOM_TANGGAL.indexOf(h) >= 0) sh.getRange(mulai, c + 1, data.length, 1).setNumberFormat('yyyy-mm-dd');
    if (KOLOM_WAKTU.indexOf(h) >= 0) sh.getRange(mulai, c + 1, data.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    if (KOLOM_ANGKA.indexOf(h) >= 0) sh.getRange(mulai, c + 1, data.length, 1).setNumberFormat('#,##0.00');
  });
}

function tulisUbah(tabel, obj) {
  const data = tabel.hdr.map(function (h) { return keSel(h, obj[h]); });
  tabel.sh.getRange(obj._row, 1, 1, tabel.hdr.length).setValues([data]);
}

function sekarang() { return Utilities.formatDate(new Date(), zona(), 'yyyy-MM-dd HH:mm:ss'); }
function idBaru(awalan) { return awalan + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function config() { const o = {}; bacaTabel('Config').baris.forEach(function (r) { o[r.kunci] = r.nilai; }); return o; }
function cfgNum(c, k, d) { const v = Number(c[k]); return isNaN(v) || c[k] === '' || c[k] === undefined ? d : v; }
function cfgBool(c, k, d) { const v = c[k]; if (v === undefined || v === '') return d; return v === true || String(v).toUpperCase() === 'TRUE'; }

function bootstrap() {
  const hasil = { tz: zona(), server_time: sekarang() };
  hasil.transaksi = bacaTabel('Transaksi').baris.filter(function (r) { return !r.dihapus; }).map(bersihkan);
  ['Dompet','Anggaran','Target','Hutang','Periode','Aturan_Saran'].forEach(function (n) { hasil[n.toLowerCase()] = bacaTabel(n).baris.map(bersihkan); });
  hasil.config = config();
  return hasil;
}
function bersihkan(o) { const c = {}; Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k]; }); return c; }

/* ============================ LOGIKA ALOKASI 15 - 10 - 5 ============================ */
/**
 * Murni (tanpa akses sheet) supaya mudah diuji.
 * nominal   : pemasukan Bulanan/Harian
 * p         : { persen:0.30, rasio:{Tabungan:.15,Skill:.10,Cadangan:.05}, unit:1000, mode:'NEAREST' }
 * aktual    : investasi kumulatif per kategori sejak tanggal_mulai_rasio
 * baseKum   : total pemasukan Bulanan+Harian kumulatif SEBELUM pemasukan ini
 * rebalance : true -> kejar kekurangan kumulatif lebih dulu
 */
function hitungAlokasi(nominal, p, aktual, baseKum, rebalance) {
  const unit = p.unit > 0 ? p.unit : 1;
  const bulat = function (x) { return p.mode === 'FLOOR' ? Math.floor(x + 1e-9) : p.mode === 'CEIL' ? Math.ceil(x - 1e-9) : Math.round(x + 1e-9); };
  const totalUnit = Math.max(0, bulat(nominal * p.persen / unit));
  const hasil = { Tabungan: 0, Skill: 0, Cadangan: 0 };
  if (totalUnit === 0) return { total: 0, alok: hasil };
  const total = totalUnit * unit;
  const sumR = INV_KAT.reduce(function (s, k) { return s + p.rasio[k]; }, 0);
  const jumlah = {};
  const def = {};
  let sumDef = 0;
  if (rebalance) {
    const base = baseKum + nominal;
    INV_KAT.forEach(function (k) { def[k] = Math.max(0, p.rasio[k] * base - (aktual[k] || 0)); sumDef += def[k]; });
  }
  INV_KAT.forEach(function (k) {
    if (rebalance && sumDef > 0) {
      jumlah[k] = sumDef >= total ? total * def[k] / sumDef : def[k] + (total - sumDef) * p.rasio[k] / sumR;
    } else jumlah[k] = total * p.rasio[k] / sumR;
  });
  // largest remainder -> total persis sama dengan totalUnit
  const lantai = {}; let pakai = 0; const sisa = [];
  INV_KAT.forEach(function (k) { const u = jumlah[k] / unit; lantai[k] = Math.floor(u + 1e-9); pakai += lantai[k]; sisa.push({ k: k, f: u - lantai[k] }); });
  sisa.sort(function (a, b) { return b.f - a.f; });
  for (let i = 0; i < totalUnit - pakai; i++) lantai[sisa[i % 3].k]++;
  INV_KAT.forEach(function (k) { hasil[k] = Math.round(lantai[k] * unit * 100) / 100; });
  return { total: total, alok: hasil };
}

function paramAlokasi(c) {
  return { persen: cfgNum(c, 'alokasi_investasi', 0.3), unit: cfgNum(c, 'pembulatan', 1000), mode: String(c.pembulatan_mode || 'NEAREST').toUpperCase(),
    rasio: { Tabungan: cfgNum(c, 'rasio_tabungan', 0.15), Skill: cfgNum(c, 'rasio_skill', 0.10), Cadangan: cfgNum(c, 'rasio_cadangan', 0.05) } };
}

function keadaanRasio(transaksi, c, kecualiId) {
  const mulai = String(c.tanggal_mulai_rasio || '2000-01-01').slice(0, 10);
  const aktual = { Tabungan: 0, Skill: 0, Cadangan: 0 }; let base = 0;
  transaksi.forEach(function (t) {
    if (t.dihapus || !t.tanggal || t.tanggal < mulai) return;
    if (kecualiId && (t.id === kecualiId || t.parent_id === kecualiId)) return;
    if (t.tipe === 'MASUK' && (t.kategori === 'Bulanan' || t.kategori === 'Harian')) base += t.nominal;
    if (t.tipe === 'INVESTASI' && aktual.hasOwnProperty(t.kategori)) aktual[t.kategori] += t.nominal;
  });
  return { aktual: aktual, base: base };
}

/* ============================ VALIDASI ============================ */
function validasi(t, dompetAda, dompetJenis) {
  if (TIPE.indexOf(t.tipe) < 0) throw new Error('Jenis transaksi tidak valid.');
  if (KATEGORI[t.tipe].indexOf(t.kategori || '') < 0 && !(t.tipe === 'MUTASI')) throw new Error('Kategori "' + t.kategori + '" tidak cocok untuk ' + t.tipe + '.');
  const n = Number(t.nominal);
  if (!(n > 0) || !isFinite(n)) throw new Error('Nominal harus lebih dari 0.');
  t.nominal = Math.round(n * 100) / 100;
  t.diskon = Math.round((Number(t.diskon) || 0) * 100) / 100;
  if (t.diskon < 0) throw new Error('Diskon tidak boleh negatif.');
  if (t.diskon > 0 && t.tipe !== 'KELUAR') throw new Error('Diskon hanya untuk Uang Keluar.');
  if (t.diskon > t.nominal) throw new Error('Diskon tidak boleh melebihi nominal.');
  if (t.tanggal) parseTanggal(t.tanggal); else throw new Error('Tanggal wajib diisi.');
  ['dompet_asal','dompet_tujuan'].forEach(function (f) { if (t[f] && !dompetAda[t[f]]) throw new Error('Dompet tidak dikenal: ' + t[f]); });
  if (t.tipe === 'MASUK' && !t.dompet_tujuan) throw new Error('Pilih dompet tujuan.');
  if (t.tipe === 'KELUAR' && !t.dompet_asal) throw new Error('Pilih dompet asal.');
  if (t.tipe === 'TRANSFER') {
    if (!t.dompet_asal || !t.dompet_tujuan) throw new Error('Transfer butuh dompet asal dan tujuan.');
    if (t.dompet_asal === t.dompet_tujuan) throw new Error('Dompet asal dan tujuan tidak boleh sama.');
  }
  if (t.tipe === 'INVESTASI') {
    if (!t.dompet_tujuan) throw new Error('Pilih dompet investasi tujuan.');
    if (dompetJenis[t.dompet_tujuan] !== 'INVESTASI') throw new Error('Tujuan investasi harus dompet berjenis INVESTASI.');
  }
  if (t.pos_anggaran && POS.indexOf(t.pos_anggaran) < 0) throw new Error('Pos anggaran tidak valid.');
  if (t.pos_anggaran && t.tipe !== 'KELUAR') t.pos_anggaran = '';
  if (t.tipe === 'KELUAR' && t.kategori === 'Bayar Target' && !t.target_id) throw new Error('Pilih Item Tagihan Target.');
  if (t.tipe === 'KELUAR' && t.kategori === 'Bayar Hutang' && !t.hutang_id) throw new Error('Pilih hutang yang dibayar.');
  if (t.tipe !== 'KELUAR' || t.kategori !== 'Bayar Target') t.target_id = '';
  if (t.tipe !== 'KELUAR' && t.tipe !== 'HUTANG') t.hutang_id = '';
  if (t.tipe === 'KELUAR' && t.kategori !== 'Bayar Hutang') t.hutang_id = '';
}

function petaDompet() {
  const ada = {}, jenis = {};
  bacaTabel('Dompet').baris.forEach(function (d) { ada[d.id] = true; jenis[d.id] = d.jenis; });
  return { ada: ada, jenis: jenis };
}

function barisDasar(req) {
  const f = {};
  ['tanggal','keterangan','tipe','kategori','nominal','diskon','dompet_asal','dompet_tujuan','pos_anggaran','target_id','hutang_id'].forEach(function (k) { f[k] = req[k] === undefined ? '' : req[k]; });
  f.keterangan = String(f.keterangan || '').trim();
  return f;
}

/* ============================ AKSI: TAMBAH ============================ */
function aksiTambah(req) {
  const tr = bacaTabel('Transaksi');
  const c = config(); const dm = petaDompet();
  const t = barisDasar(req);
  validasi(t, dm.ada, dm.jenis);
  const waktu = sekarang();
  const baru = [];
  const induk = Object.assign({ id: idBaru('trx'), parent_id: '', sumber: 'manual', sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false }, t);

  if (t.tipe === 'HUTANG') {
    let hid = req.hutang_id;
    if (!hid) {
      hid = idBaru('ht');
      tulisBaru({ sh: SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Hutang'), hdr: TABEL.Hutang },
        [{ id: hid, pemberi: req.pemberi || t.keterangan, tanggal: t.tanggal, jatuh_tempo: req.jatuh_tempo || '', status: 'AKTIF', catatan: '' }]);
    }
    induk.hutang_id = hid;
  }
  baru.push(induk);

  let anak = [];
  if (t.tipe === 'MASUK' && (t.kategori === 'Bulanan' || t.kategori === 'Harian')) {
    anak = buatAnakInvestasi(induk, req.investasi, tr.baris.filter(function (x) { return !x.dihapus; }), c, waktu);
  }
  if (t.tipe === 'TRANSFER' && Number(req.biaya_admin) > 0) {
    baru.push({ id: idBaru('trx'), tanggal: t.tanggal, keterangan: 'Biaya admin transfer', tipe: 'KELUAR', kategori: 'Wajib', nominal: Number(req.biaya_admin), diskon: 0,
      dompet_asal: t.dompet_asal, dompet_tujuan: '', pos_anggaran: '', target_id: '', hutang_id: '', parent_id: induk.id, sumber: 'manual', sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false });
  }
  tulisBaru(tr, baru.concat(anak));
  return { id: induk.id, anak: anak.length };
}

/** Membuat baris INVESTASI otomatis / override. mode: 'auto' | 'manual' | 'none' */
function buatAnakInvestasi(induk, opsi, semuaTrx, c, waktu, kecualiId) {
  opsi = opsi || { mode: 'auto' };
  const mode = opsi.mode || 'auto';
  if (mode === 'none') return [];
  const tujuan = opsi.tujuan || c.dompet_investasi_default || 'BIBIT';
  const potong = opsi.potong === undefined ? cfgBool(c, 'investasi_potong_dompet', true) : !!opsi.potong;
  let alok, sumber;
  if (mode === 'manual') {
    alok = {}; INV_KAT.forEach(function (k) { alok[k] = Math.max(0, Number(opsi.alok && opsi.alok[k]) || 0); });
    sumber = 'override';
  } else {
    const st = keadaanRasio(semuaTrx, c, kecualiId);
    alok = hitungAlokasi(induk.nominal, paramAlokasi(c), st.aktual, st.base, !!opsi.rebalance).alok;
    sumber = opsi.rebalance ? 'rebalance' : 'auto_15_10_5';
  }
  const dm = petaDompet();
  if (dm.jenis[tujuan] !== 'INVESTASI') throw new Error('Tujuan investasi harus dompet berjenis INVESTASI.');
  const hasil = [];
  INV_KAT.forEach(function (k) {
    if (!(alok[k] > 0)) return;
    hasil.push({ id: idBaru('trx'), tanggal: induk.tanggal, keterangan: 'Investasi ' + k + (induk.keterangan ? ' - ' + induk.keterangan : ''), tipe: 'INVESTASI', kategori: k, nominal: alok[k], diskon: 0,
      dompet_asal: potong ? induk.dompet_tujuan : '', dompet_tujuan: tujuan, pos_anggaran: '', target_id: '', hutang_id: '', parent_id: induk.id, sumber: sumber, sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false });
  });
  return hasil;
}

/* ============================ AKSI: EDIT ============================ */
function aksiEdit(req) {
  if (!req.id) throw new Error('id wajib.');
  const tr = bacaTabel('Transaksi');
  const lama = tr.baris.find(function (r) { return r.id === req.id && !r.dihapus; });
  if (!lama) throw new Error('Transaksi tidak ditemukan.');
  const c = config(); const dm = petaDompet();
  const t = barisDasar(Object.assign({}, lama, req));
  validasi(t, dm.ada, dm.jenis);
  const waktu = sekarang();
  const berubahInti = ['nominal','kategori','tipe','tanggal','dompet_tujuan'].some(function (k) { return String(lama[k]) !== String(t[k]); });
  Object.keys(t).forEach(function (k) { lama[k] = t[k]; });
  lama.diubah_pada = waktu; lama.review = false;
  if (req.hutang_id !== undefined && lama.tipe === 'HUTANG') lama.hutang_id = req.hutang_id || lama.hutang_id;
  tulisUbah(tr, lama);

  const anak = tr.baris.filter(function (r) { return r.parent_id === lama.id && !r.dihapus; });
  const anakAuto = anak.filter(function (r) { return r.tipe === 'INVESTASI' && SUMBER_AUTO.indexOf(r.sumber) >= 0; });
  let dibuat = 0;
  const jenisInduk = lama.tipe === 'MASUK' && (lama.kategori === 'Bulanan' || lama.kategori === 'Harian');
  const mintaHitung = req.investasi && req.investasi.mode && req.investasi.mode !== 'keep';
  if (jenisInduk && (mintaHitung || (berubahInti && anakAuto.length))) {
    (mintaHitung ? anak.filter(function (r) { return r.tipe === 'INVESTASI'; }) : anakAuto).forEach(function (r) { r.dihapus = true; r.diubah_pada = waktu; tulisUbah(tr, r); });
    const opsi = mintaHitung ? req.investasi : { mode: 'auto', rebalance: anakAuto.length && anakAuto[0].sumber === 'rebalance', tujuan: anakAuto.length ? anakAuto[0].dompet_tujuan : undefined, potong: anakAuto.length ? !!anakAuto[0].dompet_asal : undefined };
    const semua = tr.baris.filter(function (x) { return !x.dihapus; });
    const baru = buatAnakInvestasi(lama, opsi, semua, c, waktu, lama.id);
    tulisBaru(tr, baru); dibuat = baru.length;
  } else if (!jenisInduk) {
    anakAuto.forEach(function (r) { r.dihapus = true; r.diubah_pada = waktu; tulisUbah(tr, r); });   // mis. dipindah ke Bebas
  } else {
    anak.forEach(function (r) { if (r.tanggal !== lama.tanggal) { r.tanggal = lama.tanggal; r.diubah_pada = waktu; tulisUbah(tr, r); } });
  }
  return { id: lama.id, anak_baru: dibuat };
}

/* ============================ AKSI: HAPUS (soft delete) ============================ */
function aksiHapus(req) {
  if (!req.id) throw new Error('id wajib.');
  const tr = bacaTabel('Transaksi'); const waktu = sekarang(); let n = 0;
  tr.baris.forEach(function (r) {
    if (!r.dihapus && (r.id === req.id || r.parent_id === req.id)) { r.dihapus = true; r.diubah_pada = waktu; tulisUbah(tr, r); n++; }
  });
  if (!n) throw new Error('Transaksi tidak ditemukan.');
  return { dihapus: n };
}

/* ============================ AKSI: UPSERT TABEL MASTER ============================ */
function aksiUpsert(req) {
  const nama = req.tabel;
  if (!KUNCI[nama]) throw new Error('Tabel tidak boleh diubah lewat upsert: ' + nama);
  const row = req.row || {};
  const tb = bacaTabel(nama);
  KUNCI[nama].forEach(function (k) { if (row[k] === undefined || row[k] === '') { if (nama === 'Target' || nama === 'Hutang') { row[k] = idBaru(nama === 'Target' ? 'tg' : 'ht'); } else throw new Error('Kolom ' + k + ' wajib.'); } });
  if (nama === 'Dompet') {
    if (['BANK','EWALLET','TUNAI','INVESTASI'].indexOf(row.jenis) < 0) throw new Error('Jenis dompet tidak valid.');
    row.id = String(row.id).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  }
  if (nama === 'Anggaran') {
    if (!/^\d{4}-\d{2}$/.test(row.bulan)) throw new Error('Bulan harus YYYY-MM.');
    if (POS.indexOf(row.pos) < 0) throw new Error('Pos tidak valid.');
  }
  if (nama === 'Hutang' && ['AKTIF','LUNAS'].indexOf(row.status || 'AKTIF') < 0) throw new Error('Status hutang tidak valid.');
  const ada = tb.baris.find(function (r) { return KUNCI[nama].every(function (k) { return String(r[k]) === String(row[k]); }); });
  if (ada) { tb.hdr.forEach(function (h) { if (row[h] !== undefined) ada[h] = row[h]; }); tulisUbah(tb, ada); }
  else tulisBaru(tb, [row]);
  return { tabel: nama, key: KUNCI[nama].map(function (k) { return row[k]; }).join('|'), baru: !ada };
}

/** Hapus fisik hanya untuk tabel ringan (Anggaran, Periode, Aturan_Saran). Dompet/Target/Hutang dinonaktifkan lewat upsert. */
function aksiRemove(req) {
  const nama = req.tabel;
  if (['Anggaran','Periode','Aturan_Saran'].indexOf(nama) < 0) throw new Error('Tabel ini tidak bisa dihapus fisik.');
  const tb = bacaTabel(nama); const row = req.row || {};
  const ada = tb.baris.find(function (r) { return KUNCI[nama].every(function (k) { return String(r[k]) === String(row[k]); }); });
  if (!ada) throw new Error('Baris tidak ditemukan.');
  tb.sh.deleteRow(ada._row);
  return { terhapus: true };
}
