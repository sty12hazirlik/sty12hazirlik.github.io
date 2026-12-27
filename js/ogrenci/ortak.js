// Öğrenci ekranlarının ortak yardımcıları: veri toplama, kazanım adları, görev işaretleri.
import { esc, bugun, haftaBasi, gunEkle, tarihten, gunAdi, isoTarih, DENEME_TURLERI, dersAdi, DURUMLAR, ETUT } from "../core/util.js";
import { kazanimBasarisi, TEKRAR_GUN } from "../core/net.js";
import { ekVeri } from "../core/analiz.js";

// Öğrencinin sınıf düzeyi (öğrenci kaydı → genel ayar → 11)
export async function sinifDuzeyi(ctx, o = ctx.ben) {
  if (o.sinif) return Number(o.sinif);
  try { return Number(await ctx.api.ayar("sinif_duzeyi")) || 11; } catch { return 11; }
}
export const alanAdi = alan => alan === "EA" ? "Eşit ağırlık" : alan === "SAY" ? "Sayısal" : "";

// Kazanım sözlüğü (id → kazanım); bir kez yüklenir
let KAZ = null;
export async function kazanimSozlugu(api) {
  if (!KAZ) KAZ = Object.fromEntries((await api.kazanimlar()).map(k => [k.id, k]));
  return KAZ;
}
export const kazanimAdi = (k) => !k ? "Konu belirtilmedi" : k.alt ? `${k.konu} · ${k.alt}` : k.konu;

// TYT hazırlık (Proje) grubunda mı: hocanın TYT hazırlık sayfasıyla aynı grup (adında "proje" geçen, yoksa ilk grup)
export async function tytGrubu(api) {
  const l = await api.ayar("ogrenci_gruplari").catch(() => null);
  return Array.isArray(l) ? l.find(x => x && /proje/i.test(x.ad || "")) || l[0] || null : null;
}
export async function tytHazirlikta(api, ogrenci_id) {
  const g = await tytGrubu(api);
  return !!(g && (g.ogrenci_idler || []).includes(ogrenci_id));
}

// Öğrencinin denemeleri ve onaylı cevapları, tarih sırasıyla birleşik
export async function denemeVerisi(api, ogrenci_id) {
  const [denemeler, cevaplar, ek] = await Promise.all([api.denemeler(), api.cevaplar({ ogrenci_id }), ekVeri(api, ogrenci_id).catch(() => [])]);
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const sonuclar = cevaplar.filter(c => c.onayli && dm[c.deneme_id])
    .map(c => ({ deneme: dm[c.deneme_id], cevap: c, net: c.toplam_net }))
    .sort((a, b) => a.deneme.tarih < b.deneme.tarih ? -1 : 1);
  return { denemeler, cevaplar, sonuclar, dm, ek };
}

// Bir deneme türü için hedef net: TYT hedefi 120 soru, AYT hedefi 80 soru üzerinden orantılanır
export function turHedefi(tur, hedef) {
  if (!hedef) return null;
  const t = DENEME_TURLERI[tur]; if (!t) return null;
  if (tur.startsWith("tyt") && hedef.tyt_net) return Math.round(hedef.tyt_net * t.hedefSoru / 120 * 10) / 10;
  if (tur.startsWith("ayt") && hedef.ayt_net) return Math.round(hedef.ayt_net * t.hedefSoru / 80 * 10) / 10;
  return null;
}
export const turAdi = tur => (DENEME_TURLERI[tur] && DENEME_TURLERI[tur].ad) || tur;

// En zayıf kazanımlar (en az 3 soru sorulmuş olanlar, başarı oranına göre); ek: ödev + çalışma satırları
export function zayifKazanimlar(denemeler, cevaplar, adet = 3, ek = []) {
  const km = kazanimBasarisi(denemeler, cevaplar.filter(c => c.onayli), ek);
  return Object.entries(km).filter(([, r]) => r.soru >= 3).sort((a, b) => a[1].oran - b[1].oran).slice(0, adet).map(([id, r]) => ({ id, ...r }));
}

