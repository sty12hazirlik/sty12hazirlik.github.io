// Uygulama ayarları.
export const UYGULAMA_ADI = "STY 12 Hazırlık";
export const SURUM = "0.3.0";

// OBP öğrenci ekranında görünsün mü? (6 Aralık 2026 hoca kararı: sistem oturana kadar gizli.)
// false: öğrenci OBP tahminini, YKS katkısını ve okul ortalaması hedefini görmez; not girişi ve hoca tarafı aynen kalır.
// Geri açmak için true yapmak yeter.
export const OBP_OGRENCIDE = false;

// 'supabase': gerçek sunucu (yurt adına açılan "hedef-sinifi" projesi, Frankfurt)
// 'yerel'   : bu cihazda, örnek verilerle (deneme/gösterim). Adrese ?yerel eklenirse yerel mod açılır.
const yerelIstendi = typeof location !== "undefined" && new URLSearchParams(location.search).has("yerel");
export const BACKEND = yerelIstendi ? "yerel" : "supabase";

// Herkese açık (publishable) anahtar: tarayıcıda durabilir, güvenliği RLS sağlar.
// Gizli (secret / service_role) anahtar buraya ASLA yazılmaz.
export const SUPABASE_URL = "https://avolkmdcqradvmnqhzua.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_aEF1p5RRsFzaqkSTSroVIQ_9_klyyDu";

// Telefon bildirimi (Web Push) için herkese açık VAPID anahtarı (base64url, 87 karakter).
// Boşken bildirim kartı gerçek sunucuda görünmez. Özel anahtar buraya ASLA yazılmaz: çift sunucuda
// üretildi (0019, public.push_anahtar); bu, oradaki açık anahtarın kopyası. Ayrıntı: docs/isler/bildirim-push-kur.md
export const VAPID_ACIK = "BNMTmvSX_v_Q1TBNtBaGtgALO4TzicAkmpPK-5Kxw6STFmJPX7h9vBXlRIQwxujwGOhFiXtDrmJBxhSLQCtNCnw";
