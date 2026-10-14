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
