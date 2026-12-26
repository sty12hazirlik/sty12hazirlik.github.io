// Hazır denemeler (migration 0022): yayınevinin konu denemeleri ve yaprak testleri, kitaptaki hâliyle bütün olarak verilir.
// Soruları havuza karışmaz (Ödev ver, Kendin çalış ve otomatik işler görmez); öğrenci yalnız kendisine verilince görür.
// Telefonda: odev satırı (plan.tur 'hazir', plan.hazir = id). Kâğıtta: kâğıt deneme (cevap anahtarı hazır, optik ya da uygulama).
// Mesul (ctx.salt) yalnız görür.
import { esc, trTarih, dersAdi, bugun, f1, haftaBasi, gunEkle } from "../core/util.js";
import { toast, pencere, bos, pill, yukleniyor, $, $$ } from "../core/ui.js";
import { yonlen, adres } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, secenekler, sinifOdeviAlir, ogrenciKutulari as kutular } from "./ortak.js";

const TUR = { deneme: ["Deneme", "a"], yaprak: ["Yaprak test", "n"] };
const net = s => (Number(s.dogru) || 0) - (Number(s.yanlis) || 0) / 4;
const kagitAdi = h => `${h.kitap} · ${h.ad}`.slice(0, 120);
const varsayilanSure = h => h.sure_dk || (h.tur === "deneme" ? Math.max(10, Math.round((h.soru_idler || []).length * 1.5)) : "");

