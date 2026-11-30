// One-off migration: convert every JPG/PNG in the Supabase "images" bucket to
// WebP and rewrite all database references to point at the new files.
//
//   node --env-file=.env.local scripts/convert-images-to-webp.mjs            # dry run
//   node --env-file=.env.local scripts/convert-images-to-webp.mjs --apply    # do it
//
// Originals are NOT deleted. Before the DB is touched, every affected row is
// backed up to scripts/backups/<timestamp>.json so the change can be reverted.

import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

const BUCKET = "images";
const MAX_DIMENSION = 1920;
const QUALITY = 80;
const CACHE_CONTROL = "2678400"; // 31 days
const APPLY = process.argv.includes("--apply");

const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "POSTGRES_URL_NON_POOLING"]) {
  if (!env[k]) throw new Error(`Missing env var ${k} (run with --env-file=.env.local)`);
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const publicUrl = (name) => supabase.storage.from(BUCKET).getPublicUrl(name).data.publicUrl;
const toWebpName = (name) => name.replace(/\.(jpe?g|png)$/i, ".webp");

// ---- 1. Convert storage files -------------------------------------------------

const { data: listed, error: listError } = await supabase.storage.from(BUCKET).list("", { limit: 1000 });
if (listError) throw listError;
const existing = new Set(listed.map((f) => f.name));
const sources = listed.filter((f) => /\.(jpe?g|png)$/i.test(f.name));

console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${sources.length} images to convert\n`);

const renames = []; // [oldUrl, newUrl]
let bytesBefore = 0;
let bytesAfter = 0;

for (const file of sources) {
  const target = toWebpName(file.name);
  renames.push([publicUrl(file.name), publicUrl(target)]);

  if (existing.has(target)) {
    console.log(`skip (exists)  ${target}`);
    continue;
  }

  const { data: blob, error } = await supabase.storage.from(BUCKET).download(file.name);
  if (error) throw new Error(`download ${file.name}: ${error.message}`);
  const input = Buffer.from(await blob.arrayBuffer());

  const output = await sharp(input)
    .rotate() // apply EXIF orientation before metadata is stripped
    .resize(MAX_DIMENSION, MAX_DIMENSION, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: QUALITY })
    .toBuffer();

  bytesBefore += input.length;
  bytesAfter += output.length;
  console.log(`${(input.length / 1024).toFixed(0).padStart(6)} KB -> ${(output.length / 1024).toFixed(0).padStart(5)} KB  ${target}`);

  if (APPLY) {
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(target, output, {
      contentType: "image/webp",
      cacheControl: CACHE_CONTROL,
      upsert: false,
    });
    if (upErr) throw new Error(`upload ${target}: ${upErr.message}`);
  }
}

console.log(`\nStorage: ${(bytesBefore / 1e6).toFixed(1)} MB -> ${(bytesAfter / 1e6).toFixed(1)} MB`);

// ---- 2. Rewrite DB references -------------------------------------------------

const db = new pg.Client({
  connectionString: env.POSTGRES_URL_NON_POOLING.replace(/[?&]sslmode=[^&]*/, ""),
  ssl: { rejectUnauthorized: false },
});
await db.connect();

const MARKER = `/storage/v1/object/public/${BUCKET}/`;
const { rows: columns } = await db.query(
  `select table_name, column_name, data_type, udt_name
     from information_schema.columns
    where table_schema = 'public'
      and (data_type in ('text', 'character varying', 'json', 'jsonb')
           or (data_type = 'ARRAY' and udt_name in ('_text', '_varchar')))`
);

const backup = {};
const updates = []; // { table, column, kind, id, before, after }

for (const { table_name: table, column_name: column, data_type, udt_name } of columns) {
  const { rows: pk } = await db.query(
    `select a.attname from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = $1::regclass and i.indisprimary`,
    [`public."${table}"`]
  );
  if (pk.length !== 1) continue;
  const id = pk[0].attname;

  const { rows } = await db.query(
    `select "${id}" as id, "${column}" as value from public."${table}" where "${column}"::text like $1`,
    [`%${MARKER}%`]
  );

  for (const row of rows) {
    const kind = data_type === "ARRAY" ? "array" : data_type.startsWith("json") ? "json" : "text";
    const replaceAll = (s) => renames.reduce((acc, [from, to]) => acc.split(from).join(to), s);
    const after =
      kind === "array" ? row.value.map((v) => (v == null ? v : replaceAll(v)))
      : kind === "json" ? JSON.parse(replaceAll(JSON.stringify(row.value)))
      : replaceAll(row.value);

    if (JSON.stringify(after) === JSON.stringify(row.value)) continue;
    (backup[`${table}.${column}`] ??= []).push({ [id]: row.id, value: row.value });
    updates.push({ table, column, id, rowId: row.id, after, udt_name });
  }
}

const summary = {};
for (const u of updates) summary[`${u.table}.${u.column}`] = (summary[`${u.table}.${u.column}`] ?? 0) + 1;
console.log("\nDB rows to update:", summary);

if (APPLY && updates.length) {
  mkdirSync(new URL("./backups/", import.meta.url), { recursive: true });
  const backupFile = new URL(`./backups/images-webp-${Date.now()}.json`, import.meta.url);
  writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log(`Backup written: ${backupFile.pathname}`);

  await db.query("begin");
  try {
    for (const u of updates) {
      await db.query(`update public."${u.table}" set "${u.column}" = $1 where "${u.id}" = $2`, [u.after, u.rowId]);
    }
    await db.query("commit");
    console.log(`Updated ${updates.length} rows.`);
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

await db.end();
if (!APPLY) console.log("\nDry run only. Re-run with --apply to perform the migration.");
