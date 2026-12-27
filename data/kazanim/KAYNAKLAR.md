# Kazanım listesi — kaynak (v2, Maarif, 30 Kasım 2026)

Bu klasördeki dosyalar `docs/maarif/veri/*.json` araştırma dosyalarından üretilir.
Her satır MEB Türkiye Yüzyılı Maarif Modeli öğretim programlarındaki (tymm.meb.gov.tr, 2026 sürümleri)
bir tema ya da öğrenme çıktısıdır: `kod` resmî kod, `metin` resmî metin, `surec` süreç bileşenleri.

- `sinav`: birincil etiket (TYT / AYT / OKUL); `yks`: soru beklenen testler. Bunlar bizim değerlendirmemizdir —
  ÖSYM 2028 YKS konu kapsamını henüz açıklamadı (bkz. `docs/maarif/YKS-2028.md`).
- Türkçe (`tr`): `tyt-tr-*` satırları YKS Türkçe soru tipleridir (deneme soruları bunlara bağlanır);
  `tr-tde-*` satırları Maarif Türk Dili ve Edebiyatı çıktılarıdır (okul takibi).
- Edebiyat (`edb`): "Ek ·" ile başlayan konular eski AYT kapsamıdır, Maarif'te ayrı çıktı değildir.
- Ders ders kaynaklar, sürüm farkları ve belirsizlikler: `docs/maarif/<ders>.md`.
- PDF: `docs/pdf/Maarif-Mufredat-ve-Kazanimlar.pdf`.
