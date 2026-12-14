import type { Metadata } from "next";

const BRAND_SUFFIX = " | МАСТЕРТРАФ"; // must match title.template in app/layout.tsx
const MAX_TITLE = 60; // Google cuts titles at roughly 60 characters
const MAX_DESCRIPTION = 160; // and descriptions at roughly 160

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Page title for a name coming from the database. Adds the brand suffix only
 * when the result still fits in search results; otherwise uses the name alone.
 */
export function pageTitle(name: string): NonNullable<Metadata["title"]> {
  const title = clean(name);
  return title.length + BRAND_SUFFIX.length <= MAX_TITLE ? title : { absolute: title };
}

/** Meta description cut at a word boundary to fit in search results. */
export function metaDescription(text: string | undefined | null): string | undefined {
  if (!text) return undefined;
  const flat = clean(text);
  if (flat.length <= MAX_DESCRIPTION) return flat;
  const cut = flat.slice(0, MAX_DESCRIPTION - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:–-]+$/, "") + "…";
}
