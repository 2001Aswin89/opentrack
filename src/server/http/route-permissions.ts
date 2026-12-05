import type { Action } from "@/shared/domain/permissions";

/**
 * What each signed-in route needs (HLD 9, LLD-backend 4.1; TEST-PLAN S61-06), by "METHOD
 * pattern". `route-permissions.test.ts` fails when a route that needs a session has no entry, so
 * a new route cannot be forgotten. Rules about the thing itself (your own comment, the owner's
 * role) are in the services.
 */
export const ROUTE_PERMISSIONS: Readonly<Record<string, Action>> = {
  // Your own account and who you are: anyone signed in.
  "PUT /me/password": "workspace.read",
  "GET /me": "workspace.read",

  "GET /export": "export.run",

  "GET /projects": "workspace.read",
  "POST /projects": "project.manage",
  "GET /projects/:id": "workspace.read",
  "PATCH /projects/:id": "project.manage",
  "POST /projects/:id/archive": "project.manage",
  "POST /projects/:id/unarchive": "project.manage",
  "GET /projects/:id/board": "workspace.read",

  "POST /projects/:id/statuses": "status.manage",
  "POST /projects/:id/statuses/reorder": "status.manage",
  "POST /statuses/:id/reorder": "status.manage",
  "PATCH /statuses/:id": "status.manage",
  "DELETE /statuses/:id": "status.manage",

  "GET /tasks/counts": "workspace.read",
  "GET /tasks/upcoming": "workspace.read",
  "GET /tasks/by-key/:key": "workspace.read",
  "GET /tasks": "workspace.read",
  "POST /tasks": "task.write",
  "GET /tasks/:id/activity": "workspace.read",
  "POST /tasks/:id/move": "task.write",
  "POST /tasks/:id/restore": "task.write",
  "PUT /tasks/:id/labels": "task.write",
  "GET /tasks/:id": "workspace.read",
  "PATCH /tasks/:id": "task.write",
  "DELETE /tasks/:id": "task.write",

  "GET /tasks/:id/comments": "workspace.read",
  "POST /tasks/:id/comments": "comment.write",
  "PATCH /comments/:id": "comment.write",
  "DELETE /comments/:id": "comment.write",

  "GET /labels": "workspace.read",
  "POST /labels": "label.manage",
  "PATCH /labels/:id": "label.manage",
  "DELETE /labels/:id": "label.manage",

  "GET /members": "member.read",
  "PATCH /members/:userId": "member.manage",
  "DELETE /members/:userId": "member.manage",
  "GET /invitations": "member.manage",
  "POST /invitations": "member.manage",
  "DELETE /invitations/:id": "member.manage",
};
