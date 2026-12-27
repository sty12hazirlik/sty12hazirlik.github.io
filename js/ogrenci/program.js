// Programım: haftalık düzen (SPEC 3. bölüm) + akşam etüdü (ETUT[alan]) + "bu hafta sana özel" 3 görev.
import { simgeYazi } from "../core/simge.js";
import { esc, dersAdi, GUNLER, bugun, gunFarki, haftaBasi, gunEkle } from "../core/util.js";
import { etutPlani, gununEtudu, planDevamEdiyor, planHtml } from "../core/etut.js";
import { bos } from "../core/ui.js";
import { adres } from "../core/router.js";
import { YKS_TARIHI } from "../core/hedef.js";
import { OBP_OGRENCIDE } from "../config.js";
import { rutinDurumu } from "./rutin.js";
import { kazanimBasarisi } from "../core/net.js";
import { konuGruplari, konuAnahtari, konuIlgili, konuDurumu, durumMetni, buAy, ayAdi } from "../hoca/yol.js";
import { denemeVerisi, kazanimSozlugu, kazanimAdi, zayifKazanimlar, haftaGorevleri, gorevSatiri, gorevBagla, sinifDuzeyi, alanAdi, haftaYapilanlar, gunNo, gorevGunleri, gunPlani, gorevDurumu, haftaDenemesi } from "./ortak.js";

// Son 90 gün ve 12. sınıf eşikleri
const SON_DUZLUK = "2028-03-15", ON_IKI_BASI = "2027-09-01";

export async function programEkrani(el, params, ctx) {
  const { api, ben } = ctx;
  const [dv, KZ, videolar, sinif, saat, plan, yapilan, rutin, takvim, etut] = await Promise.all([denemeVerisi(api, ben.id), kazanimSozlugu(api), api.videolar({}).catch(() => []), sinifDuzeyi(ctx), api.ayar("deneme_saati").catch(() => null), api.konuPlan().catch(() => []), haftaYapilanlar(api, ben.id), rutinDurumu(api, ben.id).catch(() => null), api.ayar("deneme_takvimi").catch(() => null), etutPlani(api, ben.alan)]);
  if (!ctx.gecerli()) return;
  const bugunT = bugun();
  const onIki = sinif >= 12 || bugunT >= ON_IKI_BASI;
  const rutinHtml = rutin && rutin.kalemler.length ? `<div class="kota-gun"><div class="bar"><b class="small">Günlük rutin</b>${rutin.seri ? `<span class="pill ${rutin.bugunVar ? "g" : "m"}">🔥 ${rutin.seri} gün</span>` : ""}</div>
      <div class="chips">${rutin.kalemler.map(k => `<a class="chip kota-chip${k.tamam ? " tamam" : ""}" href="${adres("calisma", { konu: k.ad, ...(k.ders ? { ders: k.ders } : {}) })}" aria-label="${esc(k.ad)}: bugün ${k.yapilan}/${k.hedef}, kayıt gir">${esc(k.ad)} <b>${k.yapilan}/${k.hedef}</b>${k.tamam ? " ✓" : ""}</a>`).join("")}</div></div>` : "";
  const bugunNo = gunNo(), pazar = haftaDenemesi(takvim, bugunT);
  const zayif = haftaGorevleri(dv);
  const gg = gorevGunleri(sinif);
  const gorevGunu = Object.fromEntries(zayif.map((r, i) => [gg[i], r]));
  const gun = i => {
    const planli = gununEtudu(etut, gunEkle(haftaBasi(bugunT), i), i, ben.alan);
    const satirlar = gunPlani(i, { sinif, alan: ben.alan, saat, pazar, planli });
    const r = gorevGunu[i];
    if (r) satirlar.splice(2, 0, ["Okul dönüşüne ek", "Sana özel: " + kazanimAdi(KZ[r.id]) + (gorevDurumu(ben.id, r.id, yapilan) ? " ✓" : "")]);
    return `<div class="gun ${i === bugunNo ? "bugun" : ""}"><div class="bar"><b>${GUNLER[i]}</b>${i === bugunNo ? `<span class="pill a">bugün</span>` : ""}</div>
    <div class="kv">${satirlar.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join("")}</div>${i === bugunNo ? rutinHtml : ""}</div>`;
  };

  const yolHtml = yolBolumu(plan, KZ, dv, ben.alan);
  el.innerHTML = `${sonDuzlukHtml(bugunT, onIki)}<div class="panel"><div class="bar"><h2>Bu haftaki programım</h2><span class="pill a">${esc(alanAdi(ben.alan))} · ${sinif}. sınıf</span></div>
    <div class="gunler">${[0, 1, 2, 3, 4, 5, 6].map(gun).join("")}</div>
    <p class="small muted">Sabah ve okul dönüşü TYT, akşam etüdünde okul dersleri (${OBP_OGRENCIDE ? "OBP" : "okul notları"} ve AYT temeli). Deneme yanlışları defterden işlenir.</p>
    ${onIki && bugunT < SON_DUZLUK ? `<div class="callout small"><span>${simgeYazi("takvim")}<b>Deneme takvimini hocan belirler.</b> Her denemenin yanlışlarını aynı hafta defterinde çöz.</span></div>` : ""}
  </div>
  ${planDevamEdiyor(etut, bugunT) ? planHtml(etut, bugunT, { alan: ben.alan }) : ""}
  ${yolHtml}
  <div class="panel"><h2>Bu hafta sana özel</h2>
    ${zayif.length ? `<p class="small muted">En çok zorlandığın kazanımlar: gününde okul dönüşü çalış, bitirince "Yaptım → kaydet".</p><div class="tasks">${zayif.map((r, i) => gorevSatiri({ k: KZ[r.id], r, baslik: `${GUNLER[gg[i]]} okul dönüşü: ${kazanimAdi(KZ[r.id])}`, oid: ben.id, videolar, yapilan })).join("")}</div>`
      : bos("Birkaç deneme çözünce sana özel görevler burada çıkacak.")}
  </div>`;
  gorevBagla(el, () => programEkrani(el, params, ctx));
}

