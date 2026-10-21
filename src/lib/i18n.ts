import en from "@/messages/en.json";

/**
 * Every user-visible string goes through t(); text is never written inline in components
 * (HLD section 4.4). Only English exists for now; other locales are added as catalog files
 * with the same keys, falling back to English per key.
 */

export type MessageKey = keyof typeof en;

export type MessageParams = Record<string, string | number>;

const catalog: Record<MessageKey, string> = en;

export function t(key: MessageKey, params?: MessageParams): string {
  const message = catalog[key];
  if (!params) return message;
  return message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}

/** Keys that have plural forms: "x.one" and "x.other" in the catalog give the base "x". */
export type PluralKey = MessageKey extends infer K
  ? K extends `${infer Base}.other`
    ? Base
    : never
  : never;

const plurals = new Intl.PluralRules("en");

/**
 * A counted message in the right form (LLD-frontend 11): "1 more label", "2 more labels".
 * `count` chooses the form and is also available as {count}. Forms a language lacks fall back to
 * "other".
 */
export function tp(key: PluralKey, count: number, params?: MessageParams): string {
  const form = `${key}.${plurals.select(count)}`;
  const chosen = (form in catalog ? form : `${key}.other`) as MessageKey;
  return t(chosen, { count, ...params });
}
