// Soru bankası görseli: soru resmi bizde saklanmaz. Her soru, herkese açık bir sayfa resminde
// (sayfa_url, w×h piksel) yüzde cinsinden bir dikdörtgendir: kutu {sol, ust, gen, yuk}.
// Kırpma tarayıcıda yapılır: kap kutunun en-boy oranında, taşanı gizler; resim kutu kabın
// genişliğini dolduracak kadar büyütülüp sola/yukarı kaydırılır. Yüzde kenar boşlukları
// kabın GENİŞLİĞİNE göre hesaplandığı için iki kaydırma da genişlik cinsinden yazılır.
import { esc } from "../core/util.js";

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

// Kırpılmış soru. buyut: dokununca büyük görünüm açılsın (soruBuyutBagla ile)
export function soruKirp(s, { alt = "Soru", buyut = true } = {}) {
  if (!s || !s.sayfa_url) return `<div class="soru-kirp yok">Soru görseli yok.</div>`;
  const o = olcu(s);
  const ic = `<img src="${esc(s.sayfa_url)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
      style="width:${o.genislik.toFixed(3)}%;margin-left:${o.solKay.toFixed(3)}%;margin-top:${o.ustKay.toFixed(3)}%"
      onerror="this.closest('.soru-kirp').classList.add('hata')">`;
  return buyut
    ? `<div class="soru-kirp" role="button" tabindex="0" data-soru-buyut="${esc(s.id)}" style="aspect-ratio:${o.oran}" aria-label="${esc(alt)} — büyütmek için dokun">${ic}</div>`
    : `<div class="soru-kirp" style="aspect-ratio:${o.oran}">${ic}</div>`;
}

// kok içindeki [data-soru-buyut] düğmelerine büyütme bağlar. sorular: [soru] ya da {id: soru}
export function soruBuyutBagla(kok, sorular) {
  const m = Array.isArray(sorular) ? Object.fromEntries(sorular.map(s => [s.id, s])) : sorular;
  kok.querySelectorAll("[data-soru-buyut]").forEach(b => {
    const ac = e => { e.preventDefault(); const s = m[b.dataset.soruBuyut]; if (s) soruBuyut(s); };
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
