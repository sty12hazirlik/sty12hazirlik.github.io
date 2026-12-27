// Basit hash yönlendirici. Rol modülleri sayfaları kaydeder:
//   sayfalar = [{yol: "karne", ad: "Karnem", ik: "grafik", ana: true, ekran: async (el, params, ctx) => {}}]
// "ana: true" olanlar telefonda alt çubukta görünür (en çok 5; gizli olmayan başka sayfa kalırsa ayrıca "Daha"); hepsi "Daha" penceresinde ve
// geniş ekranda soldaki menüde. İsteğe bağlı: grup (menü başlığı), acik (tek satır açıklama), kisa (alt çubuk adı),
// gizli, ust, rozet (async (ctx) => sayı; menüde kırmızı sayı olarak görünür).
// ik: simge adı (core/simge.js, ör. "kitap"). Eski emoji de çalışır: bilinen emoji çizgi simgeye çevrilir,
// bilinmeyen emoji olduğu gibi kalır.
//
// Bölüm ve alt sekme (isteğe bağlı; menüyü 4–5 bölüme indirmek için):
//   bolum: "odev"   → sayfa "odev" bölümünün bir alt sekmesidir. Aynı bolum değerini taşıyan sayfalar listedeki
//                     sırayla o bölümün sekmeleridir; ilki bölümün başıdır (alt çubukta ana:true ile o durur).
//   sekme: "Hazır"  → alt sekmedeki kısa ad (yoksa kisa, o da yoksa ad).
// Açık sayfa bir bölümdeyse router, #view'in hemen üstündeki #bolumSekme alanına o bölümün sekmelerini
// (ui.js bolumSekmeleri, bağlantı biçiminde) koyar; menüde bölümün başı seçili görünür. Ekran kodu değişmez.
// Gizli sayfa (ör. ödev ayrıntısı) ust ya da bolum ile bağlandığı bölümün sekmelerini gösterir.
import { esc } from "./util.js";
import { guvenli, yukleniyor, pencere, yaziBoyutu, bolumSekmeleri } from "./ui.js";
import { ikon } from "./simge.js";
import { surumBilgisi, simdiGuncelle } from "./guncelle.js";

let SAYFALAR = [], CTX = null, varsayilan = null;

export function kur(sayfalar, ctx) {
  // Her rolde "Rehber": kısa yardım, yazı boyutu, bütün sayfalar
  SAYFALAR = [...sayfalar, { yol: "rehber", ad: "Rehber", ik: "yardim", gizli: true, ekran: rehberEkrani }];
  CTX = ctx; varsayilan = sayfalar[0].yol;
  // Öğrencide de geniş ekranda yan menü (hoca/mesul için main.js "genis" sınıfını koyar)
  document.body.classList.toggle("yan", ctx.ben && ctx.ben.rol === "ogrenci");
  cizNav();
  window.onhashchange = () => git(true);
  git(false);
  rozetleriGuncelle();
}

export const adres = (yol, params = {}) => "#/" + yol + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");
export const yonlen = (yol, params) => { location.hash = adres(yol, params); };
export const yenile = () => git();

