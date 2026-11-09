import * as z from "zod/mini";

/**
 * A saved view (TEST-PLAN S59): a project's filters, sort and grouping under a name, kept in this
 * browser. `search` is the list address's query string, so applying a view is navigating to it.
 */

export const SAVED_VIEW_NAME_MAX_LENGTH = 50;
export const SAVED_VIEWS_MAX = 20;
const SEARCH_MAX_LENGTH = 4000;

export const SavedViewSchema = z.object({
  id: z.string().check(z.minLength(1), z.maxLength(64)),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(SAVED_VIEW_NAME_MAX_LENGTH)),
  search: z.string().check(z.maxLength(SEARCH_MAX_LENGTH)),
});

export type SavedView = z.infer<typeof SavedViewSchema>;
