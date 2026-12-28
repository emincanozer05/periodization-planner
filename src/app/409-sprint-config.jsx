// Sprint Analizi'nin bütün eşik ve sınırları. Bir sayı değişecekse yalnızca burada değişir.
// provisional: takımın kendi verisi toplanana kadar geçerli, ekranda "geçici" yazar.
const SPRINT_CFG = {
  // Gerçek çekim hızı. good altında uyarı verilir, min altında temas ve frekans hesaplanmaz.
  fps: { good: 240, min: 120 },
  // Bu aralığın dışındaki süre ya da frekans kare atlandığını gösterir, sonuç verilmez (çalışma varsayımı).
  plausible: { contact: [60, 500], hz: [1.5, 8] },
  videoTrials: 2,
  // Tipik hata (TE) kaynakları, öncelik sırasıyla.
  te: {
    retest: { athletes: 15, text: 'Kendi test–tekrar test verimiz', provisional: false },
    sameDay: { athletes: 10, trials: 2, text: 'Aynı gün denemeleri (günler arası hatayı düşük gösterebilir)', provisional: true },
    // Değerler antrenörün görev metninden. Özgün yayın doğrulanmadı.
    literature: { cv: { t10: 0.021, t20: 0.014 }, text: 'Literatür değeri', provisional: true },
  },
  // 2B video için doğrudan eşik, derece. Kaynağı antrenörün görev metni.
  angle: { limit: 5, text: 'Sabit 5° sınırı', provisional: true },
  swc: 0.2,
  // weak: takımın en yavaş dilimi, video ölçümlerinde iki uç. good: bu yüzdelikten hızlı.
  team: { min: 8, days: 180, weak: 0.25, good: 0.5 },
  readiness: 3.5,
  retestWeeks: 6,
  // Moore ve ark. 2015: ofset = base + k × yaş (yıl) × boy (cm). Tahmindir, 18 yaş üstünde gösterilmez.
  maturity: { M: { base: -7.999994, k: 0.0036124 }, F: { base: -7.709133, k: 0.0042232 }, limit: 1 },
  // Yalnızca Atletik Rapor'daki 5, 10 ve 20 m satırları kullanır. Sprint Analizi'nin eşiği değildir.
  reportNoise: 0.094,
};
