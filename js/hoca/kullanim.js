// Uygulama kullanımı, hoca tarafı: kim ne kadar çalıştı, ne kadar boş açık bıraktı, kaç soru çözdü.
// Veri: api.kullanim (öğrenci telefonunun saydığı süre, core/kullanim.js) + api.odevOgrencileri (teslim edilen sorular).
// "Çalıştı": ekran açıkken son 60 sn içinde dokunma/yazma/kaydırma olan süre. "Boş açık": açık ama dokunulmayan süre.
import { esc, isoTarih, gunEkle, trTarih, tarihten } from "../core/util.js";
import { pill, bos } from "../core/ui.js";
import { adres } from "../core/router.js";
import { kopyaIzi } from "./odev.js";

const EKRAN_AD = { bugun: "Bugün", odev: "Ödevler", kendin: "Kendin çalış", defter: "Soru defteri", karne: "Karne", deneme: "Deneme",
  ekle: "Soru ekle", kitapcik: "Kitapçık", calisma: "Çalışmam", program: "Program", moral: "Söz ve moral", bildirim: "Bildirimler", rehber: "Rehber" };
const OLCUM_BASI = "2026-12-07"; // süre ölçümü bu gün başladı; öncesi için "Açmadı" denmez
const GUN_KISA = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const BOS_UYARI_DK = 15; // boş açık süre bundan fazla ve çalışılandan uzunsa işaretlenir

export const sureYaz = sn => {
  const dk = Math.round((sn || 0) / 60);
  if (!dk) return sn > 0 ? "<1 dk" : "–";
  return dk < 60 ? `${dk} dk` : `${Math.floor(dk / 60)} sa${dk % 60 ? " " + (dk % 60) + " dk" : ""}`;
};
const teslimGunu = s => s.teslim ? isoTarih(new Date(s.teslim)) : null;

// Teslim edilen sorular: {ogrenci_id → {gun → {test, soru, cevapli, dogru, yanlis}}}
function teslimOzeti(satirlar) {
  const m = {};
  for (const s of satirlar || []) {
    const g = teslimGunu(s); if (!g) continue;
    const cev = s.cevaplar || {}, isaretli = Object.values(cev).filter(v => v).length;
    const d = s.dogru ?? 0, y = s.yanlis ?? 0, b = s.bos ?? 0;
    const x = ((m[s.ogrenci_id] ||= {})[g] ||= { test: 0, soru: 0, cevapli: 0, dogru: 0, yanlis: 0 });
    x.test += 1; x.soru += (d + y + b) || Object.keys(cev).length; x.cevapli += s.dogru != null ? d + y : isaretli; x.dogru += d; x.yanlis += y;
  }
  return m;
}

const durumPili = (k, gun, teslimVar) => {
  if (!k || !k.acik_sn) return gun < OLCUM_BASI ? "" : teslimVar ? "" : pill("Açmadı", "b");
  const bosSn = k.acik_sn - k.aktif_sn;
  if (bosSn >= BOS_UYARI_DK * 60 && bosSn > k.aktif_sn) return pill("Çoğu boş açık", "m");
  return "";
};
const soruMetni = t => t ? `${t.cevapli} soru çözdü (${t.dogru} D · ${t.yanlis} Y)${t.test > 1 ? ` · ${t.test} test` : ""}` : "teslim yok";

// Bugün panosu (H2): tek satırlık özet + katlanır ayrıntı (öğrenci öğrenci). Tablo yoksa null.
//   → { metin: "sınıf toplamı 2 sa · en çok Ahmet 40 dk · 3 kişi açmadı", ayrinti: "<div class=tasks>…" }
export async function kullanimGunOzeti(api, ogrenciler, gun, odevSatir) {
  const [kl, satir] = await Promise.all([
    api.kullanim({ bas: gun, son: gun }).catch(() => null),
    odevSatir ? Promise.resolve(odevSatir) : api.odevOgrencileri({}).catch(() => []),
  ]);
  if (kl == null || !ogrenciler.length) return null;
  const km = Object.fromEntries(kl.map(k => [k.ogrenci_id, k])), tm = teslimOzeti(satir);
  const l = [...ogrenciler].sort((a, b) => ((km[b.id]?.aktif_sn || 0) - (km[a.id]?.aktif_sn || 0)) || a.ad.localeCompare(b.ad, "tr"));
  const toplam = kl.reduce((a, k) => a + k.aktif_sn, 0);
  const acmayan = gun < OLCUM_BASI ? 0 : ogrenciler.filter(o => !(km[o.id] && km[o.id].acik_sn) && !tm[o.id]?.[gun]).length;
  const enCok = l[0] && km[l[0].id] && km[l[0].id].aktif_sn ? l[0] : null;
  const metin = [toplam ? `sınıf toplamı ${sureYaz(toplam)}` : "bugün kimse çalışmadı", enCok ? `en çok ${esc(enCok.ad)} ${sureYaz(km[enCok.id].aktif_sn)}` : "", acmayan ? `<span class="down">${acmayan} kişi açmadı</span>` : ""].filter(Boolean).join(" · ");
  const satirHtml = o => {
    const k = km[o.id], t = tm[o.id]?.[gun];
    const bosSn = k ? k.acik_sn - k.aktif_sn : 0;
    return `<div class="task"><div class="t"><b><a href="${adres("ogrenci", { id: o.id })}">${esc(o.ad)}</a> ${durumPili(k, gun, !!t)}</b>
      <span class="small">${k ? `Çalıştı <b>${sureYaz(k.aktif_sn)}</b> · boş açık ${sureYaz(bosSn)} · ${k.isaret} cevap işaretledi` : "Süre kaydı yok"}</span>
      <span class="small muted">${soruMetni(t)}</span></div></div>`;
  };
  return { metin, ayrinti: `<div class="tasks">${l.map(satirHtml).join("")}</div>
    <p class="small muted">"Çalıştı": ekran açıkken dokunduğu, yazdığı ya da kaydırdığı süre. "Boş açık": uygulama açık ama 1 dakikadan uzun süre dokunulmamış.</p>` };
}

