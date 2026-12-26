// 12-Hazırlık — Supabase arka ucu
// docs/SPEC.md bölüm 7'deki API'nin tamamı; yerel.js ile aynı ad ve dönüş biçimleri.
// Hatalar Türkçe mesajlı Error olarak fırlatılır.
//
// İç farklar (dışarıdan görünmez):
//  - Cevap anahtarı ayrı `deneme_anahtar` tablosunda; okurken `sorular[].ans`'a birleşir.
//    Öğrenci, deneme `kapali` olana kadar anahtarı göremez (ans = null gelir).
//  - Görsel `yol`u kova adıyla başlar: 'foto/<ogrenci_id>/<id>.jpg', 'deneme/<deneme_id>/<no>.jpg'.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

const ALAN_ADI = 'hedefsinifi.invalid';
const SAYFA = 1000; // PostgREST tek seferde en fazla 1000 satır döner

let _istemci = null;
function db() {
  if (!_istemci) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      throw new Error('Supabase ayarları eksik (config.js: SUPABASE_URL, SUPABASE_ANON_KEY).');
    }
    _istemci = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: '12h-oturum' },
    });
  }
  return _istemci;
}

// Test sayfası ve hata ayıklama için ham istemci
export function istemci() {
  return db();
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

function hata(e, varsayilan = 'İşlem yapılamadı') {
  if (!e) return new Error(varsayilan);
  const m = String(e.message || e.error_description || e);
  const kod = e.code || '';
  if (/Invalid login credentials/i.test(m)) return new Error('Kullanıcı adı veya şifre hatalı.');
  if (kod === '42501' || /row-level security|permission denied/i.test(m)) {
    return new Error('Bu işlem için yetkiniz yok.');
  }
  if (kod === '23505') return new Error('Bu kayıt zaten var.');
  if (kod === '23503') return new Error('Bağlı kayıt bulunamadı.');
  if (kod === '23514') return new Error('Geçersiz değer: ' + m);
  if (/Failed to fetch|NetworkError|network/i.test(m)) return new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');
  if (/JWT|session/i.test(m)) return new Error('Oturum süresi doldu, yeniden giriş yapın.');
  return new Error(`${varsayilan}: ${m}`);
}

// { data, error } → data; error varsa fırlat
function sonuc({ data, error }, varsayilan) {
  if (error) throw hata(error, varsayilan);
  return data;
}

// 1000 satırı aşabilecek sorgular için sayfalı okuma. sorgu: () => builder
// Sayfalı okuma: ilk sayfa tek başına (çoğu liste tek sayfa); doluysa sonrakiler 4'erli aynı anda (12h-v49)
// buyuk: listenin tek sayfaya sığmadığı biliniyorsa ilk sayfa da ötekilerle aynı anda istenir (12h-v80)
async function hepsi(sorgu, varsayilan, buyuk = false) {
  const sayfa = async bas => sonuc(await sorgu().range(bas, bas + SAYFA - 1), varsayilan) || [];
  const tum = buyuk ? [] : await sayfa(0);
  if (!buyuk && tum.length < SAYFA) return tum;
  for (let bas = buyuk ? 0 : SAYFA; ; bas += 4 * SAYFA) {
    const l = await Promise.all([0, 1, 2, 3].map(i => sayfa(bas + i * SAYFA)));
    for (const p of l) { tum.push(...p); if (p.length < SAYFA) return tum; }
  }
}

// Yalnız tablonun bilinen kolonlarını gönder (arayüz alanları PostgREST'i bozmasın)
const KOLON = {
  kullanici: ['ad', 'alan', 'sinif', 'hedef', 'aktif', 'rol'],
  kazanim: ['id', 'sinav', 'ders', 'sinif', 'konu', 'alt', 'sira', 'alan', 'kod', 'metin', 'surec', 'yks', 'notu'],
  deneme: ['id', 'ad', 'yayin', 'tur', 'tarih', 'sinif', 'yontem', 'durum', 'sorular'],
  deneme_cevap: ['deneme_id', 'ogrenci_id', 'cevaplar', 'kaynak', 'onayli', 'net', 'toplam_net'],
  defter: ['id', 'ogrenci_id', 'kaynak', 'deneme_id', 'no', 'ders', 'kazanim_id', 'durum', 'neden',
    'dogru', 'gorsel_yol', 'not', 'soruldu_tarih', 'anladim_tarih', 'soru_id', 'tekrar_tarih', 'tekrar_adim'],
  odev: ['id', 'ad', 'aciklama', 'soru_idler', 'son_tarih', 'durum', 'tur', 'sure_dk', 'baslangic', 'plan'],
  calisma: ['id', 'ogrenci_id', 'tarih', 'ders', 'kazanim_id', 'konu', 'kaynak', 'dogru', 'yanlis', 'bos', 'sure_dk'],
  konu_plan: ['ders', 'sinif', 'konu', 'ay'],
  dis_deneme: ['id', 'ogrenci_id', 'tarih', 'yayin', 'tur', 'bloklar', 'toplam_net', 'puan', 'siralama', 'katilimci', 'not'],
  gunluk: ['ogrenci_id', 'tarih', 'sabah', 'ogle', 'etut', 'soru_sayisi', 'ayt_soru', 'not'],
  defter_kontrol: ['ogrenci_id', 'hafta', 'yd', 'ak'],
  okul_not: ['id', 'ogrenci_id', 'ders', 'donem', 'tur', 'sira', 'puan', 'tarih'],
  yazili_takvim: ['id', 'sinif', 'ders', 'tarih', 'konu'],
  soz: ['ogrenci_id', 'hafta', 'hedef_metin', 'tutuldu'],
  moral: ['ogrenci_id', 'tarih', 'puan', 'not'],
  bildirim: ['id', 'alici_id', 'baslik', 'metin', 'tarih', 'adres'],
  video: ['id', 'ders', 'kazanim_id', 'baslik', 'url', 'kanal'],
  konu_anket: ['id', 'ad', 'aciklama', 'maddeler', 'alicilar', 'son_tarih', 'durum'],
  konu_anket_cevap: ['anket_id', 'ogrenci_id', 'cevaplar', 'yazili'],
};

function sec(tablo, nesne) {
  const cikti = {};
  for (const k of KOLON[tablo]) {
    if (nesne[k] !== undefined) cikti[k] = nesne[k] === '' && k !== 'not' ? null : nesne[k];
  }
  return cikti;
}

// aralik: [bas, bit] | {bas, bit} | {baslangic, bitis}
function aralikAc(a) {
  if (!a) return [null, null];
  if (Array.isArray(a)) return [a[0] ?? null, a[1] ?? null];
  return [a.bas ?? a.baslangic ?? null, a.bit ?? a.bitis ?? null];
}

async function benimId() {
  const { data } = await db().auth.getSession();
  const id = data?.session?.user?.id;
  if (!id) throw new Error('Giriş yapılmamış.');
  return id;
}

// Kayıt yoksa ekle, varsa güncelle; id'siz kayıtlar düz eklenir
async function kaydet(tablo, satir, cakisma = 'id') {
  const anahtarlar = cakisma.split(',');
  const tamAnahtar = anahtarlar.every((k) => satir[k] !== undefined && satir[k] !== null);
  const sorgu = tamAnahtar
    ? db().from(tablo).upsert(satir, { onConflict: cakisma })
    : db().from(tablo).insert(satir);
  return sonuc(await sorgu.select().single(), 'Kaydedilemedi');
}

async function sil(tablo, id) {
  sonuc(await db().from(tablo).delete().eq('id', id), 'Silinemedi');
}

// ---------------------------------------------------------------------------
// Oturum
// ---------------------------------------------------------------------------

// Giriş yapan kullanıcının son hâli telefonda saklanır: uygulama internetsiz (ya da zayıf internetle) açılırsa
// öğrenci giriş ekranına atılmaz, telefondaki ödevlerle devam eder. Oturum gerçekten bittiyse (şifre değişti,
// hesap silindi) Supabase oturumu siler ve giriş ekranı gelir.
const BEN_ANAHTAR = '12h-ben', OTURUM_ANAHTAR = '12h-oturum';
function benYaz(k) { try { if (k) localStorage.setItem(BEN_ANAHTAR, JSON.stringify(k)); else localStorage.removeItem(BEN_ANAHTAR); } catch { /* yer yok */ } }
function benOku() { try { return JSON.parse(localStorage.getItem(BEN_ANAHTAR) || 'null'); } catch { return null; } }
function oturumDuruyor() { try { return !!localStorage.getItem(OTURUM_ANAHTAR); } catch { return false; } }
const agSorunu = e => !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch|timeout|zaman aşımı|retryable|sunucuya ulaşılamadı/i
  .test(`${(e && (e.name || '')) || ''} ${(e && e.message) || e || ''}`);
// Zayıf internette istek uzun sürmesin: süre dolunca ağ hatası sayılır
function sureli(p, ms) {
  let z; const t = new Promise((_, red) => { z = setTimeout(() => red(new Error('zaman aşımı')), ms); });
  return Promise.race([p, t]).finally(() => clearTimeout(z));
}

export async function giris(kullanici_adi, sifre) {
  const ad = String(kullanici_adi || '').trim().toLowerCase();
  if (!ad || !sifre) throw new Error('Kullanıcı adı ve şifre gerekli.');
  _imzaOnbellek.clear(); // önceki oturumun imzalı görsel bağlantıları yeni kullanıcıya geçmesin
  const { data, error } = await db().auth.signInWithPassword({ email: `${ad}@${ALAN_ADI}`, password: sifre });
  if (error) throw hata(error, 'Giriş yapılamadı');
  const k = sonuc(
    await db().from('kullanici').select('*').eq('id', data.user.id).maybeSingle(),
    'Kullanıcı okunamadı');
  if (!k || !k.aktif) {
    await db().auth.signOut();
    throw new Error('Hesabınız etkin değil. Hocanıza başvurun.');
  }
  benYaz(k);
  return k;
}

export async function cikis() {
  const { error } = await db().auth.signOut();
  benYaz(null);
  if (error) throw hata(error, 'Çıkış yapılamadı');
  _imzaOnbellek.clear(); _soruImza.clear(); try { localStorage.removeItem(IMZA_ANAHTAR); } catch { /* yok */ }
}

// Giriş yapan kullanıcı. İnternet yoksa telefondaki son hâli döner (_cevrimdisi: true); yalnız oturum
// gerçekten yoksa null (giriş ekranı).
export async function ben() {
  const yedek = benOku();
  const cevrimdisi = () => (yedek && oturumDuruyor() ? { ...yedek, _cevrimdisi: true } : null);
  if (!navigator.onLine && cevrimdisi()) return cevrimdisi();
  let id = null;
  try {
    const { data, error } = await sureli(db().auth.getSession(), 7000);
    id = data?.session?.user?.id;
    if (!id) {
      if (error && agSorunu(error) && cevrimdisi()) return cevrimdisi(); // oturum yenilenemedi ama telefonda duruyor
      benYaz(null);
      return null;
    }
  } catch (e) {
    if (cevrimdisi()) return cevrimdisi();
    throw e;
  }
  let k, error;
  try {
    ({ data: k, error } = await sureli(db().from('kullanici').select('*').eq('id', id).maybeSingle(), 7000));
  } catch (e) { error = e; }
  if (error) {
    if (agSorunu(error) && yedek && yedek.id === id) return { ...yedek, _cevrimdisi: true };
    throw hata(error, 'Kullanıcı okunamadı');
  }
  if (k && k.aktif) { benYaz(k); return k; }
  benYaz(null);
  return null;
}

// ---------------------------------------------------------------------------
// Kullanıcılar
// ---------------------------------------------------------------------------

export async function kullanicilar({ rol } = {}) {
  let q = db().from('kullanici').select('*').order('ad');
  if (rol) q = q.eq('rol', rol);
  return sonuc(await q, 'Kullanıcılar okunamadı');
}

export async function kullaniciKaydet(k) {
  if (!k?.id) throw new Error('Yeni kullanıcı için hesapAc kullanın.');
  return sonuc(
    await db().from('kullanici').update(sec('kullanici', k)).eq('id', k.id).select().single(),
    'Kullanıcı kaydedilemedi');
}

async function fonksiyon(govde) {
  const { data, error } = await db().functions.invoke('hesap-ac', { body: govde });
  if (error) {
    let mesaj = error.message;
    try {
      const j = await error.context?.json?.();
      if (j?.hata) mesaj = j.hata;
    } catch { /* gövde okunamadı */ }
    throw new Error(mesaj || 'Hesap işlemi yapılamadı.');
  }
  if (data?.hata) throw new Error(data.hata);
  return data;
}

export async function hesapAc({ ad, kullanici_adi, sifre, rol = 'ogrenci', alan = null, sinif = 11 }) {
  const d = await fonksiyon({ islem: 'ac', ad, kullanici_adi, sifre, rol, alan, sinif });
  return d.kullanici;
}

export async function sifreSifirla(id, yeniSifre) {
  await fonksiyon({ islem: 'sifre', id, sifre: yeniSifre });
}

export async function kullaniciAdiDegistir(id, kullanici_adi) {
  const d = await fonksiyon({ islem: 'kullanici_adi', id, kullanici_adi });
  return d.kullanici;
}

export async function hesapSil(id) {
  await fonksiyon({ islem: 'sil', id });
}

// ---------------------------------------------------------------------------
// Kazanımlar
// ---------------------------------------------------------------------------

export async function kazanimlar({ ders, sinav, sinif } = {}) {
  return hepsi(() => {
    let q = db().from('kazanim').select('id, sinav, ders, sinif, konu, alt, sira, alan, kod, metin, surec, yks, notu');
    if (ders) q = q.eq('ders', ders);
    if (sinav) q = q.eq('sinav', sinav);
    if (sinif) q = q.eq('sinif', sinif);
    return q.order('ders').order('sira').order('id');
  }, 'Kazanımlar okunamadı');
}

export async function kazanim(id) {
  const k = sonuc(
    await db().from('kazanim').select('id, sinav, ders, sinif, konu, alt, sira, alan, kod, metin, surec, yks, notu').eq('id', id).maybeSingle(),
    'Kazanım okunamadı');
  if (!k) throw new Error('Kazanım bulunamadı: ' + id);
  return k;
}

// ---------------------------------------------------------------------------
// Denemeler
// ---------------------------------------------------------------------------

// sorular + anahtar → [{no, ders, ans, kazanim_id}]
function anahtarBirlestir(d, anahtar) {
  const a = anahtar || {};
  return {
    ...d,
    sorular: (d.sorular || []).map((s) => ({ ...s, ans: a[String(s.no)] ?? null })),
  };
}

async function anahtarlar(idler) {
  if (!idler.length) return {};
  const satirlar = sonuc(
    await db().from('deneme_anahtar').select('deneme_id, anahtar').in('deneme_id', idler),
    'Cevap anahtarı okunamadı');
  return Object.fromEntries(satirlar.map((s) => [s.deneme_id, s.anahtar]));
}

export async function denemeler({ durum } = {}) {
  let q = db().from('deneme').select('*').order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  if (durum) q = Array.isArray(durum) ? q.in('durum', durum) : q.eq('durum', durum);
  const liste = sonuc(await q, 'Denemeler okunamadı');
  const an = await anahtarlar(liste.map((d) => d.id));
  return liste.map((d) => anahtarBirlestir(d, an[d.id]));
}

export async function deneme(id) {
  const d = sonuc(await db().from('deneme').select('*').eq('id', id).maybeSingle(), 'Deneme okunamadı');
  if (!d) throw new Error('Deneme bulunamadı.');
  const an = await anahtarlar([id]);
  return anahtarBirlestir(d, an[id]);
}

export async function denemeKaydet(d) {
  const satir = sec('deneme', d);
  let anahtar = null;
  if (Array.isArray(d.sorular)) {
    anahtar = {};
    satir.sorular = d.sorular.map(({ ans, ...geri }) => {
      if (ans) anahtar[String(geri.no)] = String(ans).toUpperCase();
      return geri;
    });
  }
  const kayit = await kaydet('deneme', satir);
  if (anahtar) {
    sonuc(
      await db().from('deneme_anahtar').upsert({ deneme_id: kayit.id, anahtar }, { onConflict: 'deneme_id' }),
      'Cevap anahtarı kaydedilemedi');
  }
  return deneme(kayit.id);
}

export async function denemeGorselYukle(deneme_id, no, blob) {
  const ad = `${deneme_id}/${no}.jpg`;
  sonuc(
    await db().storage.from('deneme').upload(ad, blob, { upsert: true, contentType: blob?.type || 'image/jpeg' }),
    'Görsel yüklenemedi');
  const yol = `deneme/${ad}`;
  sonuc(
    await db().from('deneme_gorsel').upsert({ deneme_id, no: Number(no), yol }, { onConflict: 'deneme_id,no' }),
    'Görsel kaydı yazılamadı');
  _imzaOnbellek.delete(yol);
  return yol;
}

// Denemeyi siler: cevaplar, anahtar ve görsel kayıtları veritabanında birlikte silinir (cascade);
// görsel dosyaları depodan ayrıca kaldırılır. Defterdeki bağlantı boşalır, defter kaydı kalır.
export async function denemeSil(id) {
  const g = sonuc(await db().from('deneme_gorsel').select('yol').eq('deneme_id', id), 'Deneme okunamadı') || [];
  const dosyalar = g.map((x) => x.yol.replace(/^deneme\//, '')).filter(Boolean);
  if (dosyalar.length) await db().storage.from('deneme').remove(dosyalar); // dosya kalırsa zararı yok
  return sonuc(await db().from('deneme').delete().eq('id', id), 'Deneme silinemedi');
}

// Denemenin kesilmiş soru görselleri: [{no, yol}]
export async function denemeGorselleri(deneme_id) {
  return sonuc(
    await db().from('deneme_gorsel').select('no, yol').eq('deneme_id', deneme_id).order('no'),
    'Soru görselleri okunamadı');
}

// Denemeyi kapatır ve öğrencilerin gönderdiği (onaysız) cevapları netiyle onaylar;
// onay tetikleyicisi yanlış/boş soruları deftere düşürür. Yalnız hoca.
export async function denemeKapat(deneme_id) {
  const d = await deneme(deneme_id);
  if (!d.sorular.some((s) => s.ans)) throw new Error('Cevap anahtarı girilmemiş; deneme kapatılamaz.');
  sonuc(await db().from('deneme').update({ durum: 'kapali' }).eq('id', deneme_id), 'Deneme kapatılamadı');
  const bekleyen = (await cevaplar({ deneme_id })).filter((c) => !c.onayli);
  for (const c of bekleyen) {
    sonuc(
      await db().from('deneme_cevap')
        .update({ onayli: true, ...netHesapla(d.sorular, c.cevaplar) })
        .eq('deneme_id', deneme_id).eq('ogrenci_id', c.ogrenci_id),
      'Cevap onaylanamadı');
  }
  return { onaylanan: bekleyen.length };
}

// ---------------------------------------------------------------------------
// Cevaplar
// ---------------------------------------------------------------------------

// net = D − Y/4; ders bazında ve toplam (core/net.js ile aynı kural)
function netHesapla(sorular, cevaplar) {
  const net = {};
  let toplam = 0;
  for (const s of sorular) {
    if (!s.ans) continue; // iptal soru
    const ders = s.ders || 'diger';
    const n = (net[ders] ||= { d: 0, y: 0, b: 0, net: 0 });
    const c = cevaplar?.[String(s.no)];
    if (!c) n.b++;
    else if (String(c).toUpperCase() === String(s.ans).toUpperCase()) n.d++;
    else n.y++;
  }
  for (const n of Object.values(net)) {
    n.net = Math.round((n.d - n.y / 4) * 100) / 100;
    toplam += n.net;
  }
  return { net, toplam_net: Math.round(toplam * 100) / 100 };
}

export async function cevaplar({ deneme_id, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('deneme_cevap').select('*');
    if (deneme_id) q = q.eq('deneme_id', deneme_id);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('zaman', { ascending: false }).order('ogrenci_id');
  }, 'Cevaplar okunamadı');
}

// Net'i hesaplar (anahtar görülebiliyorsa); onaylıysa veritabanı defteri doldurur
export async function cevapKaydet(c) {
  if (!c?.deneme_id) throw new Error('deneme_id gerekli.');
  const satir = sec('deneme_cevap', c);
  satir.ogrenci_id ||= await benimId();
  satir.cevaplar ||= {};
  const d = await deneme(c.deneme_id);
  if (d.sorular.some((s) => s.ans)) Object.assign(satir, netHesapla(d.sorular, satir.cevaplar));
  return sonuc(
    await db().from('deneme_cevap').upsert(satir, { onConflict: 'deneme_id,ogrenci_id' }).select().single(),
    'Cevap kaydedilemedi');
}

// ---------------------------------------------------------------------------
// Soru defteri
// ---------------------------------------------------------------------------

// sade: bütün sınıfın defteri yalnız sayım için (hoca Bu hafta); az kolon, sayfalar aynı anda
export async function defter({ ogrenci_id, durum, ders, kaynak, sade } = {}) {
  return hepsi(() => {
    let q = db().from('defter').select(sade ? 'id, ogrenci_id, kaynak, durum, olusturma' : '*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (durum) q = Array.isArray(durum) ? q.in('durum', durum) : q.eq('durum', durum);
    if (ders) q = q.eq('ders', ders);
    if (kaynak) q = q.eq('kaynak', kaynak);
    return q.order('olusturma', { ascending: false }).order('id');
  }, 'Defter okunamadı', !!sade);
}

export async function defterEkle(kayit, blob) {
  const satir = sec('defter', kayit);
  satir.id ||= crypto.randomUUID();
  satir.ogrenci_id ||= await benimId();
  satir.kaynak ||= 'foto';
  if (blob) {
    const ad = `${satir.ogrenci_id}/${satir.id}.jpg`;
    sonuc(
      await db().storage.from('foto').upload(ad, blob, { upsert: true, contentType: blob.type || 'image/jpeg' }),
      'Fotoğraf yüklenemedi');
    satir.gorsel_yol = `foto/${ad}`;
  }
  const { data, error } = await db().from('defter').insert(satir).select().single();
  if (error) {
    if (blob) await db().storage.from('foto').remove([`${satir.ogrenci_id}/${satir.id}.jpg`]);
    throw hata(error, 'Defter kaydı eklenemedi');
  }
  return data;
}

export async function defterGuncelle(id, alanlar) {
  const satir = sec('defter', alanlar);
  delete satir.id;
  return sonuc(
    await db().from('defter').update(satir).eq('id', id).select().single(),
    'Defter kaydı güncellenemedi');
}

export async function defterSil(id) {
  const k = sonuc(await db().from('defter').select('gorsel_yol').eq('id', id).maybeSingle(), 'Defter okunamadı');
  sonuc(await db().from('defter').delete().eq('id', id), 'Defter kaydı silinemedi');
  if (k?.gorsel_yol?.startsWith('foto/')) {
    // görsel silinemezse kayıt yine silinmiş sayılır
    await db().storage.from('foto').remove([k.gorsel_yol.slice('foto/'.length)]);
    _imzaOnbellek.delete(k.gorsel_yol);
  }
}

// ---------------------------------------------------------------------------
// Soru bankası ve ödev
// Cevap anahtarı ayrı `soru_anahtar` tablosunda (yalnız hoca/mesul okur). Öğrenci teslimi
// `odev_teslim` rpc'siyle yapar; sonuç ve o ödevin anahtarı odev_ogrenci satırına yazılır.
// ---------------------------------------------------------------------------

const SORU_KOLON = 'id, kaynak, sinav, ders, konu, kitap, sira, sayfa_url, kutu, w, h, secenek, video, kazanim_id, yil, zorluk, baglam';

// Yayınevi soruları özel "soru" kovasında: sayfa_url .../object/authenticated/soru/<ad> → 12 saatlik imzalı URL.
const SORU_DEPO = '/storage/v1/object/authenticated/soru/';
// İmzalı resim bağlantıları telefonda da saklanır (12h-v49): uygulama yeniden açılınca aynı bağlantı kullanılır,
// tarayıcı resmi önbellekten verir (eskiden her açılışta yeni bağlantı → bütün resimler yeniden iniyordu).
// 12 saatlik imzanın 11 saati kullanılır; en çok IMZA_ENCOK kayıt tutulur (yer sınırı).
const IMZA_ANAHTAR = '12h-soru-imza', IMZA_ENCOK = 1500;
const _soruImza = (() => {
  const m = new Map(), simdi = Date.now();
  try { for (const [a, x] of JSON.parse(localStorage.getItem(IMZA_ANAHTAR)) || []) if (x && x.bitis > simdi) m.set(a, x); } catch { /* yok ya da bozuk */ }
  return m;
})();
let _imzaYazZaman = null;
function imzaSakla() {
  clearTimeout(_imzaYazZaman);
  _imzaYazZaman = setTimeout(() => {
    const simdi = Date.now(), l = [..._soruImza].filter(([, x]) => x.bitis > simdi).slice(-IMZA_ENCOK);
    try { localStorage.setItem(IMZA_ANAHTAR, JSON.stringify(l)); }
    catch { try { localStorage.setItem(IMZA_ANAHTAR, JSON.stringify(l.slice(-1000))); } catch { /* yer yok */ } }
  }, 1500);
}

async function soruImzala(satirlar) {
  const ad = s => (s.sayfa_url || '').includes(SORU_DEPO) ? s.sayfa_url.split(SORU_DEPO)[1] : null;
  const simdi = Date.now();
  const gerek = [...new Set(satirlar.map(ad).filter(a => a && !(_soruImza.get(a)?.bitis > simdi)))];
  const parcalar = [];
  for (let i = 0; i < gerek.length; i += 500) parcalar.push(gerek.slice(i, i + 500));
  // Parçalar aynı anda (en çok 4)
  for (let i = 0; i < parcalar.length; i += 4) {
    const sonuclar = await Promise.all(parcalar.slice(i, i + 4).map(p => db().storage.from('soru').createSignedUrls(p, 12 * 3600)));
    for (const { data, error } of sonuclar) {
      if (error) { console.warn('Soru görselleri imzalanamadı', error); continue; }
      for (const d of data || []) if (d.signedUrl && d.path) { _soruImza.delete(d.path); _soruImza.set(d.path, { url: d.signedUrl, bitis: simdi + 11 * 3600 * 1000 }); }
    }
  }
  if (gerek.length) imzaSakla();
  for (const s of satirlar) { const a = ad(s); if (a && _soruImza.has(a)) s.sayfa_url = _soruImza.get(a).url; }
  return satirlar;
}

// Süresi dolmuş imzalı soru resmi (uygulama telefonda saatlerce açık kaldıysa): yeni imza alınır (12h-v58).
// lib/soruGorsel.js resim yüklenemeyince bunu window.soruImzaYenile üzerinden çağırır.
const SORU_IMZALI = '/storage/v1/object/sign/soru/';
export async function soruImzaYenile(url) {
  const i = (url || '').indexOf(SORU_IMZALI);
  if (i < 0) return null;
  const ad = decodeURIComponent(url.slice(i + SORU_IMZALI.length).split('?')[0]);
  const { data, error } = await db().storage.from('soru').createSignedUrl(ad, 12 * 3600);
  if (error || !data || !data.signedUrl) return null;
  _soruImza.delete(ad); _soruImza.set(ad, { url: data.signedUrl, bitis: Date.now() + 11 * 3600 * 1000 });
  imzaSakla();
  return data.signedUrl;
}
if (typeof window !== 'undefined') window.soruImzaYenile = soruImzaYenile;

export async function sorular({ sinav, ders, konu, kazanim_id, kazanim_idler, idler, kaynak } = {}) {
  if (kazanim_idler) {
    // Birçok kazanımın soruları: bütün dersi indirmek yerine 100'er kazanımlık parçalar aynı anda (12h-v49)
    const tekil = [...new Set(kazanim_idler)].filter(Boolean), parca = [];
    for (let i = 0; i < tekil.length; i += 100) parca.push(tekil.slice(i, i + 100));
    const tum = (await Promise.all(parca.map(p => hepsi(() => db().from('soru').select(SORU_KOLON).neq('kaynak', 'hazir-deneme')
      .in('kazanim_id', p).order('kitap').order('sira').order('id'), 'Sorular okunamadı')))).flat();
    return soruImzala(tum);
  }
  if (idler) {
    const tekil = [...new Set(idler)].filter(Boolean);
    const parca = [];
    for (let i = 0; i < tekil.length; i += 200) parca.push(tekil.slice(i, i + 200)); // URL boyu sınırı için parça parça
    const tum = (await Promise.all(parca.map(async p => sonuc(await db().from('soru').select(SORU_KOLON).in('id', p), 'Sorular okunamadı')))).flat();
    return soruImzala(tum);
  }
  return soruImzala(await hepsi(() => {
    // Hazır deneme soruları (0022) havuza karışmaz: yalnız id ile (verilmiş denemede) okunur
    let q = db().from('soru').select(SORU_KOLON).neq('kaynak', 'hazir-deneme');
    if (sinav) q = q.eq('sinav', sinav);
    if (kaynak) q = q.eq('kaynak', kaynak); // ör. osym-cikmis (TYT eksikleri, 12h-v71)
    if (ders) q = q.eq('ders', ders);
    if (konu) q = q.eq('konu', konu);
    if (kazanim_id) q = q.eq('kazanim_id', kazanim_id);
    return q.order('kitap').order('sira').order('id');
  }, 'Sorular okunamadı'));
}

// Test seçimi için hafif havuz: yalnız seçimde kullanılan kolonlar, resim yok (12h-v80). Bankada 45 binden çok soru var;
// 10'ar kazanımlık parçalar çoğunlukla tek sayfaya sığar, aynı anda 8 istek gider. Ölçüm (bütün banka): 20 sn → 6 sn.
const HAVUZ_KOLON = 'id, kaynak, sinav, ders, konu, kitap, sira, kazanim_id, zorluk, baglam';
export async function soruHavuzu(kazanim_idler) {
  const tekil = [...new Set(kazanim_idler)].filter(Boolean), parca = [], cikti = [];
  for (let i = 0; i < tekil.length; i += 10) parca.push(tekil.slice(i, i + 10));
  let sira = 0;
  const isci = async () => {
    while (sira < parca.length) {
      const i = sira++;
      cikti[i] = await hepsi(() => db().from('soru').select(HAVUZ_KOLON).neq('kaynak', 'hazir-deneme').in('kazanim_id', parca[i]).order('id'), 'Sorular okunamadı');
    }
  };
  await Promise.all(Array.from({ length: 8 }, isci));
  return cikti.flat();
}

// Yalnız soruların dersi ve kazanımı (sonuç hesapları için); resim bağlantısı hazırlanmaz (12h-v80)
export async function soruBilgi(idler) {
  const tekil = [...new Set(idler)].filter(Boolean), parca = [];
  for (let i = 0; i < tekil.length; i += 200) parca.push(tekil.slice(i, i + 200));
  return (await Promise.all(parca.map(async p => sonuc(await db().from('soru').select('id, ders, sinav, kazanim_id').in('id', p), 'Sorular okunamadı')))).flat();
}

// Hazır denemeler (0022): yayınevinin konu denemeleri ve yaprak testleri, kitaptaki sırayla. Yalnız hoca/mesul.
export async function hazirDenemeler() {
  return hepsi(() => db().from('hazir_deneme').select('*').order('yayin').order('kitap_kod').order('sira'), 'Hazır denemeler okunamadı');
}
// Hocanın planı: denemeyi vereceği hafta (o haftadan bir gün; null = plan yok)
export async function hazirDenemePlanla({ id, plan_tarih }) {
  return sonuc(await db().from('hazir_deneme').update({ plan_tarih: plan_tarih || null }).eq('id', id).select('id, plan_tarih').single(), 'Plan kaydedilemedi');
}

export async function soruAnahtari(idler = []) {
  const tekil = [...new Set(idler)].filter(Boolean);
  const cikti = {};
  for (let i = 0; i < tekil.length; i += 200) {
    const l = sonuc(await db().from('soru_anahtar').select('soru_id, cevap').in('soru_id', tekil.slice(i, i + 200)), 'Cevap anahtarı okunamadı');
    for (const s of l) cikti[s.soru_id] = s.cevap;
  }
  return cikti;
}

export async function odevler() {
  return sonuc(await db().from('odev').select('*').order('olusturma', { ascending: false }), 'Ödevler okunamadı');
}

export async function odev(id) {
  return sonuc(await db().from('odev').select('*').eq('id', id).maybeSingle(), 'Ödev okunamadı');
}

export async function odevKaydet(o) {
  const satir = sec('odev', o);
  if (satir.soru_idler) satir.soru_idler = [...new Set(satir.soru_idler)];
  // Kısmi güncelleme (ör. yalnız durum) upsert ile zorunlu kolonlara takılmasın diye update
  const kayit = o.id
    ? sonuc(await db().from('odev').update(satir).eq('id', o.id).select().single(), 'Ödev kaydedilemedi')
    : sonuc(await db().from('odev').insert(satir).select().single(), 'Ödev kaydedilemedi');
  if (Array.isArray(o.ogrenci_idler) && o.ogrenci_idler.length) {
    sonuc(
      await db().from('odev_ogrenci')
        .upsert(o.ogrenci_idler.map((ogrenci_id) => ({ odev_id: kayit.id, ogrenci_id })), { onConflict: 'odev_id,ogrenci_id', ignoreDuplicates: true }),
      'Ödev öğrencilere verilemedi');
  }
  return kayit;
}

// Öğrenciyi ödevden çıkarır (teslim etmemişse)
export async function odevOgrenciCikar(odev_id, ogrenci_id) {
  const r = sonuc(await db().from('odev_ogrenci').select('teslim').eq('odev_id', odev_id).eq('ogrenci_id', ogrenci_id).maybeSingle(), 'Ödev okunamadı');
  if (r && r.teslim) throw new Error('Bu öğrenci ödevi teslim etti; çıkarılamaz.');
  sonuc(await db().from('odev_ogrenci').delete().eq('odev_id', odev_id).eq('ogrenci_id', ogrenci_id), 'Öğrenci çıkarılamadı');
}

export async function soruKazanimKaydet(id, kazanim_id) {
  return sonuc(await db().from('soru').update({ kazanim_id: kazanim_id || null }).eq('id', id).select('id, kazanim_id').single(), 'Kazanım kaydedilemedi');
}

export async function odevSil(id) {
  return sil('odev', id);
}

export async function odevOgrencileri({ odev_id, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('odev_ogrenci').select('odev_id, ogrenci_id, cevaplar, anahtar, dogru, yanlis, bos, teslim, basla, sureler, guncelleme');
    if (odev_id) q = q.eq('odev_id', odev_id);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('odev_id').order('ogrenci_id');
  }, 'Ödev durumları okunamadı');
}

export async function odevTeslim(odev_id, cevaplar) {
  return sonuc(await db().rpc('odev_teslim', { p_odev: odev_id, p_cevaplar: cevaplar || {} }), 'Ödev teslim edilemedi');
}
export async function odevTeslimHoca(odev_id, ogrenci_id, cevaplar) {
  return sonuc(await db().rpc('odev_teslim_hoca', { p_odev: odev_id, p_ogrenci: ogrenci_id, p_cevaplar: cevaplar || {} }), 'Sonuç kaydedilemedi');
}

// Yarım test: teslim edilmemiş testin işaretleri sunucuya (başka telefondan da kaldığı yerden devam; 0025)
export async function odevTaslakKaydet(odev_id, cevaplar) {
  sonuc(await db().rpc('odev_taslak_kaydet', { p_odev: odev_id, p_cevaplar: cevaplar || {} }), 'Cevaplar kaydedilemedi');
}
// Sabah paragrafı: 10:00'dan önce teslim edenin cevapları gizli; vakti gelince açılır (0025)
export async function paragrafCevapAc() {
  return sonuc(await db().rpc('paragraf_cevap_ac'), 'Cevaplar açılamadı');
}
export async function odevSureKaydet(odev_id, sureler) {
  sonuc(await db().rpc('odev_sure_kaydet', { p_odev: odev_id, p_sureler: sureler || {} }), 'Süreler kaydedilemedi');
}

// Dış (yayın) denemeleri
export async function disDenemeler({ ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('dis_deneme').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  }, 'Dış denemeler okunamadı');
}

export async function disDenemeKaydet(d) {
  const satir = sec('dis_deneme', d);
  satir.ogrenci_id ||= await benimId();
  return kaydet('dis_deneme', satir);
}

export async function disDenemeSil(id) {
  return sil('dis_deneme', id);
}

// Konu anketi (0033): "yazılı konuları okulda bitti mi?" Hoca açar, öğrenci bitti/bitmedi işaretler.
export async function konuAnketleri() {
  return sonuc(await db().from('konu_anket').select('*').order('olusturma', { ascending: false }), 'Anketler okunamadı');
}
export async function konuAnketKaydet(a) {
  return kaydet('konu_anket', sec('konu_anket', a));
}
export async function konuAnketSil(id) {
  return sil('konu_anket', id);
}
export async function konuAnketCevaplari({ anket_id, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('konu_anket_cevap').select('*');
    if (anket_id) q = q.eq('anket_id', anket_id);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('anket_id').order('ogrenci_id');
  }, 'Anket cevapları okunamadı');
}
export async function konuAnketCevapKaydet(c) {
  const satir = sec('konu_anket_cevap', c);
  satir.ogrenci_id ||= await benimId();
  return kaydet('konu_anket_cevap', satir, 'anket_id,ogrenci_id');
}

