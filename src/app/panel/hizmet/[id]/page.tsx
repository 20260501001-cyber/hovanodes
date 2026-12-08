import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ModInstaller, WakeButton } from "@/components/mod-installer";
import { SubdomainInput } from "@/components/subdomain-input";
import { BackupButtons, PowerButtons, ServerConsole, UploadButton } from "@/components/server-controls";
import { Badge, Card, Field, fmtDate, Input, PageTitle, Textarea } from "@/components/ui";
import { afkPublicUrl } from "@/lib/afk";
import { subdomainDomain } from "@/lib/cloudflare";
import { db } from "@/db";
import { products } from "@/db/schema";
import { decrypt } from "@/lib/crypto";
import { ownedService } from "@/lib/ownership";
import * as ptero from "@/lib/providers/pterodactyl";
import { pteroContext } from "@/lib/server-panel";
import { deleteFile, saveFile, saveListing, setSubdomain } from "./actions";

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

  const header = (
    <PageTitle actions={<Badge status={service.status} />}>
      {product.name}
      {service.domain && <span className="ml-2 text-base font-normal text-muted">{service.domain}</span>}
    </PageTitle>
  );

  if (service.status !== "active") {
    const text: Record<string, string> = {
      pending: "Ödemeniz bekleniyor veya talebiniz onay sırasında.",
      provisioning: "Sunucunuz kuruluyor, birkaç dakika içinde hazır olacak.",
      suspended: `Hizmetiniz askıda: ${service.suspendReason ?? ""}. Ödeme yapıldığında otomatik açılır.`,
      failed: "Kurulumda bir sorun oluştu. Ekibimiz bilgilendirildi, destek talebi açabilirsiniz.",
      terminated: "Bu hizmet silinmiştir.",
    };
    return (
      <>
        {header}
        <Card>
          <p className="text-sm text-muted">{text[service.status]}</p>
          {service.status === "suspended" && (
            <Link href="/panel/faturalar" className="mt-4 inline-block underline">Faturalara git</Link>
          )}
        </Card>
      </>
    );
  }

  // AFK bot planı
  if (product.category === "afk") {
    const url = await afkPublicUrl();
    return (
      <>
        {header}
        <Card title="AFK bot paneli">
          <p className="text-sm text-muted">
            Planın aktif. Botlarını AFK panelinden yönetebilirsin; aynı Hova Nodes hesabınla otomatik giriş yapılır.
          </p>
          <a href={url + "/dashboard"} className="btn-mc mt-4">AFK paneline git</a>
          <p className="mt-4 text-sm text-muted">Yenileme: {fmtDate(service.nextDueAt)}</p>
        </Card>
      </>
    );
  }

  // Web hosting (Plesk)
  if (product.category === "web_hosting") {
    const cred = service.credentials
      ? (JSON.parse(decrypt(service.credentials)) as { panelUrl: string; login: string; password: string; ftpLogin: string })
      : null;
    return (
      <>
        {header}
        <Card title="Plesk bilgileri">
          {cred ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Panel adresi</dt><dd><a href={cred.panelUrl} target="_blank" className="underline">{cred.panelUrl}</a></dd></div>
              <div><dt className="text-muted">Kullanıcı adı</dt><dd className="font-mono">{cred.login}</dd></div>
              <div><dt className="text-muted">Şifre</dt><dd className="font-mono">{cred.password}</dd></div>
              <div><dt className="text-muted">FTP kullanıcı</dt><dd className="font-mono">{cred.ftpLogin}</dd></div>
              <div><dt className="text-muted">Yenileme</dt><dd>{fmtDate(service.nextDueAt)}</dd></div>
            </dl>
          ) : (
            <p className="text-sm text-muted">Giriş bilgileri hazırlanıyor.</p>
          )}
          <p className="mt-4 text-xs text-muted">İlk girişten sonra şifrenizi Plesk üzerinden değiştirmenizi öneririz.</p>
        </Card>
      </>
    );
  }

  // Minecraft (Pterodactyl)
  const c = await pteroContext(service.id);
  const isMc = product.category === "minecraft";
  const domain = isMc ? await subdomainDomain() : null;
  let address = "";
  let files: ptero.FileEntry[] = [];
  let backups: { uuid: string; name: string; done: boolean }[] = [];
  let content: string | null = null;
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
    } catch (e) {
      error = "Sunucu bilgileri alınamadı. Lütfen biraz sonra tekrar deneyin.";
      console.error(e);
    }
  }
  const parent = dir === "/" ? null : dir.split("/").slice(0, -1).join("/") || "/";
  const join = (name: string) => (dir === "/" ? "/" + name : dir + "/" + name);

  return (
    <div className="space-y-6">
      {header}
      {error && <p className="text-sm text-red-400">{error}</p>}
      <Card title="Sunucu" actions={address && <code className="rounded bg-background px-2 py-1 text-sm">{address}</code>}>
        {service.sleeping ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Sunucu uyku modunda: içeride oyuncu olmadığı için kapatıldı.</p>
            <WakeButton serviceId={service.id} />
          </div>
        ) : (
          <PowerButtons serviceId={service.id} />
        )}
        {product.isFree && (
          <p className="mt-3 text-xs text-muted">
            Ücretsiz sunucu: oyuncu yokken otomatik uykuya geçer, panelden uyandırabilirsin. Uzun süre kullanılmazsa silinir.
          </p>
        )}
        {service.billingCycle === "trial" && (
          <p className="mt-3 text-xs text-gold">Premium deneme: {fmtDate(service.nextDueAt)} tarihinde sona erer.</p>
        )}
      </Card>
      {isMc && domain && (
        <Card title="Bağlantı adresi">
          <ActionForm action={setSubdomain} submit="Adresi kaydet">
            <input type="hidden" name="serviceId" value={service.id} />
            <SubdomainInput domain={domain} defaultValue={service.subdomain ?? ""} />
          </ActionForm>
        </Card>
      )}
      <Card title="Konsol">
        <ServerConsole serviceId={service.id} />
      </Card>
      <Card title={`Dosyalar: ${dir}`} actions={<UploadButton serviceId={service.id} dir={dir} />}>
        {content !== null && file ? (
          <ActionForm action={saveFile} submit="Kaydet">
            <input type="hidden" name="serviceId" value={service.id} />
            <input type="hidden" name="file" value={file} />
            <p className="text-sm text-muted">{file} · <Link href={`?dir=${encodeURIComponent(dir)}`} className="underline">Geri</Link></p>
            <Textarea name="content" defaultValue={content} rows={20} className="text-xs" />
          </ActionForm>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {parent && (
              <li className="py-2"><Link href={`?dir=${encodeURIComponent(parent)}`} className="text-muted">.. üst klasör</Link></li>
            )}
            {files.map((f) => (
              <li key={f.name} className="flex items-center justify-between gap-4 py-2">
                {f.is_file ? (
                  <Link href={`?dir=${encodeURIComponent(dir)}&file=${encodeURIComponent(join(f.name))}`}>📄 {f.name}</Link>
                ) : (
                  <Link href={`?dir=${encodeURIComponent(join(f.name))}`}>📁 {f.name}</Link>
                )}
                <ActionForm action={deleteFile} submit="Sil" className="flex" buttonClass="text-xs text-red-400" confirm={`${f.name} silinsin mi?`}>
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
        <Card title="Eklenti ve mod kur">
          <ModInstaller serviceId={service.id} />
        </Card>
      )}
      <Card title="Yedekler">
        <BackupButtons serviceId={service.id} backups={backups} />
      </Card>
      {isMc && (
        <Card title="Topluluk vitrini">
          <ActionForm action={saveListing} submit="Kaydet">
            <input type="hidden" name="serviceId" value={service.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="listed" defaultChecked={service.listed} /> Sunucumu herkese açık listede göster
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Başlık"><Input name="title" defaultValue={service.listingTitle ?? ""} maxLength={60} /></Field>
              <Field label="Bağlantı adresi" hint="Boşsa sunucu adresin kullanılır"><Input name="address" defaultValue={service.listingAddress ?? ""} placeholder={address} /></Field>
            </div>
            <Field label="Açıklama"><Textarea name="description" rows={3} defaultValue={service.listingDescription ?? ""} className="font-sans" /></Field>
            <Field label="Etiketler" hint="Virgülle: survival, skyblock, pvp"><Input name="tags" defaultValue={service.listingTags.join(", ")} /></Field>
          </ActionForm>
        </Card>
      )}
      {!product.isFree && (
        <p className="text-sm text-muted">Yenileme tarihi: {fmtDate(service.nextDueAt)}</p>
      )}
    </div>
  );
}
