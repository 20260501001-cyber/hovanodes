// Pterodactyl Application API (admin işlemleri) ve Client API (site içi panel) istemcisi.
// Not: Panel v1 API yapısı hedeflenmiştir. Farklı bir sürümde uç noktalar değişirse sadece bu dosya güncellenir.

export type PteroConfig = { baseUrl: string; apiKey: string; clientApiKey?: string | null };

export class PteroError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Pterodactyl API ${status}: ${body.slice(0, 300)}`);
  }
}

async function call<T>(cfg: PteroConfig, key: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(cfg.baseUrl.replace(/\/$/, "") + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
    // Panel yanıt vermezse iş sonsuza kadar beklemesin, kuyruktaki diğer işleri tıkamasın
    signal: init.signal ?? AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new PteroError(res.status, await res.text());
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const app = <T>(cfg: PteroConfig, path: string, init?: RequestInit) => call<T>(cfg, cfg.apiKey, "/api/application" + path, init);
const client = <T>(cfg: PteroConfig, path: string, init?: RequestInit) => {
  if (!cfg.clientApiKey) throw new Error("Pterodactyl client API anahtarı girilmemiş (site içi panel için gerekli)");
  return call<T>(cfg, cfg.clientApiKey, "/api/client" + path, init);
};

type Obj<T> = { object: string; attributes: T };
type List<T> = { data: Obj<T>[]; meta?: { pagination?: { total_pages: number } } };

/* ---------- Application API ---------- */

export async function findOrCreateUser(cfg: PteroConfig, u: { email: string; name: string; externalId: string }) {
  const found = await app<List<{ id: number }>>(cfg, `/users?filter[email]=${encodeURIComponent(u.email)}`);
  if (found.data[0]) return found.data[0].attributes.id;
  const base = u.email.split("@")[0].replace(/[^a-z0-9]/gi, "").slice(0, 16) || "user";
  const created = await app<Obj<{ id: number }>>(cfg, "/users", {
    method: "POST",
    body: JSON.stringify({
      email: u.email,
      username: `${base}${Math.floor(Math.random() * 10000)}`,
      first_name: u.name.split(" ")[0] || "Hova",
      last_name: u.name.split(" ").slice(1).join(" ") || "Kullanıcı",
      external_id: u.externalId,
    }),
  });
  return created.attributes.id;
}

export async function listNodes(cfg: PteroConfig) {
  const r = await app<List<{ id: number; name: string; memory: number; disk: number; location_id: number }>>(cfg, "/nodes");
  return r.data.map((d) => d.attributes);
}

export type Allocation = { id: number; ip: string; alias: string | null; port: number; assigned: boolean };

export async function freeAllocation(cfg: PteroConfig, nodeId: number): Promise<Allocation> {
  for (let page = 1; page < 50; page++) {
    const r = await app<List<Allocation>>(cfg, `/nodes/${nodeId}/allocations?per_page=100&page=${page}`);
    const free = r.data.find((a) => !a.attributes.assigned);
    if (free) return free.attributes;
    if (!r.meta?.pagination || page >= r.meta.pagination.total_pages) break;
  }
  throw new Error(`Node ${nodeId} üzerinde boş port (allocation) yok`);
}

export type EggVar = {
  name: string;
  description: string;
  env_variable: string;
  default_value: string;
  user_viewable: boolean;
  user_editable: boolean;
  rules: string;
};
export type Egg = {
  id: number;
  nest: number;
  name: string;
  description: string | null;
  docker_image: string;
  docker_images?: Record<string, string>;
  startup: string;
  relationships?: { variables?: { data: Obj<EggVar>[] } };
};

/* ---------- Sürüm algılama (1.x nest'li, 2.x tag'li) ----------
 * Pterodactyl 2.0'da /api/application/nests uç noktaları kaldırıldı (404 döner).
 * Yerine: /tags, /eggs?filter[tag]=..., /eggs/{id}. Egg ID'leri yükseltmede değişmez.
 * Sunucu oluşturma, askıya alma ve Client API yolları iki sürümde aynıdır.
 */
const versionCache = new Map<string, { v: 1 | 2; at: number }>();

export async function apiVersion(cfg: PteroConfig): Promise<1 | 2> {
  const hit = versionCache.get(cfg.baseUrl);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.v;
  let v: 1 | 2;
  try {
    await app(cfg, "/nests?per_page=1");
    v = 1;
  } catch (e) {
    if (e instanceof PteroError && e.status === 404) v = 2;
    else throw e;
  }
  versionCache.set(cfg.baseUrl, { v, at: Date.now() });
  return v;
}

/** Egg grubu: 1.x'te nest, 2.x'te tag. */
export type EggGroup = { id: number; name: string; eggs: Egg[] };

type Tag = { id: number; name: string; slug?: string; legacy_nest_id?: number | null };
type EggV2 = Egg & { relationships?: Egg["relationships"] & { tags?: { data: Obj<Tag>[] } } };

async function allPages<T>(cfg: PteroConfig, path: string): Promise<T[]> {
  const out: T[] = [];
  const sep = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= 20; page++) {
    const r = await app<List<T>>(cfg, `${path}${sep}per_page=100&page=${page}`);
    out.push(...r.data.map((d) => d.attributes));
    if (!r.meta?.pagination || page >= r.meta.pagination.total_pages) break;
  }
  return out;
}

/** Paneldeki tüm egg'ler, gruplanmış. Sürüme göre doğru uç noktayı kullanır. */
export async function listEggGroups(cfg: PteroConfig): Promise<EggGroup[]> {
  if ((await apiVersion(cfg)) === 1) {
    const nests = await allPages<{ id: number; name: string }>(cfg, "/nests");
    return Promise.all(nests.map(async (n) => ({ id: n.id, name: n.name, eggs: await allPages<Egg>(cfg, `/nests/${n.id}/eggs`) })));
  }
  // 2.x: tüm egg'leri tag'leriyle birlikte çek, ilk tag'e göre grupla (tag okuma izni olmasa da çalışır)
  const eggs = await allPages<EggV2>(cfg, "/eggs?include=tags").catch(() => allPages<EggV2>(cfg, "/eggs"));
  const groups = new Map<number, EggGroup>();
  for (const e of eggs) {
    const tag = e.relationships?.tags?.data?.[0]?.attributes;
    const gid = tag ? (tag.legacy_nest_id ?? tag.id) : 0;
    if (!groups.has(gid)) groups.set(gid, { id: gid, name: tag?.name ?? "Etiketsiz", eggs: [] });
    groups.get(gid)!.eggs.push({ ...e, nest: gid });
  }
  return [...groups.values()].sort((a, b) => a.id - b.id);
}

/** Tek egg + değişkenleri. 2.x'te nestId kullanılmaz. */
async function fetchEgg(cfg: PteroConfig, nestId: number, eggId: number) {
  const v2 = () => app<Obj<Egg>>(cfg, `/eggs/${eggId}?include=variables`);
  if ((await apiVersion(cfg)) === 2 || !nestId) return v2();
  try {
    return await app<Obj<Egg>>(cfg, `/nests/${nestId}/eggs/${eggId}?include=variables`);
  } catch (e) {
    // Panel bu arada 2.x'e yükseltilmiş olabilir: nest rotası yoksa 2.x yolunu dene
    if (e instanceof PteroError && e.status === 404 && /route/i.test(e.body)) {
      versionCache.set(cfg.baseUrl, { v: 2, at: Date.now() });
      return v2();
    }
    throw e;
  }
}

export async function getEgg(cfg: PteroConfig, nestId: number, eggId: number) {
  const r = await fetchEgg(cfg, nestId, eggId);
  return { ...r.attributes, variables: (r.attributes.relationships?.variables?.data ?? []).map((v) => v.attributes) };
}

/** Egg değişkenlerinin varsayılanları + bizim üzerine yazdıklarımız. */
function eggEnvironment(egg: Obj<Egg>, overrides?: Record<string, string>) {
  const env: Record<string, string> = {};
  for (const v of egg.attributes.relationships?.variables?.data ?? []) env[v.attributes.env_variable] = v.attributes.default_value ?? "";
  return Object.assign(env, overrides ?? {});
}

export type PteroSpecs = {
  nestId: number;
  eggId: number;
  memory: number; // MB
  cpu: number; // %
  disk: number; // MB
  swap?: number;
  databases?: number;
  backups?: number;
  allocations?: number;
  dockerImage?: string;
  startup?: string;
  environment?: Record<string, string>;
};

export async function createServer(
  cfg: PteroConfig,
  p: { name: string; userId: number; nodeId: number; specs: PteroSpecs; externalId: string },
) {
  const egg = await fetchEgg(cfg, p.specs.nestId, p.specs.eggId);
  const env = eggEnvironment(egg, p.specs.environment);
  const allocation = await freeAllocation(cfg, p.nodeId);
  const server = await app<Obj<{ id: number; identifier: string; uuid: string }>>(cfg, "/servers", {
    method: "POST",
    body: JSON.stringify({
      name: p.name,
      user: p.userId,
      egg: p.specs.eggId,
      docker_image: p.specs.dockerImage || egg.attributes.docker_image,
      startup: p.specs.startup || egg.attributes.startup,
      environment: env,
      limits: { memory: p.specs.memory, swap: p.specs.swap ?? 0, disk: p.specs.disk, io: 500, cpu: p.specs.cpu },
      feature_limits: {
        databases: p.specs.databases ?? 0,
        backups: p.specs.backups ?? 0,
        allocations: p.specs.allocations ?? 1,
      },
      allocation: { default: allocation.id },
      external_id: p.externalId,
      start_on_completion: true,
    }),
  });
  return { ...server.attributes, allocation };
}

/** Sunucunun şu anki node'u ve ana portu (admin node taşıdıysa değişir). */
export async function getServerPlacement(cfg: PteroConfig, id: number) {
  const r = await app<
    Obj<{
      identifier: string;
      node: number;
      allocation: number;
      relationships?: { allocations?: { data: Obj<{ id: number; ip: string; ip_alias: string | null; port: number }>[] } };
    }>
  >(cfg, `/servers/${id}?include=allocations`);
  const a = r.attributes;
  const def = a.relationships?.allocations?.data.find((x) => x.attributes.id === a.allocation)?.attributes;
  return {
    identifier: a.identifier,
    nodeId: a.node,
    ip: def ? def.ip_alias || def.ip : null,
    port: def?.port ?? null,
  };
}

export const suspendServer = (cfg: PteroConfig, id: number) => app(cfg, `/servers/${id}/suspend`, { method: "POST" });
export const unsuspendServer = (cfg: PteroConfig, id: number) => app(cfg, `/servers/${id}/unsuspend`, { method: "POST" });
export const reinstallServer = (cfg: PteroConfig, id: number) => app(cfg, `/servers/${id}/reinstall`, { method: "POST" });
export const deleteServer = (cfg: PteroConfig, id: number) => app(cfg, `/servers/${id}/force`, { method: "DELETE" });

/* ---------- Client API (site içi panel) ---------- */

export type Resources = {
  current_state: string;
  is_suspended: boolean;
  resources: { memory_bytes: number; cpu_absolute: number; disk_bytes: number; uptime: number };
};

export async function getResources(cfg: PteroConfig, identifier: string) {
  const r = await client<Obj<Resources>>(cfg, `/servers/${identifier}/resources`);
  return r.attributes;
}

export async function getServerDetails(cfg: PteroConfig, identifier: string) {
  const r = await client<
    Obj<{
      name: string;
      node: string;
      limits: { memory: number; disk: number; cpu: number };
      relationships?: { allocations?: { data: Obj<{ ip: string; ip_alias: string | null; port: number; is_default: boolean }>[] } };
    }>
  >(cfg, `/servers/${identifier}`);
  return r.attributes;
}

export const power = (cfg: PteroConfig, identifier: string, signal: "start" | "stop" | "restart" | "kill") =>
  client(cfg, `/servers/${identifier}/power`, { method: "POST", body: JSON.stringify({ signal }) });

export const sendCommand = (cfg: PteroConfig, identifier: string, command: string) =>
  client(cfg, `/servers/${identifier}/command`, { method: "POST", body: JSON.stringify({ command }) });

export async function websocketCredentials(cfg: PteroConfig, identifier: string) {
  const r = await client<{ data: { token: string; socket: string } }>(cfg, `/servers/${identifier}/websocket`);
  return r.data;
}

export type FileEntry = { name: string; size: number; is_file: boolean; modified_at: string; mimetype: string };

export async function listFiles(cfg: PteroConfig, identifier: string, dir: string) {
  const r = await client<List<FileEntry>>(cfg, `/servers/${identifier}/files/list?directory=${encodeURIComponent(dir)}`);
  return r.data.map((d) => d.attributes);
}

export async function readFile(cfg: PteroConfig, identifier: string, file: string): Promise<string> {
  const res = await fetch(
    cfg.baseUrl.replace(/\/$/, "") + `/api/client/servers/${identifier}/files/contents?file=${encodeURIComponent(file)}`,
    { headers: { Authorization: `Bearer ${cfg.clientApiKey}`, Accept: "application/json" }, cache: "no-store" },
  );
  if (!res.ok) throw new PteroError(res.status, await res.text());
  return res.text();
}

export async function writeFile(cfg: PteroConfig, identifier: string, file: string, content: string) {
  const res = await fetch(
    cfg.baseUrl.replace(/\/$/, "") + `/api/client/servers/${identifier}/files/write?file=${encodeURIComponent(file)}`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.clientApiKey}`, Accept: "application/json", "Content-Type": "text/plain" },
      body: content,
    },
  );
  if (!res.ok) throw new PteroError(res.status, await res.text());
}

