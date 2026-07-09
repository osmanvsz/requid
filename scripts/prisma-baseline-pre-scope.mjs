/**
 * Bases sin historial en `_prisma_migrations` (p. ej. creadas con `db push`) → P3005.
 * Este script marca como aplicadas las migraciones listadas y luego ejecuta
 * `prisma migrate deploy`.
 *
 * Si en Azure (u otra) hiciste `db push` **hasta** una migración concreta y
 * `deploy` falla en cadena con "already exists", usa en su lugar:
 *   bun run db:migrate:baseline-up-to -- <última_carpeta_incluida_en_el_push>
 *
 * Bases que **ya** tienen historial (p. ej. Azure prod): las que ya constan como
 * aplicadas se **saltan** (P3008 / "already recorded") y no abortan el script.
 *
 * Si `deploy` falla con **P3009** (migración fallida), arregla el esquema o el
 * estado en `_prisma_migrations` y usa:
 *   bun run db:migrate:resolve-applied -- <nombre_carpeta_migración>
 *
 * Uso:
 *   bun run db:migrate:baseline-pre-scope
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Orden lexicográfico = orden de aplicación de Prisma. */
const MIGRATIONS_ALREADY_IN_DB = [
  '20260322061143_first',
  '20260323074839_add_better_auth',
  '20260330224500_add_project_clarifying_questions',
  '20260419115932_add_business_requirement_metrics_and_categories',
  '20260419191500_add_requirement_quality_analysis',
  '20260419224500_add_business_requirement_metrics_and_categories',
  '20260426090000_add_project_assistant',
  '20260426170000_add_assistant_clarifications',
  '20260427120000_add_assistant_message_status',
  '20260427133000_add_requirement_quality_analysis',
  '20260429120000_add_requirement_history_events',
  '20260511090000_add_project_initial_data_status',
  '20260511103000_add_project_initial_data_progress',
  '20260514160000_add_multi_select_clarifying_questions',
  '20260515100000_add_requirement_ai_suggestions',
];

function runShell(command, label) {
  console.log(`\n→ ${label}\n`);
  const r = spawnSync(command, { cwd: root, shell: true, encoding: 'utf8' });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  return { status: r.status ?? 1, out };
}

function tryResolveApplied(name) {
  const cmd = `dotenv -e .env.local -- prisma migrate resolve --applied "${name}"`;
  const { status, out } = runShell(cmd, `Mark as applied: ${name}`);
  if (status === 0) {
    return;
  }
  if (out.includes('P3008') || /already recorded as applied/i.test(out)) {
    console.log(`   (skipped: already recorded — ${name})\n`);
    return;
  }
  console.error(`\nresolve --applied failed for ${name}. Fix the error above, then re-run.\n`);
  process.exit(status);
}

for (const name of MIGRATIONS_ALREADY_IN_DB) {
  tryResolveApplied(name);
}

const deploy = runShell(`dotenv -e .env.local -- prisma migrate deploy`, 'Apply pending migrations (migrate deploy)');
if (deploy.status !== 0) {
  if (deploy.out.includes('P3009') || /failed migrations/i.test(deploy.out)) {
    console.error(`
----------------------------------------------------------------------
Prisma P3009: hay una migración marcada como FALLIDA en esta base.
No se aplicarán migraciones nuevas hasta resolverlo.

Si el esquema ya es correcto (migración aplicada a mano o fallo "falso"):
  bun run db:migrate:resolve-applied -- 20260419115932_add_business_requirement_metrics_and_categories
  (sustituye por el nombre exacto que indique el error)

Luego:
  bun run db:migrate:deploy

Si el esquema NO está alineado, revisa logs en _prisma_migrations y corrige
antes de usar --applied. Ver: https://pris.ly/d/migrate-resolve
----------------------------------------------------------------------
`);
  }
  process.exit(deploy.status);
}
