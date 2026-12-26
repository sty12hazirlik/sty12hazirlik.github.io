// ÖSYM Türkçe'nin ortak parçalı soruları (12h-v88): "237-238. soruları aşağıdaki parçaya göre cevaplayınız."
// Bankadaki kutu yalnız soruyu kapsıyor; parça aynı MEB sayfalarında ayrı duruyor. Yılda 3 parça, 2018–2026'da 27 parça, 54 soru.
// Satır: "sayfa|parçanın kutusu (sol üst gen yük, yüzde)|iki sorunun id'si"; * = soru parçadan başka sayfada. Sayfa resimlerinden ölçüldü, 27'sine de gözle bakıldı.
const SAYFA = n => `https://ogm-small-cdn.eba.gov.tr/ogm-test-images/6aba49d35748c605dd7fe9e8/pages/${n}.jpg`;
const V = [
  "50|50.3 12.785 44.8954 23.902|6aba5bd85748c605dd80145f 6aba5bd85748c605dd801460",
  "51|4.9197 12.785 44.8954 27.849|6aba5bd85748c605dd801461 6aba5bd85748c605dd801462",
  "51|50.3 12.785 44.8954 26.737|6aba5bd85748c605dd801463 6aba5bd85748c605dd801464*",
  "58|4.9197 12.785 44.8954 20.789|6aba5bd85748c605dd801471 6aba5bd85748c605dd801472",
  "58|50.3 12.785 44.8954 25.181|6aba5bd85748c605dd801473 6aba5bd85748c605dd801474",
  "59|4.9197 12.785 44.8954 34.408|6aba5bd85748c605dd801475 6aba5bd85748c605dd801476",
  "66|50.3 12.785 44.8954 34.63|6aba5bd85748c605dd801487 6aba5bd85748c605dd801488*",
  "67|4.9197 45.081 44.8954 26.904|6aba5bd85748c605dd80148a 6aba5bd85748c605dd80148b",
  "68|4.9197 12.785 44.8954 28.293|6aba5bd85748c605dd80148d 6aba5bd85748c605dd80148e",
  "75|50.3 12.785 44.8954 28.516|6aba5bd85748c605dd8014a0 6aba5bd85748c605dd8014a1*",
  "76|50.3 12.785 44.8954 31.518|6aba5bd85748c605dd8014a3 6aba5bd85748c605dd8014a4*",
  "77|50.3 12.785 44.8954 26.959|6aba5bd85748c605dd8014a6 6aba5bd85748c605dd8014a7*",
  "85|50.3 12.785 44.8954 34.63|6aba5bd85748c605dd8014b7 6aba5bd85748c605dd8014b8*",
  "86|50.3 12.785 44.8954 28.516|6aba5bd85748c605dd8014ba 6aba5bd85748c605dd8014bb*",
  "87|50.3 12.785 44.8954 29.739|6aba5bd85748c605dd8014bd 6aba5bd85748c605dd8014be*",
  "95|4.9197 12.785 44.8954 28.516|6aba5bd85748c605dd8014cf 6aba5bd85748c605dd8014d0",
  "95|50.3 12.785 44.8954 33.13|6aba5bd85748c605dd8014d2 6aba5bd85748c605dd8014d3*",
  "96|50.3 12.785 44.8954 32.852|6aba5bd95748c605dd8014d5 6aba5bd95748c605dd8014d6*",
  "105|4.9197 12.785 44.8954 30.239|6aba5bd95748c605dd8014e9 6aba5bd95748c605dd8014ea",
  "105|50.3 12.785 44.8954 36.187|6aba5bd95748c605dd8014ec 6aba5bd95748c605dd8014ed*",
  "106|50.3 12.785 44.8954 29.739|6aba5bd95748c605dd8014ef 6aba5bd95748c605dd8014f0",
  "114|4.9261 12.785 44.8276 32.351|6aba5bd95748c605dd801500 6aba5bd95748c605dd801501",
  "115|4.9197 12.785 44.8954 30.739|6aba5bd95748c605dd801502 6aba5bd95748c605dd801503",
  "115|50.3 37.076 44.8954 24.569|6aba5bd95748c605dd801504 6aba5bd95748c605dd801505*",
  "124|4.9261 12.785 44.8276 18.177|6aba5bd95748c605dd801518 6aba5bd95748c605dd801519",
  "124|50.2463 12.785 44.8276 33.463|6aba5bd95748c605dd80151a 6aba5bd95748c605dd80151b",
  "125|4.9261 12.785 44.4992 20.011|6aba5bd95748c605dd80151d 6abaf5425b47aa79df1f8757",
];
const M = new Map(V.flatMap((x, i) => {
  const [n, k, idler] = x.split("|"), [sol, ust, gen, yuk] = k.split(" ").map(Number);
  return idler.split(" ").map(id => [id.replace("*", ""), { ayri: id.endsWith("*"), grup: "osym-parca-" + (i + 1), sayfa_url: SAYFA(n), kutu: { sol, ust, gen, yuk }, w: 1276, h: 1800 }]);
}));
// Sorunun ortak parçası soru biçiminde ({sayfa_url, kutu, w, h}); parçası yoksa null. Resim canlıda kendi kovamızdaki sayfadır:
// parça sorunun sayfasındaysa sorunun imzalı adresi, başka sayfadaysa MEB adresi. s.parca_url: telefona inmiş sayfa (lib/cevrimdisi.js)
export const osymParca = s => { const p = s && M.get(s.id); return p ? { ...p, sayfa_url: (!p.ayri && s.sayfa_url) || s.parca_url || p.sayfa_url } : null; };
// Aynı parçanın iki sorusu denemeye birlikte girer (testOlustur.js ortakBirimler ortak_grup'a bakar)
export const osymParcaGrubu = id => (M.get(id) || {}).grup || null;
