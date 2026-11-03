import { describeCommentsConformance } from "@/test/conformance/comments.conformance";

import { DEMO_USER_ID } from "./local-data";
import { setupLocal } from "./testing";

// The browser store passes the same comment tests as the server (docs/TEST-PLAN.md S34-01,
// S34-02, S34-03, S34-04; the tests themselves are in src/test/conformance).
describeCommentsConformance("browser store", async () => ({ ...setupLocal(), me: DEMO_USER_ID }));