// Bütün sınıf, seçilen gün (tam panel; eski kullanım)
export async function kullanimGunPaneli(api, ogrenciler, gun, odevSatir) {
  const [kl, satir] = await Promise.all([
    api.kullanim({ bas: gun, son: gun }).catch(() => null),
    odevSatir ? Promise.resolve(odevSatir) : api.odevOgrencileri({}).catch(() => []),
  ]);
  if (kl == null) return ""; // tablo henüz kurulmadıysa panel görünmez
  const km = Object.fromEntries(kl.map(k => [k.ogrenci_id, k])), tm = teslimOzeti(satir);
  const l = [...ogrenciler].sort((a, b) => ((km[b.id]?.aktif_sn || 0) - (km[a.id]?.aktif_sn || 0)) || a.ad.localeCompare(b.ad, "tr"));
  const satirHtml = o => {
    const k = km[o.id], t = tm[o.id]?.[gun];
    const bosSn = k ? k.acik_sn - k.aktif_sn : 0;
    return `<div class="task"><div class="t"><b><a href="${adres("ogrenci", { id: o.id })}">${esc(o.ad)}</a> ${durumPili(k, gun, !!t)}</b>
      <span class="small">${k ? `Çalıştı <b>${sureYaz(k.aktif_sn)}</b> · boş açık ${sureYaz(bosSn)} · ${k.isaret} cevap işaretledi` : "Süre kaydı yok"}</span>
      <span class="small muted">${soruMetni(t)}</span></div></div>`;
  };
  const toplam = kl.reduce((a, k) => a + k.aktif_sn, 0);
  return `<div class="panel"><div class="bar"><h2>Uygulamada geçen süre</h2><span class="small muted">${trTarih(gun)} · sınıf toplamı ${sureYaz(toplam)}</span></div>
    ${ogrenciler.length ? `<div class="tasks">${l.map(satirHtml).join("")}</div>` : bos("Henüz öğrenci yok.")}
    <p class="small muted">"Çalıştı": ekran açıkken dokunduğu, yazdığı ya da kaydırdığı süre. "Boş açık": uygulama açık ama 1 dakikadan uzun süre dokunulmamış.</p></div>`;
}

