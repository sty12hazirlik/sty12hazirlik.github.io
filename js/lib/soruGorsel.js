// Soru bankası görseli: soru resmi bizde saklanmaz. Her soru, herkese açık bir sayfa resminde
// (sayfa_url, w×h piksel) yüzde cinsinden bir dikdörtgendir: kutu {sol, ust, gen, yuk}.
// Kırpma tarayıcıda yapılır: kap kutunun en-boy oranında, taşanı gizler; resim kutu kabın
// genişliğini dolduracak kadar büyütülüp sola/yukarı kaydırılır. Yüzde kenar boşlukları
// kabın GENİŞLİĞİNE göre hesaplandığı için iki kaydırma da genişlik cinsinden yazılır.
import { esc } from "../core/util.js";
import { osymParca } from "./osymParca.js";

const sayi = (v, varsayilan) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : varsayilan; };

function olcu(s) {
  const k = s.kutu || {}, w = sayi(s.w, 1276), h = sayi(s.h, 1800);
  const gen = sayi(k.gen, 100), yuk = sayi(k.yuk, 100), sol = Number(k.sol) || 0, ust = Number(k.ust) || 0;
  return {
    oran: `${(gen * w).toFixed(1)} / ${(yuk * h).toFixed(1)}`,
    genislik: 10000 / gen,               // resim genişliği, kabın %'si
    solKay: -(sol / gen) * 100,          // %
    ustKay: -(ust / gen) * (h / w) * 100, // % (kap genişliğine göre)
  };
}

