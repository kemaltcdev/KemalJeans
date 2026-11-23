/** A search term for ILIKE: % and _ typed by the admin match themselves, not "anything". */
export const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
