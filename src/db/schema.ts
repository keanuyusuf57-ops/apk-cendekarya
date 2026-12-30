import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { AI_QUIZ_DRAFT_REVIEW, type AiQuizDraftStatus } from "@/domain/quiz";

export const ROLE_VALUES = ["siswa", "guru", "tenant", "admin"] as const;
export type UserRole = (typeof ROLE_VALUES)[number];
export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (ROLE_VALUES as readonly string[]).includes(value);
}
export type VerificationStatus = "pending" | "verified" | "rejected";
export type ReviewStatus = "pending_review" | "approved" | "rejected";
export type LibraryLicenseType =
  | "public_domain"
  | "open_access"
  | "community_original"
  | "partner_licensed";

/** Tenant = sekolah / bimbel. Semua tabel lain menyimpan tenant_id. */
export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    code: text("code").notNull().unique(),
    verificationStatus: text("verification_status").$type<VerificationStatus>().notNull().default("pending"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("tenants_verification_status_check", sql`${t.verificationStatus} in ('pending', 'verified', 'rejected')`),
  ],
);

/** Kategori dikelola per tenant sehingga bidang belajar baru tidak memerlukan enum deploy. */
export const learningCategories = pgTable(
  "learning_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    domain: text("domain").notNull(),
    jenjang: jsonb("jenjang").$type<string[]>().notNull().default([]),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("learning_categories_id_tenant_unique").on(t.id, t.tenantId),
    uniqueIndex("learning_categories_tenant_slug_unique").on(t.tenantId, t.slug),
    foreignKey({
      name: "learning_categories_parent_tenant_fk",
      columns: [t.parentId, t.tenantId],
      foreignColumns: [t.id, t.tenantId],
    }).onDelete("restrict"),
    index("learning_categories_tenant_domain_idx").on(t.tenantId, t.domain),
  ],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id"),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    jenjang: jsonb("jenjang").$type<string[]>().notNull().default([]),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("subjects_id_tenant_unique").on(t.id, t.tenantId),
    uniqueIndex("subjects_tenant_slug_unique").on(t.tenantId, t.slug),
    foreignKey({
      name: "subjects_category_tenant_fk",
      columns: [t.categoryId, t.tenantId],
      foreignColumns: [learningCategories.id, learningCategories.tenantId],
    }).onDelete("restrict"),
    index("subjects_tenant_name_idx").on(t.tenantId, t.name),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    role: text("role").$type<UserRole>().notNull(),
    platformAdmin: boolean("platform_admin").notNull().default(false),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    jenjang: text("jenjang"), // SD | SMP | SMA (untuk siswa)
    teacherVerificationStatus: text("teacher_verification_status")
      .$type<VerificationStatus>()
      .notNull()
      .default("pending"),
    teacherVerifiedAt: timestamp("teacher_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("users_tenant_idx").on(t.tenantId),
    unique("users_id_tenant_unique").on(t.id, t.tenantId),
    check("users_role_check", sql`${t.role} in ('siswa', 'guru', 'tenant', 'admin')`),
    check("users_platform_admin_role_check", sql`not ${t.platformAdmin} or ${t.role} = 'admin'`),
    check(
      "users_teacher_verification_status_check",
      sql`${t.teacherVerificationStatus} in ('pending', 'verified', 'rejected')`,
    ),
  ],
);

export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id"),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    code: text("code").notNull().unique(),
    teacherId: uuid("teacher_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("classes_id_tenant_unique").on(t.id, t.tenantId),
    foreignKey({
      name: "classes_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("restrict"),
    index("classes_tenant_idx").on(t.tenantId),
  ],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("enrollment_unique").on(t.classId, t.studentId)],
);

export const materials = pgTable(
  "materials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
      subjectId: uuid("subject_id"),
    lampiran: jsonb("lampiran").$type<{ nama: string; data: string }>(),
    title: text("title").notNull(),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    topic: text("topic").notNull(),
    content: text("content").notNull(),
    hints: jsonb("hints").$type<string[]>().notNull().default([]),
    solution: text("solution").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "materials_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("restrict"),
    index("materials_tenant_idx").on(t.tenantId),
  ],
);

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
      subjectId: uuid("subject_id"),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    topic: text("topic").notNull(),
    stem: text("stem").notNull(),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    correctIndex: integer("correct_index").notNull().default(0),
    hints: jsonb("hints").$type<string[]>().notNull().default([]),
    solution: text("solution").notNull().default(""),
    reviewed: boolean("reviewed").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("questions_id_tenant_unique").on(t.id, t.tenantId),
    foreignKey({
      name: "questions_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("restrict"),
    index("questions_tenant_idx").on(t.tenantId),
  ],
);

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("assignments_tenant_idx").on(t.tenantId)],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull().default(""),
    fileName: text("file_name"),
    status: text("status").notNull().default("terkirim"), // terkirim | dinilai
    score: integer("score"),
    feedback: text("feedback"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("submission_unique").on(t.assignmentId, t.studentId)],
);