export const deleteFiles = (cfg: PteroConfig, identifier: string, root: string, files: string[]) =>
  client(cfg, `/servers/${identifier}/files/delete`, { method: "POST", body: JSON.stringify({ root, files }) });

export async function uploadUrl(cfg: PteroConfig, identifier: string) {
  const r = await client<{ attributes: { url: string } }>(cfg, `/servers/${identifier}/files/upload`);
  return r.attributes.url;
}

export async function listBackups(cfg: PteroConfig, identifier: string) {
  const r = await client<List<{ uuid: string; name: string; bytes: number; created_at: string; completed_at: string | null }>>(
    cfg,
    `/servers/${identifier}/backups`,
  );
  return r.data.map((d) => d.attributes);
}

export const createBackup = (cfg: PteroConfig, identifier: string) =>
  client(cfg, `/servers/${identifier}/backups`, { method: "POST", body: JSON.stringify({}) });

export async function backupDownloadUrl(cfg: PteroConfig, identifier: string, uuid: string) {
  const r = await client<{ attributes: { url: string } }>(cfg, `/servers/${identifier}/backups/${uuid}/download`);
  return r.attributes.url;
}

/** Uzak bir dosyayı (örn. Modrinth) doğrudan sunucuya indirir. */
export const pullFile = (cfg: PteroConfig, identifier: string, url: string, directory: string, filename: string) =>
  client(cfg, `/servers/${identifier}/files/pull`, {
    method: "POST",
    body: JSON.stringify({ url, directory, filename, use_header: false, foreground: false }),
  });

