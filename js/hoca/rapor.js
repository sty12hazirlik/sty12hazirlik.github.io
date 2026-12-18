// Veli raporu (toplu): ay seçilince bütün öğrencilerin raporu tek ekranda küçük önizlemelerle hazır.
// Her rapor: öğrenci + ay → A4 sayfa (canvas) → PDF. Hocanın notu (isteğe bağlı) ayarda saklanır: veli_notu_<öğrenci>_<ay>.
// "Hepsini indir": tek PDF (her öğrenci bir sayfa). Her raporda "WhatsApp'ta paylaş": telefonda paylaş menüsü PDF'le açılır,
// olmazsa PDF iner. OBP gösterilmez (karar: şimdilik yok).
import { esc, f1, bugun, trTarih, dersAdi, sirala, AYLAR, tarihten } from "../core/util.js";
import { dersOrtalamalari, yilOrtalamasi } from "../core/net.js";
import { toast, bos, $, $$, pencere, GRAFIK_RENKLERI } from "../core/ui.js";
import { pdfYap, indir, onizlemeler } from "../lib/kitapcik.js";
import { sinifVerisi, sayfaBaslik, secenekler, netSerileri, defterSayac, turAdi, alanAdi } from "./ortak.js";
import { kaynakEtiketi, KAYNAKLAR } from "../core/sonuclar.js";
import { paragrafOdeviMi, paragrafAnalizi, odevGunu } from "../lib/paragraf.js";

const S = { ay: bugun().slice(0, 7) };
const W = 1240, H = 1754, M = 80;
const YAZI = "Inter, 'Segoe UI', Arial, sans-serif";
const RENKLER = GRAFIK_RENKLERI;
const R = { ink: "#1b2533", muted: "#5a6575", line: "#e1e6ed", soft: "#f5f7fa", accent: "#2563a6", good: "#1b7442", mid: "#855a00", bad: "#b3312a" };
const notAnahtari = (o, ay) => `veli_notu_${o}_${ay}`;
const dosyaAdi = (o, ay) => `veli-raporu-${(o.kullanici_adi || o.ad || "ogrenci").toLocaleLowerCase("tr-TR").replace(/[^a-z0-9çğıöşü]+/gi, "-")}-${ay}.pdf`;

function aylar() {
  const l = [], d = tarihten(bugun()); d.setDate(1);
  for (let i = 0; i < 8; i++) { l.push([d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), AYLAR[d.getMonth()] + " " + d.getFullYear()]); d.setMonth(d.getMonth() - 1); }
  return l;
}
const ayAdi = ay => { const [y, m] = ay.split("-").map(Number); return AYLAR[m - 1] + " " + y; };

// PDF'i paylaş (telefonda WhatsApp dahil paylaş menüsü); paylaşılamazsa indir
async function paylas(blob, ad, o, ay) {
  blob = await blob;
  const f = new File([blob], ad, { type: "application/pdf" });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: `${o.ad} · ${ayAdi(ay)} veli raporu`, text: `${o.ad} · ${ayAdi(ay)} aylık raporu` }); return "paylasildi"; }
    catch (e) { if (e && e.name === "AbortError") return "vazgecildi"; }
  }
  await indir(blob, ad);
  return "indi";
}