export const exams = pgTable(
  "exams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    durationMinutes: integer("duration_minutes").notNull().default(20),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(true),
    shuffleOptions: boolean("shuffle_options").notNull().default(true),
    published: boolean("published").notNull().default(false),
    questionIds: jsonb("question_ids").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exams_tenant_idx").on(t.tenantId)],
);

export const examAttempts = pgTable(
  "exam_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    order: jsonb("order").$type<string[]>().notNull().default([]),
    optionOrder: jsonb("option_order").$type<Record<string, number[]>>().notNull().default({}),
    answers: jsonb("answers").$type<Record<string, number | string>>().notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: integer("score"),
    total: integer("total"),
    status: text("status").notNull().default("berlangsung"),
    syncedOffline: boolean("synced_offline").notNull().default(false),
  },
  (t) => [uniqueIndex("attempt_unique").on(t.examId, t.studentId)],
);

export const examEvents = pgTable(
  "exam_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    examId: uuid("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => examAttempts.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // pindah_tab | keluar_fullscreen | kembali_fullscreen
    detail: text("detail").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    studentNote: text("student_note"),
    reviewed: boolean("reviewed").notNull().default(false),
    teacherNote: text("teacher_note"),
  },
  (t) => [index("events_tenant_idx").on(t.tenantId)],
);

export const practiceLogs = pgTable(
  "practice_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
      subjectId: uuid("subject_id"),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").references(() => questions.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    topic: text("topic").notNull(),
    selectedIndex: integer("selected_index").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    source: text("source").notNull().default("latihan"), // latihan | ujian | offline
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    syncedAt: timestamp("synced_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "practice_logs_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("set null"),
    uniqueIndex("practice_client_unique").on(t.clientId),
  ],
);

export const tutorSessions = pgTable(
  "tutor_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").references(() => questions.id, { onDelete: "set null" }),
    materialId: uuid("material_id").references(() => materials.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tutor_sessions_tenant_idx").on(t.tenantId)],
);

export const tutorMessages = pgTable(
  "tutor_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => tutorSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // siswa | tutor
    content: text("content").notNull(),
    mode: text("mode").notNull().default("bimbing"),
    blocked: boolean("blocked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tutor_messages_session_idx").on(t.sessionId)],
);

export const aiUsageDaily = pgTable(
  "ai_usage_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    replies: integer("replies").notNull().default(0),
  },
  (t) => [uniqueIndex("ai_usage_unique").on(t.studentId, t.day)],
);

export const tutorReports = pgTable(
  "tutor_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => tutorSessions.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    detail: text("detail").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tutor_reports_tenant_idx").on(t.tenantId)],
);

export const aiDrafts = pgTable(
  "ai_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questionId: uuid("question_id").references(() => questions.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    jenjang: text("jenjang").notNull(),
    stem: text("stem").notNull().default(""),
    keyDraft: text("key_draft").notNull().default(""),
    solutionDraft: text("solution_draft").notNull().default(""),
    status: text("status").notNull().default("draf"), // draf | disetujui
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [index("ai_drafts_tenant_idx").on(t.tenantId)],
);

export const importJobs = pgTable("import_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  inserted: integer("inserted").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id"),
    actorTenantId: uuid("actor_tenant_id").notNull(),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "audit_logs_actor_tenant_fk",
      columns: [t.actorId, t.actorTenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    index("audit_logs_tenant_created_idx").on(t.tenantId, t.createdAt),
  ],
);

export const financialJournals = pgTable(
  "financial_journals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    description: text("description").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("financial_journals_id_tenant_unique").on(t.id, t.tenantId),
    uniqueIndex("financial_journals_tenant_reference_unique").on(t.tenantId, t.reference),
    index("financial_journals_tenant_created_idx").on(t.tenantId, t.createdAt),
  ],
);