// Öğrenci detayı: son 7 gün
export async function kullanimOgrenciPaneli(api, o, odevSatir, gunSayisi = 7) {
  const son = isoTarih(new Date()), bas = gunEkle(son, -(gunSayisi - 1));
  const [kl, satir] = await Promise.all([
    api.kullanim({ bas, son, ogrenci_id: o.id }).catch(() => null),
    odevSatir ? Promise.resolve(odevSatir) : api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => []),
  ]);
  if (kl == null) return "";
  const km = Object.fromEntries(kl.map(k => [k.gun, k])), tm = teslimOzeti(satir.filter(s => s.ogrenci_id === o.id))[o.id] || {};
  const gunler = Array.from({ length: gunSayisi }, (_, i) => gunEkle(son, -i));
  const ekran = {};
  for (const k of kl) for (const [e, v] of Object.entries(k.ekran || {})) ekran[e] = (ekran[e] || 0) + v;
  const ekTop = Object.values(ekran).reduce((a, b) => a + b, 0);
  const ekranHtml = ekTop ? Object.entries(ekran).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([e, v]) => `${esc(EKRAN_AD[e] || e)} <b>${sureYaz(v)}</b>`).join(" · ") : "";
  const top = kl.reduce((a, k) => ({ aktif: a.aktif + k.aktif_sn, acik: a.acik + k.acik_sn }), { aktif: 0, acik: 0 });
  const sat = g => {
    const k = km[g], t = tm[g];
    return `<tr><td>${GUN_KISA[tarihten(g).getDay()]} ${trTarih(g)}</td><td class="num">${k ? sureYaz(k.aktif_sn) : "–"}</td><td class="num">${k ? sureYaz(k.acik_sn - k.aktif_sn) : "–"}</td>
      <td class="num">${k ? k.isaret : "–"}</td><td class="num">${t ? `${t.cevapli} <span class="muted small">(${t.dogru} D)</span>` : "–"}</td><td>${g < OLCUM_BASI && !k ? '<span class="small muted">ölçülmüyordu</span>' : durumPili(k, g, !!t)}</td></tr>`;
  };
  return `<div class="panel"><div class="bar"><h2>Uygulamada geçen süre</h2><span class="small muted">Son ${gunSayisi} gün: çalıştı ${sureYaz(top.aktif)} · boş açık ${sureYaz(top.acik - top.aktif)}</span></div>
    <div class="scroll"><table class="kart-tablo"><thead><tr><th>Gün</th><th class="num">Çalıştı</th><th class="num">Boş açık</th><th class="num">İşaretledi</th><th class="num">Çözdü (teslim)</th><th></th></tr></thead>
    <tbody>${gunler.map(sat).join("")}</tbody></table></div>
    ${ekranHtml ? `<p class="small">En çok: ${ekranHtml}</p>` : ""}
    <p class="small muted">"Çalıştı": ekran açıkken dokunduğu, yazdığı ya da kaydırdığı süre. "Boş açık": uygulama açık ama 1 dakikadan uzun süre dokunulmamış. "İşaretledi": ödev ve denemede seçtiği cevap. "Çözdü": o gün teslim ettiği testlerde boş bırakmadığı soru.</p></div>`;
}

// ======================= Öğrenci sayfası: günlük =======================
// Hoca öğrencinin sayfasına girince en üstte: seçilen gün (varsayılan bugün) ne yaptı, kaç soru çözdü, nelerden.
// Kaynaklar: o gün teslim ettiği testler (ödev, sabah paragrafı, Kendin çalış, çıkmış/hazır deneme), yarım
// bıraktığı testler (0025: işaretler sunucuda, guncelleme o gün), kendi girdiği çalışma (calisma), uygulama süresi.
const DERS_KISA = { mat: "Matematik", geo: "Geometri", tr: "Türkçe", fiz: "Fizik", kim: "Kimya", bio: "Biyoloji", tar: "Tarih", cog: "Coğrafya", fel: "Felsefe", din: "Din", edb: "Edebiyat" };
function testTuru(o) {
  const p = o.plan || {};
  if (p.tur === "paragraf") return ["Sabah paragraf", "a"];
  if (p.tur === "serbest") return [p.cikmis ? "Çıkmış sınav" : "Kendin çalış", "g"];
  if (p.tur === "hazir") return ["Hazır deneme", "a"];
  if (p.tur === "kisisel") return ["Kişisel tekrar", "m"];
  if (p.tur === "cuma") return ["Cuma testi", "m"];
  return [o.tur === "deneme" ? "Deneme" : "Ödev", "n"];
}
const gunOf = ts => ts ? isoTarih(new Date(ts)) : null;
const saatOf = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };

export async function gunlukPaneli(api, o, gun, calisma = []) {
  const [odevler, satirlar, kl] = await Promise.all([
    api.odevler().catch(() => []),
    api.odevOgrencileri({ ogrenci_id: o.id }).catch(() => []),
    api.kullanim({ bas: gun, son: gun, ogrenci_id: o.id }).catch(() => []),
  ]);
  const om = Object.fromEntries(odevler.map(x => [x.id, x]));
  const isaretli = s => Object.values(s.cevaplar || {}).filter(Boolean).length;
  const testler = satirlar.filter(s => om[s.odev_id] && (s.teslim ? gunOf(s.teslim) === gun : isaretli(s) > 0 && gunOf(s.guncelleme) === gun))
    .sort((a, b) => String(a.teslim || a.guncelleme).localeCompare(String(b.teslim || b.guncelleme)));
  const cal = calisma.filter(c => c.ogrenci_id === o.id && c.tarih === gun);
  const k = kl.find(x => x.gun === gun);

  let cozdu = 0, dogru = 0;
  const satirHtml = testler.map(s => {
    const od = om[s.odev_id], idler = od.soru_idler || [], n = idler.length, [ta, tr] = testTuru(od);
    const sn = Object.entries(s.sureler || {}).filter(([id]) => idler.includes(id)).reduce((t, [, v]) => t + (Number(v) || 0), 0);
    let ozet;
    if (s.teslim) {
      const d = s.dogru || 0, y = s.yanlis || 0, b = s.bos || 0, top = d + y + b;
      cozdu += d + y; dogru += d;
      ozet = `<b>${d + y}/${n}</b> soru çözdü · <span class="up">${d} D</span> · <span class="down">${y} Y</span> · ${b} boş${top ? ` · <span class="kz ${top && d / top >= 0.75 ? "g" : d / top >= 0.5 ? "m" : "b"}">%${Math.round(d / top * 100)}</span>` : ""}${s.anahtar ? "" : ` <span class="small muted">(cevaplar 10:00'da açılır)</span>`}`;
    } else {
      const m = isaretli(s); cozdu += m;
      ozet = `${pill("Yarım bıraktı", "m")} <b>${m}/${n}</b> soru işaretli, teslim etmedi`;
    }
    const iz = kopyaIzi(s, idler);
    return `<div class="task"><div class="t"><b>${pill(ta, tr)} <a href="${adres("odev-detay", { id: od.id })}">${esc(od.ad)}</a></b>
      <span class="small">${ozet}</span>
      <span class="small muted">${s.teslim ? "Teslim " + saatOf(s.teslim) : "Son işaret " + saatOf(s.guncelleme)}${sn ? ` · uygulamada ${sureYaz(sn)} çözdü` : ""}</span>
      ${iz.length ? `<span class="row-gap small">${iz.join(" ")}</span>` : ""}</div></div>`;
  }).join("");
  const calHtml = cal.map(c => {
    const d = c.dogru || 0, y = c.yanlis || 0; cozdu += d + y; dogru += d;
    return `<div class="task"><div class="t"><b>${pill("Kendi girdi", "n")} ${esc(DERS_KISA[c.ders] || c.ders)}${c.konu ? " · " + esc(c.konu) : ""}</b>
      <span class="small"><b>${d + y}</b> soru · <span class="up">${d} D</span> · <span class="down">${y} Y</span>${c.bos ? ` · ${c.bos} boş` : ""}${c.kaynak ? ` · ${esc(c.kaynak)}` : ""}${c.sure_dk ? ` · ${c.sure_dk} dk` : ""}</span></div></div>`;
  }).join("");

  const onceki = gunEkle(gun, -1), sonraki = gunEkle(gun, 1), bugunMu = gun >= isoTarih(new Date());
  const baslik = `${GUN_KISA[tarihten(gun).getDay()]} ${trTarih(gun)}${bugunMu ? " (bugün)" : ""}`;
  const ozetSatir = cozdu
    ? `<p class="gunluk-ozet"><span class="big">${cozdu}</span> soru çözdü${cozdu ? ` · ${dogru} doğru` : ""} · ${testler.length} test${cal.length ? ` · ${cal.length} kendi girdiği çalışma` : ""}</p>`
    : `<p class="gunluk-ozet"><b>Bu gün çözdüğü soru yok.</b></p>`;
  const sureSatir = k ? `<p class="small">Uygulamada çalıştı <b>${sureYaz(k.aktif_sn)}</b> · boş açık ${sureYaz(k.acik_sn - k.aktif_sn)}${Object.keys(k.ekran || {}).length ? " · en çok: " + Object.entries(k.ekran).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([e, v]) => `${esc(EKRAN_AD[e] || e)} ${sureYaz(v)}`).join(", ") : ""}</p>`
    : `<p class="small muted">${gun < OLCUM_BASI ? "Uygulama süresi bu gün ölçülmüyordu." : "Uygulamayı bu gün açmamış."}</p>`;
  return `<div class="panel gunluk"><div class="bar"><h2>Günlük · ${esc(baslik)}</h2>
      <span class="row-gap"><a class="btn ghost sm" href="${adres("ogrenci", { id: o.id, gun: onceki })}" aria-label="Önceki gün">‹ Önceki</a>${bugunMu ? "" : `<a class="btn ghost sm" href="${adres("ogrenci", { id: o.id, gun: sonraki })}" aria-label="Sonraki gün">Sonraki ›</a><a class="btn ghost sm" href="${adres("ogrenci", { id: o.id })}">Bugün</a>`}</span></div>
    ${ozetSatir}${sureSatir}
    ${testler.length || cal.length ? `<div class="tasks">${satirHtml}${calHtml}</div>` : ""}
    <p class="small muted">"Çözdü": boş bırakmadığı sorular. Kırmızı uyarı kopya izi olabilir (kesin değil).</p></div>`;
}