// Haftanın kazanım görevleri: hafta başına (Pazartesi) kadarki veriyle seçilir, hafta boyunca sabit kalır.
// (Görevi yapıp kaydedince kazanım güçlenir; liste kayıp yerine "Yapıldı ✓" gösterir.) Eski veri yoksa güncel veri.
export function haftaGorevleri(dv, adet = 3) {
  const hb = haftaBasi();
  const once = new Set(dv.denemeler.filter(d => (d.tarih || "") < hb).map(d => d.id));
  const l = zayifKazanimlar(dv.denemeler, dv.cevaplar.filter(c => once.has(c.deneme_id)), adet, dv.ek.filter(e => (e.tarih || "") < hb));
  return l.length ? l : zayifKazanimlar(dv.denemeler, dv.cevaplar, adet, dv.ek);
}

// Defter durum sayaçları
export function sayac(defter) {
  const c = { yeniden: 0, cozemedim: 0, soruldu: 0, anladim: 0, kalici: 0 };
  for (const f of defter) if (c[f.durum] != null) c[f.durum]++;
  return c;
}
// ---- Aralıklı tekrar (anladım → 3, 10, 30 gün sonra yeniden çöz → kalıcı) ----
// Eski "anladım" kayıtlarında tekrar_tarih yok: anladim_tarih (yoksa son güncelleme) + 3 gün sayılır (yazılmaz).
export function tekrarGunu(x) {
  if (!x || x.durum !== "anladim") return null;
  if (x.tekrar_tarih) return String(x.tekrar_tarih).slice(0, 10);
  const t = String(x.anladim_tarih || x.guncelleme || x.olusturma || bugun()).slice(0, 10);
  return gunEkle(t, TEKRAR_GUN[1]);
}
export const tekrarAdimi = x => Math.max(1, Math.min(3, Number(x.tekrar_adim) || 1));
export const tekrarHazir = (x, gun = bugun()) => { const t = tekrarGunu(x); return !!t && t <= gun; };
export const tekrarBekleyen = (defter, gun = bugun()) => defter.filter(x => tekrarHazir(x, gun));
// Günde en çok 10 tekrar (12h-v75): birikmiş 36 soru bir anda göz korkutmasın. En eski bekleyenler önce.
// Bugün yapılanlar düşülür: sonraki tekrarı bugünden sayılanlar, bugün kalıcı olanlar, bugün "yine yapamadım" denenler.
export const GUNLUK_TEKRAR = 10;
export function bugunTekrar(defter) {
  const bg = bugun(), bugunMu = x => !!x.guncelleme && yerelGun(x.guncelleme) === bg;
  const biten = defter.filter(x => (x.durum === "anladim" && tekrarAdimi(x) > 1 && x.tekrar_tarih === gunEkle(bg, TEKRAR_GUN[tekrarAdimi(x)]))
    || (x.durum === "kalici" && bugunMu(x)) || (x.durum === "yeniden" && x.anladim_tarih && bugunMu(x))).length;
  const hepsi = tekrarBekleyen(defter).sort((a, b) => (tekrarGunu(a) || "").localeCompare(tekrarGunu(b) || ""));
  return { hepsi, liste: hepsi.slice(0, Math.max(0, GUNLUK_TEKRAR - biten)), biten };
}
// "Doğru çözdüm": bir sonraki adım; 3. tekrar da doğruysa kalıcı
export function tekrarDogru(x) {
  const a = tekrarAdimi(x);
  if (a >= 3) return { durum: "kalici", tekrar_adim: 3, tekrar_tarih: null };
  return { tekrar_adim: a + 1, tekrar_tarih: gunEkle(bugun(), TEKRAR_GUN[a + 1]) };
}
// "Yine yapamadım": baştan
export const tekrarYanlis = () => ({ durum: "yeniden", tekrar_adim: 0, tekrar_tarih: null });
// Durum düğmeleri: anladım'a geçince ilk tekrar +3 gün; anladım dışına çıkınca tekrar boşalır
export function durumAlanlari(x, durum) {
  if (durum === "anladim") return x.tekrar_tarih ? { durum } : { durum, tekrar_adim: 1, tekrar_tarih: gunEkle(bugun(), TEKRAR_GUN[1]) };
  if (durum === "kalici") return { durum, tekrar_tarih: null };
  return { durum, tekrar_adim: 0, tekrar_tarih: null };
}

