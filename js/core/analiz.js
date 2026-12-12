// Deneme dışı sonuçları kazanım analizine katmak için ortak satırlar:
// teslim edilmiş ödevler (soru soru, kazanımı soru bankasından) + kazanımı seçilmiş çalışma kayıtları.
// Dönüş: [{ogrenci_id, kazanim_id, dogru, yanlis, bos, kaynak: "odev"|"calisma", tarih}]
// kazanimBasarisi(denemeler, cevaplar, ek) bu satırları denemelerle birlikte toplar.

// Not: aynı teslimler core/etkinlik.js'de soru SAYISI olarak Çalışmam özetlerine ve rutine girer;
// burada ise kazanım başarısına girer. İkisi ayrı ölçüler olduğu için çift sayım yoktur.
import { soruBilgileri, teslimSorulari, yerelGun } from "./etkinlik.js";

export async function ekVeri(api, ogrenci_id = null) {
  const [satirlar, calismalar] = await Promise.all([
    api.odevOgrencileri(ogrenci_id ? { ogrenci_id } : {}).catch(() => []),
    api.calisma(ogrenci_id ? { ogrenci_id } : {}).catch(() => []),
  ]);
  const teslimli = satirlar.filter(s => s.teslim && s.anahtar);
  const idler = [];
  for (const s of teslimli) idler.push(...Object.keys(s.anahtar));
  const bilgi = await soruBilgileri(api, idler);
  const ek = [];
  for (const s of teslimli) {
    const tarih = yerelGun(s.teslim); // Türkiye günü (eskiden UTC günüydü; gece yarısına yakın teslimde bir gün kayardı)
    for (const q of teslimSorulari(s, bilgi)) {
      if (!q.kazanim_id) continue;
      ek.push({ ogrenci_id: s.ogrenci_id, kazanim_id: q.kazanim_id, dogru: q.sonuc === "d" ? 1 : 0, yanlis: q.sonuc === "y" ? 1 : 0, bos: q.sonuc === "b" ? 1 : 0, kaynak: "odev", tarih });
    }
  }
  for (const c of calismalar) {
    if (!c.kazanim_id) continue;
    ek.push({ ogrenci_id: c.ogrenci_id, kazanim_id: c.kazanim_id, dogru: c.dogru || 0, yanlis: c.yanlis || 0, bos: c.bos || 0, kaynak: "calisma", tarih: c.tarih });
  }
  return ek;
}
