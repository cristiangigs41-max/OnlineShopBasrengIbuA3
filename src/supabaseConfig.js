// (Tidak dipakai lagi: aplikasi sekarang hanya memakai backend Laravel + MySQL, lihat src/api.js)
// Kunci "anon / publishable" memang publik; keamanan data dijaga oleh aturan di supabase/schema.sql.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || ''
