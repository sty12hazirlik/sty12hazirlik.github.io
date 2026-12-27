// Hesaplamalar (arka uçtan bağımsız): net, kazanım başarısı, eğilim, projeksiyon, OBP.

// Bir denemenin tek öğrenci için sonucu.
// deneme.sorular = [{no, ders, ans, kazanim_id}], cevaplar = {"1":"A", "2":null, ...}
export function denemeSonucu(deneme, cevaplar) {
  const dersler = {};
  const yanlis = [], bos = [];
  let d = 0, y = 0, b = 0;
  for (const s of deneme.sorular || []) {
    const c = cevaplar ? cevaplar[String(s.no)] : null;
    const r = dersler[s.ders] || (dersler[s.ders] = { d: 0, y: 0, b: 0, net: 0 });
    if (!c) { r.b++; b++; bos.push(s.no); }
    else if (c === s.ans) { r.d++; d++; }
    else { r.y++; y++; yanlis.push(s.no); } // "*" (çift işaret) yanlış sayılır
  }
  for (const k in dersler) dersler[k].net = dersler[k].d - dersler[k].y / 4;
  return { dersler, d, y, b, toplam_net: d - y / 4, yanlis, bos };
}

// Kazanım başarısı: tüm denemelerdeki soruları kazanıma göre toplar.
// denemeler: [deneme], cevapListesi: [{deneme_id, cevaplar}] (tek öğrenci veya sınıf)
// ek: ödev ve çalışma kaydından gelen satırlar [{kazanim_id, dogru, yanlis, bos}] (core/analiz.js)
export function kazanimBasarisi(denemeler, cevapListesi, ek = []) {
  const dMap = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const m = {};
  for (const c of cevapListesi) {
    const dn = dMap[c.deneme_id]; if (!dn) continue;
    for (const s of dn.sorular || []) {
      if (!s.kazanim_id) continue;
      const r = m[s.kazanim_id] || (m[s.kazanim_id] = { soru: 0, dogru: 0, yanlis: 0, bos: 0 });
      const v = c.cevaplar ? c.cevaplar[String(s.no)] : null;
      r.soru++;
      if (!v) r.bos++; else if (v === s.ans) r.dogru++; else r.yanlis++;
    }
  }
  for (const e of ek) {
    if (!e.kazanim_id) continue;
    const r = m[e.kazanim_id] || (m[e.kazanim_id] = { soru: 0, dogru: 0, yanlis: 0, bos: 0 });
    const d = e.dogru || 0, y = e.yanlis || 0, b = e.bos || 0;
    r.soru += d + y + b; r.dogru += d; r.yanlis += y; r.bos += b;
  }
  for (const k in m) m[k].oran = m[k].soru ? m[k].dogru / m[k].soru : null;
  return m;
}

// Kazanım başarısında değişim: son `gun` gün ile öncesi ayrı ayrı. Gelişme görünsün diye
// kartlarda "önce %33 → son %70 ▲" gösterilir. Tarihler: deneme.tarih, ek satırının tarihi.
// Dönüş: {kazanim_id: {son: {soru, dogru, oran}, once: {...}, fark: oranSon - oranOnce | null}}
export function kazanimDegisimi(denemeler, cevapListesi, ek = [], { gun = 42, bugun = new Date() } = {}) {
  const sinir = new Date(bugun.getTime() - gun * 864e5).toISOString().slice(0, 10);
  const dm = Object.fromEntries(denemeler.map(d => [d.id, d]));
  const m = {};
  const ekle = (k, tarih, d, y, b) => {
    const r = m[k] || (m[k] = { son: { soru: 0, dogru: 0 }, once: { soru: 0, dogru: 0 } });
    const p = (tarih || "") >= sinir ? r.son : r.once;
    p.soru += d + y + b; p.dogru += d;
  };
  for (const c of cevapListesi) {
    const dn = dm[c.deneme_id]; if (!dn) continue;
    for (const s of dn.sorular || []) {
      if (!s.kazanim_id || !s.ans) continue;
      const v = c.cevaplar ? c.cevaplar[String(s.no)] : null;
      ekle(s.kazanim_id, dn.tarih, v === s.ans ? 1 : 0, v && v !== s.ans ? 1 : 0, v ? 0 : 1);
    }
  }
  for (const e of ek) if (e.kazanim_id) ekle(e.kazanim_id, e.tarih, e.dogru || 0, e.yanlis || 0, e.bos || 0);
  for (const k in m) {
    const r = m[k];
    for (const p of [r.son, r.once]) p.oran = p.soru ? p.dogru / p.soru : null;
    r.fark = r.son.soru >= ESIK.enAzSoru && r.once.soru >= ESIK.enAzSoru ? r.son.oran - r.once.oran : null;
  }
  return m;
}

