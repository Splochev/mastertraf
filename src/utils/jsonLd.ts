/**
 * Serializes structured data for a <script type="application/ld+json"> tag.
 * JSON.stringify leaves "<" as is, so a value containing "</script>" would end the
 * script element early and let the rest run as HTML. Escaping "<" prevents that.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, String.raw`<`);
}