export async function hazirEkrani(el, params, ctx) {
  const { api } = ctx;
  el.innerHTML = sayfaBaslik("Hazır denemeler") + yukleniyor();
  let liste, odevler, satirlar, kagit, V;
  try {
    [liste, odevler, satirlar, kagit, V] = await Promise.all([
      api.hazirDenemeler(), api.odevler(), api.odevOgrencileri({}), api.denemeler().catch(() => []), sinifVerisi(api)]);
  } catch (err) { el.innerHTML = sayfaBaslik("Hazır denemeler") + `<div class="panel">${bos(err.message)}</div>`; return; }
  if (!ctx.gecerli()) return;
  if (!liste.length) {
    el.innerHTML = sayfaBaslik("Hazır denemeler") + `<div class="panel"><p>Henüz hazır deneme yüklenmedi.</p>
      <p class="small muted">Yayınevi denemeleri ve yaprak testleri kitap kitap burada; öğrenci yalnız siz verince görür.</p></div>`;
    return;
  }

  // Verilenler: telefonda (odev.plan.hazir) ve kâğıtta (deneme adı = kitap · deneme adı)
  const tel = {};
  for (const o of odevler) if (o.plan && o.plan.tur === "hazir" && o.plan.hazir) (tel[o.plan.hazir] ||= []).push(o);
  const kagitAd = new Map(kagit.map(d => [d.ad, d]));
  const satirOf = id => satirlar.filter(s => s.odev_id === id);
  const ozet = h => {
    const l = (tel[h.id] || []).flatMap(o => satirOf(o.id));
    const t = l.filter(s => s.teslim);
    return { verildi: (tel[h.id] || []).length > 0, kagit: kagitAd.get(kagitAdi(h)), teslim: t.length, kisi: l.length, ort: t.length ? t.reduce((a, s) => a + net(s), 0) / t.length : null };
  };

  // Seçim: yayınevi → kitap
  const yayinlar = [...new Set(liste.map(h => h.yayin))];
  const yayin = yayinlar.includes(params.yayin) ? params.yayin : yayinlar[0];
  const kitaplar = [...new Map(liste.filter(h => h.yayin === yayin).map(h => [h.kitap_kod, h])).values()];
  const kod = kitaplar.some(k => k.kitap_kod === params.kitap) ? params.kitap : kitaplar[0].kitap_kod;
  const kitapSirasi = liste.filter(h => h.kitap_kod === kod).sort((a, b) => a.sira - b.sira);
  const k0 = kitapSirasi[0];

  // Konular: denemenin sorularının kazanımlarından
  const [sorular, kazL] = await Promise.all([
    api.sorular({ idler: kitapSirasi.flatMap(h => h.soru_idler || []) }).catch(() => []),
    api.kazanimlar({}).catch(() => [])]);
  if (!ctx.gecerli()) return;
  const KZ = Object.fromEntries(kazL.map(k => [k.id, k])), SM = Object.fromEntries(sorular.map(q => [q.id, q]));
  const konular = h => [...new Set((h.soru_idler || []).map(id => SM[id]).filter(Boolean)
    .map(q => (KZ[q.kazanim_id] && KZ[q.kazanim_id].konu) || null).filter(Boolean))];

  // Hocanın planı: her denemeye bir hafta (plan_tarih). Plan varsa liste plana göre, yoksa kitap sırasıyla.
  const planli = kitapSirasi.some(h => h.plan_tarih);
  const gorunum = params.sira === "kitap" || !planli ? "kitap" : "plan";
  const denemeler = gorunum === "kitap" ? kitapSirasi
    : [...kitapSirasi].sort((a, b) => (a.plan_tarih || "9999").localeCompare(b.plan_tarih || "9999") || a.sira - b.sira);
  const buHafta = haftaBasi(), verilmedi = h => { const z = ozet(h); return !z.verildi && !z.kagit; };
  const haftaMetni = t => { const b = haftaBasi(t); return `${trTarih(b)} – ${trTarih(gunEkle(b, 6))}`; };
  const bu = kitapSirasi.filter(h => h.plan_tarih && haftaBasi(h.plan_tarih) === buHafta);
  const sira = planli
    ? kitapSirasi.filter(h => h.plan_tarih && haftaBasi(h.plan_tarih) >= buHafta && verilmedi(h)).sort((a, b) => a.plan_tarih.localeCompare(b.plan_tarih))[0]
    : kitapSirasi.find(verilmedi);

  const satirHtml = h => {
    const z = ozet(h), n = (h.soru_idler || []).length, kl = konular(h);
    const durum = z.verildi
      ? `${pill("Verildi", "g")}<br><span class="small muted">${z.teslim}/${z.kisi} teslim${z.ort != null ? ` · ort. ${f1(z.ort)} net` : ""}</span>`
      : z.kagit ? `${pill("Kâğıtta verildi", "g")}<br><span class="small muted">${esc(trTarih(z.kagit.tarih))}</span>` : `<span class="small muted">Verilmedi</span>`;
    const sonuc = z.verildi ? (tel[h.id] || []).map(o => `<a class="btn ghost sm" href="${adres("odev-detay", { id: o.id })}">Sonuç${(tel[h.id] || []).length > 1 ? " · " + esc(trTarih(o.olusturma)) : ""}</a>`).join(" ")
      : z.kagit ? `<a class="btn ghost sm" href="${adres("denemeler")}">Sonuçlar</a>` : "";
    const hafta = ctx.salt
      ? (h.plan_tarih ? `<span class="small">${esc(haftaMetni(h.plan_tarih))}</span>` : `<span class="small muted">Plan yok</span>`)
      : `<label class="small">Hafta<input type="date" data-plan="${esc(h.id)}" value="${esc(h.plan_tarih || "")}" title="Bu denemeyi hangi hafta vereceksiniz? O haftadan bir gün seçin."></label>
         ${h.plan_tarih ? `<br><span class="small muted">${esc(haftaMetni(h.plan_tarih))}</span>` : ""}`;
    return `<tr${sira && sira.id === h.id ? ' class="vurgu"' : ""}>
      <td><b>${esc(h.ad)}</b>${h.plan_tarih && haftaBasi(h.plan_tarih) === buHafta ? " " + pill("Bu hafta", "a") : ""}
        <br><span class="small">${kl.length ? "Konular: " + esc(kl.join(", ")) : `<span class="muted">Konular girilmemiş</span>`}</span>
        <br><span class="small muted">${pill(...TUR[h.tur] || TUR.deneme)} Kitapta ${h.sira}. ${h.tur === "yaprak" ? "test" : "deneme"} · ${n} soru${h.sure_dk ? ` · ${h.sure_dk} dk` : ""}${h.acik_uclu ? ` · ${h.acik_uclu} açık uçlu (kâğıtta)` : ""}</span></td>
      <td>${hafta}</td>
      <td>${durum}</td>
      <td class="row-gap">${sonuc}${ctx.salt || !n ? "" : `<button class="btn sm" data-tel="${esc(h.id)}">Telefonda ver</button><button class="btn ghost sm" data-kagit="${esc(h.id)}">Kâğıtta ver</button>`}</td>
    </tr>`;
  };

  el.innerHTML = sayfaBaslik("Hazır denemeler") + `
    <div class="panel">
      <p class="small muted">Kitaptaki hâliyle verilir, ödev havuzuna karışmaz; öğrenci yalnız siz verince görür.</p>
      <div class="row-gap">
        <label class="f">Yayınevi<select id="hyayin">${secenekler(yayinlar.map(y => [y, y]), yayin)}</select></label>
        <label class="f">Kitap<select id="hkitap">${secenekler(kitaplar.map(k => [k.kitap_kod, k.kitap]), kod)}</select></label>
      </div>
    </div>
    <div class="panel">
      <div class="bar"><b>${esc(k0.kitap)}</b><span class="small muted">${k0.sinif ? k0.sinif + ". sınıf · " : ""}${esc(k0.ders === "karma" ? "Karma" : dersAdi(k0.ders))} · ${kitapSirasi.length} ${k0.tur === "yaprak" ? "test" : "deneme"}</span></div>
      <p class="small">${bu.length ? `Bu hafta: <b>${bu.map(h => esc(h.ad)).join(", ")}</b>` : planli ? "Bu haftaya planlanmış deneme yok." : ""}
        ${sira && !bu.includes(sira) ? `${bu.length || planli ? " · " : ""}Sıradaki: <b>${esc(sira.ad)}</b>${sira.plan_tarih ? ` (${esc(haftaMetni(sira.plan_tarih))})` : ""}` : kitapSirasi.every(h => !verilmedi(h)) ? pill("Hepsi verildi", "g") : ""}</p>
      ${ctx.salt ? "" : `<p class="small muted">“Hafta” kutusunda seçtiğiniz gün, telefonda verirken açılış günü olur.</p>`}
      ${planli ? `<div class="row-gap small">Sıralama: <button class="btn ghost sm" data-gor="plan" aria-pressed="${gorunum === "plan"}">Benim planım</button><button class="btn ghost sm" data-gor="kitap" aria-pressed="${gorunum === "kitap"}">Kitap sırası</button></div>` : ""}
      <div class="scroll"><table><tbody>${denemeler.map(satirHtml).join("")}</tbody></table></div>
    </div>`;

  const git = (y, k, ek = {}) => yonlen("hazir", { yayin: y, ...(k ? { kitap: k } : {}), ...ek });
  $("#hyayin", el).onchange = e => git(e.target.value);
  $("#hkitap", el).onchange = e => git(yayin, e.target.value);
  $$("[data-gor]", el).forEach(b => b.onclick = () => git(yayin, kod, b.dataset.gor === "kitap" ? { sira: "kitap" } : {}));
  const bul = id => liste.find(h => h.id === id);
  $$("[data-plan]", el).forEach(g => g.onchange = async () => {
    try { await api.hazirDenemePlanla({ id: g.dataset.plan, plan_tarih: g.value || null }); toast(g.value ? `Plan: ${haftaMetni(g.value)} haftası.` : "Plan kaldırıldı."); hazirEkrani(el, params, ctx); }
    catch (err) { toast(err.message); }
  });
  $$("[data-tel]", el).forEach(b => b.onclick = () => telefondaVer(ctx, bul(b.dataset.tel), V, () => hazirEkrani(el, params, ctx)));
  $$("[data-kagit]", el).forEach(b => b.onclick = () => kagittaVer(ctx, bul(b.dataset.kagit), V, () => hazirEkrani(el, params, ctx)));
}

