/**
 * Database tables. The storefront never reads these directly: src/server/catalog/load.ts
 * maps them into the Catalog contract in src/lib/catalog/schema.ts.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { Fabric } from "../../lib/catalog/schema";

const money = (name: string) => numeric(name, { precision: 10, scale: 2, mode: "number" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- enums ---------- */
export const categoryEnum = pgEnum("category", ["farmerke", "pantalone", "kaisevi"]);
export const cutEnum = pgEnum("cut", ["skinny", "slim", "tapered", "straight", "regular", "relaxed", "loose"]);
export const riseEnum = pgEnum("rise", ["niski", "srednji", "visoki"]);
export const sizeSystemEnum = pgEnum("size_system", ["WL", "BELT"]);
export const productStatusEnum = pgEnum("product_status", ["draft", "published", "archived"]);
export const imageKindEnum = pgEnum("image_kind", ["packshot", "on-body", "detail"]);
export const orderStatusEnum = pgEnum("order_status", ["nova", "potvrdjena", "poslana", "isporucena", "otkazana", "vracena"]);
export const orderEventTypeEnum = pgEnum("order_event_type", ["status", "note", "exchange", "stock"]);
export const exchangeReasonEnum = pgEnum("exchange_reason", ["premalo", "preveliko", "drugo"]);
/** How a size fits, in the customer's words: "Kako Vam stoji?" */
export const fitFeelEnum = pgEnum("fit_feel", ["usko", "taman", "siroko"]);
export const adminRoleEnum = pgEnum("admin_role", ["owner"]);

/* ---------- catalog ---------- */
export const brands = pgTable("brands", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  origin: text("origin").notNull(),
  about: text("about").notNull(),
  fitNote: text("fit_note").notNull(),
  labelOffsetCm: doublePrecision("label_offset_cm").notNull().default(0),
  sort: integer("sort").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    brandId: text("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "restrict" }),
    category: categoryEnum("category").notNull(),
    name: text("name").notNull(),
    tagline: text("tagline").notNull(),
    description: text("description").notNull(),
    cut: cutEnum("cut"),
    rise: riseEnum("rise"),
    sizeSystem: sizeSystemEnum("size_system").notNull(),
    price: money("price").notNull(),
    compareAtPrice: money("compare_at_price"),
    isNew: boolean("is_new").notNull().default(false),
    status: productStatusEnum("status").notNull().default("draft"),
    fabric: jsonb("fabric").$type<Fabric>().notNull(),
    care: text("care"),
    sort: integer("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("products_price_positive", sql`${t.price} > 0`), index("products_status_idx").on(t.status)],
);

export const productColors = pgTable(
  "product_colors",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    colorId: text("color_id").notNull(),
    name: text("name").notNull(),
    swatch: text("swatch").notNull(),
    family: text("family").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.colorId] })],
);

export const productImages = pgTable("product_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  colorId: text("color_id"),
  kind: imageKindEnum("kind").notNull(),
  src: text("src").notNull(),
  alt: text("alt").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  demo: boolean("demo").notNull().default(false),
  sort: integer("sort").notNull().default(0),
  /** Uploaded in the editor but the product not saved yet: the shop does not show it. */
  pending: boolean("pending").notNull().default(false),
});

export const productMeasurements = pgTable(
  "product_measurements",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    size: text("size").notNull(),
    waist: doublePrecision("waist").notNull(),
    hip: doublePrecision("hip"),
    thigh: doublePrecision("thigh"),
    knee: doublePrecision("knee"),
    legOpening: doublePrecision("leg_opening"),
    frontRise: doublePrecision("front_rise"),
    backRise: doublePrecision("back_rise"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.size] })],
);

export const productLengths = pgTable(
  "product_lengths",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    length: text("length").notNull(),
    inseam: doublePrecision("inseam").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.length] })],
);

export const variants = pgTable(
  "variants",
  {
    sku: text("sku").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    colorId: text("color_id").notNull(),
    size: text("size").notNull(),
    length: text("length"),
    stock: integer("stock").notNull().default(0),
    /** Disabled variants (removed size that has order history) are kept but never sold. */
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [
    check("variants_stock_non_negative", sql`${t.stock} >= 0`),
    unique("variants_combo_unique").on(t.productId, t.colorId, t.size, t.length).nullsNotDistinct(),
  ],
);

/* ---------- orders ---------- */
export const orderNumberSeq = pgSequence("order_number_seq", { startWith: 1001 });

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: integer("number").notNull().unique().default(sql`nextval('order_number_seq')`),
    idempotencyKey: uuid("idempotency_key").notNull().unique(),
    status: orderStatusEnum("status").notNull().default("nova"),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    address: text("address").notNull(),
    city: text("city").notNull(),
    postal: text("postal").notNull(),
    note: text("note"),
    subtotal: money("subtotal").notNull(),
    shipping: money("shipping").notNull(),
    total: money("total").notNull(),
    adminNote: text("admin_note"),
    /** Unguessable link for the customer's order status page (e-mail, confirmation). */
    publicToken: text("public_token")
      .notNull()
      .unique()
      .default(sql`replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')`),
    /** Address the order came from; only for limiting order spam. */
    clientIp: text("client_ip"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("orders_status_idx").on(t.status), index("orders_created_idx").on(t.createdAt), index("orders_ip_idx").on(t.clientIp, t.createdAt)],
);

