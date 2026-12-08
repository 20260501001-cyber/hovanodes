import { getSoftware, softwareFor, supportsVersion } from "@/lib/software";
import { javaVersions } from "@/lib/mc-versions";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Icon, type IconName } from "@/components/icons";
import { ModInstaller, WakeButton } from "@/components/mod-installer";
import { SubdomainInput } from "@/components/subdomain-input";
import { BackupButtons, PowerButtons, ServerConsole, UploadButton } from "@/components/server-controls";
import { Alert, Badge, btnDanger, btnGhost, Card, Field, fmtDate, Input, Select, Textarea } from "@/components/ui";
import { afkPublicUrl } from "@/lib/afk";
import { subdomainDomain } from "@/lib/cloudflare";
import { CYCLES, type Cycle } from "@/lib/currency";
import { db } from "@/db";
import { products, type services } from "@/db/schema";
import { decrypt } from "@/lib/crypto";
import { ownedService } from "@/lib/ownership";
import * as ptero from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";
import { changeSoftware, deleteFile, saveFile, saveListing, saveStartup, setSubdomain, toggleCancel, changeVersion } from "./actions";

type Service = typeof services.$inferSelect;
type Product = typeof products.$inferSelect;

const CATEGORY: Record<string, [string, string, IconName | null]> = {
  minecraft: ["Minecraft sunucusu", "thumb-grass", null],
  discord_bot: ["Discord bot", "thumb-bot", "bot"],
  web_hosting: ["Web hosting", "thumb-web", "globe"],
  afk: ["AFK bot", "thumb-afk", "bot"],
};

