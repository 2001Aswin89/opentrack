import { createCommentCommands } from "./comments";
import { createCommandContext, type LocalCommandDeps } from "./context";
import { createLabelCommands } from "./labels";
import { createProjectCommands } from "./projects";
import { createStatusCommands } from "./statuses";
import { createTaskCommands } from "./tasks";

/**
 * The in-browser data source's logic, as synchronous commands, one module per entity.
 * Repositories wrap these in the async interfaces the UI uses, and sample data is created through
 * the same commands, so every write follows the same rules (docs/LLD-frontend.md 3.2). Each
 * command validates everything before its first write, so a rejected command changes nothing.
 */
export function createLocalCommands(deps: LocalCommandDeps) {
  const ctx = createCommandContext(deps);
  return {
    ...createProjectCommands(ctx),
    ...createStatusCommands(ctx),
    ...createTaskCommands(ctx),
    ...createLabelCommands(ctx),
    ...createCommentCommands(ctx),
  };
}

export type LocalCommands = ReturnType<typeof createLocalCommands>;
export type { LocalCommandDeps };
