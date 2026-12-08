import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Select, Table, Td, btnGhost } from "@/components/ui";
import { db } from "@/db";
import { nodes, providers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ProviderForm } from "@/components/provider-form";
import { deleteNode, deleteProvider, saveNode, testProvider } from "../actions";

export default async function ProvidersPage() {
  await requirePermission("settings.manage");
  const provs = await db.select().from(providers);
  const nodeRows = await db.select().from(nodes);
  return (
    <div className="space-y-6">
      <PageTitle description="Pterodactyl ve Plesk bağlantıları ile sunucuların kurulacağı node'lar.">Bağlantılar ve node&apos;lar</PageTitle>

      {provs.map((p) => (
        <Card
          key={p.id}
          title={p.name}
          icon={p.type === "pterodactyl" ? "server" : "globe"}
          description={`${p.type === "pterodactyl" ? "Pterodactyl" : `Plesk · ${p.authMode === "password" ? `${p.username ?? "admin"} kullanıcısıyla` : "secret key ile"}`} · ${p.baseUrl}${p.enabled ? "" : " · kapalı"}`}
        >
          <ProviderForm
            existing={{
              id: p.id,
              type: p.type,
              name: p.name,
              baseUrl: p.baseUrl,
              authMode: p.authMode,
              username: p.username,
              verifyTls: p.verifyTls,
              enabled: p.enabled,
              hasClientKey: !!p.clientApiKey,
            }}
          />
          <div className="mt-5 flex flex-wrap items-start gap-3 border-t border-border pt-5">
            <ActionForm action={testProvider.bind(null, p.id)} submit="Bağlantıyı test et" buttonClass={btnGhost} className="flex flex-wrap items-center gap-3" resetOnSuccess={false} />
            <form action={deleteProvider.bind(null, p.id)} className="ml-auto">
              <button className="btn-xs btn-xs-bad">Bağlantıyı sil</button>
            </form>
          </div>
        </Card>
      ))}

      <Card title="Yeni bağlantı ekle" icon="plug" description="Kaydettiğinde bağlantı hemen denenir ve sonucu burada görürsün.">
        <ProviderForm />
      </Card>

      <h2 className="pt-4 text-[16px] font-semibold">Node&apos;lar</h2>
      <Table head={["Ad", "Bağlantı", "Pterodactyl ID", "RAM / Disk (MB)", "Ücretsiz", "Sipariş", ""]}>
        {nodeRows.map((n) => (
          <tr key={n.id}>
            <Td>{n.name} <span className="text-xs text-muted">{n.location}</span></Td>
            <Td>{provs.find((p) => p.id === n.providerId)?.name}</Td>
            <Td>{n.externalId ?? "-"}</Td>
            <Td>{n.memoryMb} / {n.diskMb}</Td>
            <Td>{n.freeTier ? "Evet" : "Hayır"}</Td>
            <Td>{n.acceptingOrders ? "Açık" : "Kapalı"}</Td>
            <Td><form action={deleteNode.bind(null, n.id)}><button className="text-xs text-red-400">Sil</button></form></Td>
          </tr>
        ))}
      </Table>
      <Card title="Node ekle / güncelle">
        <ActionForm action={saveNode} submit="Kaydet">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Güncellenecek node (boşsa yeni)">
              <Select name="id">
                <option value="">Yeni node</option>
                {nodeRows.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </Select>
            </Field>
            <Field label="Bağlantı">
              <Select name="providerId" required>
                {provs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Field label="Ad"><Input name="name" required placeholder="TR-1" /></Field>
            <Field label="Pterodactyl node ID" hint="Bağlantı testinde görünür. Plesk için boş bırak"><Input name="externalId" type="number" /></Field>
            <Field label="Lokasyon"><Input name="location" defaultValue="TR" /></Field>
            <Field label="Satılabilir RAM (MB)"><Input name="memoryMb" type="number" required /></Field>
            <Field label="Satılabilir disk (MB)"><Input name="diskMb" type="number" required /></Field>
          </div>
          <div className="flex gap-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="freeTier" /> Ücretsiz sunucular bu node&apos;a</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="acceptingOrders" defaultChecked /> Sipariş kabul ediyor</label>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
