# Claude Duet bağlantısı (MCP)

Claude Duet'in (ya da claude.ai'nin) Atletron'daki verini **salt okunur** görmesi için bir uç.
Claude sporcuları, yük panosunu, wellness ve sRPE kayıtlarını, takvimi ve Polar verisini okur;
hiçbir şeyi değiştiremez.

Adres: `https://periodization-planner-rust.vercel.app/api/mcp`

## Uygulama değişince ne olur

Araçlar alan listesi tutmuyor; veriyi uygulamanın kendi okuma koduyla (applib.js) kurup olduğu
gibi veriyor. Wellness formuna yeni soru, sporcuya yeni bir alan ya da yeni bir modül eklediğinde
Claude onu bir sonraki soruda kendiliğinden görür (`get_overview` alan listesinde çıkar,
`get_record` ile okunur). Yük Panosu'nun hesabı (ACWR, bölge, monotoni, risk) uygulamanın
fonksiyonlarıyla yapılır; `src/app/080` değişince `node tools/applib.js` sunucu kopyasını da
günceller (CI bunu denetliyor). Yeni bir şey için talimat yazman gerekmez.

## Araçlar (hepsi salt okunur)

| Araç | Ne verir |
| --- | --- |
| `get_overview` | Bugünün tarihi, takımlar, verideki bütün alanların adları ve biçimi |
| `list_athletes` | Bir takımın kadrosu ve sporcuların basit profil alanları |
| `get_athlete` | Bir sporcunun bütün kaydı ve son günlerin sRPE / wellness / gece / lift kayıtları |
| `get_monitoring` | Tarih aralığında wellness, sRPE, gece ve lift kayıtları (readiness ve ağrı hesabıyla) |
| `get_load_board` | Yük Panosu: 7 günlük yük, ACWR ve bölgesi, monotoni, strain, son readiness, riskler |
| `get_calendar` | Takımın ya da bir sporcunun planlı ve yapılmış seansları |
| `get_polar_data` | Polar: uyku, Nightly Recharge (HRV), aktivite, antrenman, dinlenik nabız |
| `get_record` | Verinin herhangi bir yerini yol ile okur (yeni modüller için) |

## Güvenlik

- Giriş OAuth 2.1 (PKCE + dinamik istemci kaydı). Onay ekranında Atletron hesabınla girersin.
- Yalnızca Firestore'daki `config/mcp` belgesinin `allowedUids` listesindeki hesaplar bağlanabilir.
  Belge yoksa ya da liste boşsa **kimse bağlanamaz**.
- Her hesap yalnızca kendi verisini görür (`workspaces/{uid}` ya da `kullanici_verileri/{uid}`).
- Anahtarlar rastgele; Firestore'da yalnızca SHA-256 özetleri durur (`mcp_tokens`, `mcp_codes`).
  Erişim anahtarı 1 saat, yenileme anahtarı 30 gün geçerli ve her kullanımda değişir.
- Bu koleksiyonlar tarayıcıya tamamen kapalı (firestore.rules); hesap silinince anahtarlar da silinir.
- Sır (secret) gerekmiyor.

**Kapatmak için:** `config/mcp` belgesinde `enabled: false` yap; bütün bağlantılar en geç 30
saniyede durur. Yalnızca eski anahtarları geçersiz kılmak için `revokedBefore` alanına şimdiki
zamanı (timestamp) yaz.

## Kurulum (birleştirdikten sonra)

1. PR'ı birleştir. `Deploy Cloud Functions` iş akışı `mcpApi` function'ını kurar
   (Actions sekmesinde "Deploy MCP function" adımı yeşil olmalı). Vercel de yeni yönlendirmelerle
   yeniden yayınlar.
2. Firebase Console → Firestore → `config` koleksiyonu → `mcp` adında belge oluştur:
   - `enabled` (boolean): `true`
   - `allowedUids` (array): içine kendi hesabının uid'ini yaz (Authentication → Users listesinde
     "User UID"). Bilmiyorsan 3. adımda onay ekranı sana gösterir.
3. Claude Duet → Settings → Plugins (sende Connections görünüyorsa orası) → **Add custom connector**:
   - Ad: `Atletron`
   - URL: `https://periodization-planner-rust.vercel.app/api/mcp`
   - OAuth Client ID / Secret alanlarını boş bırak.
4. Bağlan dediğinde Atletron onay sayfası açılır: Google ya da e-posta ile gir, **İzin ver**.
   "Bu hesap izinli değil" yazarsa sayfadaki uid'i 2. adımdaki listeye ekleyip tekrar dene.
5. İsteğe bağlı: Firestore → TTL politikaları → `mcp_codes` ve `mcp_tokens` için `expiresAt`
   alanı. Süresi dolan kayıtlar kendiliğinden silinir (yoksa da çalışır, yalnızca birikir).

Asistan S&C koçu talimatı: [claude-duet-asistan-talimati.md](claude-duet-asistan-talimati.md).

## Teknik

- Kod: `functions/mcp/` (server.js yönlendirme ve JSON-RPC, oauth.js, tools.js, data.js, page.js).
  Testler: `functions/test/mcp.test.js`.
- MCP Streamable HTTP, oturumsuz, JSON yanıt (SSE yok). Desteklenen sürümler: 2025-06-18,
  2025-03-26, 2024-11-05.
- Vercel yönlendirmeleri (vercel.json): `/api/mcp`, `/api/mcp/*`,
  `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` →
  `europe-west1 … /mcpApi`. Böylece adres sitenin kendi adresi ve Firebase girişi aynı alan
  adında çalışır.
- Farklı bir alan adı kullanılacaksa function'da `MCP_BASE_URL` ortam değişkeni.