export const orderLines = pgTable("order_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  /** Null once the product is deleted; the snapshot columns keep the line readable. */
  productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
  sku: text("sku").notNull(),
  brandName: text("brand_name").notNull(),
  productName: text("product_name").notNull(),
  sizeSystem: sizeSystemEnum("size_system").notNull(),
  colorId: text("color_id").notNull(),
  colorName: text("color_name").notNull(),
  size: text("size").notNull(),
  length: text("length"),
  unitPrice: money("unit_price").notNull(),
  qty: integer("qty").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const orderEvents = pgTable("order_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  type: orderEventTypeEnum("type").notNull(),
  fromStatus: orderStatusEnum("from_status"),
  toStatus: orderStatusEnum("to_status"),
  text: text("text"),
});

export const orderExchanges = pgTable("order_exchanges", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderLineId: uuid("order_line_id")
    .notNull()
    .references(() => orderLines.id, { onDelete: "cascade" }),
  fromSize: text("from_size").notNull(),
  fromLength: text("from_length"),
  toSize: text("to_size").notNull(),
  toLength: text("to_length"),
  reason: exchangeReasonEnum("reason").notNull(),
  note: text("note"),
  stockAdjusted: boolean("stock_adjusted").notNull().default(false),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** The customer's answer to "Kako Vam stoji?" on the order status page: one per order line, changeable. */
export const fitReports = pgTable("fit_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderLineId: uuid("order_line_id")
    .notNull()
    .unique()
    .references(() => orderLines.id, { onDelete: "cascade" }),
  feel: fitFeelEnum("feel").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Phone numbers the shop no longer takes online orders from (fake orders, parcels not
 * collected). Keyed by the number's digits without +387 / 0, so every way of writing it matches.
 */
export const blockedPhones = pgTable("blocked_phones", {
  phoneCore: text("phone_core").primaryKey(),
  reason: text("reason").notNull().default(""),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Admin activity log: who changed what and when (prices, stock, settings, order statuses,
 * exports, blocks, logins and security settings). Kept so a mistake or an intruder can be
 * traced; rows are only ever added.
 */
export const adminAudit = pgTable(
  "admin_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    adminId: uuid("admin_id").references(() => adminUsers.id, { onDelete: "set null" }),
    /** E-mail at the time, so the entry still says who even if the account is gone. */
    actor: text("actor").notNull().default(""),
    action: text("action").notNull(),
    target: text("target").notNull().default(""),
    details: text("details").notNull().default(""),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("admin_audit_at_idx").on(t.at), index("admin_audit_admin_idx").on(t.adminId, t.action)],
);

/* ---------- settings (single row) ---------- */
export const settings = pgTable(
  "settings",
  {
    id: smallint("id").primaryKey().default(1),
    data: jsonb("data").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [check("settings_single_row", sql`${t.id} = 1`)],
);

/* ---------- admin ---------- */
export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: adminRoleEnum("role").notNull().default("owner"),
  createdAt: createdAt(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  /** Base32 secret of the authenticator app; set = two-step login is on. */
  totpSecret: text("totp_secret"),
  /** Time step of the last accepted code, so a code is never accepted twice. */
  totpLastStep: integer("totp_last_step"),
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("admin_sessions_expires_idx").on(t.expiresAt)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ip: text("ip").notNull(),
    email: text("email").notNull(),
    ok: boolean("ok").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_at_idx").on(t.at)],
);

/** "Obavijesti me": a shopper waiting for a sold-out size. Notified once, when stock returns. */
export const stockAlerts = pgTable(
  "stock_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    colorId: text("color_id").notNull(),
    size: text("size").notNull(),
    length: text("length"),
    email: text("email").notNull(),
    /** Where the request came from; only to limit mass sign-ups of other people's addresses. */
    ip: text("ip"),
    createdAt: createdAt(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => [
    unique("stock_alerts_unique").on(t.productId, t.colorId, t.size, t.length, t.email).nullsNotDistinct(),
    index("stock_alerts_pending_idx").on(t.productId, t.notifiedAt),
  ],
);

/** Server errors, so the owner sees in admin that something broke (no external service needed). */
export const appErrors = pgTable(
  "app_errors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    path: text("path"),
    message: text("message").notNull(),
    digest: text("digest"),
    kind: text("kind").notNull(),
    /** The owner was e-mailed about this one (at most one e-mail an hour). */
    emailed: boolean("emailed").notNull().default(false),
  },
  (t) => [index("app_errors_at_idx").on(t.at)],
);