/* ---------- Yazılım ve sürüm ---------- */

export type StartupVar = {
  name: string;
  description: string;
  env_variable: string;
  default_value: string;
  server_value: string | null;
  is_editable: boolean;
  rules: string;
};

/** Sunucunun başlangıç değişkenleri (sürüm, build numarası vb.). */
export async function getStartup(cfg: PteroConfig, identifier: string) {
  const r = await client<List<StartupVar>>(cfg, `/servers/${identifier}/startup`);
  return r.data.map((d) => d.attributes);
}

export const setStartupVariable = (cfg: PteroConfig, identifier: string, key: string, value: string) =>
  client(cfg, `/servers/${identifier}/startup/variable`, { method: "PUT", body: JSON.stringify({ key, value }) });

/** Sunucunun yazılımını (egg) değiştirir ve yeniden kurulumu başlatır. Dosyalar silinmez, kurulum betiği yeni jar'ı indirir. */
export async function changeEgg(
  cfg: PteroConfig,
  serverId: number,
  sw: { nestId: number; eggId: number; dockerImage?: string | null; startup?: string | null; environment?: Record<string, string> },
) {
  const egg = await fetchEgg(cfg, sw.nestId, sw.eggId);
  await app(cfg, `/servers/${serverId}/startup`, {
    method: "PATCH",
    body: JSON.stringify({
      startup: sw.startup || egg.attributes.startup,
      environment: eggEnvironment(egg, sw.environment),
      egg: sw.eggId,
      image: sw.dockerImage || egg.attributes.docker_image,
      skip_scripts: false,
    }),
  });
  await app(cfg, `/servers/${serverId}/reinstall`, { method: "POST" });
}