// Resim yüklenemezse (EBA sunucusu ara sıra cevap vermiyor, 12h-v52): 2, 5 ve 10 sn sonra kendiliğinden yeniden
// denenir. Deneme ayrı bir Image ile yapılır; o yüklenince asıl resme aynı adres yeniden verilir (tarayıcı önbellekten
// alır). Hepsi olmazsa kutu "tekrar dene" olur; dokununca (büyütme yerine) baştan denenir.
const BEKLE = [2000, 5000, 10000];
function kapOf(img) { return img && img.closest(".soru-kirp"); }
function yenidenDene(img, sira) {
  const kap = kapOf(img), url = img.getAttribute("src");
  if (!kap || !url) return;
  kap.classList.remove("hata"); kap.classList.add("yukleniyor");
  const dene = () => {
    if (!img.isConnected) return;
    const p = new Image(); p.referrerPolicy = "no-referrer";
    p.onload = () => { if (img.isConnected) { img.dataset.deneme = String(BEKLE.length); img.src = url; } };
    p.onerror = () => {
      if (sira + 1 < BEKLE.length) { yenidenDene(img, sira + 1); return; }
      kap.classList.remove("yukleniyor"); kap.classList.add("hata"); tekrarBagla(img);
    };
    p.src = url;
  };
  setTimeout(dene, sira < 0 ? 0 : BEKLE[sira]);
}
function tekrarBagla(img) {
  const kap = kapOf(img); if (!kap) return;
  kap.addEventListener("click", e => {
    if (!kap.classList.contains("hata")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    yenidenDene(img, -1);
  }, { capture: true, once: true });
}
function resimHata(img) {
  const kap = kapOf(img); if (!kap) return;
  const url = img.getAttribute("src") || "";
  // Yayınevi resmi: 12 saatlik imza bitmiş olabilir. Önce bir kez yeni imza alınır (12h-v58).
  if (url.includes("/object/sign/soru/") && !img.dataset.imza && window.soruImzaYenile) {
    img.dataset.imza = "1";
    kap.classList.remove("hata"); kap.classList.add("yukleniyor");
    window.soruImzaYenile(url).catch(() => null).then(yeni => {
      if (!img.isConnected) return;
      if (yeni) img.src = yeni; else resimHata(img);
    });
    return;
  }
  if (url.startsWith("blob:") || url.startsWith("data:") || Number(img.dataset.deneme || 0) >= BEKLE.length) {
    kap.classList.remove("yukleniyor"); kap.classList.add("hata"); tekrarBagla(img); return;
  }
  img.dataset.deneme = String(BEKLE.length); // asıl resim yeniden hata verirse bir daha zincir başlatma
  yenidenDene(img, 0);
}
function resimTamam(img) { const kap = kapOf(img); if (kap) kap.classList.remove("hata", "yukleniyor"); }
window.soruResimHata = resimHata;
window.soruResimTamam = resimTamam;

// Kırpılmış soru. buyut: dokununca büyük görünüm açılsın (soruBuyutBagla ile)
export function soruKirp(s, secenek = {}) {
  const parca = osymParca(s); // ÖSYM'nin ortak parçası sorunun üstünde ayrı kırpı (12h-v88)
  return parca ? `<div class="soru-parcali">${tekKirp({ ...parca, id: s.id }, { ...secenek, alt: `${secenek.alt || "Soru"}, ortak parça` })}${tekKirp(s, secenek)}</div>` : tekKirp(s, secenek);
}
function tekKirp(s, { alt = "Soru", buyut = true } = {}) {
  if (!s || !s.sayfa_url) return `<div class="soru-kirp yok">Soru görseli yok.</div>`;
  const o = olcu(s);
  const ic = `<img src="${esc(s.sayfa_url)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
      style="width:${o.genislik.toFixed(3)}%;margin-left:${o.solKay.toFixed(3)}%;margin-top:${o.ustKay.toFixed(3)}%"
      onload="window.soruResimTamam&&soruResimTamam(this)" onerror="window.soruResimHata?soruResimHata(this):this.closest('.soru-kirp').classList.add('hata')">`;
  return buyut
    ? `<div class="soru-kirp" role="button" tabindex="0" data-soru-buyut="${esc(s.id)}" style="aspect-ratio:${o.oran}" aria-label="${esc(alt)} — büyütmek için dokun">${ic}</div>`
    : `<div class="soru-kirp" style="aspect-ratio:${o.oran}">${ic}</div>`;
}

// kok içindeki [data-soru-buyut] düğmelerine büyütme bağlar. sorular: [soru] ya da {id: soru}
export function soruBuyutBagla(kok, sorular) {
  const m = Array.isArray(sorular) ? Object.fromEntries(sorular.map(s => [s.id, s])) : sorular;
  kok.querySelectorAll("[data-soru-buyut]").forEach(b => {
    const ac = e => { e.preventDefault(); if (b.classList.contains("hata") || b.classList.contains("yukleniyor")) return; const s = m[b.dataset.soruBuyut]; if (s) soruBuyut(s); };
    b.onclick = ac;
    b.onkeydown = e => { if (e.key === "Enter" || e.key === " ") ac(e); };
  });
}

// Tam ekran görünüm: + / − ile yakınlaştırma; telefonda iki parmakla da büyütülebilir
export function soruBuyut(s) {
  let olcek = innerWidth < 700 ? 1.4 : 1;
  const perde = document.createElement("div");
  perde.className = "perde soru-zoom";
  perde.innerHTML = `<div class="soru-zoom-ust"><button class="btn ghost sm" data-k="-" aria-label="Uzaklaştır">−</button><button class="btn ghost sm" data-k="+" aria-label="Yakınlaştır">+</button><button class="btn sm" data-kapat>Kapat</button></div>
    <div class="soru-zoom-alan"><div class="soru-zoom-ic">${soruKirp(s, { buyut: false })}</div></div>`;
  const ic = perde.querySelector(".soru-zoom-ic");
  const uygula = () => { ic.style.width = `min(${Math.round(olcek * 100)}vw, ${Math.round(olcek * 900)}px)`; };
  uygula();
  const kapat = () => { perde.remove(); document.removeEventListener("keydown", tus); };
  const tus = e => { if (e.key === "Escape") kapat(); };
  perde.querySelector("[data-kapat]").onclick = kapat;
  perde.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { olcek = Math.max(1, Math.min(4, olcek + (b.dataset.k === "+" ? 0.4 : -0.4))); uygula(); });
  perde.addEventListener("click", e => { if (e.target === perde || e.target.classList.contains("soru-zoom-alan")) kapat(); });
  document.addEventListener("keydown", tus);
  document.body.appendChild(perde);
}
