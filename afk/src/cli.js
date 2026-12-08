'use strict';
/**
 * Yönetim komutları:
 *   node src/cli.js admin <email>                  -> kullanıcıyı admin yap
 *   node src/cli.js plan <email> <plan> <gün>      -> plan ver (free/starter/plus/pro)
 *   node src/cli.js passwd <email> <yeni-şifre>    -> şifre sıfırla
 *   node src/cli.js users                          -> son 50 kullanıcı
 */
const db = require('./db');
const plans = require('./plans');
const { hashPassword } = require('./lib/security');

async function main() {
  const [cmd, email, a, b] = process.argv.slice(2);
  const user = email ? db.get('SELECT * FROM users WHERE email = ?', String(email).toLowerCase()) : null;
  const need = () => { if (!user) { console.error('Kullanıcı bulunamadı:', email); process.exit(1); } };

  switch (cmd) {
    case 'admin':
      need();
      db.run("UPDATE users SET role = 'admin' WHERE id = ?", user.id);
      console.log(`${user.email} artık admin.`);
      break;
    case 'plan': {
      need();
      if (!plans.get(a)) { console.error('Plan: ' + plans.all().map((p) => p.id).join(' | ')); process.exit(1); }
      const days = Number(b) || 30;
      const exp = a === 'free' ? null : Date.now() + days * 86400000;
      db.run('UPDATE users SET plan = ?, plan_expires = ? WHERE id = ?', a, exp, user.id);
      console.log(`${user.email} -> ${a}${exp ? ` (${new Date(exp).toISOString().slice(0, 10)} tarihine kadar)` : ''}. Çalışan botlar 1 dk içinde güncellenir.`);
      break;
    }
    case 'passwd':
      need();
      if (!a || a.length < 8) { console.error('Şifre en az 8 karakter olmalı.'); process.exit(1); }
      db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(a), user.id);
      console.log('Şifre güncellendi.');
      break;
    case 'users':
      for (const u of db.all('SELECT id, email, role, plan, plan_expires, created FROM users ORDER BY id DESC LIMIT 50')) {
        console.log(`${String(u.id).padStart(5)}  ${u.email.padEnd(36)} ${u.role.padEnd(6)} ${u.plan.padEnd(8)} ${u.plan_expires ? new Date(u.plan_expires).toISOString().slice(0, 10) : ''}`);
      }
      break;
    default:
      console.log('Kullanım: node src/cli.js admin|plan|passwd|users ...');
  }
}
main();
