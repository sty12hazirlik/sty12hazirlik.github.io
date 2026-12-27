// Testte konu ve kazanım başarısı (hoca, 20 Aralık: karma testlerde konuların ve kazanımların yüzdesi çıksın).
// Konu = kazanımın `konu` başlığı (ör. "Sözcük Türleri"); altında kazanımlar (`alt`). Öğrenci sonucu ve hocanın
// ödev sayfası aynı tabloyu kullanır. İptal edilen soru çağıran tarafta çıkarılır.
import { esc, dersAdi } from "./util.js";
import { basariRengi } from "./net.js";

// kalemler: [{kazanim_id, d, y, b}] (soru başına; hocada bütün öğrencilerin toplamı)
// → [{ad, ders, n, d, y, b, soru, oran, alt: [{ad, n, d, y, b, soru, oran}]}], en düşük başarı önce
export function konuBasari(kalemler, KZ = {}) {
  const konular = new Map();
  for (const x of kalemler) {
    const k = x.kazanim_id && KZ[x.kazanim_id];
    const kAnahtar = k ? `${k.ders}|${k.konu}` : "__yok";
    const g = konular.get(kAnahtar) || { ad: k ? k.konu : "Kazanımı girilmemiş", ders: k ? k.ders : "", yok: !k, n: 0, d: 0, y: 0, b: 0, altlar: new Map() };
    konular.set(kAnahtar, g);
    const aAnahtar = k ? x.kazanim_id : "__yok";
    const a = g.altlar.get(aAnahtar) || { ad: k ? (k.alt || "Genel") : "", n: 0, d: 0, y: 0, b: 0 };
    g.altlar.set(aAnahtar, a);
    for (const r of [g, a]) { r.n++; r.d += x.d || 0; r.y += x.y || 0; r.b += x.b || 0; }
  }
  const bitir = r => { r.soru = r.d + r.y + r.b; r.oran = r.soru ? r.d / r.soru : null; return r; };
  const sira = (p, q) => (p.oran == null) - (q.oran == null) || (p.oran ?? 0) - (q.oran ?? 0) || q.n - p.n;
  return [...konular.values()].map(g => {
    const alt = [...g.altlar.values()].map(bitir).sort(sira);
    delete g.altlar;
    return Object.assign(bitir(g), { alt });
  }).sort((p, q) => p.yok - q.yok || sira(p, q));
}

// Tablo: konu satırı kalın, birden çok kazanımı olan konunun kazanımları altında. Konu ya da kazanım tekse boş döner.
export function konuBasariTablosu(gruplar, { dersGoster = false, sade = false } = {}) {
  const kazSayi = gruplar.reduce((t, g) => t + g.alt.length, 0);
  if (!gruplar.length || (gruplar.length < 2 && kazSayi < 2)) return "";
  const yuzde = r => r.oran == null ? "–" : `<span class="kz ${basariRengi(r)}" title="${r.soru} cevaptan ${r.d} doğru">%${Math.round(r.oran * 100)}</span>`;
  // sade (Konular sayfaları, telefonda dar): Konu · Cevap · Başarı; D/Y/B başarının üzerinde (title)
  const satir = sade
    ? (r, ad, cls) => `<tr${cls ? ` class="${cls}"` : ""}><td>${ad}</td><td class="num" title="${r.d} doğru · ${r.y} yanlış · ${r.b} boş">${r.n}</td><td class="num">${yuzde(r)}</td></tr>`
    : (r, ad, cls) => `<tr${cls ? ` class="${cls}"` : ""}><td>${ad}</td><td class="num">${r.n}</td><td class="num">${r.d}</td><td class="num">${r.y}</td><td class="num">${r.b}</td><td class="num">${yuzde(r)}</td></tr>`;
  return `<div class="scroll"><table class="konu-basari"><thead><tr><th>Konu / kazanım</th>${sade ? `<th class="num">Cevap</th>` : `<th class="num">Soru</th><th class="num">D</th><th class="num">Y</th><th class="num">B</th>`}<th class="num">Başarı</th></tr></thead><tbody>
    ${gruplar.map(g => satir(g, g.yok ? `<span class="muted">${esc(g.ad)}</span>` : `<b>${esc(g.ad)}</b>${dersGoster && g.ders ? ` <span class="small muted">${esc(dersAdi(g.ders))}</span>` : ""}`, "konu")
      + (g.alt.length > 1 ? g.alt.map(a => satir(a, `<span class="small">${esc(a.ad)}</span>`, "kazanim")).join("") : "")).join("")}
    </tbody></table></div>`;
}

