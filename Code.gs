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
  Transaksi: ['id','tanggal','keterangan','tipe','kategori','nominal','diskon','dompet_asal','dompet_tujuan','pos_anggaran','target_id','hutang_id','piutang_id','parent_id','sumber','sumber_asal','review','catatan','dibuat_pada','diubah_pada','dihapus'],
  Dompet: ['id','nama','jenis','saldo_awal','aktif','urutan','nilai_pasar','nilai_pasar_tanggal','catatan'],
  Anggaran: ['bulan','pos','nominal'],
  Target: ['id','nama','tipe','nominal','jatuh_tempo','aktif','catatan'],
  Hutang: ['id','pemberi','tanggal','jatuh_tempo','status','catatan'],
  Piutang: ['id','peminjam','tanggal','nominal','transaksi_id','status','catatan'],
  Periode: ['bulan','mode_kerja','tinggal','metode','catatan'],
  Aturan_Saran: ['kata_kunci','tipe','kategori','pos_anggaran','target_nama'],
  Config: ['kunci','nilai','keterangan']
};
const KUNCI = { Dompet:['id'], Anggaran:['bulan','pos'], Target:['id'], Hutang:['id'], Piutang:['id'], Periode:['bulan'], Aturan_Saran:['kata_kunci'], Config:['kunci'] };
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
  ['tanggal_saldo_awal','2026-12-09',''],['tanggal_mulai_rasio','2024-11-01','Rasio 15-10-5 dihitung sejak tanggal ini'],['defisit_otomatis','TRUE','Catat defisit bulanan otomatis ke Akumulasi Hutang Defisit'],['defisit_mulai_bulan','2027-01','Bulan pertama yang dihitung otomatis (data 2026 sudah masuk saldo awal defisit)'],['mode_bulan','KALENDER','KALENDER | SIKLUS'],['hari_awal_siklus',25,''],['tampilkan_periode','TRUE','']
];
const ID_DEFISIT = 'ht_defisit';
const NAMA_DEFISIT = 'Akumulasi Hutang Defisit';
const DEFISIT_AWAL = 2656383;      // total Sisa minus di sheet 2026 Excel
const STATUS_PIUTANG = ['AKTIF','LUNAS','TIDAK_KEMBALI','DIBATALKAN'];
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
  // tambahkan kunci Config yang belum ada (tidak menimpa nilai yang sudah Anda ubah)
  const cfgT = bacaTabel('Config'); const adaCfg = {};
  cfgT.baris.forEach(function (r) { adaCfg[r.kunci] = true; });
  const tambah = DEFAULT_CONFIG.filter(function (r) { return !adaCfg[r[0]]; });
  if (tambah.length) cfgT.sh.getRange(cfgT.sh.getLastRow() + 1, 1, tambah.length, 3).setValues(tambah);
  const dm = ss.getSheetByName('Dompet');
  if (dm.getLastRow() <= 1) dm.getRange(2, 1, DEFAULT_DOMPET.length, 6).setValues(DEFAULT_DOMPET);
  pastikanDefisit();
  Logger.log('Setup selesai. Isi saldo_awal di tab Dompet, lalu jalankan setPin().');
}

