// Tek tip çizgi simgeler (24×24, 1.8 çizgi, currentColor). Uygulamanın içinde durur; dışarıdan dosya inmez.
//
//   import { simge } from "../core/simge.js";
//   simge("takvim")                 → <svg …> (boyu CSS'ten: .ik svg / .simge svg 1em)
//   simge("uyari", "sinif-adi")     → svg'ye ek sınıf
//   ikon(ik)                        → menüdeki "ik" değeri: simge adı ("kitap") ya da eski emoji ("📚").
//                                     Bilinen emoji simgeye çevrilir; bilinmeyen emoji olduğu gibi kalır.
//
// Simge adları: SIMGE_ADLARI (aşağıda). Yeni simge gerekirse buraya ekleyin; menüde emoji kullanmayın.
import { esc } from "./util.js";

const svg = (d, sinif = "") => `<svg${sinif ? ` class="${esc(sinif)}"` : ""} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;

const S = {
  // kişiler
  sinif: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3.5 3.5 0 0 1 0 6.8"/>',
  kisi: '<circle cx="12" cy="8" r="4"/><path d="M4 20.5c0-3.6 3.6-6 8-6s8 2.4 8 6"/>',
  ogrenci: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11"/><path d="M21.5 9v5"/>',
  // işler
  tamam: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.8 2.8L16.2 9.5"/>',
  deneme: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h4.5"/>',
  belge: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5M9 13h6M9 16.5h6"/>',
  hedef: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  takvim: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pusula: '<path d="M4 19.5V6a2.5 2.5 0 0 1 2.5-2.5H20v14H6.5A2.5 2.5 0 0 0 4 20a2.5 2.5 0 0 0 2.5 2.5H20"/><path d="M8.5 8h7M8.5 11.5h5"/>',
  kitap: '<path d="M2.5 5.5c2.5-1.3 6-1.3 9.5.5v14c-3.5-1.8-7-1.8-9.5-.5zM21.5 5.5c-2.5-1.3-6-1.3-9.5.5v14c3.5-1.8 7-1.8 9.5-.5z"/>',
  hazir: '<rect x="4" y="3.5" width="12" height="15" rx="2"/><path d="M8 7.5h4.5M8 11h4.5"/><path d="M19 7v12a1.5 1.5 0 0 1-1.5 1.5H8"/>',
  harita: '<path d="m9 4.5-5.5 2v13l5.5-2 6 2 5.5-2v-13l-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  okul: '<path d="M3 10 12 5l9 5"/><path d="M5 10v9.5h14V10"/><path d="M10 19.5v-5h4v5"/>',
  zil: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
  oynat: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.2 5 2.8-5 2.8z" fill="currentColor"/>',
  ayar: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  grafik: '<path d="M4 20.5h16"/><rect x="5.5" y="12" width="3" height="6" rx="1"/><rect x="10.5" y="7" width="3" height="11" rx="1"/><rect x="15.5" y="10" width="3" height="8" rx="1"/>',
  defter: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 3v18M12 8h4M12 11.5h4"/>',
  kamera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h1.8l1.4-2h5.6l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/>',
  yazici: '<path d="M7 8.5V3.5h10v5"/><rect x="3.5" y="8.5" width="17" height="8" rx="2.5"/><path d="M7 14h10v6.5H7z"/>',
  kalem: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  mesaj: '<path d="M20.5 12a8 8 0 0 1-11.8 7l-4.2 1.2 1.2-4A8 8 0 1 1 20.5 12z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  yardim: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.3-2.4 3.7"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  yukle: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3.5A2 2 0 0 0 6 20.5h12a2 2 0 0 0 2-2V15"/>',
  ev: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15V15H9v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  uyari: '<path d="M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>',
  saat: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.8M5 4.5 3 6.5M19 4.5l2 2"/>',
  okuma: '<path d="M2.5 6c2.5-1.3 6-1.3 9.5.5v13c-3.5-1.8-7-1.8-9.5-.5zM21.5 6c-2.5-1.3-6-1.3-9.5.5v13c3.5-1.8 7-1.8 9.5-.5z"/>',
  bayrak: '<path d="M5 21V4M5 4.5h11l-2 4 2 4H5"/>',
  liste: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="17.5" r="1" fill="currentColor"/>',
  yukselis: '<path d="m3.5 17 6-6 4 4 7-7.5"/><path d="M15 7.5h5.5V13"/>',
  tekrar: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.6L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  cizelge: '<rect x="3.5" y="4" width="17" height="16.5" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h5"/>',
  arti: '<path d="M12 5v14M5 12h14"/>',
  ok: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
  ara: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  ay: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  kutu: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
};
// Eski emoji → simge adı (rol modülleri eskiden emoji verirdi; hâlâ verebilir)
const EMOJI = {
  "👥": "sinif", "👤": "kisi", "🧑‍🎓": "ogrenci", "✅": "tamam", "📝": "deneme", "🎯": "hedef", "📄": "belge",
  "📅": "takvim", "🗓️": "takvim", "🗓": "takvim", "🧭": "pusula", "📚": "kitap", "📗": "hazir", "📘": "hazir", "🗺️": "harita", "🗺": "harita", "🏫": "okul",
  "🔔": "zil", "▶️": "oynat", "▶": "oynat", "⚙️": "ayar", "⚙": "ayar", "📊": "grafik", "📒": "defter", "📓": "defter", "📷": "kamera",
  "🖨️": "yazici", "🖨": "yazici", "✏️": "kalem", "✏": "kalem", "💬": "mesaj", "☰": "menu", "❓": "yardim", "📤": "yukle",
  "🏠": "ev", "⚠️": "uyari", "⚠": "uyari", "🚩": "bayrak", "⏰": "saat", "📖": "okuma", "📋": "liste", "📈": "yukselis", "🔁": "tekrar", "🔄": "tekrar",
  "🔍": "ara", "🔎": "ara", "🌙": "ay", "➕": "arti",
};

export const SIMGE_ADLARI = Object.keys(S);
// Emoji ya da ad → simge adı (bilinmiyorsa null)
export const simgeAdi = ik => (S[ik] ? ik : EMOJI[ik] || null);
// Simge SVG'si; bilinmeyen adda boş dizgi
export const simge = (ad, sinif = "") => { const a = simgeAdi(ad); return a ? svg(S[a], sinif) : ""; };
// Menü ikonu: simge adı ya da bilinen emoji → SVG; değilse emojinin kendisi (geriye uyum)
export const ikon = ik => simge(ik) || esc(ik || "");
// Yazının başındaki küçük simge (başlık, satır, düğme içinde): <span class="si">…</span>
export const simgeYazi = ad => `<span class="si">${simge(ad)}</span>`;