const fmtSize = (b: number) =>
  b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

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
  searchParams: Promise<{ dir?: string; file?: string }>;
}) {
  const { id } = await params;
  const { dir = "/", file } = await searchParams;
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

  // Minecraft / Discord bot (Pterodactyl)
  const c = await pteroContext(service.id);
  const isMc = product.category === "minecraft";
  const domain = isMc ? await subdomainDomain() : null;
  let address = "";
  let files: ptero.FileEntry[] = [];
  let backups: { uuid: string; name: string; done: boolean }[] = [];
  let content: string | null = null;
  let startup: ptero.StartupVar[] = [];
  let error = "";
  if (c) {
    try {
      const details = await ptero.getServerDetails(c.cfg, c.identifier);
      const alloc = details.relationships?.allocations?.data.find((a) => a.attributes.is_default)?.attributes;
      if (alloc) address = `${alloc.ip_alias || alloc.ip}:${alloc.port}`;
      if (service.subdomain && domain) address = `${service.subdomain}.${domain}`;
      files = (await ptero.listFiles(c.cfg, c.identifier, dir)).sort((a, b) => Number(a.is_file) - Number(b.is_file) || a.name.localeCompare(b.name));
      backups = (await ptero.listBackups(c.cfg, c.identifier)).map((b) => ({ uuid: b.uuid, name: b.name, done: !!b.completed_at }));
      if (file) content = await ptero.readFile(c.cfg, c.identifier, file);
      startup = (await ptero.getStartup(c.cfg, c.identifier).catch(() => [])).filter((v) => v.is_editable);
    } catch (e) {
      error = "Sunucu bilgileri şu an alınamadı. Birkaç saniye sonra sayfayı yenile, sorun sürerse destek talebi aç.";
      console.error(e);
    }
  } else {
    error = "Sunucu paneline şu an bağlanılamıyor. Ekibimiz bilgilendirildi.";
  }
  const parent = dir === "/" ? null : dir.split("/").slice(0, -1).join("/") || "/";
  const join = (name: string) => (dir === "/" ? "/" + name : dir + "/" + name);
  const crumbs = dir.split("/").filter(Boolean);
  const eggs = isMc ? await softwareFor(product) : [];
  const currentSw = eggs.find((e) => e.id === service.softwareId) ?? (await getSoftware(service.softwareId));
  const versionVar = currentSw && supportsVersion(currentSw) ? currentSw.versionVariable! : null;
  const versions = versionVar ? await javaVersions() : [];
  const currentVersion = versionVar ? (startup.find((v) => v.env_variable === versionVar)?.server_value ?? service.gameVersion ?? "latest") : null;
  // Sürüm ayrı kartta seçiliyor; genel değişken listesinde tekrar gösterme
  if (versionVar) startup = startup.filter((v) => v.env_variable !== versionVar);

  return (
    <div className="space-y-6">
      <div>
        <Header service={service} product={product} address={address} />
        <Facts service={service} product={product} address={address} />
      </div>
      {error && <Alert tone="red">{error}</Alert>}

      <Card title="Güç" icon="bolt" description={service.sleeping ? "Uyku modunda" : "Sunucuyu başlat, durdur veya yeniden başlat"}>
        {service.sleeping ? (
          <div className="space-y-3">
            <p className="text-[15px] text-muted">İçeride oyuncu olmadığı için sunucu uykuya alındı. Uyandırınca birkaç saniye içinde açılır.</p>
            <WakeButton serviceId={service.id} />
          </div>
        ) : (
          <PowerButtons serviceId={service.id} />
        )}
        {product.isFree && (
          <p className="mt-4 text-sm text-muted">
            Ücretsiz sunucu oyuncu yokken otomatik uykuya geçer. Panele uzun süre girmezsen kapatılır ve bir süre sonra silinir.
          </p>
        )}
        {service.billingCycle === "trial" && (
          <p className="mt-4 text-sm text-gold">Premium deneme {fmtDate(service.nextDueAt)} tarihinde sona erer.</p>
        )}
      </Card>

      {isMc && domain && (
        <Card title="Bağlantı adresi" icon="globe" description="Oyuncuların sunucuna bu adresle bağlanır">
          <ActionForm action={setSubdomain} submit="Adresi kaydet">
            <input type="hidden" name="serviceId" value={service.id} />
            <SubdomainInput domain={domain} defaultValue={service.subdomain ?? ""} />
          </ActionForm>
        </Card>
      )}

      {(startup.length > 0 || eggs.length > 1 || versionVar) && (
        <Card title="Yazılım ve sürüm" icon="gear" description="Sunucu yazılımını ve oyun sürümünü buradan değiştirirsin">
          <div className="grid gap-6 lg:grid-cols-2">
            {versionVar && (
              <ActionForm
                action={changeVersion}
                submit="Sürümü değiştir"
                resetOnSuccess={false}
                className="space-y-4 rounded-2xl bg-panel p-5"
                confirm="Sunucu seçtiğin sürümle yeniden kurulacak. Dünya dosyaların silinmez ama eski bir sürüme dönmek dünyayı bozabilir; önce yedek almanı öneririz. Devam edilsin mi?"
              >
                <input type="hidden" name="serviceId" value={service.id} />
                <p className="text-[15px] font-semibold">Minecraft sürümü</p>
                <p className="text-sm text-muted">
                  Şu an: <span className="font-semibold text-foreground">{currentVersion === "latest" ? `En son (${versions[0] ?? "latest"})` : currentVersion}</span>
                </p>
                <Select name="gameVersion" defaultValue={currentVersion && versions.includes(currentVersion) ? currentVersion : "latest"}>
                  <option value="latest">En son sürüm ({versions[0]})</option>
                  {versions.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </Select>
              </ActionForm>
            )}
            {startup.length > 0 && (
              <ActionForm action={saveStartup} submit="Ayarları kaydet" resetOnSuccess={false} className="space-y-4">
                <input type="hidden" name="serviceId" value={service.id} />
                {startup.map((v) => (
                  <Field key={v.env_variable} label={v.name} hint={v.description || undefined}>
                    <Input name={"var_" + v.env_variable} defaultValue={v.server_value ?? v.default_value ?? ""} maxLength={200} />
                  </Field>
                ))}
              </ActionForm>
            )}
            {eggs.length > 1 && (
              <ActionForm
                action={changeSoftware}
                submit="Yazılımı değiştir"
                buttonClass={btnGhost}
                resetOnSuccess={false}
                className="space-y-4 rounded-2xl bg-panel p-5"
                confirm="Sunucu durdurulup seçtiğin yazılımla yeniden kurulacak. Dünya ve eklenti klasörlerin silinmez ama önce yedek almanı öneririz. Devam edilsin mi?"
              >
                <input type="hidden" name="serviceId" value={service.id} />
                <p className="text-[15px] font-semibold">Yazılımı değiştir</p>
                <p className="text-sm leading-relaxed text-muted">
                  Örneğin Paper&apos;dan Fabric&apos;e geçmek için. Sunucu yeniden kurulur; dünya dosyaların yerinde kalır, ancak bazı eklentiler yeni yazılımla çalışmayabilir.
                </p>
                {currentSw && <p className="text-sm">Şu an: <span className="font-semibold">{currentSw.name}</span></p>}
                <Select name="software" defaultValue={currentSw?.id ?? eggs[0]?.id}>
                  {eggs.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </Select>
              </ActionForm>
            )}
          </div>
        </Card>
      )}

      <Card title="Konsol" icon="server">
        <ServerConsole serviceId={service.id} />
      </Card>

      <Card title="Dosyalar" icon="folder" actions={<UploadButton serviceId={service.id} dir={dir} />}>
        <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
          <Link href="?dir=%2F" className="rounded-lg px-2 py-1 hover:bg-surface-2 hover:text-foreground">sunucu</Link>
          {crumbs.map((p, i) => (
            <span key={i} className="flex items-center gap-1">
              <span className="text-faint">/</span>
              <Link
                href={`?dir=${encodeURIComponent("/" + crumbs.slice(0, i + 1).join("/"))}`}
                className="rounded-lg px-2 py-1 hover:bg-surface-2 hover:text-foreground"
              >
                {p}
              </Link>
            </span>
          ))}
        </nav>
        {content !== null && file ? (
          <ActionForm action={saveFile} submit="Dosyayı kaydet">
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="file" value={file} />
            <div className="flex items-center justify-between gap-3">
              <p className="truncate font-mono text-sm">{file}</p>
              <Link href={`?dir=${encodeURIComponent(dir)}`} className={btnGhost + " !py-1.5 !text-sm"}>Kapat</Link>
            </div>
            <Textarea name="content" defaultValue={content} rows={22} className="text-[13px] leading-relaxed" />
          </ActionForm>
        ) : files.length === 0 && !parent ? (
          <p className="py-6 text-center text-[15px] text-muted">Bu klasör boş.</p>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-border">
            {parent && (
              <li className="border-b border-border last:border-0">
                <Link href={`?dir=${encodeURIComponent(parent)}`} className="flex items-center gap-3 px-4 py-3 text-[15px] text-muted hover:bg-surface-2">
                  <Icon name="arrow" className="h-4 w-4 rotate-180" /> Üst klasör
                </Link>
              </li>
            )}
            {files.map((f) => (
              <li key={f.name} className="group flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-0 hover:bg-surface-2">
                <Icon name={f.is_file ? "file" : "folder"} className={"h-[18px] w-[18px] shrink-0 " + (f.is_file ? "text-faint" : "text-gold")} />
                <Link
                  href={f.is_file ? `?dir=${encodeURIComponent(dir)}&file=${encodeURIComponent(join(f.name))}` : `?dir=${encodeURIComponent(join(f.name))}`}
                  className="min-w-0 flex-1 truncate text-[15px]"
                >
                  {f.name}
                </Link>
                <span className="hidden w-24 text-right text-[13px] text-faint sm:block">{f.is_file ? fmtSize(f.size) : ""}</span>
                <span className="hidden w-40 text-right text-[13px] text-faint md:block">{fmtDate(f.modified_at)}</span>
                <ActionForm
                  action={deleteFile}
                  submit="Sil"
                  className="flex"
                  buttonClass="rounded-lg px-2 py-1 text-[13px] text-redstone opacity-60 transition hover:bg-redstone/10 group-hover:opacity-100"
                  confirm={`${f.name} silinsin mi? Bu işlem geri alınamaz.`}
                >
                  <input type="hidden" name="serviceId" value={service.id} />
                  <input type="hidden" name="dir" value={dir} />
                  <input type="hidden" name="name" value={f.name} />
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isMc && (
        <Card title="Eklenti ve mod kur" icon="box" description="Modrinth kütüphanesinden tek tıkla kurulum">
          <ModInstaller serviceId={service.id} />
        </Card>
      )}

      <Card title="Yedekler" icon="download">
        <BackupButtons serviceId={service.id} backups={backups} />
      </Card>

      {isMc && (
        <Card title="Topluluk vitrini" icon="list" description="Sunucunu herkese açık sunucu listesinde göster">
          <ActionForm action={saveListing} submit="Kaydet" className="space-y-5">
            <input type="hidden" name="serviceId" value={service.id} />
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3.5 text-[15px]">
              <input type="checkbox" name="listed" defaultChecked={service.listed} className="h-4 w-4 accent-[#4fd1a1]" />
              Sunucumu herkese açık listede göster
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Başlık"><Input name="title" defaultValue={service.listingTitle ?? ""} maxLength={60} /></Field>
              <Field label="Bağlantı adresi" hint="Boş bırakırsan sunucu adresin kullanılır"><Input name="address" defaultValue={service.listingAddress ?? ""} placeholder={address} /></Field>
            </div>
            <Field label="Açıklama"><Textarea name="description" rows={3} defaultValue={service.listingDescription ?? ""} className="!font-sans" /></Field>
            <Field label="Etiketler" hint="Virgülle ayır: survival, skyblock, pvp"><Input name="tags" defaultValue={service.listingTags.join(", ")} /></Field>
          </ActionForm>
        </Card>
      )}

      <BillingCard service={service} product={product} />
    </div>
  );
}
