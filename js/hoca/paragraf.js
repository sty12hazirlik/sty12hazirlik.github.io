// Sabah paragraf testi (hoca): tek tuşla bugünün 20 paragraf sorusunu tüm sınıfa ödev olarak verir;
// sınıf ve öğrenci grafikleri. Ortak mantık (seçim, analiz, panel): ../lib/paragraf.js
// Çalar saat (ayar "sabah_paragraf") açıksa testi sunucu verir (supabase/functions/zamanli); bu düğme yedektir
// ve kutuda bugünün durumu yazar.
import { esc, bugun, trTarih } from "../core/util.js";
import { toast, onayla, $ } from "../core/ui.js";
import { sinifVerisi, sinifOdeviAlir } from "./ortak.js";
import { PARAGRAF_ADET, paragrafKazanimi, paragrafOdeviMi, odevGunu, paragrafSec, paragrafOdevi, paragrafAnalizi, paragrafPaneli, paragrafVerisi } from "../lib/paragraf.js";
import { otoAyar, sabahGunu, trSimdi } from "../lib/zamanliSecim.js";
import { adres } from "../core/router.js";

// Bugünün paragraf testini hazırla ve yayınla (ek onay penceresi yok; aynı gün ikinci kez basılırsa uyarır)
export async function paragrafTestiVer(ctx, yenile) {
  const { api } = ctx, t = bugun();
  try {
    toast("Paragraf soruları seçiliyor…");
    const [V, kazL, odevler] = await Promise.all([sinifVerisi(api), api.kazanimlar({ ders: "tr" }), api.odevler()]);
    const alanlar = V.ogrenciler.filter(sinifOdeviAlir); // 12. sınıf öğrencisi sınıf ödevi almaz
    if (!alanlar.length) { toast("Öğrenci yok."); return; }
    const kazlar = kazL.filter(paragrafKazanimi);
    if (!kazlar.length) { toast("Paragraf kazanımları bulunamadı."); return; }
    const bugunku = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === t);
    if (bugunku.length && !(await onayla(`Bugün (${trTarih(t)}) için zaten ${bugunku.length} sabah paragraf testi verilmiş. Yine de yenisi verilsin mi?`, "Yine de ver", "Vazgeç"))) return;
    // Paragraf kazanımlarının soruları tek istekte; kaldırılanlar aynı anda (12h-v49)
    const [havuz, kaldirilan] = await Promise.all([api.sorular({ kazanim_idler: kazlar.map(k => k.id) }).catch(() => []),
      api.kaldirilanSorular().catch(() => [])]); // hatalı diye kaldırılan sorular da seçilmez
    const verilen = new Set([...odevler.flatMap(o => o.soru_idler || []), ...kaldirilan]);
    const { sorular, notlar } = paragrafSec(havuz, verilen, PARAGRAF_ADET);
    if (!sorular.length) { toast("Bankada daha önce verilmemiş paragraf sorusu kalmadı.", 5000); return; }
    const o = await api.odevKaydet(paragrafOdevi(t, sorular, alanlar.map(x => x.id), { sira: bugunku.length }));
    let bildirimHata = "";
    try {
      const b = { baslik: "Sabah paragraf testi", metin: `${sorular.length} paragraf sorusu. “Ödevler” sayfasından çöz.` };
      if (alanlar.length === V.ogrenciler.length) await api.bildirimGonder({ ...b, alici_id: "*" });
      else for (const x of alanlar) await api.bildirimGonder({ ...b, alici_id: x.id });
    }
    catch (err) { bildirimHata = " Bildirim gönderilemedi: " + err.message; }
    toast(sorular.length < PARAGRAF_ADET
      ? `${sorular.length} soru verildi (${PARAGRAF_ADET} istenmişti; bankada yeni soru yetmedi).${bildirimHata}`
      : `Sabah paragraf testi ${alanlar.length} öğrenciye verildi (${sorular.length} soru).${bildirimHata}`, sorular.length < PARAGRAF_ADET || bildirimHata ? 6000 : 3500);
    if (notlar.length) console.info("Paragraf seçimi:", notlar.join(" "));
    if (yenile) yenile(o);
  } catch (err) { toast("Paragraf testi verilemedi: " + err.message, 5000); }
}

