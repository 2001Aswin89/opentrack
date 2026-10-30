import { afterAll } from "vitest";

import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";
import { describeCatalogConformance } from "@/test/conformance/catalog.conformance";

import { addWorkspace, testPool } from "../data/testing/database";
import { serviceRepositories } from "../testing/service-repositories";

// The server passes the same behaviour tests as the browser store (docs/TEST-PLAN.md S22-01).
const pool = testPool();
afterAll(() => pool.end());

describeCatalogConformance("Postgres services", async () => {
  const clock = testClock();
  const workspaceId = await addWorkspace(pool);
  const repositories = serviceRepositories({
    pool,
    workspaceId,
    now: clock.now,
    newId,
    translate: t,
    actorId: null,
  });
  return { ...repositories, clock };
});