/* ---------- Client API: diğer panel özellikleri (1.x ve 2.x aynı yollar) ---------- */

// Dosyalar
export const createFolder = (cfg: PteroConfig, id: string, root: string, name: string) =>
  client(cfg, `/servers/${id}/files/create-folder`, { method: "POST", body: JSON.stringify({ root, name }) });
export const renameFile = (cfg: PteroConfig, id: string, root: string, from: string, to: string) =>
  client(cfg, `/servers/${id}/files/rename`, { method: "PUT", body: JSON.stringify({ root, files: [{ from, to }] }) });
export const compressFiles = (cfg: PteroConfig, id: string, root: string, files: string[]) =>
  client(cfg, `/servers/${id}/files/compress`, { method: "POST", body: JSON.stringify({ root, files }) });
export const decompressFile = (cfg: PteroConfig, id: string, root: string, file: string) =>
  client(cfg, `/servers/${id}/files/decompress`, { method: "POST", body: JSON.stringify({ root, file }) });
export async function fileDownloadUrl(cfg: PteroConfig, id: string, file: string) {
  const r = await client<{ attributes: { url: string } }>(cfg, `/servers/${id}/files/download?file=${encodeURIComponent(file)}`);
  return r.attributes.url;
}

// Veritabanları
export type Database = {
  id: string;
  name: string;
  username: string;
  connections_from: string;
  host: { address: string; port: number };
  relationships?: { password?: { attributes: { password: string } } };
};
export async function listDatabases(cfg: PteroConfig, id: string) {
  const r = await client<List<Database>>(cfg, `/servers/${id}/databases?include=password`);
  return r.data.map((d) => ({ ...d.attributes, password: d.attributes.relationships?.password?.attributes.password ?? "" }));
}
export const createDatabase = (cfg: PteroConfig, id: string, database: string, remote: string) =>
  client(cfg, `/servers/${id}/databases`, { method: "POST", body: JSON.stringify({ database, remote }) });
