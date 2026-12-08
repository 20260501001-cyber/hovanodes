// Sunucu paneli sekmeleri. Her sekme yalnızca kendi verisini Pterodactyl Client API'den çeker.
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Icon } from "@/components/icons";
import { ModInstaller, WakeButton } from "@/components/mod-installer";
import { DownloadButton, NewBackupButton, PowerButtons, ServerConsole, UploadButton } from "@/components/server-controls";
import { SubdomainInput } from "@/components/subdomain-input";
import { Alert, btnDanger, btnGhost, Card, Field, fmtDate, Input, Select, Textarea } from "@/components/ui";
import type { products, services } from "@/db/schema";
import { eulaAccepted, EULA_URL } from "@/lib/eula";
import { javaVersions } from "@/lib/mc-versions";
import * as ptero from "@/lib/providers/pterodactyl";
import { PERMISSION_LABELS, permissionSetOf } from "@/lib/server-perms";
import { getSoftware, softwareFor, supportsVersion } from "@/lib/software";
import { changeSoftware, changeVersion, deleteFile, saveFile, saveListing, saveStartup, setSubdomain } from "./actions";
import {
  acceptEula,
  addDatabase,
  addSchedule,
  addSubuser,
  addTask,
  compressEntry,
  decompressEntry,
  dockerImageAction,
  editSchedule,
  editSubuser,
  executeSchedule,
  lockBackup,
  newAllocation,
  newFile,
  newFolder,
  noteAllocation,
  primaryAllocation,
  reinstallAction,
  removeAllocation,
  removeBackup,
  removeDatabase,
  removeSchedule,
  removeSubuser,
  removeTask,
  renameAction,
  renameEntry,
  restoreBackupAction,
  rotateDbPassword,
} from "./panel-actions";

type Service = typeof services.$inferSelect;
type Product = typeof products.$inferSelect;
export type TabCtx = { cfg: ptero.PteroConfig; identifier: string; service: Service; product: Product; isMc: boolean };

const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
const Hidden = ({ id }: { id: string }) => <input type="hidden" name="serviceId" value={id} />;
const box = "accent-[#4fd1a1]";

/** Pterodactyl çağrısı başarısız olursa sekmeyi bozmadan mesaj gösterir. */
async function safe<T>(fn: () => Promise<T>): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    console.error("[tab]", e);
    return { data: null, error: "Bu bölümün bilgileri şu an alınamadı. Birkaç saniye sonra sayfayı yenile." };
  }
}

/* ---------- Konsol ---------- */

