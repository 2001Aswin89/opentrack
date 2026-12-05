import { afterAll } from "vitest";

import { DEMO_USER_ID } from "@/client/local/local-data";
import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";
import { describeCommentsConformance } from "@/test/conformance/comments.conformance";
import { describeTasksConformance } from "@/test/conformance/tasks.conformance";

import { addWorkspace, testPool } from "../data/testing/database";
import { serviceRepositories } from "../testing/service-repositories";

// The server passes the same task behaviour tests as the browser store (docs/TEST-PLAN.md S23-01).
const pool = testPool();
afterAll(() => pool.end());

async function services() {
  const clock = testClock();
  const repositories = serviceRepositories({
    pool,
    workspaceId: await addWorkspace(pool),
    now: clock.now,
    newId,
    translate: t,
    actorId: DEMO_USER_ID,
  });
  return { ...repositories, clock, me: DEMO_USER_ID };
}

describeTasksConformance("Postgres services", services);
describeCommentsConformance("Postgres services", services);