export const rotateDatabasePassword = (cfg: PteroConfig, id: string, db: string) =>
  client(cfg, `/servers/${id}/databases/${encodeURIComponent(db)}/rotate-password`, { method: "POST" });
export const deleteDatabase = (cfg: PteroConfig, id: string, db: string) =>
  client(cfg, `/servers/${id}/databases/${encodeURIComponent(db)}`, { method: "DELETE" });

// Zamanlanmış görevler
export type ScheduleTask = { id: number; sequence_id: number; action: string; payload: string; time_offset: number; continue_on_failure?: boolean };
export type Schedule = {
  id: number;
  name: string;
  cron: { minute: string; hour: string; day_of_month: string; month: string; day_of_week: string };
  is_active: boolean;
  is_processing: boolean;
  only_when_online?: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  relationships?: { tasks?: { data: Obj<ScheduleTask>[] } };
};
export async function listSchedules(cfg: PteroConfig, id: string) {
  const r = await client<List<Schedule>>(cfg, `/servers/${id}/schedules?include=tasks`);
  return r.data.map((d) => ({ ...d.attributes, tasks: (d.attributes.relationships?.tasks?.data ?? []).map((t) => t.attributes) }));
}
export type ScheduleInput = { name: string; minute: string; hour: string; day_of_month: string; month: string; day_of_week: string; is_active: boolean; only_when_online: boolean };
export const createSchedule = (cfg: PteroConfig, id: string, s: ScheduleInput) =>
  client<Obj<Schedule>>(cfg, `/servers/${id}/schedules`, { method: "POST", body: JSON.stringify(s) });
export const updateSchedule = (cfg: PteroConfig, id: string, sid: number, s: ScheduleInput) =>
  client(cfg, `/servers/${id}/schedules/${sid}`, { method: "POST", body: JSON.stringify(s) });
export const deleteSchedule = (cfg: PteroConfig, id: string, sid: number) => client(cfg, `/servers/${id}/schedules/${sid}`, { method: "DELETE" });
export const runSchedule = (cfg: PteroConfig, id: string, sid: number) => client(cfg, `/servers/${id}/schedules/${sid}/execute`, { method: "POST" });
export const createTask = (cfg: PteroConfig, id: string, sid: number, t: { action: string; payload: string; time_offset: number; continue_on_failure: boolean }) =>
  client(cfg, `/servers/${id}/schedules/${sid}/tasks`, { method: "POST", body: JSON.stringify(t) });
export const deleteTask = (cfg: PteroConfig, id: string, sid: number, tid: number) =>
  client(cfg, `/servers/${id}/schedules/${sid}/tasks/${tid}`, { method: "DELETE" });

// Alt kullanıcılar
export type Subuser = { uuid: string; username: string; email: string; image?: string; "2fa_enabled"?: boolean; created_at: string; permissions: string[] };
export async function listSubusers(cfg: PteroConfig, id: string) {
  const r = await client<List<Subuser>>(cfg, `/servers/${id}/users`);
  return r.data.map((d) => d.attributes);
}
export const createSubuser = (cfg: PteroConfig, id: string, email: string, permissions: string[]) =>
  client(cfg, `/servers/${id}/users`, { method: "POST", body: JSON.stringify({ email, permissions }) });
