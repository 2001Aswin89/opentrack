import * as z from "zod/mini";

import { ActivitySchema } from "@/shared/schemas/activity";
import {
  ChangePasswordInputSchema,
  SetupInputSchema,
  SignInInputSchema,
} from "@/shared/schemas/auth";
import { CommentInputSchema, CommentSchema } from "@/shared/schemas/comment";
import {
  AcceptInvitationInputSchema,
  CreateInvitationInputSchema,
  InvitationSchema,
  MemberSchema,
  UpdateMemberInputSchema,
} from "@/shared/schemas/member";
import {
  CreateLabelInputSchema,
  LabelSchema,
  UpdateLabelInputSchema,
} from "@/shared/schemas/label";
import {
  CreateProjectInputSchema,
  ProjectSchema,
  UpdateProjectInputSchema,
} from "@/shared/schemas/project";
import {
  CreateStatusInputSchema,
  DeleteStatusInputSchema,
  ReorderStatusInputSchema,
  StatusSchema,
  UpdateStatusInputSchema,
} from "@/shared/schemas/status";
import {
  CreateTaskInputSchema,
  MoveTaskInputSchema,
  TaskFilterSchema,
  UpcomingQuerySchema,
  TaskSchema,
  UpdateTaskInputSchema,
} from "@/shared/schemas/task";

import { listOf, ref, type RouteDoc } from "./openapi";

/**
 * One description per route of the API (LLD-backend 6.4). `api-docs.test.ts` fails when a route
 * has none or a description has no route. Bodies are the schemas the services validate with.
 */

/** The shared response schemas, referred to by name. */
export const API_SCHEMAS = {
  Project: ProjectSchema,
  Status: StatusSchema,
  Label: LabelSchema,
  Task: TaskSchema,
  Activity: ActivitySchema,
  Comment: CommentSchema,
  Member: MemberSchema,
  Invitation: InvitationSchema,
} as const;

const created = 201;
const noContent = 204;

const PAGE_PARAMS = [
  { name: "limit", description: "Page size, 1 to 200 (default 50).", schema: { type: "integer" } },
  {
    name: "cursor",
    description: "The nextCursor of the previous page.",
    schema: { type: "string" },
  },
];

