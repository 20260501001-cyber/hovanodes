import { desc, eq, ilike, or } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Input, PageTitle, Select, Table, Td, fmtDate } from "@/components/ui";
import { db } from "@/db";
import { roles, users } from "@/db/schema";
import { can, requirePermission } from "@/lib/auth";
import { approveFlagged, rejectFlagged, resetFreeClaims, setUserRole, toggleBan } from "../actions";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; flagged?: string }> }) {
  const me = await requirePermission("users.manage");
  const { q, flagged } = await searchParams;
  const where = flagged
    ? eq(users.flaggedForReview, true)
    : q
      ? or(ilike(users.email, `%${q}%`), ilike(users.name, `%${q}%`))
      : undefined;
  const rows = await db.select().from(users).where(where).orderBy(desc(users.createdAt)).limit(100);
  const roleRows = await db.select().from(roles);
  const canRoles = can(me, "settings.manage");
  return (
    <>
      <PageTitle description="Kayıtlı müşteriler ve ekip. Rol atayabilir, şüpheli hesapları yasaklayabilirsin.">Kullanıcılar</PageTitle>
      <form className="mb-4 flex gap-2">
        <Input name="q" defaultValue={q} placeholder="E-posta veya isim ara" />
      </form>
      <Table head={["Kullanıcı", "Kayıt", "Durum", "Rol", ""]}>
        {rows.map((u) => (
          <tr key={u.id}>
            <Td>
              <p>{u.name}</p>
              <p className="text-xs text-muted">{u.email}</p>
            </Td>
            <Td>{fmtDate(u.createdAt)}</Td>
            <Td className="text-xs">
              {u.emailVerifiedAt ? "Onaylı" : "Onaysız"}
              {u.totpEnabled && " · 2FA"}
              {u.bannedAt && <span className="text-red-400"> · Yasaklı</span>}
              {u.flaggedForReview && <span className="text-amber-400"> · Onay bekliyor</span>}
            </Td>
            <Td>
              {canRoles ? (
                <ActionForm action={setUserRole} submit="Kaydet" className="flex gap-2" buttonClass="btn-xs">
                  <input type="hidden" name="userId" value={u.id} />
                  <Select name="roleId" defaultValue={u.roleId ?? ""} className="py-1 text-xs">
                    <option value="">Müşteri</option>
                    {roleRows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </Select>
                </ActionForm>
              ) : (
                roleRows.find((r) => r.id === u.roleId)?.name ?? "Müşteri"
              )}
            </Td>
            <Td className="space-y-1 text-right text-xs">
              {u.flaggedForReview && (
                <div className="flex justify-end gap-3">
                  <form action={approveFlagged.bind(null, u.id)}><button className="btn-xs btn-xs-ok">Onayla</button></form>
                  <form action={rejectFlagged.bind(null, u.id)}><button className="btn-xs btn-xs-bad">Reddet</button></form>
                </div>
              )}
              <div className="flex flex-wrap items-start justify-end gap-2">
                <ActionForm
                  action={resetFreeClaims}
                  submit="Ücretsiz/deneme hakkını sıfırla"
                  buttonClass="btn-xs"
                  className="flex flex-col items-end gap-1"
                  confirm={`${u.email} için ücretsiz sunucu ve deneme hakkı sıfırlansın mı?`}
                >
                  <input type="hidden" name="userId" value={u.id} />
                </ActionForm>
                <form action={toggleBan.bind(null, u.id)}>
                  <button className="btn-xs btn-xs-bad">{u.bannedAt ? "Yasağı kaldır" : "Yasakla"}</button>
                </form>
              </div>
            </Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
