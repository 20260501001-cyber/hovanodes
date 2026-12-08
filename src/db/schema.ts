import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

/* ---------- Kullanıcılar, roller, güvenlik ---------- */

export const roles = pgTable("roles", {
  id: id(),
  name: text("name").notNull().unique(), // Yönetici, Destek, Muhasebe...
  // Örn. ["users.read", "services.manage", "tickets.reply", "settings.manage"]
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    // Takma ad ve nokta temizlenmiş e-posta: çoklu hesap kontrolü için
    emailCanonical: text("email_canonical").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    passwordHash: text("password_hash"),
    name: text("name"),
    discordId: text("discord_id").unique(),
    roleId: uuid("role_id").references(() => roles.id), // null = müşteri
    totpSecret: text("totp_secret"), // şifreli
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    balanceUsd: numeric("balance_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    pterodactylUserId: integer("pterodactyl_user_id"),
    pleskCustomerId: integer("plesk_customer_id"),
    polarCustomerId: text("polar_customer_id"),
    freeResetAt: timestamp("free_reset_at", { withTimezone: true }), // admin ücretsiz/deneme hakkını sıfırladıysa: önceki kullanımlar sayılmaz
    flaggedForReview: boolean("flagged_for_review").notNull().default(false),
    bannedAt: timestamp("banned_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ip: text("ip"),
  userAgent: text("user_agent"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// Kayıt ve giriş izleri: IP / cihaz parmak izi ile çoklu hesap tespiti
export const emailTokens = pgTable("email_tokens", {
  id: text("id").primaryKey(), // sha256(token)
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(), // "verify" | "reset"
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const signupFingerprints = pgTable("signup_fingerprints", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ip: text("ip").notNull(),
  deviceHash: text("device_hash"),
  isVpn: boolean("is_vpn"),
  createdAt: createdAt(),
});

/* ---------- Ayarlar ve bağlantılar (adminden girilir) ---------- */

export const settings = pgTable("settings", {
  key: text("key").primaryKey(), // örn. "polar.accessToken", "free.inactiveDeleteDays"
  value: text("value").notNull(),
  encrypted: boolean("encrypted").notNull().default(false),
  updatedAt: updatedAt(),
});

export const providerType = pgEnum("provider_type", ["pterodactyl", "plesk"]);

// Bir Pterodactyl paneli veya Plesk sunucusu bağlantısı
export const providers = pgTable("providers", {
  id: id(),
  type: providerType("type").notNull(),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKey: text("api_key").notNull(), // şifreli
  clientApiKey: text("client_api_key"), // Pterodactyl site içi konsol için, şifreli
  // Plesk: "key" = X-API-Key (secret key), "password" = yönetici kullanıcı adı + şifre (Basic auth; apiKey alanında şifre saklanır)
  authMode: text("auth_mode").notNull().default("key"),
  username: text("username"),
  verifyTls: boolean("verify_tls").notNull().default(true), // Plesk 8443 çoğu zaman self-signed sertifika kullanır
  enabled: boolean("enabled").notNull().default(true),
  createdAt: createdAt(),
});

export const nodes = pgTable("nodes", {
  id: id(),
  providerId: uuid("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
  externalId: integer("external_id"), // Pterodactyl node id
  name: text("name").notNull(),
  location: text("location").notNull().default("TR"),
  memoryMb: integer("memory_mb").notNull(),
  diskMb: integer("disk_mb").notNull(),
  // Otomatik atama: ücretsiz sunucular sadece freeTier=true node'lara gider
  freeTier: boolean("free_tier").notNull().default(false),
  acceptingOrders: boolean("accepting_orders").notNull().default(true),
  createdAt: createdAt(),
});

/* ---------- Ürünler ve hizmetler ---------- */

export const productCategory = pgEnum("product_category", ["minecraft", "web_hosting", "discord_bot", "afk"]);

export const products = pgTable("products", {
  id: id(),
  category: productCategory("category").notNull(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  // Pterodactyl: { memory, cpu, disk, databases, backups, eggId, dockerImage }
  // Plesk: { servicePlan }
  specs: jsonb("specs").$type<Record<string, unknown>>().notNull().default({}),
  // { monthly: 4.99, quarterly: 13.99, yearly: 49.99 } (USD)
  pricesUsd: jsonb("prices_usd").$type<Record<string, number>>().notNull().default({}),
  polarProductIds: jsonb("polar_product_ids").$type<Record<string, string>>().notNull().default({}),
  isFree: boolean("is_free").notNull().default(false),
  stock: integer("stock"), // null = sınırsız
  visible: boolean("visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Pterodactyl yazılımları (egg). Müşteri sipariş verirken bunlardan birini seçer, sunucu o egg ile kurulur. */
export const serverSoftware = pgTable("server_software", {
  id: id(),
  category: productCategory("category").notNull().default("minecraft"),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  family: text("family").notNull().default("java"), // java | bedrock | modded | proxy | other (gruplama)
  description: text("description"),
  nestId: integer("nest_id").notNull(),
  eggId: integer("egg_id").notNull(),
  dockerImage: text("docker_image"), // boş = egg varsayılanı
  startup: text("startup"), // boş = egg varsayılanı
  environment: jsonb("environment").$type<Record<string, string>>().notNull().default({}), // egg değişkenlerinin üzerine yazılır
  versionVariable: text("version_variable"), // oyun sürümünü tutan egg değişkeni (örn. MINECRAFT_VERSION); boş = sürüm seçilmez
  enabled: boolean("enabled").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const serviceStatus = pgEnum("service_status", [
  "pending",
  "provisioning",
  "active",
  "suspended",
  "terminated",
  "failed",
]);

export const services = pgTable("services", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  productId: uuid("product_id").notNull().references(() => products.id),
  nodeId: uuid("node_id").references(() => nodes.id),
  status: serviceStatus("status").notNull().default("pending"),
  softwareId: uuid("software_id").references(() => serverSoftware.id, { onDelete: "set null" }),
  eulaAcceptedAt: timestamp("eula_accepted_at", { withTimezone: true }), // Minecraft EULA kabulü (sipariş ya da panel)
  gameVersion: text("game_version"), // müşterinin seçtiği Minecraft sürümü (null = en son)
  billingCycle: text("billing_cycle"), // null = ücretsiz
  externalId: text("external_id"), // Pterodactyl server id / Plesk subscription id
  externalIdentifier: text("external_identifier"), // Pterodactyl kısa uuid
  polarSubscriptionId: text("polar_subscription_id"),
  cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true }), // dönem sonunda iptal
  domain: text("domain"), // web hosting
  credentials: text("credentials"), // şifreli JSON (Plesk giriş bilgisi)
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  nextDueAt: timestamp("next_due_at", { withTimezone: true }),
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  suspendReason: text("suspend_reason"),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }), // ücretsiz sunucu hareketsizliği
  // Bağlantı adresi ve subdomain (Cloudflare)
  serverIp: text("server_ip"),
  serverPort: integer("server_port"),
  subdomain: text("subdomain").unique(),
  dnsRecords: jsonb("dns_records").$type<string[]>().notNull().default([]),
  // Otomatik uyku: son oyuncu görülme zamanı ve uyku durumu
  lastPlayerSeenAt: timestamp("last_player_seen_at", { withTimezone: true }),
  sleeping: boolean("sleeping").notNull().default(false),
  cpuHighSince: timestamp("cpu_high_since", { withTimezone: true }), // kötüye kullanım: yüksek CPU başlangıcı
  // Topluluk vitrini
  listed: boolean("listed").notNull().default(false),
  listingTitle: text("listing_title"),
  listingDescription: text("listing_description"),
  listingAddress: text("listing_address"),
  listingTags: jsonb("listing_tags").$type<string[]>().notNull().default([]),
  playersOnline: integer("players_online"),
  playersMax: integer("players_max"),
  listingVotes: integer("listing_votes").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ---------- Faturalama ---------- */

export const invoiceStatus = pgEnum("invoice_status", ["unpaid", "paid", "cancelled", "refunded"]);

export const invoices = pgTable("invoices", {
  id: id(),
  number: text("number").notNull().unique(),
  userId: uuid("user_id").notNull().references(() => users.id),
  serviceId: uuid("service_id").references(() => services.id),
  status: invoiceStatus("status").notNull().default("unpaid"),
  amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
  tryRate: numeric("try_rate", { precision: 12, scale: 4 }), // gösterim anındaki kur
  couponId: uuid("coupon_id"),
  polarCheckoutId: text("polar_checkout_id"),
  polarOrderId: text("polar_order_id").unique(),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const coupons = pgTable("coupons", {
  id: id(),
  code: text("code").notNull().unique(),
  percentOff: integer("percent_off"),
  amountOffUsd: numeric("amount_off_usd", { precision: 12, scale: 2 }),
  polarDiscountId: text("polar_discount_id"), // Polar'da tanımlı indirim
  maxUses: integer("max_uses"),
  usedCount: integer("used_count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/* ---------- Destek ---------- */

export const ticketStatus = pgEnum("ticket_status", ["open", "answered", "customer_reply", "closed"]);

export const tickets = pgTable("tickets", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  serviceId: uuid("service_id").references(() => services.id),
  subject: text("subject").notNull(),
  department: text("department").notNull().default("genel"),
  priority: text("priority").notNull().default("normal"),
  status: ticketStatus("status").notNull().default("open"),
  assignedTo: uuid("assigned_to").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ticketMessages = pgTable("ticket_messages", {
  id: id(),
  ticketId: uuid("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  attachments: jsonb("attachments").$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
});

/* ---------- Kayıtlar ---------- */

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id),
  action: text("action").notNull(), // örn. "service.suspend"
  target: text("target"),
  meta: jsonb("meta").$type<Record<string, unknown>>(),
  ip: text("ip"),
  createdAt: createdAt(),
});

export const announcements = pgTable("announcements", {
  id: id(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  published: boolean("published").notNull().default(false),
  createdAt: createdAt(),
});

/* ---------- Pazar yeri ve bakiye ---------- */

export const marketStatus = pgEnum("market_status", ["pending", "approved", "rejected", "hidden"]);

export const marketItems = pgTable("market_items", {
  id: id(),
  sellerId: uuid("seller_id").notNull().references(() => users.id),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(), // harita, eklenti-ayari, skript, modpack, kaynak-paketi, diger
  priceUsd: numeric("price_usd", { precision: 10, scale: 2 }).notNull(),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  fileSize: integer("file_size").notNull(),
  status: marketStatus("status").notNull().default("pending"),
  rejectReason: text("reject_reason"),
  polarProductId: text("polar_product_id"), // kartla satın alma için tek seferlik Polar ürünü
  sales: integer("sales").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const marketPurchases = pgTable(
  "market_purchases",
  {
    id: id(),
    itemId: uuid("item_id").notNull().references(() => marketItems.id),
    buyerId: uuid("buyer_id").notNull().references(() => users.id),
    priceUsd: numeric("price_usd", { precision: 10, scale: 2 }).notNull(),
    commissionUsd: numeric("commission_usd", { precision: 10, scale: 2 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("market_purchase_unique").on(t.itemId, t.buyerId)],
);

export const walletTransactions = pgTable("wallet_transactions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(), // + giriş, - çıkış
  kind: text("kind").notNull(), // topup | purchase | sale | withdraw | refund | admin
  ref: text("ref").unique(), // Polar sipariş ID'si vb. (tekrarı önler)
  note: text("note"),
  createdAt: createdAt(),
});

export const withdrawStatus = pgEnum("withdraw_status", ["pending", "paid", "rejected"]);

export const withdrawals = pgTable("withdrawals", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id),
  amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
  details: text("details").notNull(), // şifreli: IBAN / ad soyad
  status: withdrawStatus("status").notNull().default("pending"),
  adminNote: text("admin_note"),
  createdAt: createdAt(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

export const serverVotes = pgTable(
  "server_votes",
  {
    id: id(),
    serviceId: uuid("service_id").notNull().references(() => services.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    day: text("day").notNull(), // YYYY-MM-DD: kullanıcı başına günde 1 oy
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("server_votes_unique").on(t.serviceId, t.userId, t.day)],
);

/* ---------- Kötüye kullanım izleme ---------- */

export const abuseKind = pgEnum("abuse_kind", ["cpu", "disk", "miner"]);

export const abuseEvents = pgTable("abuse_events", {
  id: id(),
  serviceId: uuid("service_id").notNull().references(() => services.id, { onDelete: "cascade" }),
  kind: abuseKind("kind").notNull(),
  detail: text("detail").notNull(),
  suspended: boolean("suspended").notNull().default(false),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: createdAt(),
});
