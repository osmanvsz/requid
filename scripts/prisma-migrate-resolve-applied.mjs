/**
 * Ajusta el estado en `_prisma_migrations` sin ejecutar el SQL de la migración.
 *
 * --applied: marca la migración como aplicada (P3009, o P3018 cuando el SQL ya
 *   está reflejado en la base — p. ej. tipos/tablas creados antes con `db push`).
 *
 * --rolled-back: marca como revertida una migración fallida para que `deploy`
 *   pueda intentar ejecutarla de nuevo (solo si el SQL puede volver a correr).
 *
 * Uso (DATABASE_URL en .env.local = la base que quieres arreglar):
 *   bun run db:migrate:resolve-applied -- 20260419191500_add_requirement_quality_analysis
 *   bun run db:migrate:resolve-rolled-back -- 20260419191500_add_requirement_quality_analysis
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationRe = /^\d{14}_[a-zA-Z0-9_]+$/;

const arg2 = process.argv[2]?.trim();
const arg3 = process.argv[3]?.trim();

let mode = 'applied';
let migrationName = arg2;

if (arg2 === 'rolled-back') {
  mode = 'rolled-back';
  migrationName = arg3;
}

if (!migrationName || !migrationRe.test(migrationName)) {
  console.error('Usage:');
  console.error('  bun run db:migrate:resolve-applied -- <migration_folder_name>');
  console.error('  bun run db:migrate:resolve-rolled-back -- <migration_folder_name>');
  console.error('');
  console.error('Examples:');
  console.error('  bun run db:migrate:resolve-applied -- 20260419191500_add_requirement_quality_analysis');
  process.exit(1);
}

const flag = mode === 'rolled-back' ? '--rolled-back' : '--applied';
const command = `dotenv -e .env.local -- prisma migrate resolve ${flag} "${migrationName}"`;
console.log(`\n→ ${command}\n`);

const r = spawnSync(command, { cwd: root, shell: true, encoding: 'utf8' });
process.stdout.write(r.stdout ?? '');
process.stderr.write(r.stderr ?? '');
process.exit(r.status ?? 1);
