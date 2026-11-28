# Menjalankan Basreng Ibu A3 (React + Node.js + MySQL) — tanpa Laravel/PHP

Alur data: React (:5173) -> proxy /api -> API Node.js (:8000, `server/api.js`) -> MySQL `basreng_ibua3prabumulih`

**API sekarang menyala otomatis bersama web.** Cukup `npm run dev` (atau klik `JALANKAN.bat`), tidak perlu jendela API terpisah.

1. Nyalakan **MySQL** di XAMPP (tombol Start).
2. Buka http://localhost/phpmyadmin -> buat database `basreng_ibua3prabumulih` -> tab **Import** ->
   pilih `database/sql/basreng_ibua3prabumulih.sql`.
3. Cek blok `DB_*` di `.env` (XAMPP bawaan: user `root`, password kosong).
4. Jalankan: `npm install` lalu `npm run dev`, atau klik dua kali `JALANKAN.bat`.
   Terminal harus menampilkan:
       [API] menyalakan API Node di port 8000 ...
       ✔ Terhubung ke database MySQL: basreng_ibua3prabumulih
5. Login admin: admin@basrengibua3.com / admin123 (ganti sebelum dipakai sungguhan), buka /#/admin.

## Kalau tidak nyambung
Jalankan `npm run cek`. Perintah ini mengecek Node, `.env`, MySQL, database + tabel, dan port API, lalu
menunjukkan langkah perbaikan yang tepat. Cek manual: http://localhost:8000/api/health harus menjawab `{"ok":true,...}`.

## API selalu hidup (Windows)
- Klik dua kali `PASANG-OTOMATIS.bat`: API menyala sendiri & tersembunyi setiap Windows dinyalakan (log: `api.log`).
  Batalkan dengan `HAPUS-OTOMATIS.bat`.
- Di XAMPP Control Panel -> **Config** -> centang **Autostart** untuk MySQL agar database ikut menyala.
- Untuk akses 24 jam dari internet, API + MySQL perlu dipasang di hosting/VPS.

Foto bukti bayar & foto produk yang diunggah disimpan di folder `storage/` dan nama filenya di database.
Folder `app/`, `routes/`, `database/migrations` (Laravel) tidak dipakai lagi; boleh dihapus.
