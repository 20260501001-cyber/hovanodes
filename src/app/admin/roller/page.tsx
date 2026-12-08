import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle } from "@/components/ui";
import { db } from "@/db";
import { roles } from "@/db/schema";
import { PERMISSIONS, requirePermission, type Permission } from "@/lib/auth";
import { deleteRole, saveRole } from "../actions";

export default async function RolesPage() {
  await requirePermission("settings.manage");
  const rows = await db.select().from(roles);
  const perms = Object.entries(PERMISSIONS) as [Permission, string][];
  return (
    <div className="space-y-6">
      <PageTitle description="Ekip üyelerinin hangi bölümlere erişebileceğini belirler.">Roller</PageTitle>
      {rows.map((r) => (
        <Card key={r.id} title={r.name}>
          {r.permissions.includes("*") ? (
            <p className="text-sm text-muted">Tam yetkili rol, düzenlenemez.</p>
          ) : (
            <ActionForm action={saveRole} submit="Kaydet">
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="name" value={r.name} />
              <div className="grid gap-2 sm:grid-cols-2">
                {perms.map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name={k} defaultChecked={r.permissions.includes(k)} /> {label}
                  </label>
                ))}
              </div>
            </ActionForm>
          )}
          {!r.permissions.includes("*") && (
            <form action={deleteRole.bind(null, r.id)} className="mt-3"><button className="text-xs text-red-400">Rolü sil</button></form>
          )}
        </Card>
      ))}
      <Card title="Yeni rol">
        <ActionForm action={saveRole} submit="Oluştur">
          <Field label="Rol adı"><Input name="name" required placeholder="Destek" /></Field>
          <div className="grid gap-2 sm:grid-cols-2">
            {perms.map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={k} /> {label}</label>
            ))}
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
