// Hatalı sorular (hoca): öğrenci bildirimleri ve teslimlerden kendiliğinden çıkan şüpheli sorular tek listede.
// Hoca tek dokunuşla: "Cevap aslında X" (anahtarı düzeltir; geçmiş teslimlerin sonucu ve defter de düzelir),
// "Soruyu kaldır" (soru silinmez; ödev/test seçimlerine bir daha girmez), "Sorun yok" (bildirimi kapatır).
// Bildiren öğrencilere sonuç bildirimi gider. Öğrenci düğmesi: ../lib/hatali.js. Tablo: migration 0017.
import { esc, dersAdi, SIKLAR, trTarih } from "../core/util.js";
import { toast, onayla, bos, pill, $$ } from "../core/ui.js";
import { soruKirp, soruBuyutBagla } from "../lib/soruGorsel.js";
import { HATA_NEDENLERI } from "../lib/hatali.js";
import { sayfaBaslik } from "./ortak.js";

// Otomatik şüphe eşikleri (tek yer)
export const SUPHE = {
  enAzCozen: 4,      // soruyu en az bu kadar öğrenci işaretlemiş (boş bırakan sayılmaz)
  ayniYanlis: 0.6,   // çözenlerin en az bu oranı aynı "yanlış" şıkkı seçmiş
  iyiPay: 0.5,       // o şıkkı seçenlerin en az bu oranı sınıf ortalamasının üstündeyse "güçlü şüphe"
  enAzSoru: 20,      // öğrencinin genel doğru oranı en az bu kadar soruyla ölçülür
};

// Teslimlerden: öğrenci başarısı, soru başına şık dağılımı, şüpheliler
export function supheliHesapla(satirlar, isaretli = new Set()) {
  const teslim = satirlar.filter(s => s.teslim && s.anahtar);
  // Öğrencinin genel doğru oranı (ödev + deneme), sınıf ortalaması
  const ogr = {};
  for (const s of teslim) {
    const o = ogr[s.ogrenci_id] || (ogr[s.ogrenci_id] = { d: 0, n: 0 });
    o.d += Number(s.dogru) || 0;
    o.n += (Number(s.dogru) || 0) + (Number(s.yanlis) || 0) + (Number(s.bos) || 0);
  }
  const olculen = Object.entries(ogr).filter(([, o]) => o.n >= SUPHE.enAzSoru);
  const ort = olculen.length ? olculen.reduce((t, [, o]) => t + o.d / o.n, 0) / olculen.length : null;
  const iyi = new Set(olculen.filter(([, o]) => ort != null && o.d / o.n > ort).map(([id]) => id));

  // Soru başına: anahtar ve şık dağılımı
  const dag = {}; // soru_id → {anahtar, siklar: {A: [ogrenci_id]}, bos: n}
  for (const s of teslim) {
    for (const [id, a] of Object.entries(s.anahtar)) {
      if (!a) continue;
      const q = dag[id] || (dag[id] = { anahtar: a, siklar: {}, bos: 0 });
      q.anahtar = a; // en son teslimdeki anahtar (düzeltmeden sonra hepsi aynı)
      const v = s.cevaplar && s.cevaplar[id];
      if (v) (q.siklar[v] || (q.siklar[v] = [])).push(s.ogrenci_id); else q.bos++;
    }
  }
  const supheli = [];
  for (const [id, q] of Object.entries(dag)) {
    if (isaretli.has(id)) continue;
    const cozen = Object.values(q.siklar).reduce((t, l) => t + l.length, 0);
    if (cozen < SUPHE.enAzCozen) continue;
    const [sik, kim] = Object.entries(q.siklar).filter(([k]) => k !== q.anahtar).sort((a, b) => b[1].length - a[1].length)[0] || [];
    if (!sik || kim.length / cozen < SUPHE.ayniYanlis) continue;
    const iyiSay = kim.filter(k => iyi.has(k)).length;
    supheli.push({ soru_id: id, sik, oran: kim.length / cozen, cozen, iyiSay, guclu: iyiSay / kim.length >= SUPHE.iyiPay });
  }
  return { supheli, dag, ort, iyi };
}

