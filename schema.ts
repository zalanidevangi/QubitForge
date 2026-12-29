import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    title: text("title").notNull().default("Independent researcher"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("sessions_token_idx").on(table.token), index("sessions_user_idx").on(table.userId)],
);

/** A user-designed quantum computer model. */
export const architectures = pgTable(
  "architectures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    codename: text("codename").notNull().default(""),
    modality: text("modality").notNull().default("superconducting"),
    topology: text("topology").notNull().default("grid"),
    summary: text("summary").notNull().default(""),
    status: text("status").notNull().default("draft"),
    qubitCount: integer("qubit_count").notNull().default(5),
    coherenceT1Us: doublePrecision("coherence_t1_us").notNull().default(80),
    coherenceT2Us: doublePrecision("coherence_t2_us").notNull().default(60),
    oneQubitGateNs: doublePrecision("one_qubit_gate_ns").notNull().default(35),
    twoQubitGateNs: doublePrecision("two_qubit_gate_ns").notNull().default(320),
    oneQubitError: doublePrecision("one_qubit_error").notNull().default(0.0005),
    twoQubitError: doublePrecision("two_qubit_error").notNull().default(0.006),
    readoutError: doublePrecision("readout_error").notNull().default(0.012),
    operatingTemperatureMk: doublePrecision("operating_temperature_mk").notNull().default(15),
    budgetUsd: doublePrecision("budget_usd").notNull().default(0),
    starCount: integer("star_count").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("architectures_user_idx").on(table.userId), index("architectures_public_idx").on(table.isPublic)],
);

/** Individual physical qubits laid out on the design canvas. */
export const qubits = pgTable(
  "qubits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "cascade" }),
    qubitIndex: integer("qubit_index").notNull(),
    label: text("label").notNull().default(""),
    x: doublePrecision("x").notNull().default(0),
    y: doublePrecision("y").notNull().default(0),
    frequencyGhz: doublePrecision("frequency_ghz").notNull().default(5.1),
    t1Us: doublePrecision("t1_us").notNull().default(80),
    t2Us: doublePrecision("t2_us").notNull().default(60),
    oneQubitError: doublePrecision("one_qubit_error").notNull().default(0.0005),
    twoQubitError: doublePrecision("two_qubit_error").notNull().default(0.006),
    readoutError: doublePrecision("readout_error").notNull().default(0.012),
    status: text("status").notNull().default("online"),
  },
  (table) => [uniqueIndex("qubits_arch_index_idx").on(table.architectureId, table.qubitIndex)],
);

/** Couplers / entangling links between two qubits of an architecture. */
export const couplers = pgTable(
  "couplers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "cascade" }),
    qubitA: integer("qubit_a").notNull(),
    qubitB: integer("qubit_b").notNull(),
    kind: text("kind").notNull().default("fixed"),
    couplingMhz: doublePrecision("coupling_mhz").notNull().default(12),
    errorRate: doublePrecision("error_rate").notNull().default(0.006),
  },
  (table) => [uniqueIndex("couplers_arch_pair_idx").on(table.architectureId, table.qubitA, table.qubitB)],
);

/** Bill of materials / hardware subsystems of the machine. */
export const components = pgTable(
  "components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull().default("other"),
    quantity: integer("quantity").notNull().default(1),
    unitCostUsd: doublePrecision("unit_cost_usd").notNull().default(0),
    supplier: text("supplier").notNull().default(""),
    notes: text("notes").notNull().default(""),
    installed: boolean("installed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("components_arch_idx").on(table.architectureId)],
);

/** Saved circuit + simulation results ("runs" / jobs). */
export const runs = pgTable(
  "runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    circuit: jsonb("circuit").notNull().default([]),
    shots: integer("shots").notNull().default(1024),
    qubitsUsed: integer("qubits_used").notNull().default(1),
    depth: integer("depth").notNull().default(0),
    gateCount: integer("gate_count").notNull().default(0),
    status: text("status").notNull().default("completed"),
    results: jsonb("results"),
    idealFidelity: doublePrecision("ideal_fidelity").notNull().default(0),
    noisyFidelity: doublePrecision("noisy_fidelity").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("runs_arch_idx").on(table.architectureId), index("runs_user_idx").on(table.userId)],
);

/** Stars given by users to public architectures. */
export const stars = pgTable(
  "stars",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    architectureId: uuid("architecture_id")
      .notNull()
      .references(() => architectures.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("stars_user_arch_idx").on(table.userId, table.architectureId)],
);

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Architecture = typeof architectures.$inferSelect;
export type Qubit = typeof qubits.$inferSelect;
export type Coupler = typeof couplers.$inferSelect;
export type Component = typeof components.$inferSelect;
export type Run = typeof runs.$inferSelect;
export type Star = typeof stars.$inferSelect;
