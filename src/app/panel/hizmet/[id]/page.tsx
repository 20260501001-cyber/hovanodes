import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Icon, type IconName } from "@/components/icons";
import { Alert, Badge, btnDanger, btnGhost, Card, fmtDate } from "@/components/ui";
import { afkPublicUrl } from "@/lib/afk";
import { subdomainDomain } from "@/lib/cloudflare";
import { CYCLES, type Cycle } from "@/lib/currency";
import { db } from "@/db";
import { products, type services } from "@/db/schema";
import { decrypt } from "@/lib/crypto";
import { ownedService } from "@/lib/ownership";
import * as ptero from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";
import { toggleCancel } from "./actions";
import { ActivityTab, BackupsTab, ConsoleTab, DatabasesTab, FilesTab, NetworkTab, PluginsTab, SchedulesTab, SettingsTab, StartupTab, UsersTab, type TabCtx } from "./tabs";

type Service = typeof services.$inferSelect;
type Product = typeof products.$inferSelect;

const CATEGORY: Record<string, [string, string, IconName | null]> = {
  minecraft: ["Minecraft sunucusu", "thumb-grass", null],
  discord_bot: ["Discord bot", "thumb-bot", "bot"],
  web_hosting: ["Web hosting", "thumb-web", "globe"],
  afk: ["AFK bot", "thumb-afk", "bot"],
};

function Header({ service, product, address }: { service: Service; product: Product; address?: string }) {
  const [label, thumb, icon] = CATEGORY[product.category] ?? ["Hizmet", "bg-surface-2", "server"];
  return (
    <div className="mb-6">
      <Link href="/panel" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground">
        <Icon name="arrow" className="h-4 w-4 rotate-180" /> Hizmetlerim
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <span className={"relative h-14 w-14 shrink-0 rounded-2xl " + thumb}>
          {icon && <Icon name={icon} className="absolute inset-0 m-auto h-6 w-6 text-white/90" />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[28px] font-bold tracking-tight">{service.listingTitle || product.name}</h1>
          <p className="mt-0.5 truncate text-[15px] text-muted">
            {label} · {product.name}
            {service.domain ? ` · ${service.domain}` : ""}
            {address ? ` · ${address}` : ""}
          </p>
        </div>
        <Badge status={service.status} />
      </div>
    </div>
  );
}

function Fact({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="card-mc flex items-center gap-3.5 px-5 py-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] text-muted">{label}</p>
        <p className="truncate text-[15px] font-semibold">{children}</p>
      </div>
    </div>
  );
}

function Facts({ service, product, address }: { service: Service; product: Product; address?: string }) {
  const specs = product.specs as { memory?: number; disk?: number; cpu?: number };
  const cycle = service.billingCycle;
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {address && <Fact icon="globe" label="Bağlantı adresi"><span className="font-mono text-[14px]">{address}</span></Fact>}
      {specs.memory ? (
        <Fact icon="server" label="Kaynaklar">
          {specs.memory / 1024} GB RAM · {(specs.disk ?? 0) / 1024} GB disk
        </Fact>
      ) : (
        <Fact icon="box" label="Paket">{product.name}</Fact>
      )}
      <Fact icon="receipt" label="Ödeme dönemi">
        {product.isFree ? "Ücretsiz" : cycle === "trial" ? "Premium deneme" : cycle ? (CYCLES[cycle as Cycle]?.label ?? cycle) : "-"}
      </Fact>
      <Fact icon="calendar" label={service.cancelRequestedAt ? "Kapanış tarihi" : cycle === "trial" ? "Deneme bitişi" : "Yenileme tarihi"}>
        {product.isFree ? "Süresiz" : fmtDate(service.nextDueAt)}
      </Fact>
    </div>
  );
}