const ogrenciKutulari = V => kutular(V.ogrenciler);

async function bildir(api, idler, baslik, metin) {
  for (const id of idler) await api.bildirimGonder({ alici_id: id, baslik, metin }).catch(() => {});
}

// Telefonda: süreli deneme (ya da süresiz yaprak test) olarak ödev
function telefondaVer(ctx, h, V, yenile) {
  const { api } = ctx, n = h.soru_idler.length;
  pencere(`<h2>Telefonda ver</h2>
    <p><b>${esc(h.ad)}</b><br><span class="small muted">${esc(h.kitap)} · ${n} soru</span></p>
    ${h.acik_uclu ? `<p class="small">${pill("Not", "m")} ${h.acik_uclu} açık uçlu soru telefonda yok; onları kâğıtta çözdürün.</p>` : ""}
    <div class="row-gap">
      <label class="f">Süre (dakika)<input type="number" id="hsure" min="1" max="400" value="${esc(varsayilanSure(h))}" placeholder="Süresiz"></label>
      <label class="f">Açılış günü<input type="date" id="hbas" value="${h.plan_tarih && h.plan_tarih > bugun() ? esc(h.plan_tarih) : bugun()}" min="${bugun()}"></label>
      <label class="f">Son gün (isteğe bağlı)<input type="date" id="hson" min="${bugun()}"></label>
    </div>
    ${ogrenciKutulari(V)}
    <label class="row-gap small"><input type="checkbox" id="hbildir" checked> Öğrencilere bildirim gönder</label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Ver</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const ogr = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      if (!ogr.length) { toast("En az bir öğrenci seçin."); return; }
      const sure = Math.round(Number($("#hsure", p).value)) || null;
      if (sure != null && (sure < 1 || sure > 400)) { toast("Süre 1–400 dakika olmalı."); return; }
      const baslangic = $("#hbas", p).value || null, son_tarih = $("#hson", p).value || null;
      if (son_tarih && baslangic && son_tarih < baslangic) { toast("Son gün açılış gününden önce olamaz."); return; }
      e.target.disabled = true;
      try {
        await api.odevKaydet({
          ad: `${h.ad} · ${h.yayin}`.slice(0, 100), aciklama: `${h.kitap} · ${n} soru${sure ? ` · ${sure} dk` : ""}`.slice(0, 400),
          soru_idler: h.soru_idler, son_tarih, baslangic: baslangic && baslangic > bugun() ? baslangic : null, durum: "acik",
          tur: sure ? "deneme" : "odev", sure_dk: sure,
          plan: { tur: "hazir", hazir: h.id, kitap_kod: h.kitap_kod, sira: h.sira },
          ogrenci_idler: ogr,
        });
        if ($("#hbildir", p).checked) {
          const gun = baslangic && baslangic > bugun() ? `${trTarih(baslangic)} günü açılır. ` : "";
          await bildir(api, ogr, `Yeni ${h.tur === "yaprak" ? "test" : "deneme"}: ${h.ad}`, `${gun}${n} soru${sure ? `, ${sure} dakika` : ""}. “${sure ? "Denemeler" : "Ödevler"}” sayfasından çöz.`);
        }
        kapat(); toast(`${ogr.length} öğrenciye verildi.`); yenile();
      } catch (err) { toast(err.message, 4000); e.target.disabled = false; }
    };
  });
}

// Kâğıtta: kâğıt deneme (cevap anahtarı ve kazanımlar hazır). Öğrenci cevabı uygulamaya girer ya da optik okutulur.
function kagittaVer(ctx, h, V, yenile) {
  const { api } = ctx, n = h.soru_idler.length;
  pencere(`<h2>Kâğıtta ver</h2>
    <p><b>${esc(h.ad)}</b><br><span class="small muted">${esc(h.kitap)} · ${n} soru</span></p>
    <p class="small">Kitaptan basıp dağıtın; öğrenci cevaplarını girer ya da optiği okutursunuz. Sonuç karneye, yanlışlar deftere düşer.</p>
    <label class="f">Tarih<input type="date" id="ktarih" value="${bugun()}"></label>
    ${ogrenciKutulari(V)}
    <label class="row-gap small"><input type="checkbox" id="kbildir" checked> Seçili öğrencilere bildirim gönder</label>
    <div class="row-gap sona"><button class="btn ghost" data-v>Vazgeç</button><button class="btn" data-y>Kâğıt denemeyi aç</button></div>`, (p, kapat) => {
    $("[data-v]", p).onclick = kapat;
    $("[data-y]", p).onclick = async e => {
      const ogr = $$("[data-ogr]", p).filter(c => c.checked).map(c => c.dataset.ogr);
      const secSinif = [...new Set(V.ogrenciler.filter(o => ogr.includes(o.id)).map(o => Number(o.sinif)))];
      e.target.disabled = true;
      try {
        const [sorular, anahtar] = await Promise.all([api.sorular({ idler: h.soru_idler }), api.soruAnahtari(h.soru_idler)]);
        const sm = Object.fromEntries(sorular.map(s => [s.id, s]));
        const liste = h.soru_idler.map((id, i) => ({ no: i + 1, ders: (sm[id] && sm[id].ders) || h.ders, kazanim_id: (sm[id] && sm[id].kazanim_id) || null, ans: anahtar[id] || null }));
        const d = await api.denemeKaydet({ ad: kagitAdi(h), yayin: h.yayin, tur: "brans", tarih: $("#ktarih", p).value || bugun(), sinif: secSinif.length === 1 ? secSinif[0] : 11, yontem: "ikisi", durum: "acik", sorular: liste });
        if ($("#kbildir", p).checked) {
          await bildir(api, ogr, "Yeni deneme: " + h.ad, `${trTarih(d.tarih)} tarihli kâğıt deneme. Cevaplarını uygulamadan gönder ya da optiğini hocana ver.`);
        }
        kapat(); toast("Kâğıt deneme açıldı."); yenile();
      } catch (err) { toast(err.message, 4000); e.target.disabled = false; }
    };
  });
}
