/** Quote a PostgreSQL identifier after stripping anything unsafe. */
export const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;
