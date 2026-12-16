import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite'
import { sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE IF NOT EXISTS \`leads\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`company_number\` text NOT NULL,
  	\`company_name\` text NOT NULL,
  	\`finance_line\` text NOT NULL,
  	\`status\` text DEFAULT 'new' NOT NULL,
  	\`priority\` text DEFAULT 'cold' NOT NULL,
  	\`score\` numeric DEFAULT 0 NOT NULL,
  	\`source\` text DEFAULT 'demo' NOT NULL,
  	\`company_type\` text,
  	\`company_status\` text,
  	\`incorporated_at\` text,
  	\`accounts_category\` text,
  	\`registered_office\` text,
  	\`registered_office_key\` text,
  	\`sic_codes\` text,
  	\`non_uk_residency\` integer DEFAULT false,
  	\`serial_developer\` integer DEFAULT false,
  	\`charge_maturity_date\` text,
  	\`exit_window_date\` text,
  	\`exit_lender_name\` text,
  	\`lender_matches\` text,
  	\`signals\` text,
  	\`score_breakdown\` text,
  	\`officers\` text,
  	\`pscs\` text,
  	\`charges\` text,
  	\`source_query\` text,
  	\`outreach_brief\` text,
  	\`notes\` text,
  	\`activities\` text,
  	\`last_contacted_at\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS \`leads_company_number_idx\` ON \`leads\` (\`company_number\`);`)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`leads_company_name_idx\` ON \`leads\` (\`company_name\`);`)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`leads_registered_office_key_idx\` ON \`leads\` (\`registered_office_key\`);`)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`leads_updated_at_idx\` ON \`leads\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`leads_created_at_idx\` ON \`leads\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE IF NOT EXISTS \`lead_settings_bridging_lenders\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`lead_settings\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`lead_settings_bridging_lenders_order_idx\` ON \`lead_settings_bridging_lenders\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`lead_settings_bridging_lenders_parent_id_idx\` ON \`lead_settings_bridging_lenders\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE IF NOT EXISTS \`lead_settings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`bridge_term_months\` numeric DEFAULT 12,
  	\`follow_up_lead_months\` numeric DEFAULT 3,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
  const { rows: lockedDocumentColumns } = await db.run(
    sql`PRAGMA table_info('payload_locked_documents_rels')`,
  );
  const existingLockedDocumentCols = new Set(
    lockedDocumentColumns.map((row) => String(row.name)),
  );
  if (!existingLockedDocumentCols.has('leads_id')) {
    await db.run(
      sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`leads_id\` integer REFERENCES leads(id);`,
    )
  }
  await db.run(sql`CREATE INDEX IF NOT EXISTS \`payload_locked_documents_rels_leads_id_idx\` ON \`payload_locked_documents_rels\` (\`leads_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`leads\`;`)
  await db.run(sql`DROP TABLE \`lead_settings_bridging_lenders\`;`)
  await db.run(sql`DROP TABLE \`lead_settings\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	\`media_id\` integer,
  	\`projects_id\` integer,
  	\`articles_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`projects_id\`) REFERENCES \`projects\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`articles_id\`) REFERENCES \`articles\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "users_id", "media_id", "projects_id", "articles_id") SELECT "id", "order", "parent_id", "path", "users_id", "media_id", "projects_id", "articles_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_projects_id_idx\` ON \`payload_locked_documents_rels\` (\`projects_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_articles_id_idx\` ON \`payload_locked_documents_rels\` (\`articles_id\`);`)
}