export const financialEntries = pgTable(
  "financial_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    journalId: uuid("journal_id").notNull(),
    accountCode: text("account_code").notNull(),
    direction: text("direction").$type<"debit" | "credit">().notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "financial_entries_journal_tenant_fk",
      columns: [t.journalId, t.tenantId],
      foreignColumns: [financialJournals.id, financialJournals.tenantId],
    }).onDelete("restrict"),
    check("financial_entries_direction_check", sql`${t.direction} in ('debit', 'credit')`),
    check("financial_entries_positive_amount_check", sql`${t.amount} > 0`),
    index("financial_entries_tenant_journal_idx").on(t.tenantId, t.journalId),
  ],
);

export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    journalId: uuid("journal_id").notNull(),
    recipientId: uuid("recipient_id"),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    status: text("status").notNull().default("pending"),
    reference: text("reference").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "payouts_journal_tenant_fk",
      columns: [t.journalId, t.tenantId],
      foreignColumns: [financialJournals.id, financialJournals.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "payouts_recipient_tenant_fk",
      columns: [t.recipientId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check("payouts_positive_amount_check", sql`${t.amount} > 0`),
    uniqueIndex("payouts_tenant_reference_unique").on(t.tenantId, t.reference),
    index("payouts_tenant_created_idx").on(t.tenantId, t.createdAt),
  ],
);