function BillingCard({ service, product }: { service: Service; product: Product }) {
  if (product.isFree || !service.billingCycle || service.billingCycle === "trial") return null;
  const cancelled = !!service.cancelRequestedAt;
  return (
    <Card title="Abonelik" icon="receipt">
      {cancelled ? (
        <div className="space-y-4">
          <Alert tone="gold">
            Bu hizmet için iptal talebi verdin. {fmtDate(service.nextDueAt)} tarihine kadar çalışmaya devam eder, sonra kapatılır ve askı süresinin
            sonunda dosyaları silinir. Önemli dosyalarını bu tarihten önce indir.
          </Alert>
          <ActionForm action={toggleCancel} submit="İptali geri al, yenilemeye devam et" buttonClass={btnGhost}>
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="cancel" value="0" />
          </ActionForm>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-[15px] leading-relaxed text-muted">
            Aboneliğin {fmtDate(service.nextDueAt)} tarihinde kayıtlı ödeme yönteminle otomatik yenilenir. İptal edersen hizmet ödediğin dönemin
            sonuna kadar çalışmaya devam eder.
          </p>
          <ActionForm
            action={toggleCancel}
            submit="Dönem sonunda iptal et"
            buttonClass={btnDanger}
            className="flex flex-col items-end gap-2"
            confirm="Hizmet dönem sonunda kapatılacak ve dosyaları silinecek. Emin misin?"
          >
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="cancel" value="1" />
          </ActionForm>
        </div>
      )}
    </Card>
  );
}