// Bütün sonuçlardan soru başına kalemler (hocanın Konular sayfası, öğrencinin Konularım sayfası; hoca, 20 Aralık:
// denemelerin ve ödevlerin konu ve kazanım analizi tek olsun). Kaynaklar:
//   ödev teslimleri (odev_ogrenci; satırdaki anahtar geçerli, null olan soru iptal) — odev.tur "deneme" (KTS dahil) deneme sayılır
//   kâğıt denemeler (deneme + cevaplar; sorular[].ans, kazanim_id) — onaylanmamış (onayli === false) sayılmaz
// soruKaz: {soru_id: kazanim_id} · kaynak: "hepsi" | "deneme" | "odev" · ogrenci: yalnız bu öğrencinin
// → [{kazanim_id, d, y, b, tur}] (konuBasari'ya verilir)
export function sonucKalemleri({ odevler = [], satirlar = [], soruKaz = {}, denemeler = [], cevaplar = [], kaynak = "hepsi", ogrenci = null } = {}) {
  const om = new Map(odevler.map(o => [o.id, o])), l = [];
  const ekle = (kazanim_id, v, dogru, tur) => l.push({ kazanim_id: kazanim_id || null, d: v === dogru ? 1 : 0, y: v && v !== dogru ? 1 : 0, b: v ? 0 : 1, tur });
  for (const s of satirlar) {
    if (!s.teslim || !s.anahtar || (ogrenci && s.ogrenci_id !== ogrenci)) continue;
    const o = om.get(s.odev_id); if (!o) continue;
    const tur = o.tur === "deneme" ? "deneme" : "odev";
    if (kaynak !== "hepsi" && kaynak !== tur) continue;
    for (const [id, dogru] of Object.entries(s.anahtar)) if (dogru) ekle(soruKaz[id], s.cevaplar ? s.cevaplar[id] : null, dogru, tur);
  }
  if (kaynak !== "odev") {
    const dm = new Map(denemeler.map(d => [d.id, d]));
    for (const c of cevaplar) {
      if (c.onayli === false || (ogrenci && c.ogrenci_id !== ogrenci)) continue;
      const d = dm.get(c.deneme_id); if (!d) continue;
      for (const q of d.sorular || []) if (q.ans) ekle(q.kazanim_id, c.cevaplar ? c.cevaplar[String(q.no)] : null, q.ans, "deneme");
    }
  }
  return l;
}

// Teslim satırlarındaki soruların kazanımları: {soru_id: kazanim_id} (api.soruBilgi: 200'erli, aynı anda)
export async function soruKazanimlari(api, satirlar) {
  const idler = [...new Set(satirlar.filter(s => s.teslim && s.anahtar).flatMap(s => Object.keys(s.anahtar)))];
  const m = {};
  for (const s of idler.length ? await api.soruBilgi(idler) : []) m[s.id] = s.kazanim_id;
  return m;
}

// Konular sayfasının gövdesi (hoca ve öğrenci aynı): en zayıf konular başta, ilk `ilk` konu; ders seçilebilir.
// gruplar: konuBasari çıktısı. Dönüş HTML; "Hepsini göster" düğmesi data-konu-hepsi.
// Az cevaplı konu (enAz'dan az) en zayıf görünse de listenin sonuna gider: 2 sorudan %0 asıl eksik sayılmaz.
export function konuListesi(gruplar, { ilk = 15, hepsi = false, dersGoster = true, enAz = 5 } = {}) {
  const sayilan = gruplar.filter(g => !g.yok).map((g, i) => [g, i]).sort((a, b) => (a[0].n < enAz) - (b[0].n < enAz) || a[1] - b[1]).map(x => x[0]);
  if (!sayilan.length) return `<p class="muted">Henüz sonuç yok. Ödev ve deneme sonuçları geldikçe dolar.</p>`;
  const gorunen = hepsi ? sayilan : sayilan.slice(0, ilk);
  const tablo = konuBasariTablosu(gorunen, { dersGoster, sade: true })
    || gorunen.map(g => `<p><b>${esc(g.ad)}</b> · %${g.oran == null ? "–" : Math.round(g.oran * 100)} (${g.d}/${g.soru})</p>`).join("");
  const az = gorunen.filter(g => g.n < enAz).length;
  return tablo + (az ? `<p class="small muted">${enAz}'ten az cevaplı konular sonda; sonuçları henüz güvenilir değil.</p>` : "") + (sayilan.length > ilk ? `<div><button type="button" class="btn ghost sm" data-konu-hepsi>${hepsi ? `İlk ${ilk} konuyu göster` : `Bütün konular (${sayilan.length})`}</button></div>` : "");
}