// ---- Deneme analizi: denemenin yanlış/boş soruları (defterde) ve neden başına kaybedilen net ----
// Yanlış 1,25 net (1 + 0,25 ceza), boş 1 net kaybettirir.
function analizHesapla(l, kayip, no, cevap) {
  const neden = {};
  let eksik = 0, toplam = 0;
  for (const x of l) {
    toplam += kayip(x);
    if (!x.neden) { eksik++; continue; }
    const r = neden[x.neden] || (neden[x.neden] = { soru: 0, net: 0 });
    r.soru++; r.net += kayip(x);
  }
  return { liste: l, neden, eksik, toplam, tamam: l.length > 0 && eksik === 0, kayip, no, cevap };
}
// Hocanın girdiği deneme: defter satırları deneme_id ve soru no ile
export function denemeAnalizi(defter, deneme_id, cevaplar) {
  const l = defter.filter(x => x.kaynak === "deneme" && x.deneme_id === deneme_id).sort((a, b) => (a.no || 0) - (b.no || 0));
  const cevap = x => (cevaplar || {})[String(x.no)] || null;
  return analizHesapla(l, x => (cevap(x) ? 1.25 : 1), x => x.no, cevap);
}
// Uygulamada çözülen deneme (odev.tur 'deneme'): teslimde yanlış/boşlar deftere soru_id ile düşer, deneme_id yok.
// Sorular ödevin soru_idler'inden tanınır; no = ödevdeki sırası.
export function odevAnalizi(defter, o, satir) {
  const sira = Object.fromEntries((o.soru_idler || []).map((id, i) => [id, i + 1]));
  const c = (satir && satir.cevaplar) || {}, a = (satir && satir.anahtar) || {};
  const gor = new Set();
  const l = defter.filter(x => {
    const id = x.soru_id;
    if (!id || !sira[id] || !a[id] || c[id] === a[id] || gor.has(id)) return false;
    gor.add(id); return true;
  }).sort((x, y) => sira[x.soru_id] - sira[y.soru_id]);
  const cevap = x => c[x.soru_id] || null;
  return analizHesapla(l, x => (cevap(x) ? 1.25 : 1), x => sira[x.soru_id], cevap);
}
// Zaman damgası → yerel gün (YYYY-MM-DD); düz tarih olduğu gibi
export const yerelGun = s => !s ? "" : String(s).length > 10 ? isoTarih(new Date(s)) : String(s);
export const odevNeti = s => (s.dogru || 0) - (s.yanlis || 0) / 4;
// Analiz süresi tahmini: soru başına ~10 sn
export const analizDk = n => Math.max(1, Math.ceil(n * 10 / 60));
// Analiz bekleyen en yeni deneme: son kapanan (hocanın girdiği) deneme ve son teslim edilen uygulama denemesi
// → {href, tarih, ad, eksik, adet} | null
export function analizBekleyen(dv, defter, odevler = [], odevSatir = []) {
  const aday = [];
  const s = dv.sonuclar[dv.sonuclar.length - 1];
  if (s) {
    const A = denemeAnalizi(defter, s.deneme.id, s.cevap.cevaplar);
    if (A.liste.length && A.eksik) aday.push({ href: "#/deneme?analiz=" + encodeURIComponent(s.deneme.id), tarih: s.deneme.tarih, ad: s.deneme.ad, eksik: A.eksik, adet: A.liste.length });
  }
  const o = sonOdevDenemesi(odevler, odevSatir);
  if (o) {
    const A = odevAnalizi(defter, o.odev, o.satir);
    if (A.liste.length && A.eksik) aday.push({ href: "#/deneme?odev=" + encodeURIComponent(o.odev.id), tarih: yerelGun(o.satir.teslim), ad: o.odev.ad, eksik: A.eksik, adet: A.liste.length, odev: true });
  }
  return aday.sort((a, b) => a.tarih < b.tarih ? 1 : -1)[0] || null;
}
// Uygulamada çözülüp teslim edilmiş denemeler (en yeni önce): [{odev, satir}]
export function odevDenemeleri(odevler = [], odevSatir = []) {
  const sm = Object.fromEntries(odevSatir.map(s => [s.odev_id, s]));
  return odevler.filter(o => o.tur === "deneme" && sm[o.id] && sm[o.id].teslim)
    .map(o => ({ odev: o, satir: sm[o.id] }))
    .sort((a, b) => a.satir.teslim < b.satir.teslim ? 1 : -1);
}
const sonOdevDenemesi = (odevler, odevSatir) => odevDenemeleri(odevler, odevSatir)[0] || null;