export async function ConsoleTab({ c }: { c: TabCtx }) {
  const { service, product, isMc } = c;
  const needsEula = isMc && !service.eulaAcceptedAt && !(await eulaAccepted(c.cfg, c.identifier).catch(() => true));
  return (
    <div className="space-y-5">
      {needsEula && (
        <Card title="Minecraft EULA onayı" icon="file" description="Minecraft sunucuları bu onay olmadan açılmaz">
          <ActionForm action={acceptEula} submit="Kabul et ve sunucuyu başlat" resetOnSuccess={false} className="space-y-4">
            <Hidden id={service.id} />
            <input type="hidden" name="start" value="on" />
            <label className="flex items-start gap-3 text-[14px] leading-relaxed text-muted">
              <input type="checkbox" name="agree" required className={"mt-1 h-4 w-4 " + box} />
              <span>
                <a href={EULA_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">Minecraft Son Kullanıcı Lisans Sözleşmesi&apos;ni</a> okudum ve kabul
                ediyorum. Onay sunucundaki eula.txt dosyasına yazılır.
              </span>
            </label>
          </ActionForm>
        </Card>
      )}
      <section className="card-mc p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold">Güç</h2>
            <p className="text-[13px] text-muted">{service.sleeping ? "Uyku modunda" : "Başlat, durdur ya da yeniden başlat"}</p>
          </div>
          {!service.sleeping && <PowerButtons serviceId={service.id} />}
        </div>
        {service.sleeping && (
          <div className="mt-3 space-y-3">
            <p className="text-[14px] text-muted">İçeride oyuncu olmadığı için sunucu uykuya alındı. Uyandırınca birkaç saniye içinde açılır.</p>
            <WakeButton serviceId={service.id} />
          </div>
        )}
        {product.isFree && <p className="mt-3 text-[13px] text-muted">Ücretsiz sunucu oyuncu yokken otomatik uykuya geçer. Panele uzun süre girmezsen kapatılır.</p>}
        {service.billingCycle === "trial" && <p className="mt-3 text-[13px] text-gold">Premium deneme {fmtDate(service.nextDueAt)} tarihinde sona erer.</p>}
            </section>
      <Card title="Konsol" icon="server">
        <ServerConsole serviceId={service.id} minecraft={isMc} />
      </Card>
    </div>
  );
}

/* ---------- Dosyalar ---------- */

const ARCHIVE = /\.(zip|tar|tar\.gz|tgz|gz|rar|7z)$/i;

export async function FilesTab({ c, dir, file }: { c: TabCtx; dir: string; file?: string }) {
  const id = c.service.id;
  const res = await safe(async () => {
    const files = (await ptero.listFiles(c.cfg, c.identifier, dir)).sort((a, b) => Number(a.is_file) - Number(b.is_file) || a.name.localeCompare(b.name));
    const content = file ? await ptero.readFile(c.cfg, c.identifier, file) : null;
    return { files, content };
  });
  const parent = dir === "/" ? null : dir.split("/").slice(0, -1).join("/") || "/";
  const join = (name: string) => (dir === "/" ? "/" + name : dir + "/" + name);
  const crumbs = dir.split("/").filter(Boolean);
  const q = (d: string, f?: string) => `?tab=dosyalar&dir=${encodeURIComponent(d)}${f ? `&file=${encodeURIComponent(f)}` : ""}`;

  return (
    <Card
      title="Dosyalar"
      icon="folder"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <details className="relative">
            <summary className="btn-mc-ghost cursor-pointer list-none">Yeni</summary>
            <div className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-xl">
              <ActionForm action={newFolder} submit="Klasör oluştur" buttonClass="btn-xs" className="flex flex-col gap-2">
                <Hidden id={id} />
                <input type="hidden" name="dir" value={dir} />
                <Input name="name" placeholder="klasör adı" required />
              </ActionForm>
              <ActionForm action={newFile} submit="Dosya oluştur" buttonClass="btn-xs" className="flex flex-col gap-2 border-t border-border pt-3">
                <Hidden id={id} />
                <input type="hidden" name="dir" value={dir} />
                <Input name="name" placeholder="dosya.yml" required />
              </ActionForm>
            </div>
          </details>
          <UploadButton serviceId={id} dir={dir} />
        </div>
      }
    >
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href={q("/")} className="rounded-lg px-2 py-1 hover:bg-surface-2 hover:text-foreground">sunucu</Link>
        {crumbs.map((p, i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="text-faint">/</span>
            <Link href={q("/" + crumbs.slice(0, i + 1).join("/"))} className="rounded-lg px-2 py-1 hover:bg-surface-2 hover:text-foreground">{p}</Link>
          </span>
        ))}
      </nav>
      {res.data === null ? (
        <Alert tone="red">{res.error}</Alert>
      ) : res.data.content !== null && file ? (
        <ActionForm action={saveFile} submit="Dosyayı kaydet" resetOnSuccess={false}>
          <Hidden id={id} />
          <input type="hidden" name="file" value={file} />
          <div className="flex items-center justify-between gap-3">
            <p className="truncate font-mono text-sm">{file}</p>
            <div className="flex gap-2">
              <DownloadButton serviceId={id} file={file} />
              <Link href={q(dir)} className="btn-xs">Kapat</Link>
            </div>
          </div>
          <Textarea name="content" defaultValue={res.data.content} rows={24} className="text-[13px] leading-relaxed" spellCheck={false} />
        </ActionForm>
      ) : res.data.files.length === 0 && !parent ? (
        <p className="py-6 text-center text-[14px] text-muted">Bu klasör boş.</p>
      ) : (
        <ul className="rounded-2xl border border-border">
          {parent && (
            <li className="border-b border-border">
              <Link href={q(parent)} className="flex items-center gap-3 px-4 py-3 text-[14px] text-muted hover:bg-surface-2">
                <Icon name="arrow" className="h-4 w-4 rotate-180" /> Üst klasör
              </Link>
            </li>
          )}
          {res.data.files.map((f) => (
            <li key={f.name} className="group flex items-center gap-3 border-b border-border px-4 py-2.5 last:border-0 hover:bg-surface-2">
              <Icon name={f.is_file ? "file" : "folder"} className={"h-[18px] w-[18px] shrink-0 " + (f.is_file ? "text-faint" : "text-gold")} />
              <Link href={f.is_file ? q(dir, join(f.name)) : q(join(f.name))} className="min-w-0 flex-1 truncate text-[14px]">
                {f.name}
              </Link>
              <span className="hidden w-24 text-right text-[13px] text-faint sm:block">{f.is_file ? fmtSize(f.size) : ""}</span>
              <span className="hidden w-40 text-right text-[13px] text-faint md:block">{fmtDate(f.modified_at)}</span>
              <details className="relative">
                <summary className="btn-xs cursor-pointer list-none">İşlemler</summary>
                <div className="absolute right-0 z-20 mt-2 w-64 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-xl">
                  <ActionForm action={renameEntry} submit="Yeniden adlandır" buttonClass="btn-xs" className="flex flex-col gap-2">
                    <Hidden id={id} />
                    <input type="hidden" name="dir" value={dir} />
                    <input type="hidden" name="from" value={f.name} />
                    <Input name="to" defaultValue={f.name} required />
                  </ActionForm>
                  <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                    {f.is_file && <DownloadButton serviceId={id} file={join(f.name)} />}
                    <ActionForm action={compressEntry} submit="Arşivle" buttonClass="btn-xs" className="flex">
                      <Hidden id={id} />
                      <input type="hidden" name="dir" value={dir} />
                      <input type="hidden" name="name" value={f.name} />
                    </ActionForm>
                    {f.is_file && ARCHIVE.test(f.name) && (
                      <ActionForm action={decompressEntry} submit="Arşivi aç" buttonClass="btn-xs" className="flex">
                        <Hidden id={id} />
                        <input type="hidden" name="dir" value={dir} />
                        <input type="hidden" name="name" value={f.name} />
                      </ActionForm>
                    )}
                    <ActionForm action={deleteFile} submit="Sil" buttonClass="btn-xs btn-xs-bad" className="flex" confirm={`${f.name} silinsin mi? Bu işlem geri alınamaz.`}>
                      <Hidden id={id} />
                      <input type="hidden" name="dir" value={dir} />
                      <input type="hidden" name="name" value={f.name} />
                    </ActionForm>
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Veritabanları ---------- */

export async function DatabasesTab({ c }: { c: TabCtx }) {
  const id = c.service.id;
  const res = await safe(() => ptero.listDatabases(c.cfg, c.identifier));
  const limit = Number((c.product.specs as { databases?: number }).databases ?? 0);
  return (
    <div className="space-y-5">
      <Card title="Veritabanları" icon="list" description={`MySQL veritabanları · paket limiti ${limit}`}>
        {res.data === null ? (
          <Alert tone="red">{res.error}</Alert>
        ) : res.data.length === 0 ? (
          <p className="text-[14px] text-muted">Henüz veritabanı yok.</p>
        ) : (
          <ul className="space-y-3">
            {res.data.map((d) => (
              <li key={d.id} className="rounded-2xl border border-border bg-panel p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="min-w-0 flex-1 truncate font-mono text-[14px] font-semibold">{d.name}</p>
                  <ActionForm action={rotateDbPassword} submit="Şifreyi yenile" buttonClass="btn-xs" className="flex">
                    <Hidden id={id} />
                    <input type="hidden" name="db" value={d.id} />
                  </ActionForm>
                  <ActionForm action={removeDatabase} submit="Sil" buttonClass="btn-xs btn-xs-bad" className="flex" confirm={`${d.name} ve içindeki tüm veriler silinsin mi?`}>
                    <Hidden id={id} />
                    <input type="hidden" name="db" value={d.id} />
                  </ActionForm>
                </div>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["Sunucu", `${d.host.address}:${d.host.port}`],
                    ["Kullanıcı", d.username],
                    ["Şifre", d.password || "gizli"],
                    ["Bağlantı izni", d.connections_from],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-surface-2 px-3 py-2">
                      <dt className="text-xs text-muted">{k}</dt>
                      <dd className="truncate font-mono text-[13px]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Yeni veritabanı" icon="plus">
        <ActionForm action={addDatabase} submit="Oluştur" className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Hidden id={id} />
          <Field label="Ad"><Input name="database" placeholder="luckperms" required /></Field>
          <Field label="Bağlantı izni" hint="% = her yerden"><Input name="remote" defaultValue="%" /></Field>
        </ActionForm>
      </Card>
    </div>
  );
}

/* ---------- Zamanlanmış görevler ---------- */

const ACTIONS: Record<string, string> = { command: "Komut gönder", power: "Güç işlemi", backup: "Yedek al" };
const POWER: Record<string, string> = { start: "Başlat", stop: "Durdur", restart: "Yeniden başlat", kill: "Zorla kapat" };

function CronFields({ s }: { s?: ptero.Schedule["cron"] }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {(
        [
          ["minute", "Dakika", "0"],
          ["hour", "Saat", "*/6"],
          ["day_of_month", "Gün", "*"],
          ["month", "Ay", "*"],
          ["day_of_week", "Haftanın günü", "*"],
        ] as const
      ).map(([k, l, p]) => (
        <Field key={k} label={l}>
          <Input name={k} defaultValue={s?.[k] ?? p} className="font-mono" />
        </Field>
      ))}
    </div>
  );
}

export async function SchedulesTab({ c }: { c: TabCtx }) {
  const id = c.service.id;
  const res = await safe(() => ptero.listSchedules(c.cfg, c.identifier));
  return (
    <div className="space-y-5">
      {res.error && <Alert tone="red">{res.error}</Alert>}
      {res.data?.map((s) => (
        <Card
          key={s.id}
          title={s.name}
          icon="calendar"
          description={`${s.is_active ? "Aktif" : "Kapalı"} · son çalışma ${s.last_run_at ? fmtDate(s.last_run_at) : "hiç"} · sıradaki ${s.next_run_at ? fmtDate(s.next_run_at) : "-"}`}
          actions={
            <div className="flex gap-2">
              <ActionForm action={executeSchedule} submit="Şimdi çalıştır" buttonClass="btn-xs btn-xs-ok" className="flex">
                <Hidden id={id} />
                <input type="hidden" name="scheduleId" value={s.id} />
              </ActionForm>
              <ActionForm action={removeSchedule} submit="Sil" buttonClass="btn-xs btn-xs-bad" className="flex" confirm={`${s.name} silinsin mi?`}>
                <Hidden id={id} />
                <input type="hidden" name="scheduleId" value={s.id} />
              </ActionForm>
            </div>
          }
        >
          <div className="grid gap-6 xl:grid-cols-2">
            <div>
              <p className="mb-3 text-sm font-semibold">Adımlar</p>
              {s.tasks.length === 0 ? (
                <p className="text-sm text-muted">Henüz adım yok. Sağdan ekle.</p>
              ) : (
                <ol className="space-y-2">
                  {s.tasks
                    .sort((a, b) => a.sequence_id - b.sequence_id)
                    .map((t) => (
                      <li key={t.id} className="flex items-center gap-3 rounded-xl bg-panel px-3 py-2 text-sm">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 text-xs">{t.sequence_id}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {ACTIONS[t.action] ?? t.action}
                          {t.action === "power" ? `: ${POWER[t.payload] ?? t.payload}` : t.action === "command" ? `: ${t.payload}` : ""}
                          {t.time_offset ? <span className="text-faint"> · {t.time_offset} sn sonra</span> : null}
                        </span>
                        <ActionForm action={removeTask} submit="Kaldır" buttonClass="btn-xs btn-xs-bad" className="flex">
                          <Hidden id={id} />
                          <input type="hidden" name="scheduleId" value={s.id} />
                          <input type="hidden" name="taskId" value={t.id} />
                        </ActionForm>
                      </li>
                    ))}
                </ol>
              )}
              <ActionForm action={addTask} submit="Adım ekle" buttonClass="btn-xs" className="mt-4 space-y-3 rounded-2xl border border-border p-4">
                <Hidden id={id} />
                <input type="hidden" name="scheduleId" value={s.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="İşlem">
                    <Select name="action" defaultValue="command">
                      {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </Select>
                  </Field>
                  <Field label="Bekleme (sn)" hint="Önceki adımdan sonra"><Input name="time_offset" type="number" min="0" max="900" defaultValue="0" /></Field>
                </div>
                <Field label="Komut" hint="İşlem komutsa"><Input name="payload" placeholder="say Sunucu 5 dk içinde yeniden başlıyor" /></Field>
                <Field label="Güç işlemi" hint="İşlem güçse">
                  <Select name="power" defaultValue="restart">
                    {Object.entries(POWER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="continue_on_failure" className={box} /> Hata olursa sonraki adımlara devam et</label>
              </ActionForm>
            </div>
            <ActionForm action={editSchedule} submit="Zamanlamayı kaydet" buttonClass={btnGhost} resetOnSuccess={false} className="space-y-3">
              <Hidden id={id} />
              <input type="hidden" name="scheduleId" value={s.id} />
              <Field label="Ad"><Input name="name" defaultValue={s.name} /></Field>
              <CronFields s={s.cron} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={s.is_active} className={box} /> Aktif</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="only_when_online" defaultChecked={s.only_when_online} className={box} /> Sadece sunucu açıkken çalış</label>
            </ActionForm>
          </div>
        </Card>
      ))}
      <Card title="Yeni zamanlanmış görev" icon="plus" description="Cron biçimi: dakika saat gün ay haftanın-günü (saat dilimi UTC)">
        <ActionForm action={addSchedule} submit="Oluştur" className="space-y-4">
          <Hidden id={id} />
          <Field label="Ad"><Input name="name" placeholder="Her 6 saatte yeniden başlat" required /></Field>
          <CronFields />
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked className={box} /> Aktif</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="only_when_online" className={box} /> Sadece sunucu açıkken çalış</label>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}

/* ---------- Yedekler ---------- */

export async function BackupsTab({ c }: { c: TabCtx }) {
  const id = c.service.id;
  const res = await safe(() => ptero.listBackups(c.cfg, c.identifier));
  const limit = Number((c.product.specs as { backups?: number }).backups ?? 0);
  return (
    <Card title="Yedekler" icon="download" description={`Paket limiti ${limit} yedek. Kilitli yedekler silinmez.`} actions={<NewBackupButton serviceId={id} />}>
      {res.data === null ? (
        <Alert tone="red">{res.error}</Alert>
      ) : res.data.length === 0 ? (
        <p className="text-[14px] text-muted">Henüz yedek yok.</p>
      ) : (
        <ul className="space-y-2">
          {res.data.map((b) => {
            const done = !!b.completed_at;
            const locked = (b as { is_locked?: boolean }).is_locked;
            return (
              <li key={b.uuid} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{b.name} {locked && <span className="text-xs font-normal text-gold">kilitli</span>}</p>
                  <p className="text-[13px] text-muted">{fmtDate(b.created_at)} · {done ? fmtSize(b.bytes) : "hazırlanıyor"}</p>
                </div>
                {done && (
                  <>
                    <DownloadButton serviceId={id} backup={b.uuid} />
                    <ActionForm
                      action={restoreBackupAction}
                      submit="Geri yükle"
                      buttonClass="btn-xs btn-xs-ok"
                      className="flex items-center gap-2"
                      confirm="Sunucu durdurulup bu yedek geri yüklenecek. Devam edilsin mi?"
                    >
                      <Hidden id={id} />
                      <input type="hidden" name="uuid" value={b.uuid} />
                      <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" name="truncate" className={box} /> Önce tüm dosyaları sil</label>
                    </ActionForm>
                    <ActionForm action={lockBackup} submit={locked ? "Kilidi aç" : "Kilitle"} buttonClass="btn-xs" className="flex">
                      <Hidden id={id} />
                      <input type="hidden" name="uuid" value={b.uuid} />
                    </ActionForm>
                  </>
                )}
                <ActionForm action={removeBackup} submit="Sil" buttonClass="btn-xs btn-xs-bad" className="flex" confirm={`${b.name} silinsin mi?`}>
                  <Hidden id={id} />
                  <input type="hidden" name="uuid" value={b.uuid} />
                </ActionForm>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Ağ ---------- */

export async function NetworkTab({ c, domain }: { c: TabCtx; domain: string | null }) {
  const id = c.service.id;
  const res = await safe(() => ptero.listAllocations(c.cfg, c.identifier));
  const limit = Number((c.product.specs as { allocations?: number }).allocations ?? 1);
  return (
    <div className="space-y-5">
      {c.isMc && domain && (
        <Card title="Bağlantı adresi" icon="globe" description="Oyuncuların sunucuna bu adresle bağlanır">
          <ActionForm action={setSubdomain} submit="Adresi kaydet" resetOnSuccess={false}>
            <Hidden id={id} />
            <SubdomainInput domain={domain} defaultValue={c.service.subdomain ?? ""} />
          </ActionForm>
        </Card>
      )}
      <Card
        title="Portlar"
        icon="plug"
        description={`Paket limiti ${limit} port. Ek portlar eklentiler (ör. Dynmap, Geyser) için kullanılır.`}
        actions={
          <ActionForm action={newAllocation} submit="Port ekle" buttonClass={btnGhost} className="flex items-center gap-2">
            <Hidden id={id} />
          </ActionForm>
        }
      >
        {res.data === null ? (
          <Alert tone="red">{res.error}</Alert>
        ) : (
          <ul className="space-y-2">
            {res.data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
                <span className="font-mono text-[14px] font-semibold">{a.ip_alias || a.ip}:{a.port}</span>
                {a.is_default && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-accent">Ana port</span>}
                <ActionForm action={noteAllocation} submit="Kaydet" buttonClass="btn-xs" className="flex min-w-0 flex-1 items-center gap-2" resetOnSuccess={false}>
                  <Hidden id={id} />
                  <input type="hidden" name="allocationId" value={a.id} />
                  <Input name="notes" defaultValue={a.notes ?? ""} placeholder="Not (ör. Dynmap)" className="!py-1.5 text-sm" />
                </ActionForm>
                {!a.is_default && (
                  <>
                    <ActionForm action={primaryAllocation} submit="Ana port yap" buttonClass="btn-xs" className="flex">
                      <Hidden id={id} />
                      <input type="hidden" name="allocationId" value={a.id} />
                    </ActionForm>
                    <ActionForm action={removeAllocation} submit="Kaldır" buttonClass="btn-xs btn-xs-bad" className="flex">
                      <Hidden id={id} />
                      <input type="hidden" name="allocationId" value={a.id} />
                    </ActionForm>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ---------- Alt kullanıcılar ---------- */

export async function UsersTab({ c }: { c: TabCtx }) {
  const id = c.service.id;
  const res = await safe(() => ptero.listSubusers(c.cfg, c.identifier));
  const sets = Object.entries(PERMISSION_LABELS);
  return (
    <div className="space-y-5">
      <Card title="Alt kullanıcılar" icon="users" description="Arkadaşlarına sunucunda yetki ver. Pterodactyl paneline kendi hesaplarıyla girerler.">
        {res.data === null ? (
          <Alert tone="red">{res.error}</Alert>
        ) : res.data.length === 0 ? (
          <p className="text-[14px] text-muted">Henüz alt kullanıcı yok.</p>
        ) : (
          <ul className="space-y-2">
            {res.data.map((u) => (
              <li key={u.uuid} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{u.email}</p>
                  <p className="text-[13px] text-muted">{u.username} · {u.permissions.length} izin</p>
                </div>
                <ActionForm action={editSubuser} submit="Güncelle" buttonClass="btn-xs" className="flex items-center gap-2" resetOnSuccess={false}>
                  <Hidden id={id} />
                  <input type="hidden" name="uuid" value={u.uuid} />
                  <Select name="set" defaultValue={permissionSetOf(u.permissions)} className="!py-1.5 text-sm">
                    {sets.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </ActionForm>
                <ActionForm action={removeSubuser} submit="Kaldır" buttonClass="btn-xs btn-xs-bad" className="flex" confirm={`${u.email} kaldırılsın mı?`}>
                  <Hidden id={id} />
                  <input type="hidden" name="uuid" value={u.uuid} />
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Kullanıcı ekle" icon="plus">
        <ActionForm action={addSubuser} submit="Ekle" className="grid gap-4 sm:grid-cols-[1fr_260px_auto] sm:items-end">
          <Hidden id={id} />
          <Field label="E-posta"><Input name="email" type="email" placeholder="arkadas@ornek.com" required /></Field>
          <Field label="Yetki">
            <Select name="set" defaultValue="operator">
              {sets.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}

/* ---------- Yazılım ve başlangıç ---------- */

export async function StartupTab({ c }: { c: TabCtx }) {
  const { service, product, isMc } = c;
  const id = service.id;
  const res = await safe(() => ptero.getStartupMeta(c.cfg, c.identifier));
  const eggs = isMc ? await softwareFor(product) : [];
  const currentSw = eggs.find((e) => e.id === service.softwareId) ?? (await getSoftware(service.softwareId));
  const versionVar = currentSw && supportsVersion(currentSw) ? currentSw.versionVariable! : null;
  const versions = versionVar ? await javaVersions() : [];
  const all = res.data?.variables ?? [];
  const currentVersion = versionVar ? (all.find((v) => v.env_variable === versionVar)?.server_value ?? service.gameVersion ?? "latest") : null;
  const startup = all.filter((v) => v.is_editable && v.env_variable !== versionVar);
  const images = Object.entries(res.data?.images ?? {});
  return (
    <div className="space-y-5">
      {res.error && <Alert tone="red">{res.error}</Alert>}
      {(versionVar || eggs.length > 1) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {versionVar && (
            <Card title="Minecraft sürümü" icon="gear" description={`Şu an: ${currentVersion === "latest" ? `en son (${versions[0] ?? "latest"})` : currentVersion}`}>
              <ActionForm
                action={changeVersion}
                submit="Sürümü değiştir"
                resetOnSuccess={false}
                className="space-y-4"
                confirm="Sunucu seçtiğin sürümle yeniden kurulacak. Dünya dosyaların silinmez ama eski bir sürüme dönmek dünyayı bozabilir; önce yedek almanı öneririz. Devam edilsin mi?"
              >
                <Hidden id={id} />
                <Select name="gameVersion" defaultValue={currentVersion && versions.includes(currentVersion) ? currentVersion : "latest"}>
                  <option value="latest">En son sürüm ({versions[0]})</option>
                  {versions.map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </ActionForm>
            </Card>
          )}
          {eggs.length > 1 && (
            <Card title="Sunucu yazılımı" icon="box" description={currentSw ? `Şu an: ${currentSw.name}` : undefined}>
              <ActionForm
                action={changeSoftware}
                submit="Yazılımı değiştir"
                buttonClass={btnGhost}
                resetOnSuccess={false}
                className="space-y-4"
                confirm="Sunucu durdurulup seçtiğin yazılımla yeniden kurulacak. Dünya ve eklenti klasörlerin silinmez ama önce yedek almanı öneririz. Devam edilsin mi?"
              >
                <Hidden id={id} />
                <Select name="software" defaultValue={currentSw?.id ?? eggs[0]?.id}>
                  {eggs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </Select>
                <p className="text-sm text-muted">Örneğin Paper&apos;dan Fabric&apos;e geçmek için. Bazı eklentiler yeni yazılımla çalışmayabilir.</p>
              </ActionForm>
            </Card>
          )}
        </div>
      )}
      {res.data?.command && (
        <Card title="Başlangıç komutu" icon="server">
          <pre className="whitespace-pre-wrap break-all rounded-2xl bg-panel p-4 font-mono text-[13px] text-muted">{res.data.command}</pre>
        </Card>
      )}
      {images.length > 1 && (
        <Card title="Java / Docker sürümü" icon="gear" description="Eski Minecraft sürümleri eski Java ister (1.16 ve öncesi için Java 8/11).">
          <ActionForm action={dockerImageAction} submit="Değiştir" resetOnSuccess={false} className="flex flex-wrap items-end gap-3">
            <Hidden id={id} />
            <Select name="image" className="max-w-md">
              {images.map(([label, img]) => <option key={img} value={img}>{label}</option>)}
            </Select>
          </ActionForm>
        </Card>
      )}
      {startup.length > 0 && (
        <Card title="Başlangıç değişkenleri" icon="list">
          <ActionForm action={saveStartup} submit="Değişkenleri kaydet" resetOnSuccess={false} className="space-y-4">
            <Hidden id={id} />
            <div className="grid gap-4 md:grid-cols-2">
              {startup.map((v) => (
                <Field key={v.env_variable} label={v.name} hint={v.description || undefined}>
                  <Input name={"var_" + v.env_variable} defaultValue={v.server_value ?? v.default_value ?? ""} maxLength={200} />
                </Field>
              ))}
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}

/* ---------- Eklentiler ---------- */

export function PluginsTab({ c }: { c: TabCtx }) {
  return (
    <Card title="Eklenti ve mod kur" icon="box" description="Modrinth kütüphanesinden tek tıkla kurulum">
      <ModInstaller serviceId={c.service.id} />
    </Card>
  );
}

/* ---------- Ayarlar ---------- */

export async function SettingsTab({ c, address, billing }: { c: TabCtx; address: string; billing: React.ReactNode }) {
  const { service, isMc } = c;
  const id = service.id;
  const res = await safe(() => ptero.getServerFull(c.cfg, c.identifier));
  return (
    <div className="space-y-5">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Sunucu adı" icon="gear">
          <ActionForm action={renameAction} submit="Kaydet" resetOnSuccess={false} className="space-y-4">
            <Hidden id={id} />
            <Field label="Ad"><Input name="name" defaultValue={res.data?.name ?? ""} maxLength={60} required /></Field>
            <Field label="Açıklama"><Input name="description" defaultValue={res.data?.description ?? ""} maxLength={500} /></Field>
          </ActionForm>
        </Card>
        <Card title="SFTP bilgileri" icon="key" description="FileZilla ya da WinSCP ile bağlan">
          {res.data ? (
            <dl className="space-y-2 text-sm">
              {[
                ["Adres", `sftp://${res.data.sftp_details.ip}:${res.data.sftp_details.port}`],
                ["Kullanıcı adı", `<panel kullanıcı adın>.${c.identifier}`],
                ["Şifre", "Pterodactyl panel şifren"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-panel px-3 py-2">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="truncate font-mono text-[13px]">{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <Alert tone="red">{res.error}</Alert>
          )}
        </Card>
      </div>

      {isMc && (
        <Card title="Topluluk vitrini" icon="list" description="Sunucunu herkese açık sunucu listesinde göster">
          <ActionForm action={saveListing} submit="Kaydet" className="space-y-5" resetOnSuccess={false}>
            <Hidden id={id} />
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3.5 text-[14px]">
              <input type="checkbox" name="listed" defaultChecked={service.listed} className={"h-4 w-4 " + box} />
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

      {billing}

      <Card title="Yeniden kur" icon="alert" description="Kurulum betiğini tekrar çalıştırır">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-[14px] leading-relaxed text-muted">Sunucu durdurulur ve yazılım yeniden indirilir. Dosyaların genelde kalır ama bazı egg&apos;ler yapılandırma dosyalarını sıfırlayabilir; önce yedek al.</p>
          <ActionForm action={reinstallAction} submit="Yeniden kur" buttonClass={btnDanger} className="flex flex-col items-end gap-2" confirm="Sunucu yeniden kurulacak. Emin misin?">
            <Hidden id={id} />
          </ActionForm>
        </div>
      </Card>
    </div>
  );
}

/* ---------- Aktivite ---------- */

const EVENTS: Record<string, string> = {
  "server:power.start": "Sunucu başlatıldı",
  "server:power.stop": "Sunucu durduruldu",
  "server:power.restart": "Sunucu yeniden başlatıldı",
  "server:power.kill": "Sunucu zorla kapatıldı",
  "server:console.command": "Konsol komutu",
  "server:file.write": "Dosya düzenlendi",
  "server:file.delete": "Dosya silindi",
  "server:file.rename": "Dosya yeniden adlandırıldı",
  "server:file.uploaded": "Dosya yüklendi",
  "server:file.download": "Dosya indirildi",
  "server:file.compress": "Arşiv oluşturuldu",
  "server:file.decompress": "Arşiv açıldı",
  "server:file.create-directory": "Klasör oluşturuldu",
  "server:backup.start": "Yedek başladı",
  "server:backup.complete": "Yedek tamamlandı",
  "server:backup.delete": "Yedek silindi",
  "server:backup.restore": "Yedek geri yüklendi",
  "server:startup.edit": "Başlangıç değişkeni değişti",
  "server:startup.image": "Docker image değişti",
  "server:settings.rename": "Sunucu adı değişti",
  "server:reinstall": "Yeniden kuruldu",
  "server:database.create": "Veritabanı oluşturuldu",
  "server:database.delete": "Veritabanı silindi",
  "server:schedule.create": "Zamanlanmış görev oluşturuldu",
  "server:schedule.execute": "Zamanlanmış görev çalıştı",
  "server:subuser.create": "Alt kullanıcı eklendi",
  "server:subuser.delete": "Alt kullanıcı kaldırıldı",
  "server:allocation.create": "Port eklendi",
  "server:sftp.write": "SFTP ile dosya yazıldı",
};

export async function ActivityTab({ c }: { c: TabCtx }) {
  const res = await safe(() => ptero.listActivity(c.cfg, c.identifier));
  return (
    <Card title="Aktivite" icon="list" description="Sunucuda yapılan son 50 işlem">
      {res.data === null ? (
        <Alert tone="red">{res.error}</Alert>
      ) : res.data.length === 0 ? (
        <p className="text-[14px] text-muted">Henüz kayıt yok.</p>
      ) : (
        <ul className="divide-y divide-border">
          {res.data.map((a) => {
            const detail = Object.entries(a.properties ?? {})
              .filter(([, v]) => typeof v === "string" || typeof v === "number")
              .map(([, v]) => String(v))
              .join(" · ");
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 text-[14px]">
                  {EVENTS[a.event] ?? a.event.replace(/^server:/, "")}
                  {detail && <span className="ml-2 font-mono text-[13px] text-muted">{detail.slice(0, 120)}</span>}
                </span>
                <span className="text-[13px] text-faint">{fmtDate(a.timestamp)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
