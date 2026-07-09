/**
 * Para bases alineadas con el esquema vía `db push` hasta un punto conocido:
 * marca como **aplicadas** (sin ejecutar SQL) todas las migraciones **hasta la
 * indicada inclusive**, y luego ejecuta `prisma migrate deploy` para el resto.
 *
 * Así evitas P3018 ("type/table already exists") en migraciones cuyo resultado
 * ya está en la base por push, y solo se ejecuta SQL de lo que quedó pendiente.
 *
 * Elige el nombre de carpeta de la **última migración** que ya refleja tu push
 * en Azure (si dudas entre dos, usa la **anterior**: luego `deploy` aplicará
 * una migración más de la cuenta, mejor que marcar de más).
 *
 * Uso (.env.local → DATABASE_URL de Azure):
 *   bun run db:migrate:baseline-up-to -- 20260511103000_add_project_initial_data_progress
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'prisma', 'migrations');
const migrationRe = /^\d{14}_[a-zA-Z0-9_]+$/;

const cutoff = process.argv[2]?.trim();

if (!cutoff || !migrationRe.test(cutoff)) {
  console.error('Usage: bun run db:migrate:baseline-up-to -- <migration_folder_name_last_included>');
  console.error('');
  console.error('Example — push en Azure llegó hasta initial data progress:');
  console.error('  bun run db:migrate:baseline-up-to -- 20260511103000_add_project_initial_data_progress');
  console.error('');
  console.error('Si el push también incluyó multi-select / AI suggestions, sube el cutoff al');
  console.error('último nombre de carpeta que ya tengas reflejado en la base.');
  process.exit(1);
}

function listMigrationNames() {
  return fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, 'migration.sql')))
    .map((d) => d.name)
    .sort();
}

const all = listMigrationNames();
if (!all.includes(cutoff)) {
  console.error(`Unknown migration "${cutoff}". Known migrations:\n  ${all.join('\n  ')}\n`);
  process.exit(1);
}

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
  const { status, out } = runShell(cmd, `Mark as applied (schema already from push): ${name}`);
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

console.log(`\nCutoff (inclusive): ${cutoff}`);
console.log('Migrations at or before cutoff will be marked applied; later ones run via deploy.\n');

for (const name of all) {
  if (name > cutoff) {
    break;
  }
  tryResolveApplied(name);
}

const deploy = runShell(`dotenv -e .env.local -- prisma migrate deploy`, 'Apply pending migrations (migrate deploy)');
if (deploy.status !== 0) {
  if (deploy.out.includes('P3018') || /already exists/i.test(deploy.out)) {
    console.error(`
----------------------------------------------------------------------
P3018 / objeto duplicado: probablemente el push en Azure ya incluyó cambios
de migraciones POSTERIORES al cutoff. Sube el cutoff y vuelve a ejecutar, p.ej.:

  bun run db:migrate:baseline-up-to -- 20260514160000_add_multi_select_clarifying_questions

O marca solo la migración que choca (si el esquema ya coincide):
  bun run db:migrate:resolve-applied -- <nombre_exacto>
----------------------------------------------------------------------
`);
  }
  if (deploy.out.includes('P3009') || /failed migrations/i.test(deploy.out)) {
    console.error(`
----------------------------------------------------------------------
P3009: migración fallida registrada. Ver:
  bun run db:migrate:resolve-applied -- <nombre>
----------------------------------------------------------------------
`);
  }
  process.exit(deploy.status);
}

console.log('\nDone.\n');