async function veriTopla(api) {
  const [bekleyen, satirlar] = await Promise.all([
    api.soruBildirimleri({ durum: "bekliyor" }),
    api.odevOgrencileri({}).catch(() => []),
  ]);
  // Önce şüpheliler bulunur, sonra yalnız onların işaretine bakılır (bütün bankayı taramak 5-12 saniye sürüyordu, 12h-v80)
  const h = supheliHesapla(satirlar), idler = h.supheli.map(s => s.soru_id);
  const isaretli = new Set((idler.length ? await api.soruIsaretleri({ idler }).catch(() => []) : []).filter(s => s.kaldirildi || s.denetlendi).map(s => s.id));
  return { bekleyen, ...h, supheli: h.supheli.filter(s => !isaretli.has(s.soru_id)) };
}

// Panodaki rozet için: bekleyen bildirimli soru + şüpheli soru sayısı (aynı soru bir kez)
export async function hataliSayisi(api) {
  try {
    const V = await veriTopla(api);
    return new Set([...V.bekleyen.map(b => b.soru_id), ...V.supheli.map(s => s.soru_id)]).size;
  } catch (e) { console.warn("Hatalı soru sayısı okunamadı", e); return 0; }
}

const SONUC_METNI = {
  anahtar: "Bildirdiğin soru düzeltildi, teşekkürler.",
  kaldir: "Bildirdiğin soru bankadan kaldırıldı, teşekkürler.",
  tamam: "Bildirdiğin soruya hocan baktı: soruda hata bulunmadı. Yine de teşekkürler.",
};

