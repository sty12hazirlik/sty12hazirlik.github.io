// 12. sınıf denemesi (12h-v88): YKS 2027'ye eski müfredatla giren öğrenci için yalnız ÖSYM çıkmış sorularından seçim.
// Konu payı ÖSYM'nin kendi 2018–2026 dağılımıdır (soruların konu adı eski müfredattan gelir); yıllar karışır.
import { osymParcaGrubu } from "./osymParca.js";

// Maarif'te olmadığı için havuzdan çıkarılan ÖSYM soruları (supabase/veri/maarif_disi.json: kartezyen çarpım, sayı basamakları,
// temel kanunlar…). Eski müfredatta var; yalnız burada yeniden kullanılır, veritabanındaki işaret değişmez.
const MAARIF_DISI = new Set((
  "6abacfed5748c605dd817ff0 6abacfed5748c605dd817ff1 6abad02f5748c605dd818081 6abad02f5748c605dd818083 6abbe97010f5ec2735b6ee9a 6abbe97010f5ec2735b6ee9c " +
  "6abbe97010f5ec2735b6ee9d 6abbe97010f5ec2735b6ee9e 6abbe97010f5ec2735b6ee9f 6abbe97010f5ec2735b6eea0 6abbe99d10f5ec2735b6efa9 6abbe99d10f5ec2735b6efac " +
  "6abbe99d10f5ec2735b6efae 6abbe99d10f5ec2735b6efb4 6abbe99d10f5ec2735b6efb5 6abbe99d10f5ec2735b6efb7 6abbe9ab10f5ec2735b6efe7 6abbe9ab10f5ec2735b6efe8 " +
  "6abbe9ab10f5ec2735b6efe9 6abbe9ab10f5ec2735b6efea 6abbe9ab10f5ec2735b6efeb 6abbe9ab10f5ec2735b6efec 6abbe9ab10f5ec2735b6efed 6abbe9cc10f5ec2735b6f05f " +
  "6abbe9cc10f5ec2735b6f060 6abbe9cc10f5ec2735b6f061 6abbe9cc10f5ec2735b6f062 6abbe9cc10f5ec2735b6f064 6abbe9cc10f5ec2735b6f067 6abbe9cc10f5ec2735b6f069 " +
  "6abbe9cc10f5ec2735b6f06a 6abbe9cc10f5ec2735b6f06c 6abbe9cc10f5ec2735b6f06e 6abbe9d110f5ec2735b6f090 6abbea1b10f5ec2735b6f209 6abbf45610f5ec2735b718b4 " +
  "6abbf45610f5ec2735b718b6 6abbf47910f5ec2735b7193c 6abbf47910f5ec2735b7193d 6abbf47910f5ec2735b7193e 6abbf47910f5ec2735b71940 6abbf47910f5ec2735b71946 " +
  "6abbf47910f5ec2735b71948 6abbf47910f5ec2735b7194b 6abbf47910f5ec2735b7194d 6abbf47910f5ec2735b7194f 6abbf48f10f5ec2735b719a7 6abbf48f10f5ec2735b719b0 " +
  "6abbf48f10f5ec2735b719b4 6abbf49810f5ec2735b719df 6abbf49810f5ec2735b719e0 6abbf49810f5ec2735b719e1 6abbf49810f5ec2735b719e3 6abbf4ab10f5ec2735b71a3d " +
  "6abbf7b810f5ec2735b7253b 6abbf7b810f5ec2735b7253c 6abbf7b810f5ec2735b7253d 6abbf7b810f5ec2735b7253f 6abbf7b810f5ec2735b72542 6abbf7f310f5ec2735b72687 " +
  "6abbf7f310f5ec2735b72689 6abbf7f310f5ec2735b7268b 6abbf7f310f5ec2735b7268c 6abbfa0c10f5ec2735b73020 6aba8ccb5748c605dd808b64 6abc040c10f5ec2735b76020 " +
  "6ababe335748c605dd8152b2 6abbf4ab10f5ec2735b71a42 6abbf4ab10f5ec2735b71a43 6abbf47910f5ec2735b7193b 6abbf47910f5ec2735b71943 6abbf45610f5ec2735b718b7 " +
  "6abbf59110f5ec2735b71d67 6abbf7df10f5ec2735b7260d 6abbf7df10f5ec2735b72616 6abbf7b810f5ec2735b72540 6abad0745748c605dd8180f4 6abad02f5748c605dd818084 " +
  "6abbe97010f5ec2735b6ee99 6abbe97010f5ec2735b6ee9b 6abbe99010f5ec2735b6ef51 6abbe99d10f5ec2735b6efb1 6abac16d5748c605dd815cbb 6abac22d5748c605dd815f5c " +
  "6abac22d5748c605dd815f70 6ababf9a5748c605dd8156d1 6ababf9a5748c605dd8156dd 6ababf9a5748c605dd8156e1 6ababf9a5748c605dd8156e3 6ababf9a5748c605dd8156e8 " +
  "6ababf9a5748c605dd8156e9 6ababf9a5748c605dd8156ef 6ababf9a5748c605dd8156f3 6ababf9a5748c605dd8156f4 6abc076710f5ec2735b76ffa 6abc076710f5ec2735b76ffb " +
  "6abc076710f5ec2735b76ffc 6abc076710f5ec2735b76fff 6abc076710f5ec2735b77000 6abc076710f5ec2735b77001 "
).trim().split(" "));

let _havuz = null;
// sinav: "TYT" | "AYT" | null (ikisi) → [soru]; kaldirilan: api.kaldirilanSorular() (hatalı diye kaldırılan yine gelmez)
export async function eskiHavuz(api, sinav) {
  if (!_havuz) _havuz = api.sorular({ kaynak: "osym-cikmis" }).catch(e => { _havuz = null; throw e; });
  const [l, kalkan] = await Promise.all([_havuz, api.kaldirilanSorular ? api.kaldirilanSorular() : []]);
  const yok = new Set(kalkan.filter(id => !MAARIF_DISI.has(id)));
  return l.filter(s => s.kazanim_id && (!sinav || s.sinav === sinav) && !yok.has(s.id))
    .map(s => { const g = osymParcaGrubu(s.id); return { ...s, kaldirildi: false, ...(g ? { ortak_grup: g } : {}) }; });
}

// testSec'in agirlik haritası (tytOran.js tytAgirlik ile aynı biçim): konunun payı = ÖSYM'de çıkan soru sayısı
export function eskiAgirlik(havuz) {
  const kz = new Map(), kw = {}, u = {};
  for (const s of havuz) { if (!kz.has(s.kazanim_id)) kz.set(s.kazanim_id, {}); const k = kz.get(s.kazanim_id), a = `${s.ders}|${s.konu}`; k[a] = (k[a] || 0) + 1; }
  const m = new Map();
  for (const [id, k] of kz) { const konu = Object.keys(k).sort((a, b) => k[b] - k[a])[0], n = Object.values(k).reduce((a, b) => a + b, 0); kw[konu] = (kw[konu] || 0) + n; u[konu] ??= Math.random(); m.set(id, { konu, zw: n, zu: Math.random() }); }
  for (const x of m.values()) { x.kw = kw[x.konu]; x.u = u[x.konu]; }
  return m;
}