// Kısa değişim metni: "%33 → %70 ▲" (yoksa "")
export function degisimMetni(r) {
  if (!r || r.fark == null) return "";
  const y = x => "%" + Math.round(x * 100);
  return `${y(r.once.oran)} → ${y(r.son.oran)} ${r.fark > 0.05 ? "▲" : r.fark < -0.05 ? "▼" : "="}`;
}

// Defter aralıklı tekrar: adım → gün (1: +3, 2: +10, 3: +30)
export const TEKRAR_GUN = [0, 3, 10, 30];

// Ortak eşikler (bütün ekranlar aynısını kullanır): yeşil ≥ %70, kırmızı < %50, en az 3 soru
export const ESIK = { iyi: 0.7, zayif: 0.5, enAzSoru: 3 };
// Renk sınıfı: g (yeşil) m (sarı) b (kırmızı) n (gri, az veri)
export function basariRengi(r) {
  if (!r || r.soru < ESIK.enAzSoru) return "n";
  return r.oran >= ESIK.iyi ? "g" : r.oran >= ESIK.zayif ? "m" : "b";
}

// Doğrusal eğilim: değerler [{x, y}] veya [y]; {a, b} (y = a + b·x)
export function egilim(degerler) {
  const p = degerler.map((v, i) => typeof v === "number" ? { x: i, y: v } : v).filter(v => v.y != null && !isNaN(v.y));
  if (p.length < 2) return null;
  const n = p.length, sx = p.reduce((s, v) => s + v.x, 0), sy = p.reduce((s, v) => s + v.y, 0);
  const sxx = p.reduce((s, v) => s + v.x * v.x, 0), sxy = p.reduce((s, v) => s + v.x * v.y, 0);
  const den = n * sxx - sx * sx; if (!den) return null;
  const b = (n * sxy - sx * sy) / den, a = (sy - b * sx) / n;
  return { a, b };
}

// "Ne olabilirim": son n değerin eğilimiyle k adım sonrası tahmini (makul sınırlarla)
export function projeksiyon(degerler, adim = 10, enCok = 40) {
  const e = egilim(degerler.slice(-8)); if (!e) return null;
  const n = Math.min(degerler.length, 8);
  const yhat = e.a + e.b * (n - 1 + adim);
  return { tahmin: Math.max(0, Math.min(enCok, yhat)), haftalik: e.b };
}

// ---- OBP ----
// Ders dönem ortalaması: yazılıların ve performansların ortalaması (okul kuralına göre değişebilir;
// burada eşit ağırlıklı basit ortalama). notlar: [{ders, donem, tur, puan}]
export function dersOrtalamalari(notlar) {
  const m = {};
  for (const n of notlar) {
    if (n.puan == null) continue;
    const k = n.ders + "|" + n.donem;
    (m[k] = m[k] || []).push(Number(n.puan));
  }
  const r = {};
  for (const k in m) { const [ders, donem] = k.split("|"); (r[ders] = r[ders] || {})[donem] = m[k].reduce((a, b) => a + b, 0) / m[k].length; }
  return r; // {mat: {"1": 72.5, "2": 80}}
}
export function yilOrtalamasi(ortalamalar) {
  const v = [];
  for (const d in ortalamalar) for (const p in ortalamalar[d]) v.push(ortalamalar[d][p]);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
// Diploma notu (100'lük) → OBP (500'lük): ×5. YKS'ye katkı: OBP × 0,12.
export const obp = diplomaNotu => diplomaNotu == null ? null : diplomaNotu * 5;
export const obpKatkisi = diplomaNotu => diplomaNotu == null ? null : diplomaNotu * 5 * 0.12;