function mevcut() {
  const h = location.hash.replace(/^#\/?/, "");
  const [yol, q] = h.split("?");
  return { yol: yol || varsayilan, params: Object.fromEntries(new URLSearchParams(q || "")) };
}

// Menü ikonları core/simge.js'te (tek tip çizgi simgeler). Eski içe aktarmalar için ikon burada da dışa açık.
export { ikon };

const gorunur = () => SAYFALAR.filter(s => !s.gizli);
// Bölüm: aynı "bolum" değerini taşıyan görünür sayfalar (sırayla). Gizli sayfa ust'u üzerinden bağlanır.
const bolumOf = s => s.bolum || (s.ust && (SAYFALAR.find(x => x.yol === s.ust) || {}).bolum) || null;
export const bolumSayfalari = bolum => bolum ? gorunur().filter(x => x.bolum === bolum) : [];
// Sayfaları gruplarına ayırır (sıra korunur): [{grup, sayfalar:[...]}]
function gruplar() {
  const g = [];
  for (const s of gorunur()) {
    const ad = s.grup || "Sayfalar";
    let k = g.find(x => x.grup === ad); if (!k) g.push(k = { grup: ad, sayfalar: [] });
    k.sayfalar.push(s);
  }
  return g;
}
const navLink = (s, sinif = "", ad = s.ad) => `<a class="${sinif}" href="${adres(s.yol)}" data-yol="${s.yol}"${s.acik ? ` title="${esc(s.acik)}"` : ""}><span class="ik" aria-hidden="true">${ikon(s.ik)}</span><span class="ad">${esc(ad)}</span><span class="rozet" data-rozet="${s.yol}" hidden></span></a>`;

function cizNav() {
  const nav = document.getElementById("altnav");
  const ana = SAYFALAR.filter(s => s.ana).slice(0, 5);
  // Alt çubuktaki bir bölümün sekmesi olan sayfa "Daha"ya girmez (bölümün içinden açılır); hiçbir sayfa kalmazsa "Daha" çıkmaz
  const diger = gorunur().filter(s => !ana.includes(s) && !(s.bolum && ana.some(a => a.bolum === s.bolum)));
  // Telefon: alt çubukta ana sayfalar (hoca 5, öğrenci 4) + gerekirse "Daha" (açıklamalı pencerede)
  nav.innerHTML = ana.map(s => navLink(s, "alt-ana", s.kisa || s.ad)).join("")
    + (diger.length ? `<button type="button" id="dahaBtn" class="alt-ana" aria-haspopup="dialog"><span class="ik" aria-hidden="true">${ikon("menu")}</span><span class="ad">Daha</span><span class="rozet" data-rozet="_daha" hidden></span></button>` : "")
    // Hoca ve mesulde menü üst çubukta yalnız ana sayfalar (12h-v79)
    + (CTX.ben && CTX.ben.rol !== "ogrenci" ? "" : gruplar().map(g => `<span class="yan-ayrac" aria-hidden="true">${esc(g.grup)}</span>` + g.sayfalar.map(s => navLink(s, "yan-ek")).join("")).join("")
    + `<span class="yan-ayrac" aria-hidden="true">Yardım</span>` + navLink(SAYFALAR.find(s => s.yol === "rehber"), "yan-ek"));
  const db = document.getElementById("dahaBtn");
  if (db) db.onclick = () => {
    db.setAttribute("aria-expanded", "true");
    pencere(`<div class="bar"><h2>Bütün sayfalar</h2><button class="btn ghost sm" data-k>Kapat</button></div>${sayfaListesi()}
      <a class="btn ghost" href="${adres("rehber")}">${ikon("yardim")} Rehber ve yazı boyutu</a>
      <button type="button" class="btn ghost" data-cikis>Çıkış yap</button>`, (p, kapat) => {
      p.classList.add("menu-pencere");
      p.querySelector("[data-k]").onclick = kapat;
      p.querySelector("[data-cikis]").onclick = () => CTX.cikis();
      p.addEventListener("click", e => { if (e.target.closest("a")) kapat(); });
    }, () => db.setAttribute("aria-expanded", "false"));
  };
}

// Menü rozetleri: sayfa tanımında rozet: async ctx => sayı. "Daha" düğmesi alt çubukta olmayanların toplamını gösterir.
let rozetSayac = {};
export async function rozetleriGuncelle() {
  const l = SAYFALAR.filter(s => typeof s.rozet === "function");
  await Promise.all(l.map(async s => { try { rozetSayac[s.yol] = Number(await s.rozet(CTX)) || 0; } catch { rozetSayac[s.yol] = 0; } }));
  const ana = SAYFALAR.filter(s => s.ana).slice(0, 5).map(s => s.yol);
  rozetSayac._daha = Object.entries(rozetSayac).filter(([y]) => y !== "_daha" && y !== "bildirim" && !ana.includes(y)).reduce((a, [, n]) => a + n, 0);
  document.querySelectorAll("[data-rozet]").forEach(r => {
    const n = rozetSayac[r.dataset.rozet] || 0;
    r.hidden = !n; r.textContent = n > 99 ? "99+" : String(n);
    r.setAttribute("aria-label", n ? `${n} yeni` : "");
  });
}

// Gruplu, açıklamalı sayfa listesi ("Daha" penceresi ve Rehber sayfası)
function sayfaListesi() {
  const { yol } = mevcut();
  return gruplar().map(g => `<section class="sayfa-grup"><h3>${esc(g.grup)}</h3><div class="sayfa-liste">`
    + g.sayfalar.map(s => `<a href="${adres(s.yol)}"${s.yol === yol ? ' aria-current="page"' : ""}><span class="ik" aria-hidden="true">${ikon(s.ik)}</span><span><b>${esc(s.ad)}</b>${s.acik ? `<small>${esc(s.acik)}</small>` : ""}</span></a>`).join("")
    + `</div></section>`).join("");
}

function rehberEkrani(el) {
  const ogr = CTX.ben.rol === "ogrenci";
  const ana = SAYFALAR.filter(s => s.ana).slice(0, 5).map(s => `<b>${esc(s.kisa || s.ad)}</b>`);
  const anaMetni = ana.length > 1 ? ana.slice(0, -1).join(", ") + " ve " + ana[ana.length - 1] : ana.join("");
  // Sayfa adları menüden okunur (menü değişse de metin doğru kalır)
  const ad = (yol, yedek) => { const x = SAYFALAR.find(p => p.yol === yol); return `<b>${esc(x ? x.ad : yedek)}</b>`; };
  const nasil = ogr
    ? [`Uygulama açılınca ${ad(SAYFALAR[0].yol)} gelir: bugünkü işlerin sırayla yazar, sıradaki işin altında tek düğme olur; bitirdiğin tiklenir. Programın ve sözün de burada.`,
       `Kendin çalışmak istersen <b>Çalış</b>'a dokun: dersini ve konunu seç, test hazırlansın. Ödevlerin${SAYFALAR.some(p => p.yol === "cikmis") ? ", çıkmış sınavlar" : ""} ve soru defterin de orada. İnternet giderse de çözmeye devam edebilirsin; cevapların telefonda saklanır, internet gelince kendiliğinden gönderilir.`,
       `Yanlışların kendiliğinden ${ad("defter", "Soru defterim")} sayfasına düşer. Önce kendin yeniden çöz, çözemediğini hocana sor; anlayınca "Anladım" de. O soru 3, 10 ve 30 gün sonra <b>Bugün</b>'de tekrar olarak çıkar; üçünde de doğru çözersen kalıcı olur.`,
       `<b>Durumum</b>'da netlerin, hedefin ve sana en çok net kazandıracak konular var. Denemelerin, ödev sonuçların, konuların ve okulun da orada.`,
       `Bildirimler üstteki zilde. Yazı boyutu ve çıkış bu sayfada.`]
    : CTX.salt
    ? [`${ad("sinif", "Öğrenciler")} sayfası öğrencileri, hedefe uzaklıklarını ve dikkat isteyenleri gösterir.`, "Bir öğrenciye dokunursanız ayrıntısı açılır.", "Bu hesap yalnız okur; bir şey değiştiremez."]
    : [`Güne ${ad(SAYFALAR[0].yol)} sayfasıyla başlayın: sıradaki işiniz en üstte yazar, yanındaki düğme o işi açar. Altında hedefe kimin ne kadar uzak olduğu ve bugün ilgilenilecekler var.`,
       `Yeni bir şey vermek için üstteki turuncu <b>Ödev ya da deneme ver</b> düğmesine basın. Cümle hazır gelir; değiştirmek istediğiniz yere dokunun, “Soruları gör”e basın. Hazır deneme, KTS, kendi kitapçığınız, bankadan seçme ve deneme takvimi de aynı sayfanın altında.`,
       `Bütün deneme ve ödev sonuçları <b>Sonuçlar</b>'da; konu ve kazanım analizi (denemeler ve ödevler birlikte) <b>Konular</b>'da. Etüt, yol haritası, okul notları, videolar, bildirim, hesaplar ve ayarlar <b>Diğer</b>'de.`,
       "Sabah paragraf testi, Cuma testi ve Pazar denemesi Ayarlar'da bir kez açılır; her hafta kendiliğinden gelir.",
       `Ay sonunda ${ad("rapor", "Veli raporu")} sayfasından bütün raporları tek seferde indirip WhatsApp'tan gönderebilirsiniz.`];
  el.innerHTML = `<div class="sayfa-baslik"><h1>Rehber</h1></div>
    <div class="panel"><h2>Nasıl kullanılır?</h2>
      <ol class="rehber-adim">${nasil.map(x => `<li>${x}</li>`).join("")}</ol>
      <p class="muted small">Telefonda alttaki çubukta ${anaMetni || "en çok kullanılan sayfalar"} var; ${document.getElementById("dahaBtn") ? "ötekiler <b>Daha</b> düğmesinde" : ogr ? "öteki sayfalar bunların içinde" : "her bölümün sayfaları üstteki sekmelerde, az açılanlar <b>Diğer</b>'de"}. ${ogr ? "Bilgisayarda bütün sayfalar solda." : "Bilgisayarda aynı menü üstte."}${ogr ? " Bir sorun olursa hocana söyle." : ""}</p>
    </div>
    <div class="panel"><h2>Ana ekrana ekle (bildirimler için)</h2>
      <p>Bildirim alabilmek için uygulamayı telefonun ana ekranına ekleyin. <b>iPhone</b>: Safari'de bu sayfayı açın, alttaki <b>Paylaş</b> düğmesine (yukarı oklu kare) dokunun, <b>Ana Ekrana Ekle</b>'yi seçip <b>Ekle</b>'ye basın. Sonra uygulamayı ana ekrandaki <b>STY 12 Hazırlık</b> simgesinden açın ve bildirim izni sorulunca <b>İzin Ver</b>'e dokunun. <b>Android</b>: Chrome'da sağ üstteki üç noktadan <b>Ana ekrana ekle</b>'yi seçin.</p>
    </div>
    <div class="panel"><h2>Yazı boyutu</h2>
      <p class="muted small">Yalnız bu cihazda geçerlidir.</p>
      <div class="row-gap" role="group" aria-label="Yazı boyutu">
        ${[["normal", "Normal"], ["buyuk", "Büyük"], ["cok", "Çok büyük"]].map(([k, a]) => `<button type="button" class="chip" data-yazi="${k}" aria-pressed="${yaziBoyutu() === k}">${a}</button>`).join("")}
      </div>
    </div>
    <div class="panel"><h2>Uygulama sürümü</h2>
      <p id="surumBilgi" class="small muted">Bakılıyor…</p>
      <div class="row-gap"><button type="button" class="btn ghost sm" id="surumGuncelle">Güncelle</button></div>
    </div>
    <div class="panel"><h2>Hesap</h2><p class="small muted">${esc(CTX.ben.ad)}</p><div class="row-gap"><button type="button" class="btn ghost sm" data-cikis>Çıkış yap</button></div></div>
    <div class="panel"><h2>Bütün sayfalar</h2>${sayfaListesi()}</div>`;
  el.querySelector("[data-cikis]").onclick = () => CTX.cikis();
  const sb = el.querySelector("#surumBilgi"), sg = el.querySelector("#surumGuncelle");
  surumBilgisi().then(({ telefon, yayin }) => {
    if (!sb.isConnected) return;
    const no = s => s ? s.replace(/^12h-/, "") : "–";
    sb.innerHTML = `Bu telefondaki: <b>${esc(no(telefon))}</b> · Yayındaki: <b>${esc(no(yayin))}</b>` +
      (telefon && yayin && telefon !== yayin ? ` <span class="down">· güncel değil, “Güncelle”ye dokunun</span>` : telefon && yayin ? " · güncel ✓" : "");
  });
  sg.onclick = () => { sg.disabled = true; simdiGuncelle(m => { sb.textContent = m; sg.disabled = false; }); };
  el.querySelectorAll("[data-yazi]").forEach(b => b.onclick = () => {
    yaziBoyutu(b.dataset.yazi);
    el.querySelectorAll("[data-yazi]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  });
}

// #view'in üstündeki bölüm sekmeleri (yalnız açık sayfa en az iki sekmeli bir bölümdeyse)
function bolumCubugu(bolum, uyeler, secili, params = {}, sayfa = secili) {
  const k = document.getElementById("bolumSekme");
  if (!k) return;
  // Öğrenci (12h-v78): sekme yok. Bölümün ana sayfasında hiçbir şey, alt sayfada bölüme dönen tek düğme
  // (?id=, ?durum= gibi ayrıntı sayfalarının kendi geri düğmesi var).
  if (CTX.ben && CTX.ben.rol === "ogrenci") {
    const ana = uyeler.find(x => x.ana);
    k.hidden = !ana || secili === ana || !!(params.id || params.durum || params.liste);
    k.innerHTML = k.hidden ? "" : `<a class="btn ghost sm bolum-geri" href="${adres(ana.yol)}">‹ ${esc(ana.ad)}</a>${secili.adUstte ? `<h1>${esc(secili.ad)}</h1>` : ""}`;
    return;
  }
  // Tek sayfalık bölümün altından açılan sayfa (hoca: Diğer ve "Ödev ya da deneme ver"): üstte dönüş düğmesi
  if (sayfa.ust && uyeler.length < 2) {
    const u = SAYFALAR.find(x => x.yol === sayfa.ust);
    if (u) { k.hidden = false; k.innerHTML = `<a class="btn ghost sm bolum-geri" href="${adres(u.yol)}">‹ ${esc(u.ad)}</a>`; return; }
  }
  if (!bolum || uyeler.length < 2) { k.hidden = true; k.innerHTML = ""; return; }
  k.hidden = false;
  k.innerHTML = bolumSekmeleri(uyeler.map(x => ({ k: x.yol, ad: x.sekme || x.kisa || x.ad, href: adres(x.yol) })), secili.yol, { etiket: (uyeler[0].kisa || uyeler[0].ad) + " bölümü" });
}

let sira = 0;
async function git(kullanici) {
  const { yol, params } = mevcut();
  const s = SAYFALAR.find(x => x.yol === yol) || SAYFALAR[0];
  const el = document.getElementById("view");
  if (!el) return; // kabuk yok (ör. çıkış yapılıyor)
  // Gizli sayfa (ör. öğrenci detayı) "ust" ile bağlı olduğu menü sayfasını vurgular
  const ustS = s.ust ? (SAYFALAR.find(x => x.yol === s.ust) || s) : s;
  // Bölümdeki bir sayfa açıkken alt çubukta (ana) bölümün başı seçili görünür
  const bolum = bolumOf(s), uyeler = bolumSayfalari(bolum);
  const vurgu = !ustS.ana && uyeler.length ? (uyeler.find(x => x.ana) || ustS) : ustS;
  bolumCubugu(bolum, uyeler, ustS, params, s);
  // Alt çubukta bölümün başı, yan menüde açık sayfanın kendisi seçili
  document.querySelectorAll("nav.alt a[data-yol]").forEach(a => a.setAttribute("aria-current", a.dataset.yol === (a.classList.contains("alt-ana") ? vurgu : ustS).yol ? "page" : "false"));
  const db = document.getElementById("dahaBtn");
  if (db) db.classList.toggle("secili", !vurgu.ana && vurgu.yol !== "rehber");
  document.querySelector(".top .ver-btn")?.setAttribute("aria-current", vurgu.yol === "olustur" ? "page" : "false");
  document.querySelector('.top a[href="#/rehber"]')?.setAttribute("aria-current", vurgu.yol === "rehber" ? "page" : "false");
  const benim = ++sira;
  el.innerHTML = yukleniyor("", { sayfa: true }); // sayfa biçimli gri iskelet (ekran çizince yerini alır)
  document.title = s.ad + " · STY 12 Hazırlık";
  window.scrollTo(0, 0);
  // Ekran doğrudan #view içine çizer. Uzun bekleyen bir ekran, kullanıcı başka sayfaya
  // geçtiyse ctx.gecerli() false döner; çizmeden önce bunu kontrol etmesi önerilir.
  const ctx = Object.assign({}, CTX, { gecerli: () => benim === sira });
  await guvenli(el, () => s.ekran(el, params, ctx));
  // Sayfa değişince klavye ve ekran okuyucu yeni sayfanın başlığından devam etsin
  if (kullanici && benim === sira && !document.querySelector(".perde")) el.focus({ preventScroll: true });
  if (kullanici) rozetleriGuncelle();
}