export async function odevBasla(odev_id) {
  return sonuc(await db().rpc('odev_basla', { p_odev: odev_id }), 'Deneme başlatılamadı');
}

export async function soruZorlukKaydet(id, zorluk) {
  return sonuc(await db().from('soru').update({ zorluk: zorluk || null }).eq('id', id).select('id, zorluk').single(), 'Zorluk kaydedilemedi');
}

// ---------------------------------------------------------------------------
// Çalışma kaydı ve konu planı
// ---------------------------------------------------------------------------

export async function calisma({ ogrenci_id, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  return hepsi(() => {
    let q = db().from('calisma').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (bas) q = q.gte('tarih', bas);
    if (bit) q = q.lte('tarih', bit);
    return q.order('tarih', { ascending: false }).order('olusturma', { ascending: false });
  }, 'Çalışma kayıtları okunamadı');
}

export async function calismaKaydet(c) {
  const satir = sec('calisma', c);
  satir.ogrenci_id ||= await benimId();
  return kaydet('calisma', satir);
}

export async function calismaSil(id) {
  return sil('calisma', id);
}

export async function konuPlan() {
  return sonuc(await db().from('konu_plan').select('ders, sinif, konu, ay').order('ay'), 'Konu planı okunamadı');
}

// satirlar: [{ders, sinif, konu, ay|null}] — ay null ise plandan çıkarılır
export async function konuPlanKaydet(satirlar) {
  const ekle = satirlar.filter((s) => s.ay).map((s) => sec('konu_plan', s));
  const cikar = satirlar.filter((s) => !s.ay);
  if (ekle.length) sonuc(await db().from('konu_plan').upsert(ekle, { onConflict: 'ders,sinif,konu' }), 'Konu planı kaydedilemedi');
  for (const s of cikar) {
    sonuc(await db().from('konu_plan').delete().eq('ders', s.ders).eq('sinif', s.sinif).eq('konu', s.konu), 'Konu planı kaydedilemedi');
  }
}

export async function odevDeftereEkle(odev_id, soru_id) {
  return sonuc(await db().rpc('odev_deftere_ekle', { p_odev: odev_id, p_soru: soru_id }), 'Deftere eklenemedi');
}

// ---------------------------------------------------------------------------
// Görseller: 1 saatlik imzalı URL (50 dk önbellek)
// ---------------------------------------------------------------------------

const _imzaOnbellek = new Map(); // yol → {url, bitis}

export async function gorselUrl(yol) {
  if (!yol) return null;
  const o = _imzaOnbellek.get(yol);
  if (o && o.bitis > Date.now()) return o.url;
  const i = yol.indexOf('/');
  const kova = yol.slice(0, i);
  const ad = yol.slice(i + 1);
  if (i < 1 || !['foto', 'deneme'].includes(kova)) throw new Error('Geçersiz görsel yolu: ' + yol);
  const { data, error } = await db().storage.from(kova).createSignedUrl(ad, 3600);
  if (error || !data?.signedUrl) throw hata(error || new Error('imza yok'), 'Görsel açılamadı');
  _imzaOnbellek.set(yol, { url: data.signedUrl, bitis: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Günlük takip ve defter kontrolü
// ---------------------------------------------------------------------------

export async function gunluk({ ogrenci_id, tarih, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  return hepsi(() => {
    let q = db().from('gunluk').select('*');
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    if (tarih) q = q.eq('tarih', tarih);
    if (bas) q = q.gte('tarih', bas);
    if (bit) q = q.lte('tarih', bit);
    return q.order('tarih', { ascending: false }).order('ogrenci_id');
  }, 'Günlük okunamadı');
}

export async function gunlukKaydet(g) {
  const satir = sec('gunluk', g);
  satir.ogrenci_id ||= await benimId();
  return kaydet('gunluk', satir, 'ogrenci_id,tarih');
}

export async function defterKontrol({ hafta } = {}) {
  let q = db().from('defter_kontrol').select('*');
  if (hafta) q = q.eq('hafta', hafta);
  return sonuc(await q.order('hafta', { ascending: false }), 'Defter kontrolü okunamadı');
}

export async function defterKontrolKaydet(k) {
  return kaydet('defter_kontrol', sec('defter_kontrol', k), 'ogrenci_id,hafta');
}

// ---------------------------------------------------------------------------
// Okul notları ve yazılı takvimi
// ---------------------------------------------------------------------------

export async function okulNotlari({ ogrenci_id } = {}) {
  let q = db().from('okul_not').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  return sonuc(await q.order('ders').order('donem').order('tur').order('sira'), 'Okul notları okunamadı');
}

export async function okulNotuKaydet(n) {
  const satir = sec('okul_not', n);
  satir.ogrenci_id ||= await benimId();
  return kaydet('okul_not', satir);
}

export async function okulNotuSil(id) {
  return sil('okul_not', id);
}

export async function yaziliTakvim() {
  return sonuc(await db().from('yazili_takvim').select('*').order('tarih'), 'Yazılı takvimi okunamadı');
}

export async function yaziliKaydet(y) {
  return kaydet('yazili_takvim', sec('yazili_takvim', y));
}

export async function yaziliSil(id) {
  return sil('yazili_takvim', id);
}

// ---------------------------------------------------------------------------
// Söz ve moral
// ---------------------------------------------------------------------------

export async function soz({ ogrenci_id, hafta } = {}) {
  let q = db().from('soz').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  if (hafta) q = q.eq('hafta', hafta);
  return sonuc(await q.order('hafta', { ascending: false }), 'Sözler okunamadı');
}

export async function sozKaydet(s) {
  const satir = sec('soz', s);
  satir.ogrenci_id ||= await benimId();
  return kaydet('soz', satir, 'ogrenci_id,hafta');
}

export async function moral({ ogrenci_id, aralik } = {}) {
  const [bas, bit] = aralikAc(aralik);
  let q = db().from('moral').select('*');
  if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
  if (bas) q = q.gte('tarih', bas);
  if (bit) q = q.lte('tarih', bit);
  return sonuc(await q.order('tarih', { ascending: false }), 'Moral kayıtları okunamadı');
}

export async function moralKaydet(m) {
  const satir = sec('moral', m);
  satir.ogrenci_id ||= await benimId();
  return kaydet('moral', satir, 'ogrenci_id,tarih');
}

// ---------------------------------------------------------------------------
// Bildirimler
// ---------------------------------------------------------------------------

export async function bildirimler() {
  return sonuc(
    await db().from('bildirim').select('*').order('tarih', { ascending: false }).limit(200),
    'Bildirimler okunamadı');
}

export async function bildirimGonder(b) {
  const satir = sec('bildirim', b);
  satir.alici_id ||= '*';
  return kaydet('bildirim', satir);
}

export async function bildirimSil(id) {
  return sil('bildirim', id);
}

export async function bildirimOkundu(id) {
  sonuc(await db().rpc('bildirim_okundu', { p_id: id }), 'Bildirim işaretlenemedi');
}

// ---------------------------------------------------------------------------
// Videolar
// ---------------------------------------------------------------------------

export async function videolar({ ders, kazanim_id } = {}) {
  let q = db().from('video').select('*');
  if (ders) q = q.eq('ders', ders);
  if (kazanim_id) q = q.eq('kazanim_id', kazanim_id);
  return sonuc(await q.order('ders').order('baslik'), 'Videolar okunamadı');
}

export async function videoKaydet(v) {
  return kaydet('video', sec('video', v));
}

export async function videoSil(id) {
  return sil('video', id);
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

export async function ayar(anahtar) {
  const r = sonuc(await db().from('ayar').select('deger').eq('anahtar', anahtar).maybeSingle(), 'Ayar okunamadı');
  return r ? r.deger : null;
}

export async function ayarKaydet(anahtar, deger) {
  sonuc(await db().from('ayar').upsert({ anahtar, deger }, { onConflict: 'anahtar' }), 'Ayar kaydedilemedi');
  return deger;
}

// ---------------------------------------------------------------------------
// Hatalı soru (migration 0017): öğrenci bildirimi, anahtar düzeltme, soru kaldırma
// ---------------------------------------------------------------------------

export async function soruBildir({ soru_id, neden, not = null }) {
  const { data, error } = await db().from('soru_bildirim')
    .insert({ soru_id, neden, not: not || null }).select().single();
  if (error && error.code === '23505') throw new Error('Bu soruyu zaten bildirdin.');
  if (error) throw hata(error, 'Bildirim gönderilemedi');
  return data;
}

export async function soruBildirimleri({ durum, soru_id } = {}) {
  return hepsi(() => {
    let q = db().from('soru_bildirim').select('*');
    if (durum) q = q.eq('durum', durum);
    if (soru_id) q = q.eq('soru_id', soru_id);
    return q.order('tarih', { ascending: false }).order('id');
  }, 'Bildirimler okunamadı');
}

export async function soruBildirimKapat(soru_id, durum) {
  return sonuc(await db().from('soru_bildirim').update({ durum }).eq('soru_id', soru_id).eq('durum', 'bekliyor')
    .select('id, soru_id, ogrenci_id, neden, durum'), 'Bildirim kapatılamadı');
}

export async function soruAnahtarDuzelt(soru_id, cevap) {
  return sonuc(await db().rpc('soru_anahtar_duzelt', { p_soru: soru_id, p_cevap: cevap }), 'Cevap anahtarı düzeltilemedi');
}

export async function soruKaldir(soru_id, kaldir = true) {
  return sonuc(await db().from('soru').update({ kaldirildi: !!kaldir, denetlendi: new Date().toISOString() })
    .eq('id', soru_id).select('id, kaldirildi, denetlendi').single(), 'Soru kaldırılamadı');
}

export async function soruDenetlendi(soru_id) {
  return sonuc(await db().from('soru').update({ denetlendi: new Date().toISOString() })
    .eq('id', soru_id).select('id, denetlendi').single(), 'Kaydedilemedi');
}

// idler verilirse yalnız o sorulara bakılır (bütün banka taranmaz)
export async function soruIsaretleri({ idler } = {}) {
  if (idler) {
    const tekil = [...new Set(idler)].filter(Boolean), parca = [];
    for (let i = 0; i < tekil.length; i += 200) parca.push(tekil.slice(i, i + 200));
    return (await Promise.all(parca.map(async p => sonuc(await db().from('soru').select('id, kaldirildi, denetlendi')
      .in('id', p).or('kaldirildi.eq.true,denetlendi.not.is.null'), 'Soru işaretleri okunamadı')))).flat();
  }
  return hepsi(() => db().from('soru').select('id, kaldirildi, denetlendi')
    .or('kaldirildi.eq.true,denetlendi.not.is.null').order('id'), 'Soru işaretleri okunamadı');
}

export async function kaldirilanSorular() {
  const l = await hepsi(() => db().from('soru').select('id').eq('kaldirildi', true).order('id'), 'Kaldırılan sorular okunamadı');
  return l.map(s => s.id);
}

export async function soruDuzeltmeleri({ sonra } = {}) {
  return hepsi(() => {
    let q = db().from('soru_duzeltme').select('id, soru_id, tur, eski, yeni, tarih');
    if (sonra) q = q.gt('tarih', sonra);
    return q.order('id');
  }, 'Düzeltmeler okunamadı');
}

// ---------------------------------------------------------------------------
// Telefon bildirimi (Web Push) aboneliği — 0015_push_abonelik.sql
// ---------------------------------------------------------------------------

export async function pushKaydet({ endpoint, p256dh, auth, cihaz }) {
  sonuc(await db().rpc('push_kaydet', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_cihaz: cihaz ?? null }), 'Bildirim açılamadı');
}

export async function pushSil(endpoint) {
  sonuc(await db().rpc('push_sil', { p_endpoint: endpoint }), 'Bildirim kapatılamadı');
}

export async function pushDurumu() {
  return sonuc(await db().rpc('push_durumu'), 'Bildirim durumu okunamadı') || [];
}

// ---------------------------------------------------------------------------
// Kendin çalış: öğrencinin kendi açtığı test (migration 0018). Test bir odev satırıdır:
// plan.tur = 'serbest', yalnız açan öğrenciye atanır. Çözme/teslim bugünkü ödevle aynı.
// ---------------------------------------------------------------------------
export async function serbestYasak(adaylar = []) {
  const l = [...new Set(adaylar)].filter(Boolean), cikti = [];
  for (let i = 0; i < l.length; i += 5000) cikti.push(...(sonuc(await db().rpc('serbest_yasak', { p_adaylar: l.slice(i, i + 5000) }), 'Sorular denetlenemedi') || []));
  return cikti;
}

export async function serbestTestBaslat({ ad, soru_idler, sure_dk = null, plan = {} }) {
  return sonuc(await db().rpc('serbest_test_baslat', { p_ad: ad, p_soru_idler: soru_idler, p_sure_dk: sure_dk || null, p_plan: plan || {} }), 'Test açılamadı');
}

// Uygulama kullanımı (0020): öğrenci dakikada bir artış gönderir; hoca ve mesul okur
export async function kullanimEkle({ gun, aktif, acik, isaret = 0, ekran = {} }) {
  sonuc(await db().rpc('kullanim_ekle', { p_gun: gun, p_aktif: aktif, p_acik: acik, p_isaret: isaret, p_ekran: ekran || {} }), 'Kullanım kaydedilemedi');
}
export async function kullanim({ bas, son, ogrenci_id } = {}) {
  return hepsi(() => {
    let q = db().from('kullanim').select('ogrenci_id, gun, aktif_sn, acik_sn, isaret, ekran, son');
    if (bas) q = q.gte('gun', bas);
    if (son) q = q.lte('gun', son);
    if (ogrenci_id) q = q.eq('ogrenci_id', ogrenci_id);
    return q.order('gun').order('ogrenci_id');
  }, 'Kullanım okunamadı');
}

// Çıkmış sınav denemesi (0021): yalnız 12. sınıf öğrencisi; aynı sınav açıksa aynı deneme döner → odev id
export async function cikmisDenemeBaslat({ sinav, yil }) {
  return sonuc(await db().rpc('cikmis_deneme_baslat', { p_sinav: sinav, p_yil: Number(yil) }), 'Deneme açılamadı');
}

// Hazır deneme (0023): yalnız 12. sınıf öğrencisi kendisi açar; daha önce açtıysa aynı deneme döner → odev id
export async function hazirDenemeBaslat(id) {
  return sonuc(await db().rpc('hazir_deneme_baslat', { p_id: id }), 'Deneme açılamadı');
}

export async function serbestTestSil(odev_id) {
  sonuc(await db().rpc('serbest_test_sil', { p_odev: odev_id }), 'Test silinemedi');
}

// Kendi çözdükleri (öğrenci: kendisi; hoca/mesul: ogrenci_id ya da hepsi). En yeni önce.
// → [{odev_id, ogrenci_id, ad, tarih, ders, kazanimlar, zorluk, soru, sure_dk, teslim, dogru, yanlis, bos}]
export async function serbestCalismalar({ ogrenci_id } = {}) {
  const odevL = await hepsi(() => {
    let q = db().from('odev').select('id, ad, soru_idler, sure_dk, plan, olusturma').eq('plan->>tur', 'serbest');
    if (ogrenci_id) q = q.eq('plan->>ogrenci_id', ogrenci_id);
    return q.order('olusturma', { ascending: false }).order('id');
  }, 'Kendi çalışmaları okunamadı');
  if (!odevL.length) return [];
  const sat = [];
  const ids = odevL.map(o => o.id);
  for (let i = 0; i < ids.length; i += 200) {
    sat.push(...sonuc(await db().from('odev_ogrenci').select('odev_id, ogrenci_id, dogru, yanlis, bos, teslim').in('odev_id', ids.slice(i, i + 200)), 'Kendi çalışmaları okunamadı'));
  }
  return serbestBirlestir(odevL, sat);
}
function serbestBirlestir(odevL, sat) {
  const sm = new Map(sat.map(s => [s.odev_id, s]));
  return odevL.filter(o => sm.has(o.id)).map(o => {
    const s = sm.get(o.id), p = o.plan || {};
    return { odev_id: o.id, ogrenci_id: s.ogrenci_id, ad: o.ad, tarih: o.olusturma, ders: p.ders || null, kazanimlar: p.kazanimlar || [], zorluk: p.zorluk || null,
      soru: (o.soru_idler || []).length, sure_dk: o.sure_dk || null, teslim: s.teslim, dogru: s.dogru, yanlis: s.yanlis, bos: s.bos,
      cikmis: p.cikmis || null, cikmis_tur: p.cikmis_tur || null, hazir: p.hazir || null };
  });
}

// Deneme soru ortalamaları (0034): soru başına kaç kişi çözdü, kaçı doğru. Öğrenci yalnız kendi girdiği denemeleri alır.
export async function denemeOrtalamalari() {
  return sonuc(await db().rpc('deneme_ortalamalari'), 'Deneme ortalamaları okunamadı') || [];
}
