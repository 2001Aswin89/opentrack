import { afterAll } from "vitest";

import { testClock } from "@/client/local/testing";
import { DEMO_USER_ID } from "@/client/local/local-data";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";
import { addWorkspace, testPool } from "@/server/data/testing/database";
import { createApi } from "@/server/http/api";
import { describeCatalogConformance } from "@/test/conformance/catalog.conformance";
import { describeCommentsConformance } from "@/test/conformance/comments.conformance";
import { describeTasksConformance } from "@/test/conformance/tasks.conformance";

import { createHttpRepositories } from "./http-repositories";

/**
 * Everything the app will use, end to end: the HTTP repository, the API and Postgres, with
 * nothing in between but a function standing in for the network (docs/TEST-PLAN.md S24-01).
 */

const pool = testPool(10);
afterAll(() => pool.end());

async function overHttp() {
  const clock = testClock();
  const workspaceId = await addWorkspace(pool);
  const api = createApi({
    pool,
    authenticate: async () => ({ workspaceId, actorId: DEMO_USER_ID }),
    now: clock.now,
    newId,
    translate: t,
    trustProxy: false,
    version: "test",
  });
  const repositories = createHttpRepositories({
    baseUrl: "http://app.test/api/v1",
    fetch: (input, init) => api(new Request(input, init)),
  });
  return { ...repositories, clock, me: DEMO_USER_ID };
}

describeCatalogConformance("HTTP + Postgres", overHttp);
describeTasksConformance("HTTP + Postgres", overHttp);
describeCommentsConformance("HTTP + Postgres", overHttp);