const docs: Record<string, RouteDoc> = {
  "GET /healthz": {
    tag: "Health",
    summary: "The server is running",
    response: { type: "object", properties: { status: { const: "ok" } } },
  },
  "GET /readyz": {
    tag: "Health",
    summary: "The server can reach its database",
    response: { type: "object", properties: { status: { const: "ready" } } },
  },
  "GET /version": {
    tag: "Health",
    summary: "The running version",
    response: { type: "object", properties: { version: { type: "string" } } },
  },
  "GET /openapi.json": {
    tag: "Health",
    summary: "This document",
    response: { type: "object" },
  },

  "GET /setup/status": {
    tag: "Session",
    summary: "Whether this instance still needs first-run setup (a setup token is always required)",
    response: {
      type: "object",
      required: ["needsSetup", "requiresToken"],
      properties: { needsSetup: { type: "boolean" }, requiresToken: { const: true } },
    },
  },
  "POST /setup": {
    tag: "Session",
    summary:
      "First-run setup: make the owner and the workspace, and sign in (sets the session cookie; 403 invalid_setup_token, 409 setup_completed, 429 when tried too often)",
    body: SetupInputSchema,
    status: created,
    response: {
      type: "object",
      required: ["userId", "workspaceId"],
      properties: { userId: { type: "string" }, workspaceId: { type: "string" } },
    },
  },
  "POST /auth/sign-in": {
    tag: "Session",
    summary:
      "Sign in with email and password (sets the session cookie; 401 invalid_credentials, 429 when tried too often)",
    body: SignInInputSchema,
    status: noContent,
  },
  "POST /auth/sign-out": {
    tag: "Session",
    summary: "Sign out: end this session and clear its cookie",
    status: noContent,
  },
  "PUT /me/password": {
    tag: "Session",
    summary: "Change the password, given the current one; the person's other sessions end",
    body: ChangePasswordInputSchema,
    status: noContent,
  },

  "GET /members": {
    tag: "Members",
    summary: "The workspace's members, owner first (any member)",
    response: listOf(ref("Member")),
  },
  "PATCH /members/:userId": {
    tag: "Members",
    summary:
      "Change a member's role to admin or member (owners and admins; 409 last_owner for the owner)",
    body: UpdateMemberInputSchema,
    response: ref("Member"),
  },
  "DELETE /members/:userId": {
    tag: "Members",
    summary:
      "Remove a member: their sessions end and their tasks are unassigned; their work stays (owners and admins)",
    status: noContent,
  },
  "GET /invitations": {
    tag: "Members",
    summary: "Invite links that still work, without their tokens (owners and admins)",
    response: listOf(ref("Invitation")),
  },
  "POST /invitations": {
    tag: "Members",
    summary:
      "Make a single-use invite link for a role; its path (/invite/<token>) is returned only now (owners and admins)",
    body: CreateInvitationInputSchema,
    status: created,
    response: {
      type: "object",
      required: ["invitation", "path"],
      properties: { invitation: ref("Invitation"), path: { type: "string" } },
    },
  },
  "DELETE /invitations/:id": {
    tag: "Members",
    summary: "Revoke an invite link (owners and admins)",
    status: noContent,
  },
  "GET /invite/:token/status": {
    tag: "Members",
    summary:
      "What an invite link is for (public; 410 invite_invalid for any link that does not work; 429 when asked too often)",
    response: {
      type: "object",
      required: ["workspaceName", "role"],
      properties: { workspaceName: { type: "string" }, role: { enum: ["admin", "member"] } },
    },
  },
  "POST /invite/:token/accept": {
    tag: "Members",
    summary:
      "Join with an invite link: makes the person and signs them in (public; sets the session cookie; 410 invite_invalid, 409 email_taken, 429)",
    body: AcceptInvitationInputSchema,
    status: created,
    response: {
      type: "object",
      required: ["userId", "workspaceId"],
      properties: { userId: { type: "string" }, workspaceId: { type: "string" } },
    },
  },

  "GET /me": {
    tag: "Session",
    summary: "Who is calling, and for which workspace",
    response: {
      type: "object",
      required: ["user", "workspace", "role"],
      properties: {
        user: {
          type: "object",
          properties: {
            id: { type: ["string", "null"] },
            name: { type: "string" },
            email: { type: ["string", "null"] },
          },
        },
        workspace: {
          type: "object",
          properties: { id: { type: "string" }, name: { type: "string" } },
        },
        role: { type: "string" },
      },
    },
  },

  "GET /export": {
    tag: "Export",
    summary: "The whole workspace as one JSON file (schemaVersion 1), for backups and moving",
    response: {
      type: "object",
      required: ["schemaVersion", "exportedAt", "app", "workspace", "projects", "tasks"],
      properties: {
        schemaVersion: { type: "integer" },
        exportedAt: { type: "string", format: "date-time" },
      },
    },
  },

  "GET /projects": {
    tag: "Projects",
    summary: "List projects",
    query: {
      params: [
        {
          name: "archived",
          description: "true lists archived projects.",
          schema: { type: "boolean" },
        },
        {
          name: "include",
          description: "counts adds taskCount and openTaskCount to each project.",
          schema: { enum: ["counts"] },
        },
      ],
    },
    response: listOf(ref("Project")),
  },
  "POST /projects": {
    tag: "Projects",
    summary: "Create a project",
    body: CreateProjectInputSchema,
    status: created,
    response: ref("Project"),
  },
  "GET /projects/:id": { tag: "Projects", summary: "Get a project", response: ref("Project") },
  "PATCH /projects/:id": {
    tag: "Projects",
    summary: "Change a project's name, description or colour",
    body: UpdateProjectInputSchema,
    response: ref("Project"),
  },
  "POST /projects/:id/archive": {
    tag: "Projects",
    summary: "Archive a project",
    response: ref("Project"),
  },
  "POST /projects/:id/unarchive": {
    tag: "Projects",
    summary: "Bring an archived project back",
    response: ref("Project"),
  },
  "GET /projects/:id/board": {
    tag: "Projects",
    summary: "The board: every status with its count and its first tasks",
    query: {
      filter: z.omit(TaskFilterSchema, { projectId: true }),
      params: [
        {
          name: "perColumn",
          description: "Cards per column, 1 to 200 (default 30).",
          schema: { type: "integer" },
        },
      ],
    },
    response: {
      type: "object",
      required: ["columns"],
      properties: {
        columns: {
          type: "array",
          items: {
            type: "object",
            required: ["statusId", "count", "tasks", "nextCursor"],
            properties: {
              statusId: { type: "string" },
              count: { type: "integer" },
              tasks: { type: "array", items: ref("Task") },
              nextCursor: { type: ["string", "null"] },
            },
          },
        },
      },
    },
  },

  "POST /projects/:id/statuses": {
    tag: "Statuses",
    summary: "Add a status at the end of the project's list",
    body: CreateStatusInputSchema,
    status: created,
    response: ref("Status"),
  },
  "POST /projects/:id/statuses/reorder": {
    tag: "Statuses",
    summary: "Move a status after or before another",
    body: z.strictObject({ statusId: z.uuid(), ...ReorderStatusInputSchema.shape }),
    response: ref("Status"),
  },
  "POST /statuses/:id/reorder": {
    tag: "Statuses",
    summary: "Move a status after or before another, knowing only its id",
    body: ReorderStatusInputSchema,
    response: ref("Status"),
  },
  "PATCH /statuses/:id": {
    tag: "Statuses",
    summary: "Rename a status or change its category",
    body: UpdateStatusInputSchema,
    response: ref("Status"),
  },
  "DELETE /statuses/:id": {
    tag: "Statuses",
    summary: "Delete a status, moving its tasks to another",
    body: DeleteStatusInputSchema,
    status: noContent,
  },

  "GET /tasks/counts": {
    tag: "Tasks",
    summary: "Count the tasks that match a filter, by status or by priority",
    query: {
      filter: TaskFilterSchema,
      params: [
        {
          name: "by",
          description: "status (default) or priority.",
          schema: { enum: ["status", "priority"] },
        },
      ],
    },
    response: { type: "object", additionalProperties: { type: "integer" } },
  },
  "GET /tasks/upcoming": {
    tag: "Tasks",
    summary:
      "List open tasks due by today plus `days` (7 when left out), overdue ones included, across every active project",
    query: { filter: UpcomingQuerySchema },
    response: listOf(ref("Task")),
  },
  "GET /tasks/by-key/:key": {
    tag: "Tasks",
    summary: "Get a task by its key, such as WEB-12",
    response: ref("Task"),
  },
  "GET /tasks": {
    tag: "Tasks",
    summary: "List tasks that match a filter, one page at a time",
    query: { filter: TaskFilterSchema, params: PAGE_PARAMS },
    response: listOf(ref("Task")),
  },
  "POST /tasks": {
    tag: "Tasks",
    summary: "Create a task",
    body: CreateTaskInputSchema,
    status: created,
    response: ref("Task"),
  },
  "GET /tasks/:id/activity": {
    tag: "Tasks",
    summary: "A task's history, newest first",
    response: listOf(ref("Activity")),
  },
  "POST /tasks/:id/move": {
    tag: "Tasks",
    summary: "Move a task to a status and a place in it",
    body: MoveTaskInputSchema,
    response: ref("Task"),
  },
  "POST /tasks/:id/restore": {
    tag: "Tasks",
    summary: "Bring back a deleted task (Undo)",
    response: ref("Task"),
  },
  "PUT /tasks/:id/labels": {
    tag: "Tasks",
    summary: "Replace the task's labels",
    body: z.strictObject({ labelIds: z.array(z.uuid()) }),
    response: ref("Task"),
  },
  "GET /tasks/:id": { tag: "Tasks", summary: "Get a task", response: ref("Task") },
  "PATCH /tasks/:id": {
    tag: "Tasks",
    summary: "Change a task",
    body: UpdateTaskInputSchema,
    response: ref("Task"),
  },
  "DELETE /tasks/:id": { tag: "Tasks", summary: "Delete a task", status: noContent },

  "GET /tasks/:id/comments": {
    tag: "Comments",
    summary: "A task's comments, oldest first; deleted ones stay as markers without their text",
    query: { params: PAGE_PARAMS },
    response: listOf(ref("Comment")),
  },
  "POST /tasks/:id/comments": {
    tag: "Comments",
    summary: "Comment on a task",
    body: CommentInputSchema,
    status: created,
    response: ref("Comment"),
  },
  "PATCH /comments/:id": {
    tag: "Comments",
    summary: "Change your own comment",
    body: CommentInputSchema,
    response: ref("Comment"),
  },
  "DELETE /comments/:id": {
    tag: "Comments",
    summary: "Delete your own comment",
    status: noContent,
  },

  "GET /labels": {
    tag: "Labels",
    summary: "List labels",
    query: {
      params: [
        {
          name: "include",
          description: "counts adds taskCount to each label.",
          schema: { enum: ["counts"] },
        },
      ],
    },
    response: listOf(ref("Label")),
  },
  "POST /labels": {
    tag: "Labels",
    summary: "Create a label",
    body: CreateLabelInputSchema,
    status: created,
    response: ref("Label"),
  },
  "PATCH /labels/:id": {
    tag: "Labels",
    summary: "Rename or recolour a label",
    body: UpdateLabelInputSchema,
    response: ref("Label"),
  },
  "DELETE /labels/:id": { tag: "Labels", summary: "Delete a label", status: noContent },
};

export const API_DOCS: Readonly<Record<string, RouteDoc>> = docs;
