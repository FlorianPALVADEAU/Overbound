/**
 * Escapes a value for a PostgREST `ilike` / `like` filter so it matches literally.
 * Without it, `%` and `_` typed by a visitor act as wildcards: a promo code field
 * containing `A%` or `LUOFF3_` would probe the table for codes the visitor does not know.
 */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&')