export const tenantVerifications = pgTable(
  "tenant_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    submittedBy: uuid("submitted_by").notNull(),
    documentType: text("document_type").notNull(),
    documentUrl: text("document_url").notNull(),
    status: text("status").$type<VerificationStatus>().notNull().default("pending"),
    reviewerId: uuid("reviewer_id"),
    reviewerTenantId: uuid("reviewer_tenant_id"),
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "tenant_verifications_submitter_tenant_fk",
      columns: [t.submittedBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "tenant_verifications_reviewer_tenant_fk",
      columns: [t.reviewerId, t.reviewerTenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check(
      "tenant_verifications_reviewer_pair_check",
      sql`(${t.reviewerId} is null) = (${t.reviewerTenantId} is null)`,
    ),
    check("tenant_verifications_status_check", sql`${t.status} in ('pending', 'verified', 'rejected')`),
    index("tenant_verifications_tenant_status_idx").on(t.tenantId, t.status),
  ],
);

export const tenantSchedules = pgTable(
  "tenant_schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    classId: uuid("class_id"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "tenant_schedules_class_tenant_fk",
      columns: [t.classId, t.tenantId],
      foreignColumns: [classes.id, classes.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "tenant_schedules_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    index("tenant_schedules_tenant_start_idx").on(t.tenantId, t.startsAt),
  ],
);

export const mistakeLogs = pgTable(
  "mistake_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull(),
    classId: uuid("class_id"),
    questionId: uuid("question_id"),
    subjectId: uuid("subject_id"),
    sourceRef: text("source_ref"),
    subject: text("subject").notNull(),
    topic: text("topic").notNull(),
    selectedIndex: integer("selected_index").notNull(),
    resolved: boolean("resolved").notNull().default(false),
    source: text("source").notNull().default("latihan"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: "mistake_logs_student_tenant_fk",
      columns: [t.studentId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "mistake_logs_class_tenant_fk",
      columns: [t.classId, t.tenantId],
      foreignColumns: [classes.id, classes.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "mistake_logs_question_tenant_fk",
      columns: [t.questionId, t.tenantId],
      foreignColumns: [questions.id, questions.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "mistake_logs_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("restrict"),
    uniqueIndex("mistake_logs_tenant_source_unique").on(t.tenantId, t.sourceRef),
    index("mistake_logs_tenant_student_created_idx").on(t.tenantId, t.studentId, t.createdAt),
  ],
);

export const studentPortfolios = pgTable(
  "student_portfolios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    artifactUrl: text("artifact_url"),
    visibility: text("visibility").notNull().default("private"),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "student_portfolios_student_tenant_fk",
      columns: [t.studentId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check("student_portfolios_visibility_check", sql`${t.visibility} in ('private', 'tenant', 'public')`),
    check(
      "student_portfolios_review_status_check",
      sql`${t.reviewStatus} in ('pending_review', 'approved', 'rejected')`,
    ),
    index("student_portfolios_tenant_student_idx").on(t.tenantId, t.studentId),
  ],
);

export const ecosystemActivities = pgTable(
  "ecosystem_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id"),
    createdBy: uuid("created_by").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "ecosystem_activities_category_tenant_fk",
      columns: [t.categoryId, t.tenantId],
      foreignColumns: [learningCategories.id, learningCategories.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "ecosystem_activities_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    index("ecosystem_activities_tenant_dates_idx").on(t.tenantId, t.startsAt, t.endsAt),
  ],
);

export const dailyReflections = pgTable(
  "daily_reflections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull(),
    reflectionDate: date("reflection_date").notNull(),
    mood: text("mood"),
    reflection: text("reflection").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "daily_reflections_student_tenant_fk",
      columns: [t.studentId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    uniqueIndex("daily_reflections_student_date_unique").on(t.tenantId, t.studentId, t.reflectionDate),
  ],
);

export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    reflection: text("reflection"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "focus_sessions_student_tenant_fk",
      columns: [t.studentId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check("focus_sessions_duration_check", sql`${t.durationMinutes} between 1 and 180`),
    index("focus_sessions_student_started_idx").on(t.tenantId, t.studentId, t.startedAt),
  ],
);

export const aiQuizDrafts = pgTable(
  "ai_quiz_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").notNull(),
    subjectId: uuid("subject_id"),
    subject: text("subject").notNull(),
    topic: text("topic").notNull(),
    jenjang: text("jenjang").notNull(),
    questions: jsonb("questions").$type<{
      format: "multiple_choice" | "essay";
      prompt: string;
      options?: string[];
      answer: string;
      explanation: string;
    }[]>().notNull().default([]),
    sources: jsonb("sources").$type<{ title: string; url: string | null; summary: string }[]>().notNull().default([]),
    moderationNotes: jsonb("moderation_notes").$type<string[]>().notNull().default([]),
    status: text("status").$type<AiQuizDraftStatus>().notNull().default(AI_QUIZ_DRAFT_REVIEW),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "ai_quiz_drafts_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "ai_quiz_drafts_subject_tenant_fk",
      columns: [t.subjectId, t.tenantId],
      foreignColumns: [subjects.id, subjects.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "ai_quiz_drafts_reviewer_tenant_fk",
      columns: [t.reviewedBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check(
      "ai_quiz_drafts_status_check",
      sql`${t.status} in ('draft_review', 'approved', 'rejected')`,
    ),
    index("ai_quiz_drafts_tenant_status_idx").on(t.tenantId, t.status),
  ],
);

export const aiAgentUsageDaily = pgTable(
  "ai_agent_usage_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    agent: text("agent").$type<
      | "mentorAgent"
      | "quizCuratorAgent"
      | "literacyCultureAgent"
      | "moderatorAgent"
      | "progressAnalystAgent"
    >().notNull(),
    usageDate: date("usage_date").notNull(),
    requests: integer("requests").notNull().default(0),
    tokens: integer("tokens").notNull().default(0),
  },
  (t) => [
    foreignKey({
      name: "ai_agent_usage_user_tenant_fk",
      columns: [t.userId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    uniqueIndex("ai_agent_usage_daily_unique").on(t.tenantId, t.userId, t.agent, t.usageDate),
  ],
);

export const cultureEntries = pgTable(
  "culture_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    province: text("province"),
    summary: text("summary").notNull(),
    content: text("content").notNull().default(""),
    sourceUrl: text("source_url"),
    createdBy: uuid("created_by"),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "culture_entries_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    unique("culture_entries_id_tenant_unique").on(t.id, t.tenantId),
    check(
      "culture_entries_category_check",
      sql`${t.category} in ('rumah_adat', 'tarian', 'lagu_daerah', 'kuliner', 'cerita_rakyat', 'provinsi')`,
    ),
    check(
      "culture_entries_review_status_check",
      sql`${t.reviewStatus} in ('pending_review', 'approved', 'rejected')`,
    ),
    index("culture_entries_tenant_category_idx").on(t.tenantId, t.category),
  ],
);

export const regionalLanguages = pgTable(
  "regional_languages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    language: text("language").notNull(),
    province: text("province"),
    word: text("word").notNull(),
    script: text("script"),
    meaning: text("meaning").notNull(),
    usageExample: text("usage_example"),
    sourceUrl: text("source_url"),
    createdBy: uuid("created_by"),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "regional_languages_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check(
      "regional_languages_review_status_check",
      sql`${t.reviewStatus} in ('pending_review', 'approved', 'rejected')`,
    ),
    index("regional_languages_tenant_language_idx").on(t.tenantId, t.language),
  ],
);

export const creativeChallenges = pgTable(
  "creative_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").notNull(),
    cultureEntryId: uuid("culture_entry_id"),
    title: text("title").notNull(),
    prompt: text("prompt").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("creative_challenges_id_tenant_unique").on(t.id, t.tenantId),
    foreignKey({
      name: "creative_challenges_creator_tenant_fk",
      columns: [t.createdBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "creative_challenges_culture_tenant_fk",
      columns: [t.cultureEntryId, t.tenantId],
      foreignColumns: [cultureEntries.id, cultureEntries.tenantId],
    }).onDelete("restrict"),
    index("creative_challenges_tenant_status_idx").on(t.tenantId, t.status),
  ],
);

export const creativeSubmissions = pgTable(
  "creative_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    challengeId: uuid("challenge_id").notNull(),
    studentId: uuid("student_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    artifactUrl: text("artifact_url"),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("pending_review"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "creative_submissions_challenge_tenant_fk",
      columns: [t.challengeId, t.tenantId],
      foreignColumns: [creativeChallenges.id, creativeChallenges.tenantId],
    }).onDelete("restrict"),
    foreignKey({
      name: "creative_submissions_student_tenant_fk",
      columns: [t.studentId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check(
      "creative_submissions_review_status_check",
      sql`${t.reviewStatus} in ('pending_review', 'approved', 'rejected')`,
    ),
    index("creative_submissions_tenant_challenge_idx").on(t.tenantId, t.challengeId),
  ],
);

export const libraryItems = pgTable(
  "library_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    author: text("author"),
    jenjang: text("jenjang"),
    licenseType: text("license_type").$type<LibraryLicenseType>().notNull(),
    entitlementRequired: boolean("entitlement_required").notNull().default(false),
    sourceUrl: text("source_url"),
    originalContent: text("original_content"),
    rightsConfirmed: boolean("rights_confirmed").notNull().default(false),
    submittedBy: uuid("submitted_by"),
    moderationStatus: text("moderation_status").$type<ReviewStatus>().notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "library_items_submitter_tenant_fk",
      columns: [t.submittedBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    check("library_items_type_check", sql`${t.type} in ('buku', 'majalah', 'artikel', 'cerpen', 'novel')`),
    check(
      "library_items_license_check",
      sql`${t.licenseType} in ('public_domain', 'open_access', 'community_original', 'partner_licensed')`,
    ),
    check(
      "library_items_moderation_status_check",
      sql`${t.moderationStatus} in ('pending_review', 'approved', 'rejected')`,
    ),
    check(
      "library_items_source_required_check",
      sql`${t.licenseType} = 'community_original' or ${t.sourceUrl} is not null`,
    ),
    check(
      "library_items_original_rights_check",
      sql`${t.licenseType} <> 'community_original' or ${t.rightsConfirmed}`,
    ),
    check(
      "library_items_partner_entitlement_check",
      sql`${t.licenseType} <> 'partner_licensed' or ${t.entitlementRequired}`,
    ),
    unique("library_items_id_tenant_unique").on(t.id, t.tenantId),
    index("library_items_tenant_type_status_idx").on(t.tenantId, t.type, t.moderationStatus),
  ],
);

export const libraryEntitlements = pgTable(
  "library_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").notNull(),
    userId: uuid("user_id").notNull(),
    grantedBy: uuid("granted_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "library_entitlements_item_tenant_fk",
      columns: [t.itemId, t.tenantId],
      foreignColumns: [libraryItems.id, libraryItems.tenantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "library_entitlements_user_tenant_fk",
      columns: [t.userId, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("cascade"),
    foreignKey({
      name: "library_entitlements_granter_tenant_fk",
      columns: [t.grantedBy, t.tenantId],
      foreignColumns: [users.id, users.tenantId],
    }).onDelete("restrict"),
    uniqueIndex("library_entitlements_item_user_unique").on(t.tenantId, t.itemId, t.userId),
    index("library_entitlements_user_idx").on(t.tenantId, t.userId),
  ],
);
