import { describeCatalogConformance } from "@/test/conformance/catalog.conformance";

import { setupLocal } from "./testing";

// The browser store passes the same behaviour tests as the server (docs/TEST-PLAN.md S22-01).
describeCatalogConformance("browser store", async () => setupLocal());
