import { z } from "zod";

/**
 * The one place zod is set up; every schema imports `z` from here (enforced by lint).
 *
 * zod normally probes for `eval` to compile faster object parsers. The demo's content security
 * policy blocks `eval` (LLD-frontend 13), and the probe would be reported as a violation, so it is
 * turned off. This must run before any schema is built, which importing `z` from here guarantees.
 */
z.config({ jitless: true });

export { z };
