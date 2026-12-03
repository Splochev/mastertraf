// One-off cleanup: delete every non-WebP file (JPG, PNG, ...) from the Supabase
// "images" bucket, now that all images have been converted to WebP.
//
//   node --env-file=.env.local scripts/delete-non-webp-images.mjs            # dry run
//   node --env-file=.env.local scripts/delete-non-webp-images.mjs --apply    # delete
//
// A file is deleted only if BOTH are true:
//   1. a .webp file with the same name exists in the bucket, and
//   2. no row in the database (any text/json/array column in "public") references it.
// Everything else is listed as "keep" with the reason. Deletion cannot be undone.

import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const BUCKET = "images";
const APPLY = process.argv.includes("--apply");

const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "POSTGRES_URL_NON_POOLING"]) {
  if (!env[k]) throw new Error(`Missing env var ${k} (run with --env-file=.env.local)`);
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

// ---- 1. List every file in the bucket (including sub-folders) -----------------

async function listAll(prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await listAll(path))); // folder
      else files.push({ path, size: item.metadata?.size ?? 0 });
    }
    if (data.length < 1000) return files;
  }
}

const files = await listAll();
const paths = new Set(files.map((f) => f.path));
const candidates = files.filter((f) => !/\.webp$/i.test(f.path) && !f.path.endsWith(".emptyFolderPlaceholder"));

// ---- 2. Collect every bucket file referenced from the database ------------------

const db = new pg.Client({
  connectionString: env.POSTGRES_URL_NON_POOLING.replace(/[?&]sslmode=[^&]*/, ""),
  ssl: { rejectUnauthorized: false },
});
await db.connect();

const MARKER = `/storage/v1/object/public/${BUCKET}/`;

/** File paths that follow MARKER in a text, up to the first quote, space, bracket or "?". */
function extractFileNames(text) {
  return text
    .split(MARKER)
    .slice(1)
    .map((part) => decodeURIComponent(part.split(/["'\s,)}\]{?<>]/)[0]))
    .filter(Boolean);
}

const { rows: columns } = await db.query(
  `select table_name, column_name
     from information_schema.columns
    where table_schema = 'public'
      and (data_type in ('text', 'character varying', 'json', 'jsonb')
           or (data_type = 'ARRAY' and udt_name in ('_text', '_varchar')))`
);

const referenced = new Set();
for (const { table_name: table, column_name: column } of columns) {
  const { rows } = await db.query(
    `select "${column}"::text as value from public."${table}" where "${column}"::text like $1`,
    [`%${MARKER}%`]
  );
  for (const { value } of rows) for (const name of extractFileNames(value)) referenced.add(name);
}
await db.end();

// ---- 3. Decide ------------------------------------------------------------------

const toDelete = [];
const keep = [];
for (const f of candidates) {
  const webp = f.path.replace(/\.[^./]+$/, ".webp");
  if (referenced.has(f.path)) keep.push([f.path, "still used in the database"]);
  else if (!paths.has(webp)) keep.push([f.path, `no ${webp}`]);
  else toDelete.push(f);
}

const kb = (n) => `${(n / 1024).toFixed(0).padStart(6)} KB`;
console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${files.length} files in "${BUCKET}", ${candidates.length} are not WebP\n`);
for (const f of toDelete) console.log(`delete ${kb(f.size)}  ${f.path}`);
for (const [p, why] of keep) console.log(`KEEP              ${p}  (${why})`);
const freed = toDelete.reduce((s, f) => s + f.size, 0);
console.log(`\n${toDelete.length} to delete (${(freed / 1e6).toFixed(1)} MB), ${keep.length} kept.`);

if (APPLY && toDelete.length) {
  for (let i = 0; i < toDelete.length; i += 100) {
    const batch = toDelete.slice(i, i + 100).map((f) => f.path);
    const { error } = await supabase.storage.from(BUCKET).remove(batch);
    if (error) throw new Error(`remove: ${error.message}`);
  }
  console.log(`Deleted ${toDelete.length} files.`);
}
if (!APPLY) console.log("\nDry run only. Re-run with --apply to delete.");
