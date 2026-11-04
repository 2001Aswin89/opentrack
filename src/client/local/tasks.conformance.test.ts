import { describeTasksConformance } from "@/test/conformance/tasks.conformance";

import { DEMO_USER_ID } from "./local-data";
import { setupLocal } from "./testing";

// The browser store passes the same task behaviour tests as the server (docs/TEST-PLAN.md S23-01),
// Upcoming and repeating tasks among them (S50-01, S50-02, S53-02, S53-03, S53-04, S53-07).
describeTasksConformance("browser store", async () => ({ ...setupLocal(), me: DEMO_USER_ID }));
