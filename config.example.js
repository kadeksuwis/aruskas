/**
 * TEMPLATE konfigurasi ArusKas.
 * Salin file ini menjadi config.js, lalu isi nilainya. JANGAN commit config.js (sudah ada di .gitignore).
 */
window.APP_CONFIG = {
  // URL Web App Google Apps Script (Deploy > Manage deployments > Web app URL, berakhiran /exec).
  // Kosongkan = MODE DEMO (data contoh, tidak tersimpan).
  API_URL: "",

  // Garam untuk hash PIN. HARUS sama persis dengan argumen kedua setPin('123456','garam-anda') di Code.gs.
  PIN_SALT: "ganti-dengan-teks-acak-anda",

  // Kunci otomatis setelah tidak aktif (menit). 0 = tidak mengunci otomatis.
  LOCK_TIMEOUT_MENIT: 10,

  NAMA_APP: "ArusKas"
};