// Tek tuşlu kutu (Bugün ekranında kullanılır). Mesul (salt okur) göremez.
// Durum satırı (data-paragraf-durum) paragrafTusuBagla içinde doldurulur: çalar saat ve bugünkü test.
export function paragrafTusu(ctx, yenile) {
  if (ctx.salt) return "";
  return `<div class="panel paragraf-tus"><div class="bar"><div><h2>Sabah paragraf testi</h2><span class="small muted" data-paragraf-durum>${PARAGRAF_ADET} karışık paragraf sorusu, bütün sınıfa; daha önce verilmiş soru gelmez.</span></div>
    <button class="btn" data-paragraf-ver>Bugünün paragraf testini hazırla ve yayınla</button></div></div>`;
}
const saatOf = ts => { try { return new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }); } catch { return ""; } };
// Bugünün durumu: {metin, verildi}
export async function paragrafDurumu(api) {
  const { gun: t, saat } = trSimdi();
  const [ham, odevler] = await Promise.all([api.ayar("sabah_paragraf").catch(() => null), api.odevler().catch(() => [])]);
  const a = otoAyar("sabah_paragraf", ham), g = sabahGunu(a, t);
  const bugunku = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === t)
    .sort((x, y) => String(x.olusturma || "").localeCompare(String(y.olusturma || "")));
  if (bugunku.length) {
    const o = bugunku[0], s = saatOf(o.olusturma);
    return { verildi: true, metin: `Bugünkü test${s ? " " + s + "'te" : ""} verildi${o.plan && o.plan.oto ? " (çalar saat)" : " (elle)"}.${bugunku.length > 1 ? ` Bugün ${bugunku.length} test var.` : ""}` };
  }
  if (!a.acik) return { verildi: false, metin: "Çalar saat kapalı: testi bu düğmeyle verin ya da Ayarlar'dan açın." };
  if (!g.ver) return { verildi: false, metin: g.kapali ? "Çalar saat bugün için kapatıldı." : "Bugün paragraf günü değil (çalar saat açık)." };
  if (saat < a.saat) return { verildi: false, metin: `Çalar saat açık: bugünkü test ${a.saat}'de kendiliğinden verilecek.` };
  return { verildi: false, metin: `Çalar saat açık ama bugünkü test henüz verilmedi (saat ${a.saat}). Birkaç dakika içinde gelmezse bu düğmeyle verin.` };
}
export function paragrafTusuBagla(kok, ctx, yenile) {
  const b = $("[data-paragraf-ver]", kok), d = $("[data-paragraf-durum]", kok);
  if (d) paragrafDurumu(ctx.api).then(x => {
    if (!d.isConnected) return;
    d.innerHTML = `${esc(x.metin)} <a href="${adres("ayarlar")}">Çalar saat ayarı</a>${x.verildi ? ` · <a href="${adres("bildirim")}">Çözmeyenlere hatırlat</a>` : ""}`;
    if (b && x.verildi) { b.textContent = "Yine de yeni test ver"; b.classList.add("ghost"); }
  }).catch(() => {});
  if (b) b.onclick = async () => { b.disabled = true; await paragrafTestiVer(ctx, yenile); b.disabled = false; };
}

// Sınıf / öğrenci grafikleri (Ödevler sekmesi)
export async function paragrafGrafikPaneli(kutu, ctx, secili = "") {
  const { api } = ctx;
  const [V, P] = await Promise.all([sinifVerisi(api), paragrafVerisi(api)]);
  if (!ctx.gecerli()) return;
  const ogr = V.ogrenciler.find(o => o.id === secili) || null;
  const A = paragrafAnalizi(P.odevler, P.satirlar, P.sm, ogr ? ogr.id : null);
  const sec = `<label class="row-gap small">Göster <select id="paragrafOgr" aria-label="Öğrenci seç"><option value="">Bütün sınıf</option>${V.ogrenciler.map(o => `<option value="${esc(o.id)}" ${ogr && ogr.id === o.id ? "selected" : ""}>${esc(o.ad)}</option>`).join("")}</select></label>`;
  kutu.innerHTML = paragrafPaneli(A, P.kaz, { ogrenci: ogr ? ogr.ad : null, ek: sec });
  $("#paragrafOgr", kutu).onchange = e => paragrafGrafikPaneli(kutu, ctx, e.target.value);
}
