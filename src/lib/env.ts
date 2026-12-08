import { z } from "zod";

// Sadece altyapı değişkenleri burada. Pterodactyl, Plesk, Polar, SMTP ve Discord
// bilgileri admin panelinden girilir ve veritabanında şifreli saklanır.
const schema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  APP_URL: z.string().url(),
  // Admin panelindeki gizli anahtarları şifrelemek için 32 baytlık anahtar (base64)
  SETTINGS_ENCRYPTION_KEY: z.string().min(40),
  AUTH_SECRET: z.string().min(32),
});

export const env = schema.parse(process.env);