// Son düzlük (YKS'ye son ~90 gün): önerilen ritim
function sonDuzlukHtml(bugunT, onIki) {
  if (bugunT < SON_DUZLUK || bugunT > YKS_TARIHI) return "";
  const kalan = gunFarki(bugunT, YKS_TARIHI);
  return `<div class="panel son-duzluk"><div class="bar"><h2>${simgeYazi("bayrak")}Son düzlük</h2><span class="pill a">${kalan ? `YKS'ye ${kalan} gün` : "Bugün YKS!"}</span></div>
    <p class="small">Konular bitti; artık iş ritim ve tekrar. Her gün biraz, her gün düzenli.</p>
    <ul class="small son-duzluk-l">
      <li><b>Hocanın verdiği deneme takvimine uy</b>; denemeyi sınav saatinde ve süre tutarak çöz.</li>
      <li><b>Her gün karma tekrar: 40 soru</b>, farklı derslerden karışık.</li>
      <li><b>Deneme sonrası analiz</b>: aynı gün yanlış ve boşlarına neden seç, defterde yeniden çöz.</li>
      <li><b>Uyku düzeni</b>: her gün aynı saatte yat, sınav sabahına göre erken kalk.</li>
    </ul>
    <p class="small muted">Bu son düzlükte istikrar, yeni konudan daha çok kazandırır. Sen yaparsın!</p></div>`;
}

// Yol haritası: bu ayın konuları ve geride kalanlar (öğretmenin konu planından, öğrencinin alanına göre)
function yolBolumu(plan, KZ, dv, alan) {
  if (!plan.length) return "";
  const gMap = Object.fromEntries(konuGruplari(Object.values(KZ)).map(g => [g.a, g]));
  const km = kazanimBasarisi(dv.denemeler, dv.cevaplar.filter(c => c.onayli), dv.ek);
  const cur = buAy();
  const l = plan.map(p => ({ g: gMap[konuAnahtari(p.ders, Number(p.sinif), p.konu)], ay: p.ay })).filter(x => x.g && x.ay && x.ay <= cur && konuIlgili(x.g, alan))
    .map(x => ({ ...x, d: konuDurumu(x.g, km) }));
  const once = { b: 0, m: 1, n: 2, g: 3 }; // önce zayıf olanlar
  const buAyL = l.filter(x => x.ay === cur).sort((a, b) => once[a.d.renk] - once[b.d.renk]);
  const geride = l.filter(x => x.ay < cur && (x.d.renk === "b" || x.d.renk === "n")).sort((a, b) => once[a.d.renk] - once[b.d.renk] || (a.ay < b.ay ? 1 : -1));
  if (!buAyL.length && !geride.length) return "";
  const satir = (x, gecmis) => `<div class="bar tek-satir"><span class="small tasma-yok">${esc(x.g.konu)} <span class="muted">· ${esc(dersAdi(x.g.ders))}${gecmis ? " · " + esc(ayAdi(x.ay, true)) : ""}</span></span><span class="pill ${x.d.renk}" title="${x.d.soru} sorudan ${x.d.dogru} doğru">${esc(durumMetni(x.d, gecmis))}</span></div>`;
  const parca = (baslik, liste, gecmis, enCok) => liste.length ? `<div class="dikey"><b class="small">${baslik}</b>${liste.slice(0, enCok).map(x => satir(x, gecmis)).join("")}${liste.length > enCok ? `<span class="small muted">+${liste.length - enCok} konu daha</span>` : ""}</div>` : "";
  return `<div class="panel"><div class="bar"><h2>Bu ayın konuları</h2><span class="pill a">${esc(ayAdi(cur))}</span></div>
    ${parca("Bu ay", buAyL, false, 4)}${parca("Geride kalanlar", geride, true, 3)}
    <p class="small muted">Yeşil: %70 ve üstü. Gri: henüz yeterli soru yok. Çalıştıkça güncellenir.</p></div>`;
}
