"use client";

import { useState } from "react";
import { saveProvider } from "@/app/admin/actions";
import { ActionForm } from "./action-form";
import { Field, Input, Select } from "./ui";

type Existing = {
  id: string;
  type: "pterodactyl" | "plesk";
  name: string;
  baseUrl: string;
  authMode: string;
  username: string | null;
  verifyTls: boolean;
  enabled: boolean;
  hasClientKey: boolean;
};

const box = "accent-[#4fd1a1]";

/** Bağlantı formu: seçilen türe göre yalnızca ilgili alanları gösterir. */
export function ProviderForm({ existing }: { existing?: Existing }) {
  const [type, setType] = useState<"pterodactyl" | "plesk">(existing?.type ?? "pterodactyl");
  const [auth, setAuth] = useState(existing?.authMode === "password" ? "password" : "key");
  const isPlesk = type === "plesk";
  const editing = !!existing;

  return (
    <ActionForm action={saveProvider} submit={editing ? "Kaydet ve test et" : "Ekle ve test et"} resetOnSuccess={!editing} className="space-y-5">
      {existing && <input type="hidden" name="id" value={existing.id} />}
      {editing && <input type="hidden" name="type" value={type} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {!editing && (
          <Field label="Tür">
            <Select name="type" value={type} onChange={(e) => setType(e.target.value as "pterodactyl" | "plesk")}>
              <option value="pterodactyl">Pterodactyl (Minecraft, Discord bot)</option>
              <option value="plesk">Plesk (web hosting)</option>
            </Select>
          </Field>
        )}
        <Field label="Ad" hint="Sadece senin göreceğin bir isim">
          <Input name="name" defaultValue={existing?.name} placeholder={isPlesk ? "Web sunucusu" : "TR Panel"} required />
        </Field>
        <Field
          label={isPlesk ? "Sunucu adresi" : "Panel adresi"}
          hint={isPlesk ? "IP ya da alan adı. Port yazmazsan 8443 kullanılır (örn. 185.10.10.5 veya plesk.siteadin.com:8443)" : "Pterodactyl panelinin adresi (örn. panel.siteadin.com)"}
        >
          <Input name="baseUrl" defaultValue={existing?.baseUrl} placeholder={isPlesk ? "185.10.10.5" : "https://panel.siteadin.com"} required />
        </Field>
      </div>

      {isPlesk ? (
        <div className="space-y-4 rounded-2xl border border-border bg-panel p-5">
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-medium">Giriş yöntemi</legend>
            {[
              ["password", "Kullanıcı adı ve şifre"],
              ["key", "Secret key (API anahtarı)"],
            ].map(([v, l]) => (
              <label key={v} className="cursor-pointer rounded-xl border border-border px-3.5 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/[0.06]">
                <input type="radio" name="authMode" value={v} checked={auth === v} onChange={() => setAuth(v)} className="sr-only" />
                {l}
              </label>
            ))}
          </fieldset>
          {auth === "password" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kullanıcı adı" hint="Plesk yönetici hesabı. Linux'ta genelde admin, root da çalışır">
                <Input name="username" defaultValue={existing?.username ?? "admin"} autoComplete="off" />
              </Field>
              <Field label="Şifre" hint={editing ? "Boş bırakırsan değişmez" : "Plesk'e girdiğin şifre"}>
                <Input name="apiKey" type="password" autoComplete="new-password" />
              </Field>
            </div>
          ) : (
            <Field
              label="Secret key"
              hint={editing ? "Boş bırakırsan değişmez" : "Plesk sunucusunda: plesk bin secret_key -c -ip-address <bu sitenin IP'si> -description hova"}
            >
              <Input name="apiKey" type="password" autoComplete="off" />
            </Field>
          )}
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" name="verifyTls" defaultChecked={existing?.verifyTls ?? false} className={box} />
            SSL sertifikasını doğrula
            <span className="text-faint">(panelde geçerli sertifika yoksa kapalı bırak)</span>
          </label>
        </div>
      ) : (
        <div className="grid gap-4 rounded-2xl border border-border bg-panel p-5 sm:grid-cols-2">
          <Field label="Application API anahtarı" hint={editing ? "Boş bırakırsan değişmez" : "Admin > Application API. ptla_ ile başlar, tüm izinleri Okuma/Yazma ver"}>
            <Input name="apiKey" type="password" autoComplete="off" placeholder="ptla_..." />
          </Field>
          <Field
            label="Client API anahtarı"
            hint={existing?.hasClientKey ? "Kayıtlı. Değiştirmek için yeni anahtarı yaz" : "Admin hesabında Account > API Credentials. ptlc_ ile başlar; site içi konsol ve dosyalar için"}
          >
            <Input name="clientApiKey" type="password" autoComplete="off" placeholder="ptlc_..." />
          </Field>
        </div>
      )}

      <label className="flex items-center gap-2.5 text-sm">
        <input type="checkbox" name="enabled" defaultChecked={existing?.enabled ?? true} className={box} /> Aktif
      </label>
    </ActionForm>
  );
}
