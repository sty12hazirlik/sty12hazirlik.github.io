// Günlük paragraf raporu (hoca): o günün sabah paragraf testi için öğrenci öğrenci durum —
// kim çözdü / yarım bıraktı / hiç başlamadı, doğru-yanlış-boş, net, çözme süresi, teslim saati.
// Zamanlı özet bildirimi (migration 0032, Ayarlar → "Paragraf özeti", varsayılan 08:00 · 09:00 · 15:30)
// buraya açar: #/paragraf-rapor?gun=YYYY-MM-DD. Aynı gün birden çok paragraf testi varsa öğrenci başına toplanır.
import { esc, trTarih } from "../core/util.js";
import { bos, pill, $ } from "../core/ui.js";
import { adres } from "../core/router.js";
import { sinifVerisi, sayfaBaslik, tabloEtiketle } from "./ortak.js";
import { paragrafOdeviMi, odevGunu, trSimdi } from "../lib/zamanliSecim.js";

const f2 = x => (Math.round(x * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
const saatOf = iso => iso ? new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }) : "";
// Çözme süresi: uygulamanın soru soru tuttuğu saniyeler (sureler; "_" ile başlayanlar ek bilgi)
const sureSn = s => Object.entries((s && s.sureler) || {}).filter(([k]) => !k.startsWith("_")).reduce((t, [, v]) => t + (Number(v) || 0), 0);
const dkYaz = sn => !sn ? "–" : sn < 60 ? `${Math.round(sn)} sn` : `${Math.round(sn / 60)} dk`;

// gun için öğrenci satırları: [{o, durum: "teslim"|"yarim"|"yok", d, y, b, net, sn, teslim, isaret, cikis}]
export function paragrafGunu(odevler, satirlar, ogrenciler, gun) {
  const testler = odevler.filter(o => paragrafOdeviMi(o) && odevGunu(o) === gun);
  const tid = new Set(testler.map(t => t.id));
  const soru = testler.reduce((t, o) => t + (o.soru_idler || []).length, 0);
  const r = [];
  for (const o of ogrenciler) {
    const s = satirlar.filter(x => x.ogrenci_id === o.id && tid.has(x.odev_id));
    if (!s.length) continue; // bu güne testi yok
    const tes = s.filter(x => x.teslim), hepsi = tes.length === s.length;
    const d = tes.reduce((t, x) => t + (Number(x.dogru) || 0), 0), y = tes.reduce((t, x) => t + (Number(x.yanlis) || 0), 0), b = tes.reduce((t, x) => t + (Number(x.bos) || 0), 0);
    const isaret = s.filter(x => !x.teslim).reduce((t, x) => t + Object.values(x.cevaplar || {}).filter(Boolean).length, 0);
    const cikis = s.reduce((t, x) => t + (Number((x.sureler || {})._cikis) || 0), 0);
    r.push({
      o, durum: hepsi ? "teslim" : tes.length || isaret ? "yarim" : "yok",
      d, y, b, net: d - y / 4, sn: s.reduce((t, x) => t + sureSn(x), 0),
      teslim: tes.map(x => x.teslim).sort().pop() || null, isaret, cikis,
    });
  }
  const SIRA = { teslim: 0, yarim: 1, yok: 2 };
  r.sort((a, b) => SIRA[a.durum] - SIRA[b.durum] || (a.durum === "teslim" ? b.net - a.net : 0) || a.o.ad.localeCompare(b.o.ad, "tr"));
  return { testler, soru, r };
}

export async function paragrafRaporEkrani(el, params, ctx) {
  const { api } = ctx;
  const bugun = trSimdi().gun;
  const gun = /^\d{4}-\d{2}-\d{2}$/.test(params.gun || "") ? params.gun : bugun;
  const [V, odevler, satirlar] = await Promise.all([sinifVerisi(api), api.odevler(), api.odevOgrencileri({})]);
  if (!ctx.gecerli()) return;
  const G = paragrafGunu(odevler, satirlar, V.ogrenciler, gun);
  const sec = `<label class="row-gap small">Gün <input type="date" id="prGun" value="${esc(gun)}" max="${esc(bugun)}"></label>`;
  if (!G.testler.length) {
    el.innerHTML = sayfaBaslik("Paragraf raporu") + `<div class="panel"><div class="bar"><h2>${esc(trTarih(gun, true))}</h2>${sec}</div>${bos("Bu gün sabah paragraf testi verilmemiş.")}</div>`;
    baglaGun(el); return;
  }
  const yapan = G.r.filter(x => x.durum === "teslim"), yarim = G.r.filter(x => x.durum === "yarim"), yok = G.r.filter(x => x.durum === "yok");
  const ort = l => l.length ? l.reduce((t, x) => t + x, 0) / l.length : null;
  const ortNet = ort(yapan.map(x => x.net)), ortY = ort(yapan.map(x => x.y)), ortSn = ort(yapan.filter(x => x.sn).map(x => x.sn));
  const durumHucre = x => x.durum === "teslim" ? pill(`Çözdü · ${saatOf(x.teslim)}`, "g")
    : x.durum === "yarim" ? pill(x.isaret ? `Yarım · ${x.isaret} işaretli` : "Yarım", "m") : pill("Başlamadı", "b");
  const satir = x => `<tr><td><a href="${adres("ogrenci", { id: x.o.id })}"><b>${esc(x.o.ad)}</b></a></td><td>${durumHucre(x)}</td>
    <td class="num">${x.durum === "teslim" ? x.d : "–"}</td><td class="num">${x.durum === "teslim" ? x.y : "–"}</td><td class="num">${x.durum === "teslim" ? x.b : "–"}</td>
    <td class="num"><b>${x.durum === "teslim" ? f2(x.net) : "–"}</b></td><td class="num">${dkYaz(x.sn)}${x.cikis ? ` <span class="small muted" title="Çözerken uygulamadan çıkma sayısı">· ${x.cikis} çıkış</span>` : ""}</td></tr>`;
  el.innerHTML = sayfaBaslik("Paragraf raporu") + `
    <div class="panel"><div class="bar"><h2>${esc(trTarih(gun, true))}</h2>${sec}</div>
      <div class="row-gap">${pill(`${yapan.length}/${G.r.length} çözdü`, yapan.length === G.r.length ? "g" : "m")}
        ${yarim.length ? pill(`${yarim.length} yarım`, "m") : ""} ${yok.length ? pill(`${yok.length} başlamadı`, "b") : ""}
        <span class="small muted">${G.soru} soru${ortNet != null ? ` · ort. net <b>${f2(ortNet)}</b> · ort. yanlış ${f2(ortY)}` : ""}${ortSn ? ` · ort. süre ${dkYaz(ortSn)}` : ""}</span></div>
      <div class="scroll"><table class="kart-tablo"><thead><tr><th>Öğrenci</th><th>Durum</th><th class="num">D</th><th class="num">Y</th><th class="num">B</th><th class="num">Net</th><th class="num">Süre</th></tr></thead>
        <tbody>${G.r.map(satir).join("")}</tbody></table></div>
      <p class="small muted">Süre: uygulamada soruların başında geçen toplam süre. ${G.testler.map(t => `<a href="${adres("odev-detay", { id: t.id })}">${esc(t.ad)} ayrıntısı</a>`).join(" · ")}</p>
    </div>`;
  tabloEtiketle(el);
  baglaGun(el);
}
function baglaGun(el) {
  const g = $("#prGun", el);
  if (g) g.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(g.value)) location.hash = adres("paragraf-rapor", { gun: g.value }); };
}