export async function hataliEkrani(el, params, ctx) {
  const { api } = ctx;
  const V = await veriTopla(api);
  // Liste: bildirimli sorular (çok bildirilen önce), sonra güçlü şüpheliler, sonra diğer şüpheliler
  const kalem = new Map();
  for (const b of V.bekleyen) {
    const k = kalem.get(b.soru_id) || { soru_id: b.soru_id, bildirim: [], supheli: null };
    k.bildirim.push(b); kalem.set(b.soru_id, k);
  }
  for (const s of V.supheli) {
    const k = kalem.get(s.soru_id) || { soru_id: s.soru_id, bildirim: [], supheli: null };
    k.supheli = s; kalem.set(s.soru_id, k);
  }
  const liste = [...kalem.values()].sort((a, b) =>
    b.bildirim.length - a.bildirim.length || (b.supheli?.guclu ? 1 : 0) - (a.supheli?.guclu ? 1 : 0) || (b.supheli?.oran || 0) - (a.supheli?.oran || 0));
  const idler = liste.map(k => k.soru_id);
  const [sorular, anahtar, ogrenciler] = await Promise.all([
    idler.length ? api.sorular({ idler }) : [],
    idler.length ? api.soruAnahtari(idler).catch(() => ({})) : {},
    api.kullanicilar({ rol: "ogrenci" }).catch(() => []),
  ]);
  if (ctx.gecerli && !ctx.gecerli()) return;
  const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
  const ad = Object.fromEntries(ogrenciler.map(o => [o.id, o.ad]));
  const kisa = id => (ad[id] || "Öğrenci").split(" ")[0];

  const kart = k => {
    const s = sm[k.soru_id] || { id: k.soru_id };
    const cev = anahtar[k.soru_id] || null;
    const d = V.dag[k.soru_id];
    const sec = SIKLAR.slice(0, s.secenek || 5);
    const dagilim = d ? sec.map(x => {
      const n = (d.siklar[x] || []).length;
      const renk = x === cev ? "g" : k.supheli && x === k.supheli.sik ? "b" : "n";
      return `<span class="pill ${renk}" title="${esc((d.siklar[x] || []).map(kisa).join(", "))}">${x}: ${n}</span>`;
    }).join(" ") + (d.bos ? ` <span class="pill n">Boş: ${d.bos}</span>` : "") : `<span class="small muted">Henüz teslimde çözülmemiş.</span>`;
    const nedenler = k.bildirim.map(b => `<li><b>${esc(HATA_NEDENLERI[b.neden] || b.neden)}</b> — ${esc(kisa(b.ogrenci_id))}, ${esc(trTarih(b.tarih))}${b.not ? `: “${esc(b.not)}”` : ""}</li>`).join("");
    const etiket = [
      k.bildirim.length ? pill(`${k.bildirim.length} bildirim`, "b") : "",
      k.supheli ? pill(k.supheli.guclu ? "Güçlü şüphe" : "Şüpheli", k.supheli.guclu ? "b" : "m") : "",
    ].join(" ");
    const islem = ctx.salt ? "" : `
      <div class="small muted">Cevap aslında:</div>
      <div class="opts" role="group" aria-label="Doğru cevap">${sec.map(x => `<button type="button" class="opt" data-duzelt="${x}" aria-pressed="${x === cev}" ${x === cev ? "disabled" : ""}>${x}</button>`).join("")}</div>
      <div class="row-gap"><button type="button" class="btn ghost sm" data-kaldir>Soruyu kaldır</button><button type="button" class="btn good sm" data-tamam>Sorun yok</button></div>`;
    return `<div class="soru-kart" data-soru="${esc(k.soru_id)}">
      <div class="row-gap">${etiket}</div>
      <div class="small muted">${esc(dersAdi(s.ders))}${s.sinav ? " · " + esc(s.sinav) : ""}${s.kitap ? " · " + esc(s.kitap) + (s.sira ? " #" + esc(s.sira) : "") : ""}</div>
      ${soruKirp(s)}
      <div>Bankadaki cevap: <b>${esc(cev || "yok")}</b>${k.supheli ? ` <span class="small muted">· çözen ${k.supheli.cozen} öğrenciden ${Math.round(k.supheli.oran * k.supheli.cozen)} kişi ${esc(k.supheli.sik)} dedi${k.supheli.iyiSay ? `, ${k.supheli.iyiSay} kişi sınıf ortalamasının üstünde` : ""}</span>` : ""}</div>
      <div class="row-gap">${dagilim}</div>
      ${nedenler ? `<ul class="small sade-liste">${nedenler}</ul>` : ""}
      ${islem}
    </div>`;
  };

  el.innerHTML = sayfaBaslik("Hatalı sorular") + `<div class="panel">
    <p class="small muted">Öğrencilerin bildirdiği ve şüpheli sorular. Şüpheli: en az ${SUPHE.enAzCozen} kişi çözmüş, %${Math.round(SUPHE.ayniYanlis * 100)}'i aynı “yanlış” şıkkı seçmiş. Doğru şıkkı biliyorsanız ona dokunun.</p>
    ${liste.length ? `<div class="soru-liste">${liste.map(kart).join("")}</div>` : bos("Bekleyen bildirim ya da şüpheli soru yok.")}
  </div>`;
  soruBuyutBagla(el, sm);
  if (ctx.salt) return;

  const yenile = () => hataliEkrani(el, params, ctx);
  const bildir = async (k, durum, metin) => {
    const kapanan = await api.soruBildirimKapat(k.soru_id, durum);
    const alicilar = [...new Set(kapanan.map(b => b.ogrenci_id))];
    for (const alici_id of alicilar) {
      await api.bildirimGonder({ alici_id, baslik: "Bildirdiğin soru", metin }).catch(e => console.warn("Bildirim gönderilemedi", e));
    }
    return alicilar.length;
  };
  $$("[data-soru]", el).forEach(kartEl => {
    const k = kalem.get(kartEl.dataset.soru);
    const kilit = v => kartEl.querySelectorAll("button").forEach(b => { b.disabled = v; });
    const is = async f => { kilit(true); try { if ((await f()) === false) { kilit(false); return; } yenile(); } catch (e) { kilit(false); toast(e.message || "Yapılamadı."); } };
    kartEl.querySelectorAll("[data-duzelt]").forEach(b => b.onclick = () => is(async () => {
      const x = b.dataset.duzelt;
      if (!(await onayla(`Doğru cevap ${x} olarak düzeltilsin mi? Bu soruyu çözenlerin sonucu ve defteri de düzelir.`, `Cevap ${x}`))) return false;
      const r = await api.soruAnahtarDuzelt(k.soru_id, x);
      const n = await bildir(k, "duzeltildi", SONUC_METNI.anahtar);
      toast(`Cevap ${x} yapıldı. ${r.teslim || 0} teslim yeniden hesaplandı${n ? `, ${n} öğrenciye haber verildi` : ""}.`, 4000);
    }));
    kartEl.querySelector("[data-kaldir]").onclick = () => is(async () => {
      await api.soruKaldir(k.soru_id, true);
      const n = await bildir(k, "duzeltildi", SONUC_METNI.kaldir);
      toast(`Soru kaldırıldı; bir daha ödevlere girmez${n ? `. ${n} öğrenciye haber verildi` : ""}.`, 4000);
    });
    kartEl.querySelector("[data-tamam]").onclick = () => is(async () => {
      await api.soruDenetlendi(k.soru_id);
      const n = await bildir(k, "reddedildi", SONUC_METNI.tamam);
      toast(`Kapatıldı${n ? `; ${n} öğrenciye haber verildi` : ""}.`);
    });
  });
}