/** Pastikan kartu induk "Akumulasi Hutang Defisit" dan saldo awalnya ada. Aman dijalankan berulang. */
function pastikanDefisit() {
  const ht = bacaTabel('Hutang');
  if (!ht.baris.some(function (h) { return h.id === ID_DEFISIT; })) {
    tulisBaru(ht, [{ id: ID_DEFISIT, pemberi: NAMA_DEFISIT, tanggal: '2026-11-30', jatuh_tempo: '', status: 'AKTIF',
      catatan: 'Akumulasi pengeluaran yang melebihi jatah bulanan. Tidak mengubah saldo dompet; berkurang hanya lewat Keluar > Bayar Hutang.' }]);
  }
  const tr = bacaTabel('Transaksi');
  if (!tr.baris.some(function (r) { return r.sumber === 'defisit_awal'; })) {
    const w = sekarang();
    tulisBaru(tr, [{ id: idBaru('trx'), tanggal: '2026-11-30', keterangan: 'Saldo awal Akumulasi Hutang Defisit (historis sheet 2026)', tipe: 'HUTANG', kategori: 'Hutang Baru',
      nominal: DEFISIT_AWAL, diskon: 0, dompet_asal: '', dompet_tujuan: '', pos_anggaran: '', target_id: '', hutang_id: ID_DEFISIT, piutang_id: '', parent_id: '', sumber: 'defisit_awal',
      sumber_asal: '', review: false, catatan: 'Tidak menambah/mengurangi saldo dompet', dibuat_pada: w, diubah_pada: w, dihapus: false }]);
  }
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
      else if (aksi === 'terima_piutang') hasil = aksiTerimaPiutang(req);
      else if (aksi === 'tutup_bulan') hasil = aksiTutupBulan(req);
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
  ['Dompet','Anggaran','Target','Hutang','Piutang','Periode','Aturan_Saran'].forEach(function (n) { hasil[n.toLowerCase()] = bacaTabel(n).baris.map(bersihkan); });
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

/* ============================ UTIL TANGGAL / PERIODE ============================ */
function dua(n) { return n < 10 ? '0' + n : String(n); }
function fmtTgl(d) { return Utilities.formatDate(d, zona(), 'yyyy-MM-dd'); }
function hariIni() { return fmtTgl(new Date()); }
function bulat2(x) { return Math.round(Number(x) * 100) / 100; }
function modeSiklus(c) { return String(c.mode_bulan || 'KALENDER').toUpperCase() === 'SIKLUS'; }

/** Kunci periode 'YYYY-MM' menurut mode (kalender / siklus gaji). Siklus: tgl < hari_awal -> bulan sebelumnya. */
function kunciPeriode(tgl, c) {
  const p = String(tgl).slice(0, 10).split('-').map(Number); let y = p[0], m = p[1];
  if (modeSiklus(c) && p[2] < cfgNum(c, 'hari_awal_siklus', 25)) { m--; if (m === 0) { m = 12; y--; } }
  return y + '-' + dua(m);
}
function akhirPeriode(key, c) {
  const p = key.split('-').map(Number);
  if (!modeSiklus(c)) return fmtTgl(new Date(p[0], p[1], 0));
  const n = p[1] === 12 ? [p[0] + 1, 1] : [p[0], p[1] + 1];
  return n[0] + '-' + dua(n[1]) + '-' + dua(cfgNum(c, 'hari_awal_siklus', 25) - 1);
}

/* ============================ DEFISIT BULANAN ============================ */
/**
 * Sama dengan kolom "Sisa" di Excel: Sisa = Masuk(Bulanan+Harian) - (Keluar bersih + Investasi).
 * Dikecualikan: Bayar Hutang (membayar hutang bukan pengeluaran baru), Investasi Susulan (penyesuaian historis), Pemasukan Bebas.
 */
function defisitBulanan(transaksi, key, c) {
  let masuk = 0, keluar = 0, inv = 0;
  transaksi.forEach(function (t) {
    if (t.dihapus || !t.tanggal || kunciPeriode(t.tanggal, c) !== key) return;
    if (t.tipe === 'MASUK' && (t.kategori === 'Bulanan' || t.kategori === 'Harian')) masuk += t.nominal;
    else if (t.tipe === 'KELUAR' && t.kategori !== 'Bayar Hutang') keluar += t.nominal - (t.diskon || 0);
    else if (t.tipe === 'INVESTASI' && t.sumber !== 'susulan') inv += t.nominal;
  });
  const sisa = bulat2(masuk - (keluar + inv));
  return { masuk: bulat2(masuk), keluar: bulat2(keluar), investasi: bulat2(inv), sisa: sisa, defisit: sisa < 0 ? -sisa : 0 };
}

/**
 * Menutup bulan-bulan yang sudah lewat: bila Sisa minus, nilainya ditambahkan ke Akumulasi Hutang Defisit
 * sebagai baris HUTANG TANPA dompet (tidak mengubah saldo dompet mana pun). Idempotent:
 *  - baris otomatis dihitung ulang bila transaksi lama diedit,
 *  - baris yang Anda edit (defisit_manual) atau hapus tidak disentuh lagi.
 */
function aksiTutupBulan() {
  const c = config();
  if (!cfgBool(c, 'defisit_otomatis', true)) return { dibuat: 0, diubah: 0, dihapus: 0, nonaktif: true, detail: [] };
  pastikanDefisit();
  const tr = bacaTabel('Transaksi'); const aktif = tr.baris.filter(function (r) { return !r.dihapus; });
  const mulai = String(c.defisit_mulai_bulan || '2027-01').slice(0, 7); const sekarangKey = kunciPeriode(hariIni(), c);
  const ada = {};
  tr.baris.forEach(function (r) {
    if ((r.sumber === 'defisit_auto' || r.sumber === 'defisit_manual') && /^periode:/.test(String(r.catatan))) ada[String(r.catatan).slice(8)] = r;
  });
  const keys = {};
  aktif.forEach(function (t) { if (t.tanggal) keys[kunciPeriode(t.tanggal, c)] = true; });
  Object.keys(ada).forEach(function (k) { keys[k] = true; });
  const hasil = { dibuat: 0, diubah: 0, dihapus: 0, detail: [] }; const waktu = sekarang(); const baru = [];
  Object.keys(keys).sort().forEach(function (key) {
    if (key < mulai || key >= sekarangKey) return;
    const d = defisitBulanan(aktif, key, c); const ex = ada[key];
    if (!ex) {
      if (d.defisit > 0) {
        baru.push({ id: idBaru('trx'), tanggal: akhirPeriode(key, c), keterangan: 'Defisit ' + key + ' (otomatis)', tipe: 'HUTANG', kategori: 'Hutang Baru', nominal: d.defisit, diskon: 0,
          dompet_asal: '', dompet_tujuan: '', pos_anggaran: '', target_id: '', hutang_id: ID_DEFISIT, piutang_id: '', parent_id: '', sumber: 'defisit_auto', sumber_asal: '', review: false,
          catatan: 'periode:' + key, dibuat_pada: waktu, diubah_pada: waktu, dihapus: false });
        hasil.dibuat++; hasil.detail.push({ bulan: key, defisit: d.defisit });
      }
    } else if (ex.sumber === 'defisit_auto' && !ex.dihapus) {
      if (d.defisit <= 0) { ex.dihapus = true; ex.diubah_pada = waktu; tulisUbah(tr, ex); hasil.dihapus++; hasil.detail.push({ bulan: key, defisit: 0 }); }
      else if (Math.abs(ex.nominal - d.defisit) > 0.004) { ex.nominal = d.defisit; ex.diubah_pada = waktu; tulisUbah(tr, ex); hasil.diubah++; hasil.detail.push({ bulan: key, defisit: d.defisit }); }
    }
  });
  tulisBaru(tr, baru);
  return hasil;
}

/* ============================ PIUTANG ============================ */
function terbayarPiutang(transaksi, pid) {
  return transaksi.reduce(function (s, t) { return s + (!t.dihapus && t.tipe === 'MASUK' && t.piutang_id === pid ? t.nominal : 0); }, 0);
}
/** Hitung ulang status AKTIF/LUNAS dari pengembalian yang tercatat. TIDAK_KEMBALI & DIBATALKAN dihormati. */
function sinkronPiutang(pid) {
  if (!pid) return;
  const pt = bacaTabel('Piutang'); const p = pt.baris.find(function (x) { return x.id === pid; }); if (!p) return;
  const sisa = bulat2(p.nominal - terbayarPiutang(bacaTabel('Transaksi').baris, pid)); let st = p.status;
  if (st === 'DIBATALKAN') return;
  if (st === 'TIDAK_KEMBALI' && sisa > 0.004) return;
  st = sisa <= 0.004 ? 'LUNAS' : 'AKTIF';
  if (st !== p.status) { p.status = st; tulisUbah(pt, p); }
}
function aksiTerimaPiutang(req) {
  const pt = bacaTabel('Piutang'); const p = pt.baris.find(function (x) { return x.id === req.piutang_id; });
  if (!p) throw new Error('Piutang tidak ditemukan.');
  if (p.status !== 'AKTIF' && p.status !== 'TIDAK_KEMBALI') throw new Error('Piutang ini berstatus ' + p.status + '.');
  const tr = bacaTabel('Transaksi'); const c = config(); const dm = petaDompet();
  const sisa = bulat2(p.nominal - terbayarPiutang(tr.baris, p.id)); const nom = bulat2(req.nominal);
  if (!(nom > 0)) throw new Error('Nominal pengembalian harus lebih dari 0.');
  if (nom > sisa + 0.005) throw new Error('Pengembalian melebihi sisa piutang (' + sisa + ').');
  const row = { tanggal: req.tanggal || hariIni(), keterangan: String(req.keterangan || ('Pengembalian piutang - ' + p.peminjam)).trim(), tipe: 'MASUK', kategori: 'Bebas', nominal: nom, diskon: 0,
    dompet_asal: '', dompet_tujuan: req.dompet_tujuan || c.dompet_default || 'TUNAI', pos_anggaran: '', target_id: '', hutang_id: '' };
  validasi(row, dm.ada, dm.jenis);   // kategori Bebas: tidak memicu investasi 30%
  const w = sekarang();
  tulisBaru(tr, [Object.assign({ id: idBaru('trx'), piutang_id: p.id, parent_id: '', sumber: 'piutang', sumber_asal: '', review: false, catatan: '', dibuat_pada: w, diubah_pada: w, dihapus: false }, row)]);
  sinkronPiutang(p.id);
  return { sisa: bulat2(sisa - nom) };
}

/* ============================ AKSI: TAMBAH ============================ */
function aksiTambah(req) {
  const tr = bacaTabel('Transaksi');
  const c = config(); const dm = petaDompet();
  const t = barisDasar(req);
  const susulan = t.tipe === 'INVESTASI' && !!req.susulan;
  if (susulan) t.dompet_asal = '';                       // susulan tidak memotong dompet mana pun
  validasi(t, dm.ada, dm.jenis);
  const waktu = sekarang();
  const baru = [];
  const induk = Object.assign({ id: idBaru('trx'), piutang_id: '', parent_id: '', sumber: susulan ? 'susulan' : 'manual', sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false }, t);

  if (t.tipe === 'HUTANG') {
    let hid = req.hutang_id;
    if (!hid) {
      hid = idBaru('ht');
      tulisBaru({ sh: SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Hutang'), hdr: TABEL.Hutang },
        [{ id: hid, pemberi: req.pemberi || t.keterangan, tanggal: t.tanggal, jatuh_tempo: req.jatuh_tempo || '', status: 'AKTIF', catatan: '' }]);
    }
    induk.hutang_id = hid;
  }
  if (t.tipe === 'KELUAR' && t.kategori === 'Pinjamkan/Traktir' && req.piutang && req.piutang.aktif) {
    const nama = String(req.piutang.peminjam || '').trim();
    if (!nama) throw new Error('Isi nama peminjam untuk mencatat piutang.');
    induk.piutang_id = idBaru('pt');
    tulisBaru(bacaTabel('Piutang'), [{ id: induk.piutang_id, peminjam: nama, tanggal: t.tanggal, nominal: t.nominal, transaksi_id: induk.id, status: 'AKTIF', catatan: '' }]);
  }
  baru.push(induk);

  let anak = [];
  if (t.tipe === 'MASUK' && (t.kategori === 'Bulanan' || t.kategori === 'Harian')) {
    anak = buatAnakInvestasi(induk, req.investasi, tr.baris.filter(function (x) { return !x.dihapus; }), c, waktu);
  }
  if (t.tipe === 'TRANSFER' && Number(req.biaya_admin) > 0) {
    baru.push({ id: idBaru('trx'), tanggal: t.tanggal, keterangan: 'Biaya admin transfer', tipe: 'KELUAR', kategori: 'Wajib', nominal: Number(req.biaya_admin), diskon: 0,
      dompet_asal: t.dompet_asal, dompet_tujuan: '', pos_anggaran: '', target_id: '', hutang_id: '', piutang_id: '', parent_id: induk.id, sumber: 'manual', sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false });
  }
  tulisBaru(tr, baru.concat(anak));
  return { id: induk.id, anak: anak.length, piutang_id: induk.piutang_id };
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
      dompet_asal: potong ? induk.dompet_tujuan : '', dompet_tujuan: tujuan, pos_anggaran: '', target_id: '', hutang_id: '', piutang_id: '', parent_id: induk.id, sumber: sumber, sumber_asal: '', review: false, catatan: '', dibuat_pada: waktu, diubah_pada: waktu, dihapus: false });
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
  const susulan = t.tipe === 'INVESTASI' && (req.susulan !== undefined ? !!req.susulan : lama.sumber === 'susulan');
  if (susulan) t.dompet_asal = '';
  validasi(t, dm.ada, dm.jenis);
  const waktu = sekarang();
  const berubahInti = ['nominal','kategori','tipe','tanggal','dompet_tujuan'].some(function (k) { return String(lama[k]) !== String(t[k]); });
  const sumberLama = lama.sumber;
  Object.keys(t).forEach(function (k) { lama[k] = t[k]; });
  if (t.tipe === 'INVESTASI') { if (susulan) lama.sumber = 'susulan'; else if (sumberLama === 'susulan') lama.sumber = 'manual'; }
  if (sumberLama === 'defisit_auto') lama.sumber = 'defisit_manual';       // sudah Anda ubah: tidak dihitung ulang otomatis
  if (req.hutang_id !== undefined && lama.tipe === 'HUTANG') lama.hutang_id = req.hutang_id || lama.hutang_id;

  // --- piutang yang melekat pada baris Pinjamkan/Traktir ---
  const pt = bacaTabel('Piutang'); const ptLama = pt.baris.find(function (p) { return p.transaksi_id === lama.id; });
  const pinjam = lama.tipe === 'KELUAR' && lama.kategori === 'Pinjamkan/Traktir';
  if (pinjam && req.piutang && req.piutang.aktif) {
    const nama = String(req.piutang.peminjam || '').trim(); if (!nama) throw new Error('Isi nama peminjam untuk mencatat piutang.');
    if (ptLama) { ptLama.peminjam = nama; ptLama.nominal = lama.nominal; ptLama.tanggal = lama.tanggal; if (ptLama.status === 'DIBATALKAN') ptLama.status = 'AKTIF'; tulisUbah(pt, ptLama); lama.piutang_id = ptLama.id; }
    else { const pid = idBaru('pt'); tulisBaru(pt, [{ id: pid, peminjam: nama, tanggal: lama.tanggal, nominal: lama.nominal, transaksi_id: lama.id, status: 'AKTIF', catatan: '' }]); lama.piutang_id = pid; }
  } else if (ptLama && (!pinjam || (req.piutang && req.piutang.aktif === false))) {
    ptLama.status = 'DIBATALKAN'; tulisUbah(pt, ptLama); lama.piutang_id = '';
  } else if (ptLama && pinjam && (Number(ptLama.nominal) !== lama.nominal || ptLama.tanggal !== lama.tanggal)) {
    ptLama.nominal = lama.nominal; ptLama.tanggal = lama.tanggal; tulisUbah(pt, ptLama);
  }
  lama.diubah_pada = waktu; lama.review = false;
  tulisUbah(tr, lama);
  if (lama.piutang_id) sinkronPiutang(lama.piutang_id);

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
  const tr = bacaTabel('Transaksi'); const waktu = sekarang(); let n = 0; const batal = [], sinkron = [];
  tr.baris.forEach(function (r) {
    if (!r.dihapus && (r.id === req.id || r.parent_id === req.id)) {
      r.dihapus = true; r.diubah_pada = waktu; tulisUbah(tr, r); n++;
      if (r.piutang_id) { if (r.tipe === 'KELUAR') batal.push(r.id); else sinkron.push(r.piutang_id); }
    }
  });
  if (!n) throw new Error('Transaksi tidak ditemukan.');
  if (batal.length) {
    const pt = bacaTabel('Piutang');
    pt.baris.forEach(function (p) { if (batal.indexOf(p.transaksi_id) >= 0 && p.status !== 'DIBATALKAN') { p.status = 'DIBATALKAN'; tulisUbah(pt, p); } });
  }
  sinkron.forEach(sinkronPiutang);
  return { dihapus: n };
}