export const updateSubuser = (cfg: PteroConfig, id: string, uuid: string, permissions: string[]) =>
  client(cfg, `/servers/${id}/users/${encodeURIComponent(uuid)}`, { method: "POST", body: JSON.stringify({ permissions }) });
export const deleteSubuser = (cfg: PteroConfig, id: string, uuid: string) =>
  client(cfg, `/servers/${id}/users/${encodeURIComponent(uuid)}`, { method: "DELETE" });

// Yedekler (ek)
export const deleteBackup = (cfg: PteroConfig, id: string, uuid: string) => client(cfg, `/servers/${id}/backups/${encodeURIComponent(uuid)}`, { method: "DELETE" });
export const restoreBackup = (cfg: PteroConfig, id: string, uuid: string, truncate: boolean) =>
  client(cfg, `/servers/${id}/backups/${encodeURIComponent(uuid)}/restore`, { method: "POST", body: JSON.stringify({ truncate }) });
export const toggleBackupLock = (cfg: PteroConfig, id: string, uuid: string) =>
  client(cfg, `/servers/${id}/backups/${encodeURIComponent(uuid)}/lock`, { method: "POST" });

// Ağ (portlar)
export type ServerAllocation = { id: number; ip: string; ip_alias: string | null; port: number; notes: string | null; is_default: boolean };
export async function listAllocations(cfg: PteroConfig, id: string) {
  const r = await client<List<ServerAllocation>>(cfg, `/servers/${id}/network/allocations`);
  return r.data.map((d) => d.attributes);
}
export const addAllocation = (cfg: PteroConfig, id: string) => client(cfg, `/servers/${id}/network/allocations`, { method: "POST" });
export const setAllocationNote = (cfg: PteroConfig, id: string, aid: number, notes: string) =>
  client(cfg, `/servers/${id}/network/allocations/${aid}`, { method: "POST", body: JSON.stringify({ notes }) });
export const setPrimaryAllocation = (cfg: PteroConfig, id: string, aid: number) =>
  client(cfg, `/servers/${id}/network/allocations/${aid}/primary`, { method: "POST" });
export const deleteAllocation = (cfg: PteroConfig, id: string, aid: number) =>
  client(cfg, `/servers/${id}/network/allocations/${aid}`, { method: "DELETE" });

// Ayarlar
export const renameServer = (cfg: PteroConfig, id: string, name: string, description: string) =>
  client(cfg, `/servers/${id}/settings/rename`, { method: "POST", body: JSON.stringify({ name, description }) });
export const reinstallFromClient = (cfg: PteroConfig, id: string) => client(cfg, `/servers/${id}/settings/reinstall`, { method: "POST" });
export const setDockerImage = (cfg: PteroConfig, id: string, docker_image: string) =>
  client(cfg, `/servers/${id}/settings/docker-image`, { method: "PUT", body: JSON.stringify({ docker_image }) });
/** Startup bilgisi: değişkenler + egg'in izin verdiği docker image'ları. */
export async function getStartupMeta(cfg: PteroConfig, id: string) {
  const r = await client<List<StartupVar> & { meta?: { startup_command?: string; raw_startup_command?: string; docker_images?: Record<string, string> } }>(
    cfg,
    `/servers/${id}/startup`,
  );
  return { variables: r.data.map((d) => d.attributes), command: r.meta?.startup_command ?? "", images: r.meta?.docker_images ?? {} };
}

// Aktivite
export type Activity = { id: string; event: string; is_api: boolean; ip: string | null; description: string | null; properties: Record<string, unknown>; timestamp: string };
export async function listActivity(cfg: PteroConfig, id: string) {
  const r = await client<List<Activity>>(cfg, `/servers/${id}/activity?per_page=50&sort=-timestamp`);
  return r.data.map((d) => d.attributes);
}

// Sunucu detayları (genel)
export async function getServerFull(cfg: PteroConfig, id: string) {
  const r = await client<
    Obj<{
      name: string;
      description: string;
      docker_image: string;
      is_installing: boolean;
      is_transferring?: boolean;
      status: string | null;
      limits: { memory: number; disk: number; cpu: number; swap: number };
      feature_limits: { databases: number; allocations: number; backups: number };
      sftp_details: { ip: string; port: number };
      relationships?: { allocations?: { data: Obj<ServerAllocation>[] } };
    }>
  >(cfg, `/servers/${id}`);
  return r.attributes;
}
