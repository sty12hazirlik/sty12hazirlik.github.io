// Çalışmam: uygulama dışında çözdüğü soruları öğrenci kendisi yazar (ör. "Paragraf, 25 soru: 20 D, 4 Y, 1 B").
// Kazanım seçilirse sonuç kazanım analizine de girer (core/analiz.js). Hoca, öğrenci detayında görür.
// Uygulamada çözülenler (paragraf testi, ödev, deneme) buraya kendiliğinden gelir (core/etkinlik.js):
// özetlere, grafiğe ve günlük rutine sayılır, "uygulamadan" diye ayrı görünür, düzenlenip silinmez.
import { simgeYazi } from "../core/simge.js";
import { esc, f1, bugun, gunEkle, haftaBasi, trTarih, gunAdi, tarihten, dersAdi, DERSLER, sirala, grupla } from "../core/util.js";
import { toast, onayla, bos, kutucuk, pill } from "../core/ui.js";
import { kotaKalemleri, gunKalemleri, seriHesapla } from "./rutin.js";
import { uygulamaKayitlari } from "../core/etkinlik.js";

// Alana göre önce gelen dersler; kalanlar arkadan
const ONCE = { SAY: ["mat", "geo", "fiz", "kim", "bio", "tr"], EA: ["mat", "geo", "tr", "edb", "tar", "cog"] };
const DERS_ANAHTAR = "12h-calisma-ders";

// Form durumu ekran yeniden çizilince kaybolmasın
const F = { tarih: null, ders: null, kazanim_id: "", duz: null, gorev: null, konu: "" }; // konu: günlük rutin düğmesi/adresinden gelen konu // duz: düzenlenen kaydın id'si; gorev: Karnem/Programım'dan gelen kazanım görevi

const topla = l => {
  const t = { d: 0, y: 0, b: 0 };
  for (const c of l) { t.d += Number(c.dogru) || 0; t.y += Number(c.yanlis) || 0; t.b += Number(c.bos) || 0; }
  t.soru = t.d + t.y + t.b; t.oran = t.soru ? t.d / t.soru : null; t.net = t.d - t.y / 4;
  return t;
};
const yuzdeMetni = o => o == null ? "–" : "%" + Math.round(o * 100);
const kisaTarih = s => { const d = tarihten(s); return d.getDate() + "." + (d.getMonth() + 1); };

// Ders için kazanım listesi (bir kez yüklenir)
const KAZ = {};
async function dersKazanimlari(api, ders, alan) {
  if (!KAZ[ders]) KAZ[ders] = sirala((await api.kazanimlar({ ders })).filter(k => !k.alan || k.alan === "ortak" || k.alan === alan),
    k => (k.sinif || 0) * 1e4 + (k.sira || 0));
  return KAZ[ders];
}
function kazanimSecenekleri(liste, secili) {
  const g = new Map();
  for (const k of liste) { const a = `${k.sinif ? k.sinif + ". sınıf · " : ""}${k.konu}`; if (!g.has(a)) g.set(a, []); g.get(a).push(k); }
  return `<option value="">Seçmedim</option>` + [...g.entries()].map(([a, l]) => `<optgroup label="${esc(a)}">${l.map(k =>
    `<option value="${esc(k.id)}" ${k.id === secili ? "selected" : ""}>${esc(k.alt ? k.alt : k.konu + " (tamamı)")}</option>`).join("")}</optgroup>`).join("");
}