export async function raporEkrani(el, params, ctx) {
  const { api, salt } = ctx;
  if (params.ay && /^\d{4}-\d{2}$/.test(params.ay)) S.ay = params.ay;
  const [V, kontrol] = await Promise.all([
    sinifVerisi(api, ["denemeler", "cevaplar", "defter", "okul", "gunluk", "sonuclar"]),
    api.defterKontrol({}).catch(() => []),
  ]);
  if (!ctx.gecerli()) return;
  const ogr = params.ogr ? V.ogrenciler.filter(o => o.id === params.ogr) : V.ogrenciler;
  const notlar = Object.fromEntries(await Promise.all(ogr.map(async o => [o.id, (await api.ayar(notAnahtari(o.id, S.ay)).catch(() => "")) || ""])));
  if (!ctx.gecerli()) return;

  el.innerHTML = sayfaBaslik("Veli raporu", ogr.length ? `<button class="btn" id="hepsi">Hepsini indir</button>` : "") + `
    <div class="panel">
      <div class="bar"><label class="f">Ay<select id="ay">${secenekler(aylar(), S.ay)}</select></label>
        ${params.ogr ? `<a class="btn ghost sm" href="#/rapor">Bütün öğrenciler</a>` : ""}</div>
      <p class="small muted">Her öğrenciye bir A4 sayfa. Not isteğe bağlı, kendiliğinden kaydedilir. <b>WhatsApp'ta paylaş</b> telefonda PDF'i gönderir, bilgisayarda indirir.</p>
    </div>
    ${ogr.length ? `<div class="rapor-izgara" id="raporlar">${ogr.map(o => `
      <article class="rapor-kart" data-o="${o.id}" aria-label="${esc(o.ad)} raporu">
        <div class="kart-baslik"><h3>${esc(o.ad)}</h3><span class="pill n">${esc(alanAdi(o.alan))}</span></div>
        <div class="yer iskelet" aria-hidden="true"><i class="b"></i><i></i><i class="k"></i></div>
        ${salt ? (notlar[o.id] ? `<p class="small"><b>Hocanın notu:</b> ${esc(notlar[o.id])}</p>` : "")
          : `<label class="f">Hocanın notu (isteğe bağlı)<textarea data-not maxlength="700" placeholder="Ör. Paragraf netinde artış var; problemlere ağırlık vermeli.">${esc(notlar[o.id])}</textarea></label>`}
        <div class="eylemler"><button class="btn ghost sm" data-paylas disabled>WhatsApp'ta paylaş</button><button class="btn sade sm" data-indir disabled>İndir</button></div>
      </article>`).join("")}</div>` : bos("Sınıfta öğrenci yok. Öğrenciler sayfasından hesap açın.")}`;

  $("#ay", el).onchange = e => { S.ay = e.target.value; raporEkrani(el, params.ogr ? { ogr: params.ogr } : {}, ctx); };
  if (!ogr.length) return;

  const sayfalar = {};
  const ciz = async o => {
    const kart = el.querySelector(`[data-o="${o.id}"]`); if (!kart) return;
    const not = salt ? notlar[o.id] : $("[data-not]", kart).value.trim();
    sayfalar[o.id] = await raporCiz(o, S.ay, V, kontrol, not);
    if (!ctx.gecerli()) return;
    const yer = kart.querySelector(".yer, img");
    const img = document.createElement("img");
    img.src = onizlemeler([sayfalar[o.id]], 360)[0]; img.alt = `${o.ad} · ${ayAdi(S.ay)} veli raporu önizlemesi`; img.tabIndex = 0;
    img.onclick = img.onkeydown = e => { if (e.type === "keydown" && e.key !== "Enter") return; buyukOnizleme(o, sayfalar[o.id]); };
    yer.replaceWith(img);
    $$("[data-paylas], [data-indir]", kart).forEach(b => b.disabled = false);
  };
  // Sırayla çiz (telefonda donmasın)
  for (const o of ogr) { if (!ctx.gecerli()) return; await ciz(o); await new Promise(r => setTimeout(r, 0)); }

  const notKaydet = async (o, kart) => {
    const t = $("[data-not]", kart); if (!t) return;
    const v = t.value.trim();
    if (v === (notlar[o.id] || "")) return;
    try { await api.ayarKaydet(notAnahtari(o.id, S.ay), v); notlar[o.id] = v; await ciz(o); toast("Not kaydedildi.", "tamam"); }
    catch (e) { toast(e.message || e, "hata"); }
  };
  for (const o of ogr) {
    const kart = el.querySelector(`[data-o="${o.id}"]`);
    const t = $("[data-not]", kart);
    if (t) t.onchange = () => notKaydet(o, kart);
    $("[data-paylas]", kart).onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      try {
        await notKaydet(o, kart);
        const sonuc = await paylas(pdfYap([sayfalar[o.id]]), dosyaAdi(o, S.ay), o, S.ay);
        if (sonuc === "indi") toast("PDF indirildi. WhatsApp'ta sohbete dosya olarak ekleyip gönderin.");
      } catch (err) { toast(err.message || err, "hata"); }
      b.disabled = false;
    };
    $("[data-indir]", kart).onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      try { await notKaydet(o, kart); await indir(pdfYap([sayfalar[o.id]]), dosyaAdi(o, S.ay)); }
      catch (err) { toast(err.message || err, "hata"); }
      b.disabled = false;
    };
  }
  $("#hepsi", el).onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Hazırlanıyor…";
    try {
      for (const o of ogr) { const kart = el.querySelector(`[data-o="${o.id}"]`); await notKaydet(o, kart); }
      const l = ogr.map(o => sayfalar[o.id]).filter(Boolean);
      await indir(pdfYap(l), `veli-raporlari-${S.ay}.pdf`);
      toast(`${l.length} rapor tek PDF'te indirildi.`, "tamam");
    } catch (err) { toast(err.message || err, "hata"); }
    b.disabled = false; b.textContent = "Hepsini indir";
  };
}

