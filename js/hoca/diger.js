// Bildirim gönder, Videolar, Ayarlar.
import { esc, trTarih, dersAdi, sirala, grupla, DERSLER } from "../core/util.js";
import { toast, onayla, pencere, bos, pill, $, $$ } from "../core/ui.js";
import { sinifVerisi, sayfaBaslik, ogrenciSecenekleri, secenekler } from "./ortak.js";
import { kotaKalemleri, VARSAYILAN_KOTA } from "../ogrenci/rutin.js";
import { otoAyar, OTO_ANAHTARLAR, onumuzdekiGunler, kapaliTemizle, trSimdi, GUN_KISA, haftaGunu, paragrafOdeviMi, odevGunu } from "../lib/zamanliSecim.js";

// ---------------- Bildirim ----------------
// Telefon bildirimi açık mı: push_durumu() (0015) — kimin kaç cihazda aboneliği var. Aboneliği olmayan
// öğrenci bildirimi yalnız uygulamayı açınca "Bildirimler"de görür, telefona düşmez.
const PB = { gun: "" };
function bildirimDurumuHtml(ogrenciler, push) {
  const m = new Map(push.map(p => [p.kullanici_id, p]));
  const kapali = ogrenciler.filter(o => !m.has(o.id)), acik = ogrenciler.filter(o => m.has(o.id));
  return `<div class="panel"><div class="bar"><h2>Telefon bildirimi</h2><span class="small muted">${acik.length} açık · ${kapali.length} kapalı</span></div>
    ${kapali.length ? `<p class="small"><b>Kapalı (${kapali.length}):</b> ${kapali.map(o => `<span class="pill b">${esc(o.ad)}</span>`).join(" ")}</p>
      <p class="small muted">Bunlar bildirimi ancak uygulamayı açınca görür. Öğrenci Bugün sayfasında “Bildirimleri aç”a bassın (iPhone'da önce ana ekrana eklenmeli).</p>` : `<p class="small">Herkesin bildirimi açık.</p>`}
    ${acik.length ? `<details><summary class="small">Açık olanlar (${acik.length})</summary><p class="small">${acik.map(o => { const p = m.get(o.id); return `<span class="pill g" title="Son: ${esc(trTarih(p.son_kullanim, true))}">${esc(o.ad)}${p.cihaz_sayisi > 1 ? ` · ${p.cihaz_sayisi} cihaz` : ""}</span>`; }).join(" ")}</p>
      <p class="small muted">Telefon ayarından izni sonradan kaldıran burada açık görünebilir.</p></details>` : ""}</div>`;
}
// Seçilen gün paragraf testini teslim etmeyenler: [{o (öğrenci), odev, isaret (yarım testteki işaret sayısı)}]
function paragrafCozmeyenler(odevler, satirlar, ogrenciler, gun) {
  const testler = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === gun);
  const r = [];
  for (const o of ogrenciler) {
    const s = satirlar.filter(x => x.ogrenci_id === o.id && testler.some(t => t.id === x.odev_id));
    const ek = s.find(x => !x.teslim);
    if (!s.length || !ek) continue; // testi yok ya da hepsini teslim etti
    r.push({ o, odev: testler.find(t => t.id === ek.odev_id), isaret: Object.values(ek.cevaplar || {}).filter(Boolean).length });
  }
  return { testler, r };
}
export async function bildirimEkrani(el, params, ctx) {
  const { api } = ctx;
  const [V, liste, push, odevler] = await Promise.all([sinifVerisi(api), api.bildirimler(), api.pushDurumu().catch(() => []), api.odevler()]);
  if (!PB.gun) PB.gun = trSimdi().gun;
  const gunTest = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === PB.gun);
  const satirlar = (await Promise.all(gunTest.map(o => api.odevOgrencileri({ odev_id: o.id })))).flat();
  if (!ctx.gecerli()) return;
  const ad = Object.fromEntries(V.ogrenciler.map(o => [o.id, o.ad]));
  const pm = new Set(push.map(p => p.kullanici_id));
  const PC = paragrafCozmeyenler(odevler, satirlar, V.ogrenciler, PB.gun);
  const cozHtml = `<div class="panel" id="parHatir"><div class="bar"><h2>Paragrafı çözmeyenler</h2><label class="row-gap small">Gün <input type="date" id="phGun" value="${esc(PB.gun)}" max="${esc(trSimdi().gun)}"></label></div>
    ${!PC.testler.length ? bos(`${trTarih(PB.gun)} günü sabah paragraf testi verilmemiş.`) : !PC.r.length ? `<p class="small">${trTarih(PB.gun)} paragraf testini herkes teslim etti ✓</p>` : `
      <p class="small muted">${trTarih(PB.gun)} testini teslim etmeyen ${PC.r.length} öğrenci. İşaretlediklerinize ayrı ayrı bildirim gider; dokununca test açılır.</p>
      <div class="tasks">${PC.r.map(x => `<label class="task row-gap"><input type="checkbox" data-ph="${esc(x.o.id)}" checked><span class="t"><b>${esc(x.o.ad)}</b><span class="small muted">${x.isaret ? `yarım: ${x.isaret} soru işaretli` : "hiç başlamadı"}</span></span>${pm.has(x.o.id) ? pill("bildirim açık", "g") : pill("bildirim kapalı", "b")}</label>`).join("")}</div>
      <form id="phF" class="grid2">
        <label class="f">Başlık<input type="text" name="baslik" required maxlength="80" value="Paragraf testin bekliyor"></label>
        <label class="f tam-satir">Mesaj<textarea name="metin" required maxlength="500">${esc(PB.gun === trSimdi().gun ? "Bugünkü paragraf testini henüz bitirmedin. Hemen çöz, teslim et." : `${trTarih(PB.gun)} paragraf testini henüz bitirmedin. Çözüp teslim et.`)}</textarea></label>
        <div><button class="btn" type="submit">Seçilenlere gönder</button></div></form>`}</div>`;

  const sirali = [...liste].sort((a, b) => String(b.tarih || "").localeCompare(String(a.tarih || "")));
  el.innerHTML = sayfaBaslik("Bildirim gönder") + `
    <div class="panel"><form id="bf" class="grid2">
      <label class="f">Kime<select name="alici"><option value="*">Herkese</option>${ogrenciSecenekleri(V.ogrenciler, params.ogr || "")}</select></label>
      <label class="f">Başlık<input type="text" name="baslik" required maxlength="80" placeholder="Ör. Pazar denemesi"></label>
      <label class="f tam-satir">Mesaj<textarea name="metin" required maxlength="500" placeholder="Öğrencilerin uygulamada göreceği mesaj"></textarea></label>
      <div><button class="btn" type="submit">Gönder</button></div></form></div>
    ${cozHtml}
    ${bildirimDurumuHtml(V.ogrenciler, push)}
    <div class="panel"><h2>Gönderilenler</h2>
      ${sirali.length ? `<div class="tasks">${sirali.slice(0, 30).map(b => { const okuyan = (b.okundu_ids || []).filter(id => ad[id]).length, hedef = b.alici_id === "*" ? V.ogrenciler.length : 1;
        return `<div class="task"><div class="t"><b>${esc(b.baslik)}</b><span class="small">${esc(b.metin)}</span><span class="small muted">Kime: ${b.alici_id === "*" ? "Herkes" : esc(ad[b.alici_id] || "öğrenci")} · ${trTarih(b.tarih)} · ${okuyan}/${hedef} okudu</span></div>
          <div class="row-gap"><button class="btn ghost sm" data-bduz="${esc(b.id)}">Düzenle</button><button class="btn ghost sm" data-bsil="${esc(b.id)}">Sil</button></div></div>`; }).join("")}</div>
        ${sirali.length > 30 ? `<p class="small muted">Son 30 bildirim gösteriliyor.</p>` : ""}` : bos("Henüz bildirim gönderilmedi.")}</div>`;
  const tekrar = () => bildirimEkrani(el, {}, ctx);
  const pg = $("#phGun", el); if (pg) pg.onchange = e => { PB.gun = e.target.value || trSimdi().gun; tekrar(); };
  const pf = $("#phF", el); if (pf) pf.onsubmit = async e => {
    e.preventDefault(); const f = e.target, btn = f.querySelector("button");
    const sec = PC.r.filter(x => $(`[data-ph="${CSS.escape(x.o.id)}"]`, el)?.checked);
    const baslik = f.baslik.value.trim(), metin = f.metin.value.trim();
    if (!sec.length) { toast("Öğrenci seçin."); return; }
    if (!baslik || !metin) { toast("Başlık ve mesaj yazın."); return; }
    btn.disabled = true; let n = 0;
    for (const x of sec) { try { await api.bildirimGonder({ alici_id: x.o.id, baslik, metin, adres: "#/odev?id=" + encodeURIComponent(x.odev.id) }); n++; } catch (err) { toast(err.message); } }
    const kap = sec.filter(x => !pm.has(x.o.id)).length;
    toast(`${n} öğrenciye gönderildi.${kap ? ` ${kap} kişinin bildirimi kapalı; uygulamayı açınca görür.` : ""}`, 5000);
    tekrar();
  };
  $$("[data-bduz]", el).forEach(btn => btn.onclick = () => {
    const b = liste.find(x => x.id === btn.dataset.bduz); if (!b) return;
    pencere(`<h2>Bildirimi düzenle</h2><form class="grid2" id="bd">
        <label class="f">Kime<select name="alici"><option value="*">Herkese</option>${ogrenciSecenekleri(V.ogrenciler, b.alici_id)}</select></label>
        <label class="f">Başlık<input type="text" name="baslik" required maxlength="80" value="${esc(b.baslik)}"></label>
        <label class="f tam-satir">Mesaj<textarea name="metin" required maxlength="500">${esc(b.metin)}</textarea></label>
        <p class="small muted tam-satir">Öğrenciler bildirimin yeni hâlini görür.</p>
        <div class="row-gap sona tam-satir"><button class="btn ghost" type="button" data-v>Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></form>`, (p, kapat) => {
      $("[data-v]", p).onclick = kapat;
      $("#bd", p).onsubmit = async e => {
        e.preventDefault(); const f = e.target;
        const y = { id: b.id, alici_id: f.alici.value || "*", baslik: f.baslik.value.trim(), metin: f.metin.value.trim() };
        if (!y.baslik || !y.metin) { toast("Başlık ve mesaj yazın."); return; }
        try { await api.bildirimGonder(y); kapat(); toast("Bildirim güncellendi."); tekrar(); } catch (err) { toast(err.message); }
      };
    });
  });
  $$("[data-bsil]", el).forEach(btn => btn.onclick = async () => {
    const b = liste.find(x => x.id === btn.dataset.bsil); if (!b) return;
    if (!await onayla(`“${b.baslik}” bildirimi silinsin mi? Öğrencilerin ekranından da kalkar. Geri alınamaz.`, "Sil")) return;
    try { await api.bildirimSil(b.id); toast("Bildirim silindi."); tekrar(); } catch (err) { toast(err.message); }
  });
  $("#bf", el).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const b = { alici_id: f.alici.value || "*", baslik: f.baslik.value.trim(), metin: f.metin.value.trim() };
    if (!b.baslik || !b.metin) { toast("Başlık ve mesaj yazın."); return; }
    try { await api.bildirimGonder(b); toast(b.alici_id === "*" ? "Herkese gönderildi." : "Gönderildi."); bildirimEkrani(el, {}, ctx); } catch (err) { toast(err.message); }
  };
}

// ---------------- Videolar ----------------
const V2 = { ders: "" };
const youtubeMu = u => /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(u);
export async function videolarEkrani(el, params, ctx) {
  const { api } = ctx;
  const [liste, kaz] = await Promise.all([api.videolar({}), api.kazanimlar({})]);
  if (!ctx.gecerli()) return;
  const kazMap = Object.fromEntries(kaz.map(k => [k.id, k]));
  const kazAd = k => k ? k.konu + (k.alt ? " · " + k.alt : "") : "";
  const ders = V2.ders || "mat";
  const g = grupla(sirala(liste, v => v.ders + v.baslik), v => v.ders);
  el.innerHTML = sayfaBaslik("Videolar") + `
    <div class="panel"><h2>Video ekle</h2>
      <form id="vf" class="grid2">
        <label class="f">Ders<select name="ders">${secenekler(Object.entries(DERSLER).map(([k, v]) => [k, v.ad]), ders)}</select></label>
        <label class="f">Kazanım (isteğe bağlı)<select name="kaz"><option value="">— Ders geneli —</option>${secenekler(kaz.filter(k => k.ders === ders).map(k => [k.id, kazAd(k)]))}</select></label>
        <label class="f">Başlık<input type="text" name="baslik" required maxlength="100" placeholder="Ör. Bölünebilme kuralları"></label>
        <label class="f">YouTube bağlantısı<input type="text" name="url" required inputmode="url" placeholder="https://www.youtube.com/watch?v=…"></label>
        <label class="f">Kanal<input type="text" name="kanal" maxlength="60" placeholder="Ör. Kanal adı"></label>
        <div><button class="btn" type="submit">Ekle</button></div></form>
      <p class="small muted">Öğrenciler videoyu, eksik kazanımının yanında ve soru defterinde görür.</p></div>
    <div class="panel"><h2>Eklenen videolar</h2>
      ${liste.length ? Object.entries(g).map(([d, l]) => `<h3>${esc(dersAdi(d))}</h3><div class="tasks">${l.map(v => `<div class="task"><div class="t"><b>${esc(v.baslik)}</b><span class="small muted">${v.kazanim_id ? esc(kazAd(kazMap[v.kazanim_id]) || v.kazanim_id) : "Ders geneli"}${v.kanal ? " · " + esc(v.kanal) : ""}</span><a class="small" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" style="overflow-wrap:anywhere">${esc(v.url)}</a></div><div class="row-gap"><button class="btn ghost sm" data-duz="${esc(v.id)}">Düzenle</button><button class="btn ghost sm" data-sil="${esc(v.id)}">Sil</button></div></div>`).join("")}</div>`).join("") : bos("Henüz video yok.")}</div>`;
  const f = $("#vf", el);
  f.ders.onchange = () => { V2.ders = f.ders.value; videolarEkrani(el, params, ctx); };
  f.onsubmit = async e => {
    e.preventDefault();
    const url = f.url.value.trim();
    if (!youtubeMu(url) && !(/^https?:\/\//i.test(url) && await onayla("Bu bir YouTube bağlantısı değil. Yine de eklensin mi?", "Ekle"))) { if (!/^https?:\/\//i.test(url)) toast("Bağlantı http ile başlamalı."); return; }
    try { await api.videoKaydet({ ders: f.ders.value, kazanim_id: f.kaz.value || null, baslik: f.baslik.value.trim(), url, kanal: f.kanal.value.trim() }); toast("Video eklendi."); videolarEkrani(el, params, ctx); } catch (err) { toast(err.message); }
  };
  $$("[data-duz]", el).forEach(b => b.onclick = () => {
    const v = liste.find(x => x.id === b.dataset.duz); if (!v) return;
    const kazSec = (d, sec) => `<option value="">— Ders geneli —</option>${secenekler(kaz.filter(k => k.ders === d).map(k => [k.id, kazAd(k)]), sec)}`;
    pencere(`<h2>Videoyu düzenle</h2><form class="grid2" id="vd">
        <label class="f">Ders<select name="ders">${secenekler(Object.entries(DERSLER).map(([k, x]) => [k, x.ad]), v.ders)}</select></label>
        <label class="f">Kazanım (isteğe bağlı)<select name="kaz">${kazSec(v.ders, v.kazanim_id || "")}</select></label>
        <label class="f">Başlık<input type="text" name="baslik" required maxlength="100" value="${esc(v.baslik)}"></label>
        <label class="f">YouTube bağlantısı<input type="text" name="url" required inputmode="url" value="${esc(v.url)}"></label>
        <label class="f">Kanal<input type="text" name="kanal" maxlength="60" value="${esc(v.kanal || "")}"></label>
        <div class="row-gap sona tam-satir"><button class="btn ghost" type="button" data-v>Vazgeç</button><button class="btn" type="submit">Kaydet</button></div></form>`, (p, kapat) => {
      const g = $("#vd", p);
      $("[data-v]", p).onclick = kapat;
      g.ders.onchange = () => { g.kaz.innerHTML = kazSec(g.ders.value, ""); };
      g.onsubmit = async e => {
        e.preventDefault();
        const url = g.url.value.trim(), baslik = g.baslik.value.trim();
        if (!baslik) { toast("Başlık yazın."); return; }
        if (!/^https?:\/\//i.test(url)) { toast("Bağlantı http ile başlamalı."); return; }
        if (!youtubeMu(url) && !await onayla("Bu bir YouTube bağlantısı değil. Yine de kaydedilsin mi?", "Kaydet")) return;
        try { await api.videoKaydet({ ...v, ders: g.ders.value, kazanim_id: g.kaz.value || null, baslik, url, kanal: g.kanal.value.trim() }); kapat(); toast("Video güncellendi."); videolarEkrani(el, params, ctx); } catch (err) { toast(err.message); }
      };
    });
  });
  $$("[data-sil]", el).forEach(b => b.onclick = async () => { if (!await onayla("Video silinsin mi? Öğrenciler bu videoyu artık görmez. Geri alınamaz.", "Sil")) return; try { await api.videoSil(b.dataset.sil); toast("Silindi."); videolarEkrani(el, params, ctx); } catch (err) { toast(err.message); } });
}

// ---------------- Ayarlar ----------------
export async function ayarlarEkrani(el, params, ctx) {
  const { api } = ctx;
  const [duzey, saat, V, kota, ...oto] = await Promise.all([api.ayar("sinif_duzeyi"), api.ayar("deneme_saati"), sinifVerisi(api), kotaKalemleri(api),
    ...OTO_ANAHTARLAR.map(k => api.ayar(k).catch(() => null))]);
  if (!ctx.gecerli()) return;
  const d = Number(duzey) || 11;
  const on1 = V.ogrenciler.filter(o => (o.sinif || 11) === 11);
  el.innerHTML = sayfaBaslik("Ayarlar") + `
    <div class="panel" id="otoAyar"></div>
    <div class="panel"><h2>Sınıf düzeyi</h2>
      <p>Şu an: ${pill(d + ". sınıf modu", "a")}</p>
      <p class="small muted">${d === 11 ? "11. sınıf: ana hedef TYT, AYT canlı tutulur, okul notları (OBP) takip edilir." : "12. sınıf: TYT + AYT; AYT dersleri alana (Sayısal / Eşit Ağırlık) göre ayrılır."} Geçişte geçmiş veriler korunur.</p>
      ${d === 11 ? `<div><button class="btn warn" id="gec">Tüm sınıfı 12. sınıfa geçir</button></div>` : `<div><button class="btn ghost" id="geriAl">11. sınıf moduna dön</button></div>`}
      ${on1.length && d === 12 ? `<div class="note">${on1.length} öğrenci hâlâ 11. sınıf görünüyor.</div>` : ""}
      <h3>Tek öğrenci</h3>
      <div class="row-gap"><select id="tekOgr" aria-label="Öğrenci">${ogrenciSecenekleri(V.ogrenciler, "", "Öğrenci seçin")}</select><select id="tekSinif" aria-label="Sınıf">${secenekler([[11, "11. sınıf"], [12, "12. sınıf"]], 12)}</select><button class="btn ghost sm" id="tekKaydet">Uygula</button></div>
      <p class="small muted">${V.ogrenciler.map(o => esc(o.ad) + " " + (o.sinif || "–")).join(" · ")}</p></div>
    <div class="panel"><h2>Deneme saati</h2>
      <p class="small muted">Pazar evde deneme herkes için aynı saatte başlar; cevaplar 30 dk içinde gönderilir.</p>
      <div class="row-gap"><input type="time" id="saat" value="${esc(saat || "10:00")}" aria-label="Deneme saati"><button class="btn" id="saatKaydet">Kaydet</button></div></div>
    <div class="panel" id="rutinAyar"></div>`;
  otoEditoru($("#otoAyar", el), Object.fromEntries(OTO_ANAHTARLAR.map((k, i) => [k, otoAyar(k, oto[i])])), api, ctx.salt);
  rutinEditoru($("#rutinAyar", el), kota, api, ctx.salt);
  const tekrar = () => ayarlarEkrani(el, params, ctx);
  const gec = $("#gec", el);
  if (gec) gec.onclick = async () => {
    if (!await onayla("Bütün sınıf 12. sınıf moduna geçecek: TYT + AYT, alana göre dersler. Geçmiş veriler korunur. Emin misiniz?", "Evet, geçir")) return;
    if (!await onayla("Son kez soruyorum: tüm öğrenciler 12. sınıfa geçirilsin mi?", "Geçir")) return;
    try { await api.ayarKaydet("sinif_duzeyi", 12); for (const o of V.ogrenciler) await api.kullaniciKaydet({ id: o.id, sinif: 12 }); toast("Sınıf 12. sınıf moduna geçti."); tekrar(); } catch (err) { toast(err.message); }
  };
  const ga = $("#geriAl", el);
  if (ga) ga.onclick = async () => {
    if (!await onayla("11. sınıf moduna dönülsün mü? Öğrencilerin sınıfı da 11 yapılır.", "Dön")) return;
    try { await api.ayarKaydet("sinif_duzeyi", 11); for (const o of V.ogrenciler) await api.kullaniciKaydet({ id: o.id, sinif: 11 }); toast("11. sınıf moduna dönüldü."); tekrar(); } catch (err) { toast(err.message); }
  };
  $("#tekKaydet", el).onclick = async () => {
    const id = $("#tekOgr", el).value, s = Number($("#tekSinif", el).value);
    if (!id) { toast("Öğrenci seçin."); return; }
    const o = V.ogrenciler.find(x => x.id === id);
    if (!await onayla(`${o.ad} ${s}. sınıf yapılsın mı?`, "Evet")) return;
    try { await api.kullaniciKaydet({ id, sinif: s }); toast("Kaydedildi."); tekrar(); } catch (err) { toast(err.message); }
  };
  $("#saatKaydet", el).onclick = async () => {
    const v = $("#saat", el).value; if (!/^\d{2}:\d{2}$/.test(v)) { toast("Saati seçin."); return; }
    try { await api.ayarKaydet("deneme_saati", v); toast("Deneme saati kaydedildi."); } catch (err) { toast(err.message); }
  };
}

// ---------------- Ayarlar: günlük rutin (ayar "rutin_kota") ----------------
// Her gün çözülecek sabit kalemler. Öğrenci "Çalışmam"da konuya kalemin adını yazınca o kaleme sayılır.
function rutinEditoru(kutu, ilk, api, salt) {
  let liste = ilk.map(k => ({ ...k }));
  const dersSec = sec => secenekler(Object.entries(DERSLER).map(([k, v]) => [k, v.ad]), sec);
  const oku = () => { liste = $$("[data-rk]", kutu).map((s, i) => ({ id: liste[i] && liste[i].id, ad: $("[name=ad]", s).value.trim(), ders: $("[name=ders]", s).value, hedef: Math.round(Number($("[name=hedef]", s).value)) || 0 })); };
  const ciz = () => {
    kutu.innerHTML = `<h2>Günlük rutin</h2>
      <p class="small muted">Öğrencilerin her gün çözeceği sabit kalemler. Öğrenci "Çalışmam"da kalemin düğmesine dokunup kaydeder; ilerlemesi ve serisi "Bugün" ekranında görünür.</p>
      ${salt ? `<div class="tasks">${liste.map(k => `<div class="task"><b>${esc(k.ad)}</b><span class="small muted">${esc(dersAdi(k.ders))} · günde ${k.hedef} soru</span></div>`).join("") || bos("Kalem yok.")}</div>`
      : `<div class="rutin-ayar">${liste.map((k, i) => `<div class="rutin-satir" data-rk="${i}">
          <label class="f">Kalem<input type="text" name="ad" maxlength="30" value="${esc(k.ad)}" placeholder="Ör. Paragraf" required></label>
          <label class="f">Ders<select name="ders">${dersSec(k.ders || "tr")}</select></label>
          <label class="f">Günlük hedef<input type="number" name="hedef" min="1" max="300" step="1" inputmode="numeric" value="${esc(k.hedef)}"></label>
          <button class="btn ghost sm" type="button" data-rsil="${i}" aria-label="${esc(k.ad || "Kalem")} kalemini çıkar">Çıkar</button></div>`).join("")}</div>
        ${liste.length ? "" : `<p class="small muted">Kalem yoksa varsayılan (20 paragraf, 20 problem) kullanılır.</p>`}
        <div class="row-gap"><button class="btn ghost sm" type="button" id="rEkle">+ Kalem ekle</button><button class="btn" type="button" id="rKaydet">Kaydet</button></div>
        <p class="small muted">Kalem adı, öğrencinin yazdığı konuda geçmeli (ör. "Paragraf" → "Paragraf · 3D"). Matematik kalemine geometri kayıtları da sayılır.</p>`}`;
    if (salt) return;
    $$("[data-rsil]", kutu).forEach(b => b.onclick = () => { oku(); liste.splice(+b.dataset.rsil, 1); ciz(); });
    $("#rEkle", kutu).onclick = () => { oku(); if (liste.length >= 8) { toast("En çok 8 kalem."); return; } liste.push({ ad: "", ders: "tr", hedef: 20 }); ciz(); const s = $$("[data-rk] [name=ad]", kutu).pop(); if (s) s.focus(); };
    $("#rKaydet", kutu).onclick = async e => {
      oku();
      const bosAd = liste.find(k => !k.ad);
      if (bosAd) { toast("Her kalemin bir adı olsun."); return; }
      if (liste.some(k => !(k.hedef >= 1 && k.hedef <= 300))) { toast("Günlük hedef 1 ile 300 arasında olmalı."); return; }
      const adlar = liste.map(k => k.ad.toLocaleLowerCase("tr"));
      if (new Set(adlar).size !== adlar.length) { toast("Aynı adla iki kalem olmasın."); return; }
      const kayit = liste.map(k => ({ id: k.id || k.ad.toLocaleLowerCase("tr").replace(/\s+/g, "-"), ad: k.ad, ders: k.ders, hedef: k.hedef }));
      e.target.disabled = true;
      try { await api.ayarKaydet("rutin_kota", kayit); liste = kayit.length ? kayit : VARSAYILAN_KOTA.map(k => ({ ...k })); toast("Günlük rutin kaydedildi."); ciz(); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    };
  };
  ciz();
}

// ---------------- Ayarlar: otomatik işler (sunucu: supabase/functions/zamanli) ----------------
// Ayarlar `ayar` tablosunda: sabah_paragraf, cuma_testi_oto, takvim_oto, kisisel_odev (şema: lib/zamanliSecim.js).
// Her değişiklik hemen kaydedilir. Mesul (salt) yalnız görür.
const GUN_UZUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
function otoEditoru(kutu, A, api, salt) {
  const t = trSimdi().gun;
  const dis = salt ? "disabled" : "";
  const anahtarKutu = (ad, acik, baslik) => `<label class="bar tek-satir tiklanir"><b class="esnek">${baslik}</b>
    <span class="row-gap small sabit"><input type="checkbox" data-oto="${ad}" aria-label="${baslik}" ${acik ? "checked" : ""} ${dis}> ${acik ? "Açık" : "Kapalı"}</span></label>`;
  const ayirici = `<hr class="ayrac genis">`;
  const ciz = () => {
    const P = A.sabah_paragraf, K = A.kisisel_odev, PH = A.paragraf_hatirlat, PO = A.paragraf_ozet;
    const gunler = onumuzdekiGunler(P, t, 14);
    kutu.innerHTML = `<h2>Otomatik işler</h2>
      <p class="small muted">Bunlar saatinde kendiliğinden yapılır.</p>
      ${anahtarKutu("sabah_paragraf", P.acik, "Sabah paragraf testi")}
      <p class="small muted">Seçili günlerde saatinde bütün sınıfa 20 paragraf sorusu ve bildirim gider. Test 3 gün önce telefona iner (internetsiz de çözülür), günü gelmeden görünmez.</p>
      ${P.acik ? `<label class="row-gap small">Saat <input type="time" id="pSaat" value="${esc(P.saat)}" step="300" ${dis} aria-label="Paragraf testi saati"></label>
      <p class="small ara-baslik"><b>Günler</b> <span class="muted">(her hafta tekrar eder)</span></p>
      <div class="chips" role="group" aria-label="Paragraf testi günleri">${GUN_KISA.map((g, i) => `<button type="button" class="chip" data-pgun="${i + 1}" aria-pressed="${P.gunler.includes(i + 1)}" aria-label="${GUN_UZUN[i]}" ${dis}>${g}</button>`).join("")}</div>
      <p class="small ara-baslik"><b>Önümüzdeki 14 gün</b> <span class="muted">${salt ? "" : "· bir güne dokunun: o gün kapanır, yine dokunun: açılır"}</span></p>
      <div class="chips" role="group" aria-label="Önümüzdeki 14 gün">${gunler.map(g => {
        const d = Number(g.gun.slice(8)), ad = `${GUN_KISA[g.hg - 1]} ${d}${g.gun === t ? " · bugün" : ""}`;
        if (!g.secili) return `<button type="button" class="chip" disabled style="opacity:.45" aria-label="${GUN_UZUN[g.hg - 1]} ${d}: test günü değil">${ad}</button>`;
        return `<button type="button" class="chip" data-pkapat="${g.gun}" aria-pressed="${g.ver}" ${g.kapali ? `style="text-decoration:line-through"` : ""} aria-label="${GUN_UZUN[g.hg - 1]} ${d}: ${g.kapali ? "kapalı, açmak için dokunun" : "test var, kapatmak için dokunun"}" ${dis}>${ad}</button>`;
      }).join("")}</div>` : ""}
      ${anahtarKutu("paragraf_hatirlat", PH.acik, "Çözmeyenlere hatırlatma")}
      <p class="small muted">O günün paragraf testini (çalar saatle ya da elle verilmiş) teslim etmeyen öğrenciye iki kez bildirim gider; dokununca test açılır.</p>
      ${PH.acik ? `<div class="row-gap">${PH.saatler.map((s, i) => `<label class="row-gap small">${i + 1}. hatırlatma <input type="time" data-phsaat="${i}" value="${esc(s)}" step="300" ${dis} aria-label="${i + 1}. hatırlatma saati"></label>`).join("")}</div>
      ${P.acik && PH.saatler.some(s => s < P.saat) ? `<p class="small down">Test ${esc(P.saat)}'de veriliyor; ondan önceki hatırlatma gitmez.</p>` : ""}` : ""}
      ${anahtarKutu("paragraf_ozet", PO.acik, "Paragraf özeti (size)")}
      <p class="small muted">Bu saatlerde size bildirim gelir: kaç kişi çözdü, ortalama net, yanlış ve süre, çözmeyenlerin adları. Dokununca öğrenci öğrenci rapor açılır. Test olmayan gün gelmez.</p>
      ${PO.acik ? `<div class="row-gap">${PO.saatler.map((s, i) => `<label class="row-gap small">${i + 1}. özet <input type="time" data-posaat="${i}" value="${esc(s)}" step="300" ${dis} aria-label="${i + 1}. özet saati"></label>`).join("")}</div>` : ""}
      ${ayirici}
      ${anahtarKutu("cuma_testi_oto", A.cuma_testi_oto.acik, "Cuma testi")}
      <p class="small muted">Perşembe 20:00'de etüt planındaki konulardan Cuma testi hazırlanır (SAY ve EA ayrı); elle verdiyseniz tekrar verilmez.</p>
      ${ayirici}
      ${anahtarKutu("takvim_oto", A.takvim_oto.acik, "Deneme takvimi kendini yenilesin")}
      <p class="small muted">Her Pazartesi sonraki 4 Pazarın denemesi Deneme takvimi ayarıyla hazırlanır; tatil ve yazılı haftaları atlanır.</p>
      ${ayirici}
      ${anahtarKutu("kisisel_odev", K.acik, "Haftalık kişisel ödev")}
      <p class="small muted">Her öğrenciye zayıf konularından ödev <b>taslağı</b> hazırlanır; siz onaylamadan öğrenci görmez.</p>
      ${K.acik ? `<div class="row-gap">
        <label class="row-gap small">Gün <select id="kGun" ${dis}>${secenekler(GUN_UZUN.map((g, i) => [i + 1, g]), K.gun)}</select></label>
        <label class="row-gap small">Soru <select id="kAdet" ${dis}>${secenekler([[10, "10 soru"], [15, "15 soru"], [20, "20 soru"]], K.adet)}</select></label></div>` : ""}
      ${ayirici}
      <p class="small muted"><b>Hatırlatmalar</b> (hep açık): ödevin son gününden bir gün önce 19:30'da teslim etmeyen öğrenciye; Pazartesi 07:30 size “haftalık özet hazır”; ayın 1'i 08:00 size “veli raporları hazır”.</p>`;
    if (salt) return;
    const kaydet = async (k, yeni, mesaj = "Kaydedildi.") => {
      const eski = A[k];
      A[k] = k === "sabah_paragraf" ? kapaliTemizle(yeni, t) : yeni; ciz();
      try { await api.ayarKaydet(k, A[k]); toast(mesaj); } catch (err) { A[k] = eski; ciz(); toast("Kaydedilemedi: " + err.message, 4000); }
    };
    $$("[data-oto]", kutu).forEach(c => c.onchange = () => kaydet(c.dataset.oto, { ...A[c.dataset.oto], acik: c.checked }, c.checked ? "Açıldı." : "Kapatıldı."));
    const ps = $("#pSaat", kutu); if (ps) ps.onchange = () => { if (/^\d{2}:\d{2}$/.test(ps.value)) kaydet("sabah_paragraf", { ...A.sabah_paragraf, saat: ps.value }, `Saat ${ps.value} oldu.`); };
    $$("[data-pgun]", kutu).forEach(b => b.onclick = () => {
      const g = +b.dataset.pgun, l = A.sabah_paragraf.gunler;
      const yeni = l.includes(g) ? l.filter(x => x !== g) : [...l, g].sort((x, y) => x - y);
      if (!yeni.length) { toast("En az bir gün seçili kalsın; tamamen durdurmak için kapatın."); return; }
      kaydet("sabah_paragraf", { ...A.sabah_paragraf, gunler: yeni });
    });
    $$("[data-pkapat]", kutu).forEach(b => b.onclick = () => {
      const g = b.dataset.pkapat, l = A.sabah_paragraf.kapali_gunler, kapali = l.includes(g);
      kaydet("sabah_paragraf", { ...A.sabah_paragraf, kapali_gunler: kapali ? l.filter(x => x !== g) : [...l, g] },
        `${trTarih(g)} ${GUN_UZUN[haftaGunu(g) - 1]}: ${kapali ? "test verilecek" : "test verilmeyecek"}.`);
    });
    $$("[data-phsaat]", kutu).forEach(x => x.onchange = () => {
      if (!/^\d{2}:\d{2}$/.test(x.value)) return;
      const saatler = [...A.paragraf_hatirlat.saatler]; saatler[+x.dataset.phsaat] = x.value;
      if (saatler[0] >= saatler[1]) { toast("2. hatırlatma 1.'den sonra olmalı."); ciz(); return; }
      kaydet("paragraf_hatirlat", { ...A.paragraf_hatirlat, saatler }, `${+x.dataset.phsaat + 1}. hatırlatma ${x.value} oldu.`);
    });
    $$("[data-posaat]", kutu).forEach(x => x.onchange = () => {
      if (!/^\d{2}:\d{2}$/.test(x.value)) return;
      const saatler = [...A.paragraf_ozet.saatler]; saatler[+x.dataset.posaat] = x.value;
      if (saatler.some((s, i) => i && s <= saatler[i - 1])) { toast("Özet saatleri sırayla artmalı."); ciz(); return; }
      kaydet("paragraf_ozet", { ...A.paragraf_ozet, saatler }, `${+x.dataset.posaat + 1}. özet ${x.value} oldu.`);
    });
    const kg = $("#kGun", kutu); if (kg) kg.onchange = () => kaydet("kisisel_odev", { ...A.kisisel_odev, gun: +kg.value });
    const ka = $("#kAdet", kutu); if (ka) ka.onchange = () => kaydet("kisisel_odev", { ...A.kisisel_odev, adet: +ka.value });
  };
  ciz();
}