export async function calismaEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const hb = haftaBasi(), bas = gunEkle(hb, -7 * 7);
  const dersler = [...new Set([...(ONCE[ben.alan] || []), ...Object.keys(DERSLER)])];
  if (!F.tarih) F.tarih = bugun();
  // Görevden gelindi (#/calisma?ders=mat&kaz=…): ders ve kazanım seçili açılır; adres sadeleşir ki kaydettikten sonra tekrar dolmasın
  let gorevden = false;
  // Günlük rutinden gelindi (#/calisma?konu=Paragraf&ders=tr): konu ve ders dolu açılır
  if (params.kaz || params.ders || params.konu) {
    if (params.ders && dersler.includes(params.ders)) F.ders = params.ders;
    if (params.kaz) { F.kazanim_id = params.kaz; F.gorev = params.kaz; }
    if (params.konu) { F.konu = String(params.konu).slice(0, 60); if (!params.kaz) F.kazanim_id = ""; }
    F.duz = null; F.tarih = bugun(); gorevden = true;
    delete params.kaz; delete params.ders; delete params.konu;
    try { history.replaceState(null, "", "#/calisma"); } catch { /* yok */ }
  }
  if (!F.ders) { let d = null; try { d = localStorage.getItem(DERS_ANAHTAR); } catch { /* kapalı */ } F.ders = dersler.includes(d) ? d : dersler[0]; }

  const [kayitlar, kazL, kota, uyg] = await Promise.all([
    api.calisma({ ogrenci_id: ben.id, aralik: [bas, null] }),
    dersKazanimlari(api, F.ders, ben.alan).catch(() => []),
    kotaKalemleri(api).catch(() => []),
    uygulamaKayitlari(api, { ogrenci_id: ben.id, bas }).catch(() => []),
  ]);
  if (!ctx.gecerli()) return;
  const yeniden = () => calismaEkrani(el, params, ctx);
  const duz = F.duz ? kayitlar.find(c => c.id === F.duz) : null;
  if (F.duz && !duz) F.duz = null;
  const dv = a => duz && duz[a] != null ? esc(duz[a]) : "";
  // Hepsi: Çalışmam kayıtları + uygulamada çözülenler (özetler, grafik ve rutin ikisini birlikte sayar)
  const hepsi = [...kayitlar, ...uyg];
  // Günlük rutin: bugünkü kalem ilerlemesi ve rutin serisi
  const kalemler = gunKalemleri(kota, hepsi, bugun());
  const seri = seriHesapla(kota, hepsi);
  const kazAd = {}; for (const l of Object.values(KAZ)) for (const k of l) kazAd[k.id] = k;

  const otuz = gunEkle(bugun(), -29);
  const son30 = hepsi.filter(c => c.tarih >= otuz);
  const buHafta = topla(hepsi.filter(c => c.tarih >= hb)), t30 = topla(son30);
  const uyg30 = topla(son30.filter(c => c.uygulama));

  // Haftalar (son 8)
  const haftalar = Array.from({ length: 8 }, (_, i) => { const h = gunEkle(hb, (i - 7) * 7); return { h, ...topla(hepsi.filter(c => c.tarih >= h && c.tarih < gunEkle(h, 7))), uyg: topla(hepsi.filter(c => c.uygulama && c.tarih >= h && c.tarih < gunEkle(h, 7))).soru }; });

  // Ders özeti (son 30 gün)
  const dersG = grupla(son30, c => c.ders || "diger");
  const dersSatir = sirala(Object.entries(dersG).map(([ders, l]) => ({ ders, ...topla(l) })), "soru", true);

  // Günlere göre liste
  const gunler = sirala(Object.entries(grupla(son30, c => c.tarih)), ([t]) => t, true)
    .map(([t, l]) => [t, [...l.filter(c => !c.uygulama), ...l.filter(c => c.uygulama)]]);

  el.innerHTML = `
    <div class="panel"><div class="bar"><h2>${duz ? "Kaydı düzenle" : "Çalışmam"}</h2><span class="small muted">${duz ? `${gunAdi(duz.tarih)}, ${trTarih(duz.tarih)} kaydı` : "Dışarıda çözdüğün sorular"}</span></div>
      ${duz ? "" : `<p class="small muted cal-bilgi">Yalnız uygulama dışında (kitap, kâğıt) çözdüklerini yaz; uygulamadakiler kendiliğinden sayılır.</p>`}
      ${!duz && F.gorev && F.kazanim_id === F.gorev && kazL.some(k => k.id === F.gorev) ? `<div class="callout small cal-gorev"><span>${simgeYazi("hedef")}Haftanın görevi: <b>${esc(gorevAd(kazL, F.gorev))}</b>. Çözdüğün soruların doğru, yanlış ve boş sayısını yaz, kaydet. Görev tamamlanmış sayılır.</span></div>` : ""}
      ${!duz && kalemler.length ? `<div class="kota-ust"><div class="bar"><b class="small">Günlük rutin</b>${seri.seri ? `<span class="pill ${seri.bugunVar ? "g" : "m"}" title="${seri.bugunVar ? "Bugünkü rutini de bitirdin" : "Bugünkü rutini bitir, seri sürsün"}">🔥 ${seri.seri} gün</span>` : `<span class="small muted">Rutini bitir, seri başlasın 🔥</span>`}</div>
        <div class="chips kota-hizli" role="group" aria-label="Günlük rutin kalemleri">${kalemler.map(k => `<button type="button" class="chip kota-chip${k.tamam ? " tamam" : ""}" data-kota="${esc(k.id || k.ad)}" aria-label="${esc(k.ad)} kaydı gir, bugün ${k.yapilan}/${k.hedef}${k.uygulamadan ? `, ${k.uygulamadan} soru uygulamadan` : ""}">${esc(k.ad)} <b>${k.yapilan}/${k.hedef}</b>${k.tamam ? " ✓" : ""}</button>`).join("")}</div>
        ${kalemler.some(k => k.uygulamadan) ? `<span class="small muted">Uygulamadan sayılan: ${kalemler.filter(k => k.uygulamadan).map(k => `${esc(k.ad)} ${k.uygulamadan}`).join(", ")}.</span>` : ""}
        <span class="small muted">Seri: rutini bitirdiğin ardışık günler. Dışarıda çözdüğün işe dokun, D/Y/B'yi yazıp kaydet.</span></div>` : ""}
      <form id="calForm" class="form-yigin${duz ? " cal-duzenle" : ""}" autocomplete="off">
        <div class="grid2 sik">
          <label class="f">Tarih<input name="tarih" type="date" max="${bugun()}" value="${esc(F.tarih)}" required></label>
          <label class="f">Ders<select name="ders">${dersler.map(d => `<option value="${d}" ${F.ders === d ? "selected" : ""}>${esc(dersAdi(d))}</option>`).join("")}</select></label>
        </div>
        <label class="f">Kazanım (seçersen analizine girer)<select name="kazanim_id">${kazanimSecenekleri(kazL, F.kazanim_id)}</select></label>
        <div class="grid2 sik">
          <label class="f">Konu<input name="konu" type="text" maxlength="60" placeholder="Ör. Paragraf" value="${duz ? dv("konu") : esc(F.konu)}"></label>
          <label class="f">Kaynak<input name="kaynak" type="text" maxlength="60" placeholder="Ör. 3D Yayınları" value="${dv("kaynak")}"></label>
        </div>
        <div class="dyb">
          <label class="f d">Doğru<input name="dogru" type="number" inputmode="numeric" min="0" max="999" step="1" placeholder="0" value="${dv("dogru")}"></label>
          <label class="f y">Yanlış<input name="yanlis" type="number" inputmode="numeric" min="0" max="999" step="1" placeholder="0" value="${dv("yanlis")}"></label>
          <label class="f b">Boş<input name="bos" type="number" inputmode="numeric" min="0" max="999" step="1" placeholder="0" value="${dv("bos")}"></label>
        </div>
        <div class="bar"><label class="f sure">Süre (dk, isteğe bağlı)<input name="sure_dk" type="number" inputmode="numeric" min="0" max="600" step="1" value="${dv("sure_dk")}"></label>
          <span class="small muted" id="calOzet"></span></div>
        ${duz ? `<div class="row-gap"><button class="btn" type="submit">Değişikliği kaydet</button><button class="btn ghost" type="button" id="duzVazgec">Vazgeç</button></div>` : `<button class="btn" type="submit">Kaydet</button>`}
      </form>
    </div>
    <div class="tiles">
      ${kutucuk("Bu hafta", buHafta.soru, "soru", "flat")}
      ${kutucuk("Son 30 gün", t30.soru, uyg30.soru ? `soru · ${uyg30.soru} uygulamadan` : "soru", "flat")}
      ${kutucuk("Doğru oranı", yuzdeMetni(t30.oran), "son 30 gün", "flat")}
      ${kutucuk("Net", f1(t30.net), "doğru − yanlış/4", "flat")}
    </div>
    <div class="panel"><div class="bar"><h2>Son 8 hafta</h2><div class="legend"><span><i class="cal-lej" style="background:var(--accent)"></i> Soru (uygulama dahil)</span><span><i class="cal-lej" style="background:var(--warm)"></i> Doğru %</span></div></div>
      ${haftalar.some(h => h.soru) ? haftaGrafigi(haftalar) : bos("Kayıt girdikçe burada haftalık grafiğin çıkar.")}
    </div>
    <div class="panel"><h2>Derslere göre (son 30 gün)</h2>
      ${dersSatir.length ? `<div class="scroll"><table class="cal-tablo"><thead><tr><th>Ders</th><th class="num">Soru</th><th class="num">Doğru</th><th class="num">Net</th></tr></thead><tbody>
        ${dersSatir.map(r => `<tr><td>${r.ders === "diger" ? "Diğer (karma)" : esc(dersAdi(r.ders))}</td><td class="num">${r.soru}</td><td class="num ${r.oran >= .75 ? "up" : r.oran < .5 ? "down" : ""}">${yuzdeMetni(r.oran)}</td><td class="num">${f1(r.net)}</td></tr>`).join("")}
        ${dersSatir.length > 1 ? `<tr class="toplam"><td>Toplam</td><td class="num">${t30.soru}</td><td class="num">${yuzdeMetni(t30.oran)}</td><td class="num">${f1(t30.net)}</td></tr>` : ""}
      </tbody></table></div>` : bos("Son 30 günde kayıt yok.")}
    </div>
    <div class="panel"><h2>Son 30 gün</h2>
      ${gunler.length ? gunler.map(([t, l]) => `<div class="cal-gun"><div class="bar"><b>${gunAdi(t)}, ${trTarih(t)}</b><span class="small muted">${topla(l).soru} soru${l.some(c => c.uygulama) ? ` · ${topla(l.filter(c => c.uygulama)).soru} uygulamadan` : ""}</span></div>
        <div class="tasks">${l.map(c => satir(c, kazAd)).join("")}</div></div>`).join("")
        : bos("Henüz kayıt yok. Yukarıdan ilk çalışmanı ekle.")}
    </div>`;

  const f = el.querySelector("#calForm");
  const ozet = () => {
    const d = Number(f.dogru.value) || 0, y = Number(f.yanlis.value) || 0, b = Number(f.bos.value) || 0, n = d + y + b;
    el.querySelector("#calOzet").textContent = n ? `${n} soru · %${Math.round(d / n * 100)} · net ${f1(d - y / 4)}` : "";
  };
  ["dogru", "yanlis", "bos"].forEach(a => f[a].oninput = ozet);
  ozet();
  const temizle = () => { F.duz = null; F.tarih = bugun(); F.kazanim_id = ""; F.konu = ""; };
  f.konu.oninput = () => { if (!F.duz) F.konu = f.konu.value; };
  // Form sayfanın başında: kaydırmaya gerek yok, doğru sayısına odaklan
  if (gorevden) requestAnimationFrame(() => { window.scrollTo(0, 0); f.dogru.focus({ preventScroll: true }); });
  const vz = el.querySelector("#duzVazgec");
  if (vz) vz.onclick = () => { temizle(); yeniden(); };
  f.tarih.onchange = () => { F.tarih = f.tarih.value || bugun(); };
  f.kazanim_id.onchange = () => { F.kazanim_id = f.kazanim_id.value; };
  const dersDegisti = async () => {
    F.ders = f.ders.value; F.kazanim_id = "";
    if (!F.duz) try { localStorage.setItem(DERS_ANAHTAR, F.ders); } catch { /* kapalı */ }
    f.kazanim_id.innerHTML = `<option value="">Yükleniyor…</option>`;
    const l = await dersKazanimlari(api, F.ders, ben.alan).catch(() => []);
    if (f.ders.value === F.ders) f.kazanim_id.innerHTML = kazanimSecenekleri(l, "");
  };
  f.ders.onchange = dersDegisti;
  el.querySelectorAll("[data-kota]").forEach(b => b.onclick = () => {
    const k = kalemler.find(x => (x.id || x.ad) === b.dataset.kota); if (!k) return;
    f.konu.value = F.konu = k.ad;
    if (k.ders && dersler.includes(k.ders) && f.ders.value !== k.ders) { f.ders.value = k.ders; dersDegisti(); }
    if (f.tarih.value !== bugun()) f.tarih.value = F.tarih = bugun();
    f.dogru.focus();
  });
  f.onsubmit = async e => {
    e.preventDefault();
    const sayi = a => f[a].value === "" ? 0 : Number(f[a].value);
    const d = sayi("dogru"), y = sayi("yanlis"), b = sayi("bos");
    if ([d, y, b].some(x => !Number.isInteger(x) || x < 0)) { toast("Doğru, yanlış ve boş sayıları 0 ya da daha büyük olmalı."); return; }
    if (!(d + y + b)) { toast("En az bir soru gir."); f.dogru.focus(); return; }
    const sure = f.sure_dk.value === "" ? null : Math.max(0, Math.round(Number(f.sure_dk.value)) || 0) || null;
    const kid = f.kazanim_id.value || null;
    const k = kid ? (KAZ[f.ders.value] || []).find(x => x.id === kid) : null;
    const konu = f.konu.value.trim() || (k ? (k.alt ? k.konu + " · " + k.alt : k.konu) : null);
    if (f.tarih.value > bugun()) { toast("İleri bir tarih seçilemez."); return; }
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      await api.calismaKaydet({ ...(duz ? { id: duz.id } : {}), ogrenci_id: ben.id, tarih: f.tarih.value || bugun(), ders: f.ders.value, kazanim_id: kid, konu, kaynak: f.kaynak.value.trim() || null, dogru: d, yanlis: y, bos: b, sure_dk: sure });
      if (duz) { temizle(); toast("Kayıt güncellendi."); }
      else { const gorevdi = F.gorev && kid === F.gorev; F.tarih = f.tarih.value || bugun(); F.ders = f.ders.value; F.kazanim_id = ""; F.gorev = null; F.konu = ""; toast(gorevdi ? `Görev tamam: ${d + y + b} soru, ${d} doğru. Eline sağlık!` : `Kaydedildi: ${d + y + b} soru, ${d} doğru. Eline sağlık!`); }
      yeniden();
    } catch (err) { btn.disabled = false; toast(err.message || String(err)); }
  };
  el.querySelectorAll("[data-sil]").forEach(b => b.onclick = async () => {
    if (!await onayla("Bu kayıt silinsin mi? Soru sayıları grafiğinden ve özetinden çıkar. Geri alınamaz.", "Sil")) return;
    try { await api.calismaSil(b.dataset.sil); if (F.duz === b.dataset.sil) temizle(); toast("Kayıt silindi."); yeniden(); } catch (err) { toast(err.message || String(err)); }
  });
  el.querySelectorAll("[data-duz]").forEach(b => b.onclick = () => {
    const c = kayitlar.find(x => x.id === b.dataset.duz); if (!c) return;
    Object.assign(F, { duz: c.id, tarih: c.tarih, ders: c.ders, kazanim_id: c.kazanim_id || "" });
    yeniden().then(() => { const g = el.querySelector("#calForm"); if (g) { g.scrollIntoView({ behavior: "smooth", block: "start" }); g.dogru.focus({ preventScroll: true }); } });
  });
}

const gorevAd = (liste, id) => { const k = liste.find(x => x.id === id); return k ? (k.alt ? k.konu + " · " + k.alt : k.konu) : "seçili kazanım"; };

function satir(c, kazAd) {
  const t = topla([c]), k = c.kazanim_id ? kazAd[c.kazanim_id] : null;
  const baslik = (c.ders ? dersAdi(c.ders) : "Karma") + (c.konu ? " · " + c.konu : k ? " · " + k.konu : "");
  if (c.uygulama) return `<div class="task cal-satir cal-uyg"><div class="t"><b>${esc(baslik)}</b>
      <span class="small"><span class="up">${t.d} D</span> · <span class="down">${t.y} Y</span> · <span class="muted">${t.b} B</span> · <b>${yuzdeMetni(t.oran)}</b> · net ${f1(t.net)}</span>
      <span class="small muted">${c.tur === "paragraf" ? "Sabah paragraf testi" : c.tur === "deneme" ? "Deneme" : "Ödev"}, uygulamada çözüldü</span></div>
    ${pill("uygulamadan", "n")}</div>`;
  const alt = [k && c.konu && !c.konu.startsWith(k.konu) ? (k.alt ? k.konu + " · " + k.alt : k.konu) : "", c.kaynak, c.sure_dk ? c.sure_dk + " dk" : ""].filter(Boolean).join(" · ");
  return `<div class="task cal-satir"><div class="t"><b>${esc(baslik)}</b>
      <span class="small"><span class="up">${t.d} D</span> · <span class="down">${t.y} Y</span> · <span class="muted">${t.b} B</span> · <b>${yuzdeMetni(t.oran)}</b> · net ${f1(t.net)}</span>
      ${alt ? `<span class="small muted">${esc(alt)}</span>` : ""}</div>
    <div class="row-gap"><button class="btn ghost sm" data-duz="${esc(c.id)}" aria-label="${esc(baslik)} kaydını düzenle">Düzenle</button><button class="btn ghost sm" data-sil="${esc(c.id)}" aria-label="${esc(baslik)} kaydını sil">Sil</button></div></div>`;
}

// Haftalık çubuk (soru sayısı) + çizgi (doğru %). Saf SVG.
function haftaGrafigi(h) {
  const W = 420, H = 230, P = { l: 30, r: 44, t: 20, b: 26 };
  const ymax = Math.max(10, ...h.map(x => x.soru)) * 1.15;
  const gw = (W - P.l - P.r) / h.length, bw = Math.min(34, gw * 0.62);
  const X = i => P.l + gw * i + gw / 2, Y = v => P.t + (H - P.t - P.b) * (1 - v / ymax), YO = o => P.t + (H - P.t - P.b) * (1 - o);
  let g = "";
  for (let k = 0; k <= 4; k++) {
    const v = ymax * k / 4;
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text><text x="${W - P.r + 6}" y="${YO(k / 4) + 4}" style="fill:var(--warm)">%${k * 25}</text>`;
  }
  h.forEach((x, i) => {
    const bu = i === h.length - 1;
    if (x.soru) g += `<rect x="${X(i) - bw / 2}" y="${Y(x.soru)}" width="${bw}" height="${Y(0) - Y(x.soru)}" rx="4" fill="var(--accent)" opacity="${bu ? 1 : 0.75}"><title>${esc(trTarih(x.h))} haftası: ${x.soru} soru${x.uyg ? ` (${x.uyg} uygulamadan)` : ""}, ${yuzdeMetni(x.oran)} doğru</title></rect>`
      + `<text x="${X(i)}" y="${Y(x.soru) - 5}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${x.soru}</text>`;
    g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle"${bu ? ` style="fill:var(--ink);font-weight:600"` : ""}>${kisaTarih(x.h)}</text>`;
  });
  const pts = h.map((x, i) => x.oran == null ? null : [X(i), YO(x.oran), x]).filter(Boolean);
  if (pts.length > 1) g += `<polyline fill="none" stroke="var(--warm)" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => p[0] + "," + p[1]).join(" ")}"/>`;
  for (const [px, py, x] of pts) g += `<circle cx="${px}" cy="${py}" r="4" fill="var(--warm)" stroke="var(--paper)" stroke-width="1.5"><title>${esc(trTarih(x.h))} haftası: ${yuzdeMetni(x.oran)} doğru</title></circle>`;
  return `<svg class="chart cal-grafik" viewBox="0 0 ${W} ${H}" role="img" aria-label="Son 8 haftada haftalık soru sayısı ve doğru yüzdesi">${g}</svg>`;
}
