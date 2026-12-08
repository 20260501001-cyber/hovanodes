import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle } from "@/components/ui";
import { saveSettings } from "@/app/admin/actions";
import { requirePermission } from "@/lib/auth";
import { afkStats } from "@/lib/afk";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "AFK sistemi" };

export default async function AdminAfk() {
  await requirePermission("settings.manage");
  const [stats, s] = await Promise.all([afkStats(), getSettings(["afk.internalUrl", "afk.publicUrl"])]);
  const pub = s["afk.publicUrl"].replace(/\/$/, "");
  return (
    <div className="space-y-6">
      <PageTitle description="AFK bot servisinin durumu, bağlantı ayarları ve gelişmiş yönetim.">AFK sistemi</PageTitle>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Durum">
          <p className={stats ? "text-green-400" : "text-red-400"}>{stats ? "Bağlı" : "Servise ulaşılamıyor"}</p>
        </Card>
        <Card title="Çalışan / çevrimiçi bot">
          <p className="text-[16px] font-semibold">{stats ? `${stats.running} / ${stats.online}` : "-"}</p>
        </Card>
        <Card title="AFK kullanıcıları">
          <p className="text-[16px] font-semibold">{stats?.users ?? "-"}</p>
        </Card>
      </div>
      {stats && stats.plans.length > 0 && (
        <Card title="Planlar (AFK servisinde)">
          <ul className="text-sm text-muted">
            {stats.plans.map((p) => <li key={p.id}><code>{p.id}</code> · {p.name} · {p.bots} bot</li>)}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Ürünler sayfasında kategori &quot;AFK&quot; seçip özelliklere <code>{`{"afkPlan":"plus","bots":5}`}</code> yazarak bu planları satışa aç.
          </p>
        </Card>
      )}
      <Card title="Gelişmiş AFK yönetimi">
        <p className="text-sm text-muted">
          Plan limitleri (bot, sunucu, makro, hareket, proxy), kullanıcılar ve botlar AFK yönetim panelinden ayarlanır. Hova admin hesabınla otomatik giriş yaparsın.
        </p>
        {pub ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={`${pub}/admin`} className="btn-mc" target="_blank" rel="noreferrer">Genel bakış</a>
            <a href={`${pub}/admin/plans`} className="btn-mc-ghost" target="_blank" rel="noreferrer">Plan limitleri</a>
            <a href={`${pub}/admin/users`} className="btn-mc-ghost" target="_blank" rel="noreferrer">Kullanıcılar</a>
            <a href={`${pub}/admin/settings`} className="btn-mc-ghost" target="_blank" rel="noreferrer">AFK ayarları</a>
          </div>
        ) : (
          <p className="mt-4 text-sm text-amber-400">Önce aşağıya AFK servisinin genel adresini gir.</p>
        )}
      </Card>
      <Card title="Bağlantı">
        <ActionForm action={saveSettings}>
          <Field label="İç adres" hint="Hova'nın AFK servisine ulaştığı adres (örn. http://afk:3100)">
            <Input name="afk.internalUrl" defaultValue={s["afk.internalUrl"]} />
          </Field>
          <Field label="Genel adres" hint="Kullanıcıların açtığı adres (örn. https://afk.hovanodes.com)">
            <Input name="afk.publicUrl" defaultValue={s["afk.publicUrl"]} />
          </Field>
          <Field label="Ortak gizli anahtar" hint="AFK servisinin HOVA_SHARED_SECRET değeriyle aynı olmalı. Boş bırakırsan değişmez.">
            <Input name="afk.sharedSecret" type="password" autoComplete="off" />
          </Field>
        </ActionForm>
        <p className="mt-3 text-xs text-muted">
          Tek hesap için Hova&apos;nın .env dosyasında <code>COOKIE_DOMAIN=.alanadin.com</code> olmalı. Ayrıntı: <Link href="/admin/ayarlar" className="font-semibold text-accent hover:underline">Ayarlar</Link>.
        </p>
      </Card>
    </div>
  );
}
