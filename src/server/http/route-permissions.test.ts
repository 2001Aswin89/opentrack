import { describe, expect, it } from "vitest";

import { apiRoutes } from "./api";
import { ROUTE_PERMISSIONS } from "./route-permissions";

describe("S61-06 every route has a permission", () => {
  it("names one for each route that needs a session, and none for public or unknown routes", () => {
    const key = (route: { method: string; pattern: string }) => `${route.method} ${route.pattern}`;
    const signedIn = apiRoutes
      .filter((route) => !route.isPublic)
      .map(key)
      .sort();
    expect(Object.keys(ROUTE_PERMISSIONS).sort()).toEqual(signedIn);
  });
});
