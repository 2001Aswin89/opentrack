import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { newId } from "@/shared/ids";
import { t } from "@/lib/i18n";

import { API_TITLE, apiRoutes, createApi } from "./api";
import { API_DOCS, API_SCHEMAS } from "./api-docs";
import { buildOpenApi, routeKey } from "./openapi";

/** The OpenAPI document (docs/TEST-PLAN.md S28-01 to S28-06). */

const version = (JSON.parse(readFileSync(resolve("package.json"), "utf8")) as { version: string })
  .version;
const build = () =>
  buildOpenApi({
    title: API_TITLE,
    version,
    routes: apiRoutes,
    docs: API_DOCS,
    schemas: API_SCHEMAS,
    prefix: "/api/v1",
  });

type Operation = {
  operationId: string;
  parameters?: { name: string; in: string; required?: boolean }[];
  requestBody?: unknown;
  responses: Record<string, unknown>;
  security?: unknown[];
};
type Document = {
  openapi: string;
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, unknown>; responses: Record<string, unknown> };
};

const operations = (document: Document) =>
  Object.values(document.paths).flatMap((methods) => Object.values(methods));

describe("S28-01 every route is described", () => {
  it("has a description for each route and a route for each description", () => {
    const routes = apiRoutes.map(routeKey).sort();
    expect(Object.keys(API_DOCS).sort()).toEqual(routes);
  });

  it("lists each route once, under its path with {name} parameters", () => {
    const document = build() as Document;
    expect(document.openapi).toBe("3.1.0");
    expect(operations(document)).toHaveLength(apiRoutes.length);
    expect(document.paths["/api/v1/tasks/{id}"]).toHaveProperty("patch");
    expect(document.paths["/api/v1/projects/{id}/board"]).toHaveProperty("get");
    expect(Object.keys(document.paths).some((path) => path.includes(":"))).toBe(false);
  });
});

describe("S28-02 operations", () => {
  it("gives every operation its own id", () => {
    const ids = operations(build() as Document).map((operation) => operation.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("getTasksByIdActivity");
  });

  it("declares each path parameter, and a body for each route that takes one", () => {
    const document = build() as Document;
    const patch = document.paths["/api/v1/tasks/{id}"]?.patch;
    expect(patch?.parameters).toContainEqual(expect.objectContaining({ name: "id", in: "path" }));
    expect(patch?.requestBody).toBeDefined();
    expect(document.paths["/api/v1/tasks/{id}"]?.get?.requestBody).toBeUndefined();
  });

  it("describes a task filter as query parameters, with the project required", () => {
    const parameters = (build() as Document).paths["/api/v1/tasks"]?.get?.parameters ?? [];
    expect(parameters.find((parameter) => parameter.name === "projectId")?.required).toBe(true);
    expect(parameters.find((parameter) => parameter.name === "q")?.required).toBe(false);
    expect(parameters.map((parameter) => parameter.name)).toEqual(
      expect.arrayContaining(["statusIds", "priority", "due", "sort", "limit", "cursor"]),
    );
  });
});

describe("S28-03 responses", () => {
  it("answers with the status the handler uses", () => {
    const document = build() as Document;
    expect(Object.keys(document.paths["/api/v1/tasks"]?.post?.responses ?? {})).toContain("201");
    expect(Object.keys(document.paths["/api/v1/tasks/{id}"]?.delete?.responses ?? {})).toContain(
      "204",
    );
  });

  it("refers to the shared schemas, which are defined", () => {
    const document = build() as Document;
    const text = JSON.stringify(document);
    for (const name of Object.keys(API_SCHEMAS)) {
      expect(document.components.schemas).toHaveProperty(name);
      expect(text).toContain(`#/components/schemas/${name}`);
    }
    const refs = [...text.matchAll(/#\/components\/(schemas|responses)\/(\w+)/g)];
    for (const [, kind, name] of refs) {
      const group = document.components[kind as "schemas" | "responses"];
      expect(group, `${kind}/${name}`).toHaveProperty(name ?? "");
    }
  });

  it("describes errors on every operation and the limit on those that are limited", () => {
    const document = build() as Document;
    for (const operation of operations(document)) {
      expect(operation.responses).toHaveProperty("default");
    }
    expect(document.paths["/api/v1/tasks"]?.get?.responses).toHaveProperty("429");
    expect(document.paths["/api/v1/healthz"]?.get?.responses).not.toHaveProperty("429");
  });
});

describe("S28-04 the validation limits come from the schemas", () => {
  it("shows the title length and the strictness of the create-task body", () => {
    const body = JSON.stringify(
      (build() as Document).paths["/api/v1/tasks"]?.post?.requestBody ?? {},
    );
    expect(body).toContain('"maxLength":500');
    expect(body).toContain('"additionalProperties":false');
  });
});

describe("S28-05 the committed document is current", () => {
  it("matches docs/api/openapi.json (run `npm run openapi` to update it)", async () => {
    await expect(`${JSON.stringify(build(), null, 2)}\n`).toMatchFileSnapshot(
      resolve("docs/api/openapi.json"),
    );
  });
});

describe("S28-06 the document is served", () => {
  it("answers GET /openapi.json without a caller, with the running version", async () => {
    const handle = createApi({
      pool: undefined as never,
      authenticate: async () => {
        throw new Error("the document needs no caller");
      },
      now: () => new Date(0),
      newId,
      translate: t,
      trustProxy: false,
      version: "9.9.9",
    });
    const response = await handle(new Request("http://app.test/api/v1/openapi.json"));
    expect(response.status).toBe(200);
    const served = (await response.json()) as { info: { version: string }; paths: object };
    expect(served.info.version).toBe("9.9.9");
    expect(Object.keys(served.paths)).toEqual(Object.keys((build() as Document).paths));
  });
});
