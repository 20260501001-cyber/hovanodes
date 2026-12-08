// Kullanım: npx tsx scripts/set-settings.ts anahtar=değer [anahtar=değer ...]
// Kurulum betiği admin ayarlarını ilk kez doldurmak için kullanır (gizli alanlar şifrelenir).
import { SETTING_DEFS, setSetting, type SettingKey } from "../src/lib/settings";

async function main() {
  for (const arg of process.argv.slice(2)) {
    const i = arg.indexOf("=");
    const key = arg.slice(0, i) as SettingKey;
    if (i < 1 || !(key in SETTING_DEFS)) throw new Error(`Bilinmeyen ayar: ${arg.slice(0, i)}`);
    await setSetting(key, arg.slice(i + 1));
  }
  console.log("Ayarlar kaydedildi.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