/* ============================ AKSI: UPSERT TABEL MASTER ============================ */
function aksiUpsert(req) {
  const nama = req.tabel;
  if (!KUNCI[nama]) throw new Error('Tabel tidak boleh diubah lewat upsert: ' + nama);
  const row = req.row || {};
  const tb = bacaTabel(nama);
  if (nama === 'Piutang') {                          // piutang dibuat lewat Pinjamkan/Traktir; di sini hanya ubah nama/catatan/status
    const p = tb.baris.find(function (x) { return x.id === row.id; });
    if (!p) throw new Error('Piutang dibuat lewat Keluar > Pinjamkan/Traktir (centang Catat sebagai Piutang).');
    if (row.peminjam !== undefined && String(row.peminjam).trim()) p.peminjam = String(row.peminjam).trim();
    if (row.catatan !== undefined) p.catatan = row.catatan;
    if (row.status !== undefined) {
      if (['AKTIF','TIDAK_KEMBALI'].indexOf(row.status) < 0) throw new Error('Status hanya boleh AKTIF atau TIDAK_KEMBALI (LUNAS otomatis dari pengembalian).');
      if (p.status !== 'LUNAS' && p.status !== 'DIBATALKAN') p.status = row.status;
    }
    tulisUbah(tb, p); sinkronPiutang(p.id);
    return { tabel: nama, key: p.id, baru: false };
  }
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