export default async function ServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dir?: string; file?: string; tab?: string }>;
}) {
  const { id } = await params;
  const { dir = "/", file, tab } = await searchParams;
  const service = await ownedService(id);
  if (!service) notFound();
  const [product] = await db.select().from(products).where(eq(products.id, service.productId));

  if (service.status !== "active") {
    const text: Record<string, [IconName, string, string]> = {
      pending: ["receipt", "Ödeme bekleniyor", "Ödemen onaylandığında hizmetin otomatik olarak kurulur. Ödemeyi yarıda bıraktıysan faturalar sayfasından tamamlayabilirsin."],
      provisioning: ["server", "Hizmetin kuruluyor", "Bu genellikle bir dakikadan kısa sürer. Sayfayı birazdan yenile."],
      suspended: ["alert", "Hizmetin askıya alındı", `Sebep: ${service.suspendReason ?? "belirtilmedi"}. Ödeme kaynaklıysa fatura ödendiğinde otomatik olarak açılır. Diğer durumlarda destek ekibine yaz.`],
      failed: ["alert", "Kurulum tamamlanamadı", "Kurulum sırasında bir sorun oluştu ve ekibimiz bilgilendirildi. İstersen destek talebi açarak durumu sorabilirsin."],
      terminated: ["x", "Bu hizmet kapatıldı", "Hizmet süresi dolduğu ya da iptal edildiği için kapatıldı ve dosyaları silindi."],
    };
    const [icon, title, body] = text[service.status] ?? ["alert", service.status, ""];
    return (
      <>
        <Header service={service} product={product} />
        <div className="card-mc flex flex-col items-center px-6 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-muted">
            <Icon name={icon} className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-xl font-bold">{title}</h2>
          <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-muted">{body}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {(service.status === "suspended" || service.status === "pending") && (
              <Link href="/panel/faturalar" className="btn-mc">Faturalara git</Link>
            )}
            <Link href="/panel/destek/yeni" className="btn-mc-ghost">Destek talebi aç</Link>
          </div>
        </div>
      </>
    );
  }

  // AFK bot planı
  if (product.category === "afk") {
    const url = await afkPublicUrl();
    return (
      <div className="space-y-6">
        <div>
          <Header service={service} product={product} />
          <Facts service={service} product={product} />
        </div>
        <Card title="AFK bot paneli" icon="bot">
          <p className="max-w-xl text-[15px] leading-relaxed text-muted">
            Planın aktif. Botlarını AFK panelinden yönetirsin, aynı Hova Nodes hesabınla otomatik giriş yapılır.
          </p>
          <a href={url + "/dashboard"} className="btn-mc mt-5">
            AFK paneline git <Icon name="external" />
          </a>
        </Card>
        <BillingCard service={service} product={product} />
      </div>
    );
  }

  // Web hosting (Plesk)
  if (product.category === "web_hosting") {
    const cred = service.credentials
      ? (JSON.parse(decrypt(service.credentials)) as { panelUrl: string; login: string; password: string; ftpLogin: string })
      : null;
    return (
      <div className="space-y-6">
        <div>
          <Header service={service} product={product} />
          <Facts service={service} product={product} />
        </div>
        <Card title="Plesk giriş bilgileri" icon="key">
          {cred ? (
            <>
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  ["Panel adresi", <a key="u" href={cred.panelUrl} target="_blank" rel="noreferrer" className="text-link hover:underline">{cred.panelUrl}</a>],
                  ["Kullanıcı adı", <span key="l" className="font-mono">{cred.login}</span>],
                  ["Şifre", <span key="p" className="font-mono">{cred.password}</span>],
                  ["FTP kullanıcı adı", <span key="f" className="font-mono">{cred.ftpLogin}</span>],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-2xl bg-panel px-4 py-3.5">
                    <dt className="text-[13px] text-muted">{k}</dt>
                    <dd className="mt-1 truncate text-[15px]">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sm text-muted">İlk girişten sonra şifreni Plesk üzerinden değiştirmeni öneririz.</p>
            </>
          ) : (
            <p className="text-[15px] text-muted">Giriş bilgilerin hazırlanıyor. Birkaç dakika içinde burada görünecek.</p>
          )}
        </Card>
        <BillingCard service={service} product={product} />
      </div>
    );
  }

  // Minecraft / Discord bot (Pterodactyl): sekmeli panel
  const c = await pteroContext(service.id);
  const isMc = product.category === "minecraft";
  const domain = isMc ? await subdomainDomain() : null;
  let address = "";
  if (c) {
    const details = await ptero.getServerDetails(c.cfg, c.identifier).catch(() => null);
    const alloc = details?.relationships?.allocations?.data.find((a) => a.attributes.is_default)?.attributes;
    if (alloc) address = `${alloc.ip_alias || alloc.ip}:${alloc.port}`;
  }
  if (service.subdomain && domain) address = `${service.subdomain}.${domain}`;

  const tabs: [string, string, IconName][] = [
    ["konsol", "Konsol", "server"],
    ["dosyalar", "Dosyalar", "folder"],
    ...(isMc ? ([["eklentiler", "Eklentiler", "box"]] as [string, string, IconName][]) : []),
    ["yazilim", isMc ? "Yazılım ve sürüm" : "Başlangıç", "gear"],
    ["veritabanlari", "Veritabanları", "list"],
    ["gorevler", "Zamanlanmış görevler", "calendar"],
    ["yedekler", "Yedekler", "download"],
    ["ag", "Ağ", "plug"],
    ["kullanicilar", "Kullanıcılar", "users"],
    ["aktivite", "Aktivite", "eye"],
    ["ayarlar", "Ayarlar", "key"],
  ];
  const active = tabs.some(([k]) => k === tab) ? tab! : file || dir !== "/" ? "dosyalar" : "konsol";
  const ctx: TabCtx | null = c ? { cfg: c.cfg, identifier: c.identifier, service, product, isMc } : null;

  return (
    <div className="space-y-6">
      <div>
        <Header service={service} product={product} address={address} />
        <Facts service={service} product={product} address={address} />
      </div>
      <nav className="flex flex-wrap gap-1 rounded-2xl border border-border bg-panel p-1.5" aria-label="Sunucu paneli">
        {tabs.map(([k, label, icon]) => (
          <Link
            key={k}
            href={`?tab=${k}`}
            className={
              "flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition " +
              (active === k ? "bg-surface-2 text-foreground shadow-sm" : "text-muted hover:bg-surface hover:text-foreground")
            }
            aria-current={active === k ? "page" : undefined}
          >
            <Icon name={icon} className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>
      {!ctx ? (
        <Alert tone="red">Sunucu paneline şu an bağlanılamıyor. Ekibimiz bilgilendirildi.</Alert>
      ) : active === "dosyalar" ? (
        <FilesTab c={ctx} dir={dir} file={file} />
      ) : active === "eklentiler" ? (
        <PluginsTab c={ctx} />
      ) : active === "yazilim" ? (
        <StartupTab c={ctx} />
      ) : active === "veritabanlari" ? (
        <DatabasesTab c={ctx} />
      ) : active === "gorevler" ? (
        <SchedulesTab c={ctx} />
      ) : active === "yedekler" ? (
        <BackupsTab c={ctx} />
      ) : active === "ag" ? (
        <NetworkTab c={ctx} domain={domain} />
      ) : active === "kullanicilar" ? (
        <UsersTab c={ctx} />
      ) : active === "aktivite" ? (
        <ActivityTab c={ctx} />
      ) : active === "ayarlar" ? (
        <SettingsTab c={ctx} address={address} billing={<BillingCard service={service} product={product} />} />
      ) : (
        <ConsoleTab c={ctx} />
      )}
    </div>
  );
}