function buyukOnizleme(o, sayfa) {
  pencere(`<div class="bar"><h2>${esc(o.ad)} · ${esc(ayAdi(S.ay))}</h2><button class="btn ghost sm" data-k>Kapat</button></div>
    <div class="rapor-onizleme"><img src="${onizlemeler([sayfa], 760)[0]}" alt="${esc(o.ad)} veli raporu"></div>`, (k, kapat) => { k.querySelector("[data-k]").onclick = kapat; });
}

// ---------- Çizim ----------
const RAPOR_KAYNAK = { kagit: "Kâğıt deneme", uygulama: "Pazar denemesi (uygulamada)", yayin: "Yayın denemesi" };
// Grafikte nokta: daire kâğıt, elmas uygulama (Pazar), kare yayın (KAYNAKLAR ile aynı)
function isaret(c, kaynak, x, y, r = 8) {
  const sekil = (KAYNAKLAR[kaynak] || KAYNAKLAR.kagit).sekil;
  c.beginPath();
  if (sekil === "kare") c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  else if (sekil === "elmas") { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
  else c.arc(x, y, r, 0, 7);
}
function satirlaraBol(c, metin, gen) {
  const sat = [];
  for (const par of String(metin || "").split(/\n/)) {
    let s = "";
    for (const k of par.split(/\s+/)) { const t = s ? s + " " + k : k; if (c.measureText(t).width > gen && s) { sat.push(s); s = k; } else s = t; }
    sat.push(s);
  }
  return sat;
}
function yuvarlak(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// Ödev teslimi (sabah paragraf testleri hariç) ve sabah paragraf özeti: ayın bugüne kadar süresi dolmuş işleri
function odevOzeti(o, ay, V) {
  const om = Object.fromEntries((V.odevler || []).map(x => [x.id, x]));
  const bg = bugun();
  const satirlar = (V.odevSatir || []).filter(s => s.ogrenci_id === o.id && om[s.odev_id]);
  const ayda = s => { const od = om[s.odev_id], g = paragrafOdeviMi(od) ? odevGunu(od) : String(od.son_tarih || "").slice(0, 10); return g && g.slice(0, 7) === ay && g <= bg; };
  const normal = satirlar.filter(s => !paragrafOdeviMi(om[s.odev_id]) && ayda(s));
  const parSat = satirlar.filter(s => paragrafOdeviMi(om[s.odev_id]) && ayda(s));
  const A = paragrafAnalizi(parSat.map(s => om[s.odev_id]), parSat, {}, o.id);
  const benNet = A.gunler.map(g => g.benNet).filter(v => v != null);
  return {
    odev: { verilen: normal.length, teslim: normal.filter(s => s.teslim).length },
    paragraf: { verilen: parSat.length, teslim: parSat.filter(s => s.teslim).length, dogru: A.dogruOran, ortNet: benNet.length ? benNet.reduce((a, b) => a + b, 0) / benNet.length : null, sn: A.ortSn, netler: benNet },
  };
}

export async function raporCiz(o, ay, V, kontrol, hocaNotu) {
  try { await document.fonts.load(`600 30px Inter`); } catch { /* yazı tipi yoksa Arial */ }
  const [yil, aySayi] = ay.split("-").map(Number), ayYazi = AYLAR[aySayi - 1] + " " + yil;
  const ayIci = t => t && t.slice(0, 7) === ay;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  // Başlık: beyaz zemin, mavi şerit
  c.fillStyle = R.accent; c.fillRect(0, 0, W, 12);
  c.textBaseline = "alphabetic";
  c.fillStyle = R.accent; c.font = `600 22px ${YAZI}`; c.fillText("HEDEF SINIFI · AYLIK VELİ RAPORU", M, 72);
  c.fillStyle = R.ink; c.font = `600 44px ${YAZI}`; c.fillText(o.ad, M, 128);
  c.fillStyle = R.muted; c.font = `24px ${YAZI}`; c.fillText(`${alanAdi(o.alan)} · ${o.sinif || 11}. sınıf`, M, 166);
  c.textAlign = "right"; c.fillStyle = R.ink; c.font = `600 32px ${YAZI}`; c.fillText(ayYazi, W - M, 128); c.textAlign = "left";
  c.fillStyle = R.line; c.fillRect(M, 196, W - 2 * M, 2);
  let y = 252;
  const baslik = t => { c.fillStyle = R.ink; c.font = `600 28px ${YAZI}`; c.fillText(t, M, y); y += 44; };
  const yazi = (t, x = M, renk = R.ink, font = `22px ${YAZI}`) => { c.fillStyle = renk; c.font = font; c.fillText(t, x, y); };

  // 1) Netler grafiği (son 3 ay, seçili ay vurgulu) — kâğıt ●, Pazar ◆, yayın ■
  baslik("Deneme netleri");
  const seriler = netSerileri(o.id, V);
  const bas = (() => { const d = new Date(yil, aySayi - 3, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); })();
  const turler = Object.keys(seriler).filter(t => seriler[t].some(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay)).slice(0, 4);
  const gx = M, gy = y + 10, gw = W - 2 * M, gh = 300;
  if (turler.length) {
    const noktalar = turler.flatMap(t => seriler[t].filter(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay));
    const tarihler = [...new Set(noktalar.map(x => x.tarih))].sort();
    const ymax = Math.max(10, ...noktalar.map(x => x.net)) * 1.15;
    const X = t => gx + 50 + (gw - 70) * (tarihler.length > 1 ? tarihler.indexOf(t) / (tarihler.length - 1) : 0.5), Y = v => gy + gh - 40 - (gh - 70) * Math.max(0, v) / ymax;
    // Lejant (türler)
    let lx = gx; c.font = `20px ${YAZI}`;
    turler.forEach((t, i) => { c.fillStyle = RENKLER[i]; c.fillRect(lx, gy - 16, 26, 5); c.fillStyle = R.ink; c.fillText(turAdi(t), lx + 36, gy - 8); lx += 60 + c.measureText(turAdi(t)).width; });
    c.strokeStyle = "#eef1f5"; c.lineWidth = 1; c.font = `18px ${YAZI}`; c.fillStyle = R.muted;
    for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; c.beginPath(); c.moveTo(gx + 50, Y(v)); c.lineTo(gx + gw - 20, Y(v)); c.stroke(); c.textAlign = "right"; c.fillText(String(Math.round(v)), gx + 40, Y(v) + 6); }
    c.textAlign = "center";
    const adim = Math.ceil(tarihler.length / 8);
    tarihler.forEach((t, i) => { if (i % adim === 0 || i === tarihler.length - 1) { c.fillStyle = ayIci(t) ? R.ink : R.muted; c.fillText(trTarih(t), X(t), gy + gh - 8); } });
    c.textAlign = "left";
    turler.forEach((t, i) => {
      const l = seriler[t].filter(x => x.tarih.slice(0, 7) >= bas && x.tarih.slice(0, 7) <= ay);
      c.strokeStyle = RENKLER[i]; c.lineWidth = 4; c.lineJoin = "round"; c.beginPath(); l.forEach((p, j) => { j ? c.lineTo(X(p.tarih), Y(p.net)) : c.moveTo(X(p.tarih), Y(p.net)); }); c.stroke();
      l.forEach(p => { c.fillStyle = ayIci(p.tarih) ? RENKLER[i] : "#fff"; c.strokeStyle = RENKLER[i]; c.lineWidth = 3; isaret(c, p.kaynak, X(p.tarih), Y(p.net)); c.fill(); c.stroke(); });
    });
    y = gy + gh + 28;
    // Kaynak işaretleri (birden çok kaynak varsa)
    const kaynaklar = [...new Set(noktalar.map(p => p.kaynak))];
    if (kaynaklar.length > 1 || kaynaklar[0] !== "kagit") {
      let x = M; c.font = `19px ${YAZI}`;
      for (const k of kaynaklar) { c.fillStyle = R.muted; c.strokeStyle = R.muted; c.lineWidth = 2; isaret(c, k, x + 8, y - 7, 7); c.fill(); const t = RAPOR_KAYNAK[k]; c.fillText(t, x + 24, y); x += 44 + c.measureText(t).width; }
      y += 38;
    }
    // Bu ayın denemeleri (yayın denemelerinde Türkiye sırası)
    const buAy = sirala(turler.flatMap(t => seriler[t]).filter(x => ayIci(x.tarih)), "tarih");
    if (buAy.length) {
      for (const x of buAy.slice(0, 5)) {
        const sira = x.kaynak === "yayin" && x.siralama ? ` · Türkiye ${Number(x.siralama).toLocaleString("tr-TR")}.${x.katilimci ? " / " + Number(x.katilimci).toLocaleString("tr-TR") : ""}` : "";
        yazi(`${trTarih(x.tarih)} · ${x.ad}${x.kaynak === "kagit" ? "" : " (" + kaynakEtiketi(x) + ")"}${sira}`, M, R.ink, `21px ${YAZI}`);
        c.textAlign = "right"; yazi(`${f1(x.net)} net`, W - M, R.accent, `600 21px ${YAZI}`); c.textAlign = "left"; y += 32;
      }
      if (buAy.length > 5) { yazi(`ve ${buAy.length - 5} deneme daha`, M, R.muted, `19px ${YAZI}`); y += 30; }
    } else { yazi("Bu ay girilmiş deneme yok.", M, R.muted); y += 32; }
    const yayinSay = buAy.filter(x => x.kaynak === "yayin").length;
    if (yayinSay) { yazi(`Bu ay ${yayinSay} yayın denemesine girdi.`, M, R.muted, `19px ${YAZI}`); y += 30; }
  } else { yazi("Bu dönemde deneme sonucu yok.", M, R.muted); y += 40; }
  y += 22;

  // 2) Ödev ve sabah paragraf testi (yan yana iki kutu)
  baslik("Ödevler ve sabah paragraf testi");
  const oz = odevOzeti(o, ay, V);
  const kutuW = (W - 2 * M - 24) / 2, kutuH = 132;
  const kutu = (x, ust, buyuk, alt, renk) => {
    c.fillStyle = R.soft; yuvarlak(c, x, y - 30, kutuW, kutuH, 14); c.fill();
    c.fillStyle = R.muted; c.font = `20px ${YAZI}`; c.fillText(ust, x + 24, y + 4);
    c.fillStyle = renk; c.font = `600 40px ${YAZI}`; c.fillText(buyuk, x + 24, y + 54);
    c.fillStyle = R.ink; c.font = `19px ${YAZI}`; c.fillText(alt, x + 24, y + 86);
  };
  const oran = (a, b) => b ? Math.round(a / b * 100) : null;
  const renk = p => p == null ? R.muted : p >= 80 ? R.good : p >= 50 ? R.mid : R.bad;
  const op = oran(oz.odev.teslim, oz.odev.verilen), pp = oran(oz.paragraf.teslim, oz.paragraf.verilen);
  kutu(M, "Ödev teslimi", op == null ? "–" : "%" + op, oz.odev.verilen ? `${oz.odev.verilen} ödevden ${oz.odev.teslim} tanesi teslim` : "Bu ay ödev yok", renk(op));
  const P = oz.paragraf;
  kutu(M + kutuW + 24, "Sabah paragraf testi", pp == null ? "–" : "%" + pp,
    P.verilen ? `${P.verilen} testten ${P.teslim} çözüldü${P.ortNet != null ? ` · ort. ${f1(P.ortNet)} net` : ""}${P.sn != null ? ` · ${Math.round(P.sn)} sn/soru` : ""}` : "Bu ay sabah testi yok", renk(pp));
  y += kutuH + 18;

  // 3) Soru defteri
  baslik("Soru defteri");
  const defter = V.defter.filter(f => f.ogrenci_id === o.id);
  const c2 = defterSayac(defter);
  const yeni = defter.filter(f => ayIci(f.olusturma)).length, anladi = defter.filter(f => ayIci(f.anladim_tarih)).length;
  const kutular = [["Yeniden çöz", c2.yeniden, R.accent], ["Çözemedim", c2.cozemedim, R.bad], ["Soruldu", c2.soruldu, R.mid], ["Anladım", c2.anladim, R.good], ["Kalıcı", c2.kalici, R.good]];
  const kw = (W - 2 * M - 4 * 16) / 5;
  kutular.forEach(([a, n, r], i) => { const x = M + i * (kw + 16); c.fillStyle = R.soft; yuvarlak(c, x, y - 30, kw, 92, 12); c.fill(); c.fillStyle = r; c.font = `600 36px ${YAZI}`; c.textAlign = "center"; c.fillText(String(n), x + kw / 2, y + 16); c.fillStyle = R.muted; c.font = `19px ${YAZI}`; c.fillText(a, x + kw / 2, y + 46); c.textAlign = "left"; });
  y += 92;
  yazi(`Bu ay deftere ${yeni} soru eklendi, ${anladi} soru “anladım” oldu.`, M, R.ink, `21px ${YAZI}`); y += 52;

  // 4) Okul notları (OBP gösterilmez)
  baslik("Okul notları");
  const notlar = V.okul.filter(n => n.ogrenci_id === o.id);
  const ort = dersOrtalamalari(notlar), yo = yilOrtalamasi(ort);
  const buAyNot = sirala(notlar.filter(n => ayIci(n.tarih)), "tarih");
  const dersler = Object.keys(ort);
  if (dersler.length) {
    const sw = (W - 2 * M) / 4;
    dersler.slice(0, 8).forEach((d, i) => { const x = M + (i % 4) * sw, yy = y + Math.floor(i / 4) * 38; const v = Object.values(ort[d]); const a = v.reduce((p, q) => p + q, 0) / v.length; c.fillStyle = R.muted; c.font = `21px ${YAZI}`; c.fillText(dersAdi(d), x, yy); c.fillStyle = a < 50 ? R.bad : R.ink; c.font = `600 21px ${YAZI}`; c.fillText(f1(a), x + 150, yy); });
    y += Math.ceil(Math.min(8, dersler.length) / 4) * 38 + 4;
    yazi(`Yıl ortalaması ${f1(yo)}`, M, R.ink, `600 21px ${YAZI}`); y += 32;
    if (buAyNot.length) {
      c.font = `19px ${YAZI}`;
      for (const s of satirlaraBol(c, "Bu ay: " + buAyNot.slice(0, 10).map(n => `${dersAdi(n.ders)} ${n.tur === "yazili" ? "yazılı" : n.tur} ${n.puan}`).join(" · "), W - 2 * M).slice(0, 2)) { yazi(s, M, R.muted, `19px ${YAZI}`); y += 28; }
    }
  } else { yazi("Okul notu girilmemiş.", M, R.muted); y += 32; }
  y += 22;

  // 5) Devam
  baslik("Devam ve çalışma");
  const gun = V.gunluk.filter(g => g.ogrenci_id === o.id && ayIci(g.tarih));
  if (gun.length) {
    const yuz = k => Math.round(gun.filter(g => g[k]).length / gun.length * 100);
    const top = gun.reduce((a, g) => a + (Number(g.soru_sayisi) || 0), 0);
    [["Sabah çalışması", yuz("sabah")], ["Öğle çalışması", yuz("ogle")], ["Akşam etüdü", yuz("etut")], ["AYT sorusu", yuz("ayt_soru")]].forEach(([a, p], i) => {
      const x = M + (i % 2) * ((W - 2 * M) / 2), yy = y + Math.floor(i / 2) * 42;
      c.fillStyle = R.muted; c.font = `21px ${YAZI}`; c.fillText(a, x, yy);
      c.fillStyle = "#eef1f5"; yuvarlak(c, x + 210, yy - 16, 220, 14, 7); c.fill(); c.fillStyle = renk(p); if (p) { yuvarlak(c, x + 210, yy - 16, Math.max(14, 220 * p / 100), 14, 7); c.fill(); }
      c.fillStyle = R.ink; c.fillText("%" + p, x + 446, yy);
    });
    y += 90;
    const kk = kontrol.filter(k => k.ogrenci_id === o.id && ayIci(k.hafta));
    yazi(`${gun.length} günlük kayıt · toplam ${top} soru (günde ort. ${Math.round(top / gun.length)})${kk.length ? ` · defter kontrolü: ${kk.filter(k => k.yd === "tam").length}/${kk.length} hafta tam` : ""}`, M, R.ink, `21px ${YAZI}`); y += 48;
  } else { yazi("Bu ay günlük takip kaydı yok.", M, R.muted); y += 48; }

  // 6) Hocanın notu (varsa)
  if (hocaNotu && y < H - 170) {
    baslik("Hocanın notu");
    c.font = `22px ${YAZI}`; c.fillStyle = R.ink;
    for (const s of satirlaraBol(c, hocaNotu, W - 2 * M)) { if (y > H - 110) break; c.fillText(s, M, y); y += 32; }
  }

  c.fillStyle = R.line; c.fillRect(M, H - 86, W - 2 * M, 2);
  c.fillStyle = R.muted; c.font = `18px ${YAZI}`; c.textAlign = "center";
  c.fillText(`STY 12 Hazırlık · ${trTarih(bugun(), true)} tarihinde hazırlandı · Bu rapor yalnız veli içindir.`, W / 2, H - 50);
  c.textAlign = "left";
  return cv;
}
