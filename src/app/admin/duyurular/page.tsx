import { desc } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Textarea, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { saveAnnouncement, toggleAnnouncement } from "../actions";

export default async function AnnouncementsPage() {
  await requirePermission("settings.manage");
  const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt));
  return (
    <div className="space-y-6">
      <PageTitle description="Müşteri panelinin üstünde ve bildirimlerde görünen kısa duyurular.">Duyurular</PageTitle>
      {rows.map((a) => (
        <Card key={a.id} title={a.title} actions={
          <form action={toggleAnnouncement.bind(null, a.id)}>
            <button className="btn-xs">{a.published ? "Yayından kaldır" : "Yayınla"}</button>
          </form>
        }>
          <p className="whitespace-pre-wrap text-sm text-muted">{a.body}</p>
          <p className="mt-2 text-xs text-muted">{fmtDate(a.createdAt)} · {a.published ? "Yayında" : "Taslak"}</p>
        </Card>
      ))}
      <Card title="Yeni duyuru">
        <ActionForm action={saveAnnouncement} submit="Ekle">
          <Field label="Başlık"><Input name="title" required /></Field>
          <Field label="Metin"><Textarea name="body" rows={4} required className="font-sans" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked /> Hemen yayınla</label>
        </ActionForm>
      </Card>
    </div>
  );
}