// ---- Haftalık deneme takvimi (ayar "deneme_takvimi" → [{tarih, durum, neden}], null olabilir) ----
export const HAFTALIK_DENEME = { soru: 70, dk: 100 };
// Bugünden bu Pazar'a kadar takvimdeki deneme → {tarih, durum, neden, bugun, atlandi} | null
// Atlanmamış bir gün varsa o; yoksa atlanan Pazar (nedeniyle).
export function haftaDenemesi(takvim, gun = bugun()) {
  if (!Array.isArray(takvim)) return null;
  const paz = gunEkle(gun, 6 - gunNo(gun));
  const l = takvim.filter(t => t && t.tarih && t.tarih >= gun && t.tarih <= paz).sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const aktif = l.find(t => t.durum !== "atlandi");
  if (aktif) return { ...aktif, bugun: aktif.tarih === gun, atlandi: false };
  const at = l.find(t => t.tarih === paz) || l[0];
  return at ? { ...at, bugun: at.tarih === gun, atlandi: true } : null;
}
// "Bu Pazar deneme yok: yazılı haftası"
export const denemeYokMetni = t => `Bu ${t.tarih && gunNo(t.tarih) !== 6 ? gunAdi(t.tarih) : "Pazar"} deneme yok${t.neden ? ": " + String(t.neden).trim() : ""}`;

export function akisCubugu(c) {
  const renk = { yeniden: "accent", cozemedim: "bad", soruldu: "mid", anladim: "good", kalici: "good" };
  return `<div class="flow">${Object.keys(DURUMLAR).map(k => `<div style="background:var(--${renk[k]}-soft);color:var(--${renk[k]})"><b>${c[k]}</b>${esc(DURUMLAR[k].ad)}</div>`).join("")}</div>`;
}

// "Yaptım" işaretleri: kişisel kolaylık, bu cihazda (localStorage) haftalık tutulur
const GOREV_ANAHTAR = "12h-ogr-gorev";
function gorevler() { try { return JSON.parse(localStorage.getItem(GOREV_ANAHTAR)) || {}; } catch { return {}; } }
export const gorevAnahtari = (oid, kid) => `${oid}|${haftaBasi()}|${kid}`;
export const gorevYapildi = anahtar => !!gorevler()[anahtar];
export function gorevDegistir(anahtar) {
  const g = gorevler(); if (g[anahtar]) delete g[anahtar]; else g[anahtar] = 1;
  // Eski haftaların işaretlerini temizle
  const eski = gunEkle(haftaBasi(), -28);
  for (const k in g) { const h = k.split("|")[1]; if (h && h < eski) delete g[k]; }
  try { localStorage.setItem(GOREV_ANAHTAR, JSON.stringify(g)); } catch { /* yer yok ya da kapalı */ }
}

// Bu hafta (Pazartesiden beri) çalışma kaydı girilmiş kazanımlar: görev "yapıldı" sayılır
export async function haftaYapilanlar(api, oid) {
  try { return new Set((await api.calisma({ ogrenci_id: oid, aralik: [haftaBasi(), null] })).map(c => c.kazanim_id).filter(Boolean)); }
  catch { return new Set(); }
}
// Görevi bitirince Çalışmam'a ders ve kazanım seçili gider
export const gorevAdresi = (k, kid) => "#/calisma?" + new URLSearchParams({ ...(k && k.ders ? { ders: k.ders } : {}), kaz: kid });
// Görev durumu: "kayit" (çalışma kaydı var) | "isaret" (yalnız bu cihazdaki eski işaret) | null
// salt (hoca/mesul görünümü): yalnız çalışma kaydına bakılır; localStorage öğrencinin cihazında.
export function gorevDurumu(oid, kid, yapilan, salt) {
  if (yapilan && yapilan.has(kid)) return "kayit";
  if (!salt && gorevYapildi(gorevAnahtari(oid, kid))) return "isaret";
  return null;
}

