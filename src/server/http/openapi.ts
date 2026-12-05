import * as z from "zod/mini";

/**
 * The API described as OpenAPI 3.1 (LLD-backend 6.4). The builder is a pure function of the
 * route table, one description per route and the schemas the services already validate with, so
 * the document cannot drift from the handlers without a test failing (`api-docs.test.ts`).
 */

type Json = Record<string, unknown>;

/** A JSON Schema fragment for a response, or the name of one of the shared schemas. */
export type ResponseShape = Json;

export type RouteDoc = {
  tag: string;
  summary: string;
  /** The request body; its zod schema is the one the service validates with. */
  body?: z.ZodMiniType;
  /** Query parameters other than the paths': a task filter's schema, or named parameters. */
  query?: { filter?: z.ZodMiniObject; params?: QueryParam[] };
  /** Defaults to 200. */
  status?: number;
  /** Absent for 204. */
  response?: ResponseShape;
};

export type QueryParam = { name: string; description: string; schema: Json };

export type RouteEntry = { method: string; pattern: string; isPublic?: boolean };

export type OpenApiInput = {
  title: string;
  version: string;
  routes: readonly RouteEntry[];
  docs: Readonly<Record<string, RouteDoc>>;
  /** Shared response schemas, referred to with `ref(name)`. */
  schemas: Readonly<Record<string, z.ZodMiniType>>;
  /** Added to the path of each route. */
  prefix: string;
};

export const routeKey = (route: { method: string; pattern: string }) =>
  `${route.method} ${route.pattern}`;

export const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` });
export const listOf = (item: Json): Json => ({
  type: "object",
  required: ["data", "nextCursor"],
  properties: { data: { type: "array", items: item }, nextCursor: { type: ["string", "null"] } },
});

const PROBLEM = "#/components/responses/Problem";

/** The regular expression behind a uuid says nothing the format does not, and it is long. */
function withoutUuidPatterns(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withoutUuidPatterns);
  if (node === null || typeof node !== "object") return node;
  const entries = Object.entries(node as Json).filter(
    ([key]) => !(key === "pattern" && (node as Json).format === "uuid"),
  );
  return Object.fromEntries(entries.map(([key, value]) => [key, withoutUuidPatterns(value)]));
}

function jsonSchema(schema: z.ZodMiniType, io: "input" | "output"): Json {
  const generated = z.toJSONSchema(schema, {
    target: "draft-2020-12",
    io,
    unrepresentable: "any",
  }) as Json;
  // The dialect is stated once, by the document.
  delete generated.$schema;
  return withoutUuidPatterns(generated) as Json;
}

/** `/tasks/:id` as `/tasks/{id}`, and the parameter names in it. */
function openApiPath(pattern: string): { path: string; names: string[] } {
  const names: string[] = [];
  const path = pattern
    .split("/")
    .map((part) => {
      if (!part.startsWith(":")) return part;
      names.push(part.slice(1));
      return `{${part.slice(1)}}`;
    })
    .join("/");
  return { path, names };
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const words = (part: string) => part.split("-").map(capital).join("");

/** `GET /tasks/:id/activity` as `getTasksByIdActivity`: unique, and readable in generated clients. */
function operationId(route: RouteEntry): string {
  const parts = route.pattern
    .split("/")
    .filter(Boolean)
    .map((part) => (part.startsWith(":") ? `By${capital(part.slice(1))}` : words(part)));
  return route.method.toLowerCase() + parts.join("");
}

/** Task filters travel as query parameters; lists are comma separated (src/shared/task-query.ts). */
function filterParameters(filter: z.ZodMiniObject): Json[] {
  const { properties = {}, required = [] } = jsonSchema(filter, "input") as {
    properties?: Record<string, Json>;
    required?: string[];
  };
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: "query",
    required: required.includes(name),
    ...(schema.type === "array" ? { style: "form", explode: false } : {}),
    schema,
  }));
}

function parameters(doc: RouteDoc, names: string[]): Json[] {
  const fromPath = names.map((name) => ({
    name,
    in: "path",
    required: true,
    schema: { type: "string" },
  }));
  const named = (doc.query?.params ?? []).map(({ name, description, schema }) => ({
    name,
    in: "query",
    description,
    schema,
  }));
  return [...fromPath, ...(doc.query?.filter ? filterParameters(doc.query.filter) : []), ...named];
}

function operation(route: RouteEntry, doc: RouteDoc, names: string[]): Json {
  const status = String(doc.status ?? 200);
  const success: Json =
    doc.status === 204 || doc.response === undefined
      ? { description: "Done. No content." }
      : {
          description: "Done.",
          content: { "application/json": { schema: doc.response } },
        };
  const params = parameters(doc, names);
  return {
    operationId: operationId(route),
    tags: [doc.tag],
    summary: doc.summary,
    ...(params.length > 0 ? { parameters: params } : {}),
    ...(doc.body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: jsonSchema(doc.body, "input") } },
          },
        }
      : {}),
    responses: {
      [status]: success,
      ...(route.isPublic ? {} : { "429": { $ref: "#/components/responses/RateLimited" } }),
      default: { $ref: PROBLEM },
    },
    ...(route.isPublic ? { security: [] } : {}),
  };
}

const PROBLEM_SCHEMA: Json = {
  type: "object",
  required: ["type", "title", "status", "code", "requestId"],
  properties: {
    type: { type: "string" },
    title: { type: "string" },
    status: { type: "integer" },
    code: { type: "string" },
    requestId: { type: "string" },
    errors: {
      type: "array",
      items: {
        type: "object",
        required: ["path", "message"],
        properties: { path: { type: "string" }, message: { type: "string" } },
      },
    },
    retryAfter: { type: "integer" },
  },
};

export function buildOpenApi(input: OpenApiInput): Json {
  const paths: Record<string, Record<string, Json>> = {};
  for (const route of input.routes) {
    const doc = input.docs[routeKey(route)];
    if (!doc) continue;
    const { path, names } = openApiPath(route.pattern);
    const entry = (paths[`${input.prefix}${path}`] ??= {});
    entry[route.method.toLowerCase()] = operation(route, doc, names);
  }

  const problem = {
    description: "An error, as application/problem+json.",
    content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } },
  };
  return {
    openapi: "3.1.0",
    info: { title: input.title, version: input.version },
    // Every route needs the session cookie that signing in sets, unless it says otherwise.
    security: [{ session: [] }],
    paths,
    components: {
      securitySchemes: {
        session: {
          type: "apiKey",
          in: "cookie",
          name: "opentrack_session",
          description: "Set by POST /auth/sign-in or POST /setup; HttpOnly, 30 days from last use.",
        },
      },
      schemas: {
        Problem: PROBLEM_SCHEMA,
        ...Object.fromEntries(
          Object.entries(input.schemas).map(([name, schema]) => [
            name,
            jsonSchema(schema, "output"),
          ]),
        ),
      },
      responses: {
        Problem: problem,
        RateLimited: {
          ...problem,
          description: "Too many requests; Retry-After says how many seconds to wait.",
          headers: { "Retry-After": { schema: { type: "integer" } } },
        },
      },
    },
  };
}
