// Geçici içerik. Aşama 3'te paketler admin panelinden ve veritabanından gelecek.
export const TRY_RATE = 34; // Aşama 3'te günlük kurla değişecek

export const minecraftPlans = [
  { name: "Ücretsiz", ram: 2, cpu: 50, disk: 5, priceUsd: 0, note: "Yeni üyelere 1 adet" },
  { name: "Taş", ram: 4, cpu: 100, disk: 25, priceUsd: 4.99 },
  { name: "Demir", ram: 8, cpu: 200, disk: 50, priceUsd: 8.99, popular: true },
  { name: "Elmas", ram: 16, cpu: 400, disk: 100, priceUsd: 16.99 },
];

export const webPlans = [
  { name: "Başlangıç", sites: 1, disk: 10, priceUsd: 1.99 },
  { name: "Pro", sites: 5, disk: 30, priceUsd: 3.99 },
  { name: "Business", sites: 20, disk: 75, priceUsd: 7.99 },
];

export const features = [
  { title: "Türkiye lokasyonu", text: "Sunucularımız Türkiye'de. Oyuncularınız düşük pingle bağlanır." },
  { title: "Anında kurulum", text: "Ödemeden saniyeler sonra sunucunuz hazır, beklemek yok." },
  { title: "DDoS koruması", text: "Saldırılara karşı ağ seviyesinde koruma." },
  { title: "Site içi panel", text: "Konsol, dosya yöneticisi ve yedekler tek panelde." },
  { title: "NVMe disk", text: "Hızlı açılış ve takılmayan dünya yüklemesi." },
  { title: "Türkçe destek", text: "Site içi destek talebi ve Discord üzerinden destek." },
];

export const faqs = [
  {
    q: "Ücretsiz Minecraft sunucusunu nasıl alırım?",
    a: "Üye olup e-posta adresinizi onaylayın. Her hesaba 1 adet ücretsiz sunucu verilir. 10 gün hiç kullanılmayan ücretsiz sunucular silinir.",
  },
  {
    q: "Ödeme nasıl yapılıyor?",
    a: "Kredi kartı ile güvenli ödeme sayfasında USD olarak ödenir. Fiyatlar bilgi için TL olarak da gösterilir.",
  },
  {
    q: "Mod ve eklenti kurabilir miyim?",
    a: "Evet. Paper, Spigot, Forge, Fabric gibi sürümleri panelden seçebilir, eklenti ve modlarınızı dosya yöneticisiyle yükleyebilirsiniz.",
  },
  {
    q: "Paketimi sonradan yükseltebilir miyim?",
    a: "Evet, panelden daha yüksek bir pakete geçebilirsiniz. Verileriniz korunur.",
  },
  {
    q: "Destek nasıl alırım?",
    a: "Panelden destek talebi açabilir veya Discord sunucumuza katılabilirsiniz.",
  },
];