// Zayıf kazanım görev satırı (Karnem ve Programım ortak)
export function gorevSatiri({ k, r, baslik, oid, videolar, salt, yapilan }) {
  const anahtar = gorevAnahtari(oid, r.id), durum = gorevDurumu(oid, r.id, yapilan, salt);
  const vid = videolar.filter(v => v.kazanim_id === r.id);
  const sag = salt ? `<span class="pill ${durum ? "g" : "m"}">${durum ? "Yapıldı" : "Bekliyor"}</span>`
    : durum === "kayit" ? `<span class="pill g">Yapıldı ✓</span>`
    : durum === "isaret" ? `<button class="btn sm ghost" data-gorev="${esc(anahtar)}" title="İşareti kaldır">Yapıldı ✓</button>`
    : `<a class="btn sm" href="${esc(gorevAdresi(k, r.id))}">Yaptım → kaydet</a>`;
  return `<div class="task"><div class="t"><b>${esc(baslik || kazanimAdi(k))}</b>
      <span class="small muted">${esc(dersAdi(k ? k.ders : ""))} · ${r.soru} sorudan ${r.dogru} doğru (%${Math.round(r.oran * 100)})</span>
      <span class="small">Konu videosu → 1 sayfa not → 30 soru${salt || durum ? "" : " → sonucu kaydet"}</span>
      ${vid.map(v => `<a class="small vlink" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">▶ ${esc(v.baslik)}${v.kanal ? ` <span class="muted">(${esc(v.kanal)})</span>` : ""}</a>`).join("")}</div>
    ${sag}</div>`;
}
export function gorevBagla(el, yeniden) {
  el.querySelectorAll("[data-gorev]").forEach(b => b.onclick = () => { gorevDegistir(b.dataset.gorev); yeniden(); });
}

// ---- Haftalık program (Programım ve Karnem'deki "Bugün" kartı ortak) ----
const SABAH = "TYT: 20 paragraf + dil bilgisi";
const OGLE = ["Deneme yanlışları (soru defteri)", "TYT matematik: konu + 20 soru", "TYT matematik: konu + 20 soru", "TYT matematik: konu + 20 soru", "Haftalık tekrar + soru defteri"];
const planliEtutMetni = e => e.tatil ? "Tatil, etüt yok" : e.cuma ? e.metin : `${dersAdi(e.ders)}: ${e.konu}${e.kesin ? " (yazılıda kesin)" : ""}`;
const etutMetni = d => d === "soru" ? "4 dersin haftalık soru çözümü" : `Okul dersi: ${dersAdi(d)} + birkaç AYT sorusu`;
const ogleMetni = (i, sinif) => sinif >= 12 && i === 1 ? "TYT denemesi (okulda / yurtta)" : sinif >= 12 && i === 3 ? "AYT denemesi (okulda / yurtta)" : OGLE[i];

// Haftanın günü (0 Pazartesi … 6 Pazar)
export const gunNo = (t = bugun()) => (tarihten(t).getDay() + 6) % 7;
// "Sana özel" kazanım görevlerinin günleri: okul dönüşü saati, deneme olmayan günler.
// Akşam etüdü okul derslerine ayrılmış olduğu için görevler oraya konmaz.
export const gorevGunleri = sinif => sinif >= 12 ? [0, 2, 4] : [1, 2, 3];
// Bir günün satırları: [[saat dilimi, ne yapılacak], …]  (Karnem'deki "Bugün" kartı da bunu kullanır)
// pazar: haftaDenemesi() sonucu (isteğe bağlı); bu Pazar deneme atlandıysa Pazar satırı ona göre yazılır
// planli: o günün etüt planı satırı (core/etut.js gununEtudu); yoksa haftalık düzendeki ders yazılır
export function gunPlani(i, { sinif, alan, saat, pazar = null, planli = null }) {
  const etut = ETUT[alan] || ETUT.SAY;
  if (i < 5) return [["Sabah 45 dk", SABAH], ["Okul dönüşü 45 dk", ogleMetni(i, sinif)], ["Akşam etüdü", planli ? planliEtutMetni(planli) : etutMetni(etut[i])]];
  if (i === 5) return [["Gündüz", "Takviye dersleri (bu haftanın kitapçığını öğretmene götür)"], ["Sonra", "Ev izni"]];
  if (sinif >= 12) return [["Gün boyu", "Dinlenme ve haftalık tekrar"], ["Akşam", "Yurda dönüş"]];
  if (pazar && pazar.atlandi && gunNo(pazar.tarih) === 6) return [["Gün boyu", denemeYokMetni(pazar) + ". Haftalık tekrar ve soru defteri"], ["Akşam", "Yurda dönüş"]];
  return [["Saat " + (saat || "10:00"), `Haftalık deneme (${HAFTALIK_DENEME.soru} soru, ${HAFTALIK_DENEME.dk} dk)`], ["Sonra", "Yanlış ve boşların defterine düşer; nedenlerini işaretle"]];
}

// Okunmamış bildirim sayısı
export async function okunmamis(api) {
  try { return (await api.bildirimler()).filter(b => !b.okundu).length; } catch { return 0; }
}

export const sonGunler = n => [gunEkle(bugun(), -n), bugun()];
