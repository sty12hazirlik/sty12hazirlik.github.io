// Akşam etüdü planı: belirli bir dönem için gün gün işlenecek okul konuları.
// İlk plan: 11. sınıf 1. dönem 2. yazılıya hazırlık (Sayısal: Pzt mat, Salı fiz, Çarş kim, Perş bio; Cuma haftanın soruları).
// Kaynak: MEB 1. dönem konu-soru dağılım tabloları (docs/maarif/yazili-kapsam-2026-27.md).
// Hoca planı ileride ayar "etut_plani" ile değiştirebilir; ayar yoksa buradaki varsayılan kullanılır.
// kesin: konu MEB tablosunun her senaryosunda var (yazılıda kesin çıkar).
import { haftaBasi, gunEkle, esc, dersAdi, trTarih, GUNLER } from "./util.js";

export const VARSAYILAN_PLAN = {
  ad: "2. yazılıya hazırlık",
  sinif: 11,
  alan: "SAY",                     // Pazartesi (matematik) EA öğrencileri için de geçerli
  baslangic: "2026-12-07",         // ilk haftanın Pazartesi'si
  yazili: "2027-01-04",            // yazılı penceresinin ilk günü (4–15 Ocak 2027)
  gunler: ["mat", "fiz", "kim", "bio"],
  haftalar: [
    { tatil: [],
      mat: { konu: "Dörtgenler ve özel dörtgenler", tekrar: true, kaz: ["geo-mat-11-2-1", "geo-mat-11-2-2"] },
      fiz: { konu: "Serbest düşme, atışlar, Newton yasaları, serbest cisim diyagramı", tekrar: true, kaz: ["fiz-fiz-11-1-1", "fiz-fiz-11-1-2", "fiz-fiz-11-1-3", "fiz-fiz-11-1-4", "fiz-fiz-11-1-5"] },
      kim: { konu: "Entalpi hesabı ve çarpışma teorisi", tekrar: true, kaz: ["kim-kim-11-1-2", "kim-kim-11-1-4", "kim-kim-11-1-5"] },
      bio: { konu: "Bitki tepkileri (kısa) ve duyu reseptörleri, duyu organları", kesin: true, kaz: ["bio-biy-11-1-2", "bio-biy-11-1-3", "bio-biy-11-1-5"] } },
    { tatil: [],
      mat: { konu: "Dışbükey çokgenler: açı, köşegen, alan", kesin: true, kaz: ["geo-mat-11-2-3", "geo-mat-11-2-4"] },
      fiz: { konu: "Sürtünme kuvveti ve limit hız", kaz: ["fiz-fiz-11-1-6", "fiz-fiz-11-1-7", "fiz-fiz-11-1-8"] },
      kim: { konu: "Tepkime hızı: zamanla değişim ve hıza etki eden faktörler", kesin: true, kaz: ["kim-kim-11-1-6", "kim-kim-11-1-7"] },
      bio: { konu: "Hayvanlarda sinir sistemi", kesin: true, kaz: ["bio-biy-11-1-6"] } },
    { tatil: [],
      mat: { konu: "Çokgen problemleri", kesin: true, kaz: ["geo-mat-11-2-5"] },
      fiz: { konu: "Düzgün çembersel hareket", kesin: true, kaz: ["fiz-fiz-11-1-9", "fiz-fiz-11-1-10"] },
      kim: { konu: "Hız denklemi", kesin: true, kaz: ["kim-kim-11-1-8"] },
      bio: { konu: "İnsan sinir sistemi ve refleks", kesin: true, kaz: ["bio-biy-11-1-7", "bio-biy-11-1-8"] } },
    { tatil: [4], // 1 Ocak Cuma resmî tatil
      mat: { konu: "İstatistik (iki değişkenli veri) ve trigonometrik fonksiyonlara giriş", kaz: ["mat-mat-11-1-1", "mat-mat-11-1-2", "mat-mat-11-3-1"] },
      fiz: { konu: "Coulomb yasası ve elektriksel alan", kesin: true, kaz: ["fiz-fiz-11-2-1", "fiz-fiz-11-2-2"] },
      kim: { konu: "Kimyasal denge: tersinirlik, denge süreci, denge sabiti", kesin: true, kaz: ["kim-kim-11-2-1", "kim-kim-11-2-2", "kim-kim-11-2-3"] },
      bio: { konu: "İskelet, kas ve eklem", kesin: true, kaz: ["bio-biy-11-1-9"] } },
    { tekrarHaftasi: true, tatil: [],
      mat: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      fiz: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      kim: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      bio: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" } },
  ],
};

// Eşit Ağırlık (EA): Pzt mat, Salı edebiyat, Çarş tarih, Perş coğrafya. Matematik SAY ile aynı.
// Kaynak: docs/maarif/yazili-kapsam-2026-27.md (MEB 1. dönem konu-soru dağılım tabloları). Edebiyat, tarih ve coğrafya
// için "kesin çıkar" işareti yok: bu derslerin senaryo bazlı soru sayısı elimizde yok.
// Edebiyat'ta TDE2.2 ve TDE4.3 kazanım dosyasında yok; o konuların Cuma testi sorusu kazanıma bağlanamadı.
export const VARSAYILAN_PLAN_EA = {
  ad: "2. yazılıya hazırlık · Eşit Ağırlık",
  sinif: 11,
  alan: "EA",
  baslangic: "2026-12-07",
  yazili: "2027-01-04",
  gunler: ["mat", "edb", "tar", "cog"],
  haftalar: [
    { tatil: [],
      mat: { konu: "Dörtgenler ve özel dörtgenler", tekrar: true, kaz: ["geo-mat-11-2-1", "geo-mat-11-2-2"] },
      edb: { konu: "1. tema \"Bir Diyeceğim Var!\": metin çözümleme ve okuma", tekrar: true, kaz: ["edb-tde-11-1-tde2-3", "edb-tde-11-1-tde2-4"] },
      tar: { konu: "1683–1789 Osmanlı mücadeleleri, Lale Devri, Lizbon ve İstanbul depremleri", tekrar: true, kaz: ["tar-tar-11-1-1", "tar-tar-11-1-2", "tar-tar-11-1-3"] },
      cog: { konu: "Yerleşmelerin mekânsal organizasyonu ve etki alanı", tekrar: true, kaz: ["cog-cog-11-4-1", "cog-cog-11-4-2"] } },
    { tatil: [],
      mat: { konu: "Dışbükey çokgenler: açı, köşegen, alan", kesin: true, kaz: ["geo-mat-11-2-3", "geo-mat-11-2-4"] },
      edb: { konu: "1. tema: yazma çalışması ve tema tekrarı", kaz: ["edb-tde-11-1-tde2-3"] },
      tar: { konu: "Sanayi Devrimi", kaz: ["tar-tar-11-1-4"] },
      cog: { konu: "Tarım ve gıda güvencesi", kaz: ["cog-cog-11-5-1"] } },
    { tatil: [],
      mat: { konu: "Çokgen problemleri", kesin: true, kaz: ["geo-mat-11-2-5"] },
      edb: { konu: "2. tema \"Kültür Yolculuğu\": metin çözümleme ve okuma", kaz: ["edb-tde-11-2-tde2-3", "edb-tde-11-2-tde2-4"] },
      tar: { konu: "Fransız İhtilali", kaz: ["tar-tar-11-2-1"] },
      cog: { konu: "Sürdürülebilir tarım", kaz: ["cog-cog-11-5-2"] } },
    { tatil: [4], // 1 Ocak Cuma resmî tatil
      mat: { konu: "İstatistik (iki değişkenli veri) ve trigonometrik fonksiyonlara giriş", kaz: ["mat-mat-11-1-1", "mat-mat-11-1-2", "mat-mat-11-3-1"] },
      edb: { konu: "2. tema \"Kültür Yolculuğu\": okuma süreci ve iki temanın tekrarı", kaz: ["edb-tde-11-2-tde2-4"] },
      tar: { konu: "1789–1908 Osmanlı'da siyasi, askerî ve idari gelişmeler", kaz: ["tar-tar-11-2-2"] },
      cog: { konu: "Stratejik ve kritik madenler", kaz: ["cog-cog-11-5-3"] } },
    { tekrarHaftasi: true, tatil: [],
      mat: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      edb: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      tar: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" },
      cog: { konu: "Yazılı tekrarı (yazılı gününe göre kaydırılır)" } },
  ],
};

export const CUMA_METNI = "Haftanın 4 dersinden karışık test, sonra kendi eksik kazanımın";

// Alana göre plan: EA için ayar "etut_plani_ea", diğerleri için "etut_plani". Hocanın kaydettiği plan varsa o, yoksa varsayılan.
export async function etutPlani(api, alan = "SAY") {
  const ea = alan === "EA";
  let p = null;
  try { p = await api.ayar(ea ? "etut_plani_ea" : "etut_plani"); } catch { p = null; }
  if (typeof p === "string") { try { p = JSON.parse(p); } catch { p = null; } }
  return p && p.haftalar ? p : ea ? VARSAYILAN_PLAN_EA : VARSAYILAN_PLAN;
}

const haftaBitisi = p => gunEkle(p.baslangic, p.haftalar.length * 7 - 1);
export const planDevamEdiyor = (p, t) => !!p && t >= gunEkle(p.baslangic, -7) && t <= haftaBitisi(p);

// t tarihinin plandaki haftası: {no (0'dan), h, pazartesi} ya da null
export function plandakiHafta(p, t) {
  if (!p || t < p.baslangic || t > haftaBitisi(p)) return null;
  const pzt = haftaBasi(t);
  const no = Math.round((new Date(pzt) - new Date(p.baslangic)) / (7 * 864e5));
  return p.haftalar[no] ? { no, h: p.haftalar[no], pazartesi: pzt } : null;
}

// Bir günün etüt satırı: {ders, konu, kesin, tekrar} | {cuma: true, metin} | {tatil: true} | null (planda yok)
export function gununEtudu(p, t, gunIdx, alan) {
  const hf = plandakiHafta(p, t);
  if (!hf || gunIdx > 4) return null;
  if ((hf.h.tatil || []).includes(gunIdx)) return { tatil: true };
  if (gunIdx === 4) return alan === p.alan ? { cuma: true, metin: hf.h.tekrarHaftasi ? "Yazılı provası: 4 dersten karışık sorular" : CUMA_METNI } : null;
  const ders = p.gunler[gunIdx];
  // Plan Sayısal içinse EA öğrencisi yalnız ortak dersi (matematik) görür
  if (alan !== p.alan && ders !== "mat") return null;
  const k = hf.h[ders];
  return k ? { ders, ...k } : null;
}

// Haftanın kazanımları ders ders (Cuma testi için)
export const haftaKazanimlari = (h, p = VARSAYILAN_PLAN) => Object.fromEntries(p.gunler.filter(d => h[d] && h[d].kaz).map(d => [d, h[d].kaz]));

// Plan tablosu (öğrenci Programım ve hoca Yol haritası). alan: öğrencinin alanı (hoca için null: hepsi)
// cumaDugmesi: hoca için her haftaya "Cuma testini hazırla" düğmesi (data-cuma="hafta no")
export function planHtml(p, t, { alan = null, cumaDugmesi = false, etiket = "" } = {}) {
  const hf = plandakiHafta(p, t), basladi = t >= p.baslangic;
  const ea = alan && alan !== p.alan;
  const kisaTarih = d => trTarih(d);
  const haftalar = p.haftalar.map((h, no) => {
    const pzt = gunEkle(p.baslangic, no * 7), simdi = hf && hf.no === no, gecti = t > gunEkle(pzt, 6);
    const satirlar = [0, 1, 2, 3, 4].map(i => {
      const e = gununEtudu(p, gunEkle(pzt, i), i, alan || p.alan);
      if (!e) return "";
      const ne = e.tatil ? `<span class="muted">Tatil, etüt yok</span>` : e.cuma ? esc(e.metin)
        : `<b>${esc(dersAdi(e.ders))}</b> · ${esc(e.konu)}${e.kesin ? ` <span class="pill g" title="MEB tablosunun her senaryosunda var">kesin çıkar</span>` : ""}${e.tekrar ? ` <span class="pill n">tekrar</span>` : ""}`;
      return `<div class="etut-satir${simdi && gunEkle(pzt, i) === t ? " bugun" : ""}"><span class="etut-gun">${GUNLER[i].slice(0, 3)}</span><span>${ne}</span></div>`;
    }).join("");
    return `<div class="etut-hafta${simdi ? " simdi" : ""}${gecti ? " gecti" : ""}"><div class="bar"><b>${no + 1}. hafta <span class="muted small">${kisaTarih(pzt)} – ${kisaTarih(gunEkle(pzt, 4))}</span></b>${simdi ? `<span class="pill a">bu hafta</span>` : ""}${cumaDugmesi && !h.tekrarHaftasi ? `<button class="btn ghost sm" data-cuma="${no}">Cuma testini hazırla</button>` : ""}</div>${satirlar}</div>`;
  }).join("");
  return `<div class="panel"><div class="bar"><h2>${etiket ? esc(etiket) + " · " : ""}Etüt planı: ${esc(p.ad)}</h2><span class="pill a">Yazılılar ${kisaTarih(p.yazili)}'tan itibaren</span></div>
    ${basladi ? "" : `<p class="small">Plan <b>${trTarih(p.baslangic)} Pazartesi</b> akşam etüdünde başlıyor.</p>`}
    ${ea ? `<p class="small muted">Bu plan ${p.alan === "EA" ? "Eşit Ağırlık" : "Sayısal"} dersleri için. Yalnız Pazartesi matematik etüdü senin için de geçerli.</p>` : ""}
    <div class="etut-plan">${haftalar}</div>
    <p class="small muted">"Kesin çıkar": MEB yazılı tablosunda her senaryoda çıkan konu. Cuma: haftanın 4 dersinden karışık test; yanlışların deftere düşer.</p></div>`;
}

// ---- Hocanın düzenlemesi (hoca/etut.js) ----
// Plan ayarda saklanır: SAY → "etut_plani", EA → "etut_plani_ea". Biçim VARSAYILAN_PLAN ile aynı:
// gunler = Pzt–Perş derslerinin anahtarları (plan geneli); her hafta {tatil:[gün no], tekrarHaftasi?, <ders>: {konu, kaz?, kesin?, tekrar?}}.
export const planAnahtari = alan => alan === "EA" ? "etut_plani_ea" : "etut_plani";
export const varsayilanPlan = alan => JSON.parse(JSON.stringify(alan === "EA" ? VARSAYILAN_PLAN_EA : VARSAYILAN_PLAN));
export async function etutPlaniKaydet(api, alan, plan) {
  const p = JSON.parse(JSON.stringify(plan));
  p.alan = alan === "EA" ? "EA" : "SAY";
  p.haftalar = p.haftalar.map(h => ({ ...h, tatil: [...new Set(h.tatil || [])].filter(g => g >= 0 && g <= 4).sort() }));
  await api.ayarKaydet(planAnahtari(alan), p);
  return p;
}
