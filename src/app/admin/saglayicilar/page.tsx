import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Select, Table, Td, btnGhost } from "@/components/ui";
import { db } from "@/db";
import { nodes, providers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { deleteNode, deleteProvider, saveNode, saveProvider, testProvider } from "../actions";

export default async function ProvidersPage() {
  await requirePermission("settings.manage");
  const provs = await db.select().from(providers);
  const nodeRows = await db.select().from(nodes);
  return (
    <div className="space-y-6">
      <PageTitle description="Pterodactyl ve Plesk bağlantıları ile sunucuların kurulacağı node'lar.">Bağlantılar ve node&apos;lar</PageTitle>

      {provs.map((p) => (
        <Card key={p.id} title={`${p.name} · ${p.type === "pterodactyl" ? "Pterodactyl" : "Plesk"}`}>
          <ActionForm action={saveProvider} submit="Güncelle">
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="type" value={p.type} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ad"><Input name="name" defaultValue={p.name} /></Field>
              <Field label="Panel URL"><Input name="baseUrl" defaultValue={p.baseUrl} /></Field>
              <Field label="API anahtarı" hint="Boş bırakılırsa değişmez"><Input name="apiKey" type="password" autoComplete="off" /></Field>
              {p.type === "pterodactyl" && (
                <Field label="Client API anahtarı (root admin)" hint={p.clientApiKey ? "Kayıtlı" : "Site içi panel için gerekli"}>
                  <Input name="clientApiKey" type="password" autoComplete="off" />
                </Field>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={p.enabled} /> Aktif</label>
          </ActionForm>
          <div className="mt-4 flex gap-4">
            <ActionForm action={testProvider.bind(null, p.id)} submit="Bağlantıyı test et" buttonClass={btnGhost} className="space-y-2" />
            <form action={deleteProvider.bind(null, p.id)}><button className="text-sm text-red-400">Sil</button></form>
          </div>
        </Card>
      ))}

      <Card title="Yeni bağlantı ekle">
        <ActionForm action={saveProvider} submit="Ekle">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tür">
              <Select name="type">
                <option value="pterodactyl">Pterodactyl</option>
                <option value="plesk">Plesk</option>
              </Select>
            </Field>
            <Field label="Ad"><Input name="name" placeholder="TR Panel" required /></Field>
            <Field label="Panel URL"><Input name="baseUrl" placeholder="https://panel.hovanodes.com" required /></Field>
            <Field label="API anahtarı" hint="Pterodactyl: Application API (ptla_). Plesk: secret_key">
              <Input name="apiKey" type="password" required autoComplete="off" />
            </Field>
            <Field label="Client API anahtarı" hint="Sadece Pterodactyl: root admin hesabının client anahtarı (ptlc_)">
              <Input name="clientApiKey" type="password" autoComplete="off" />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked /> Aktif</label>
        </ActionForm>
      </Card>

      <h2 className="pt-4 text-xl font-bold">Node&apos;lar</h2>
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
            <Field label="Pterodactyl node ID" hint="Bağlantı testinde görünür. Plesk için boş"><Input name="externalId" type="number" /></Field>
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
