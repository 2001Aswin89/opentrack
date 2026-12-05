/**
 * A search that names a task by its key or number (TEST-PLAN S48-01): "WEB-12", "web-12" or "12".
 * Both the browser store and the server match it against the task's number, besides searching the
 * text, because the key is what people quote ("can you look at WEB-12?"). The key part follows the
 * project key's shape (2 to 10 letters or digits, starting with a letter).
 */
const REFERENCE = /^(?:([A-Za-z][A-Za-z0-9]{1,9})-)?(\d{1,9})$/;

export type TaskReference = { key: string | null; number: number };

export function parseTaskReference(text: string): TaskReference | null {
  const match = REFERENCE.exec(text.trim());
  if (!match) return null;
  const number = Number(match[2]);
  if (number < 1) return null;
  return { key: match[1] ? match[1].toUpperCase() : null, number };
}
