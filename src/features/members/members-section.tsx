"use client";

import { CaretDownIcon, CopyIcon, LinkIcon } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import { errorMessageKey } from "@/client/errors";
import { qk } from "@/client/query";
import { useCan, useMe } from "@/client/session";
import { useTeam } from "@/client/team";
import type { TeamClient } from "@/client/http/team-client";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LoadError } from "@/components/ui/load-error";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { t, type MessageKey } from "@/lib/i18n";
import {
  ASSIGNABLE_ROLES,
  type AssignableRole,
  type Member,
  type Role,
} from "@/shared/schemas/member";

import { useMembers } from "./queries";

const ROLE_NAMES: Record<Role, MessageKey> = {
  owner: "members.roleOwner",
  admin: "members.roleAdmin",
  member: "members.roleMember",
  guest: "members.roleGuest",
};

const isAssignable = (value: string): value is AssignableRole =>
  (ASSIGNABLE_ROLES as readonly string[]).includes(value);

/**
 * Members, in Settings on the server (LLD-frontend 4.8; TEST-PLAN S61-08, S61-09): everyone sees
 * who is in the workspace; owners and admins make invite links, change roles and remove people.
 * The demo has one person, so it shows nothing.
 */
export function MembersSection() {
  const team = useTeam();
  const manages = useCan("member.manage");
  if (!team) return null;
  return (
    <section
      aria-labelledby="settings-members"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="settings-members" className="text-lg font-semibold text-fg">
          {t("members.heading")}
        </h2>
        <p className="max-w-(--width-reading) text-sm text-fg-secondary">
          {t(manages ? "members.bodyManage" : "members.body")}
        </p>
      </div>
      <MemberList team={team} manages={manages} />
      {manages ? <InviteLinks team={team} /> : null}
    </section>
  );
}

function MemberList({ team, manages }: { team: TeamClient; manages: boolean }) {
  const members = useMembers();
  if (members.isPending) return <p className="text-sm text-fg-muted">{t("members.loading")}</p>;
  if (members.isError) {
    return <LoadError error={members.error} onRetry={() => members.refetch()} />;
  }
  return (
    <ul
      className="divide-y divide-border rounded-card border border-border"
      aria-label={t("members.list")}
    >
      {members.data.map((member) => (
        <MemberRow key={member.id} member={member} team={team} manages={manages} />
      ))}
    </ul>
  );
}

function MemberRow({
  member,
  team,
  manages,
}: {
  member: Member;
  team: TeamClient;
  manages: boolean;
}) {
  const me = useMe();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const you = member.id === me.id;
  // The owner keeps their role, and nobody changes their own here.
  const changeable = manages && member.role !== "owner" && !you;
  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.members() });
  const fail = (error: unknown) => toast({ title: t(errorMessageKey(error)), tone: "danger" });

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-fg">
          {you ? t("members.you", { name: member.name }) : member.name}
        </span>
        {member.email ? (
          <span className="truncate text-xs text-fg-secondary">{member.email}</span>
        ) : null}
      </div>
      {changeable ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                size="compact"
                aria-label={t("members.roleOf", {
                  name: member.name,
                  role: t(ROLE_NAMES[member.role]),
                })}
              >
                {t(ROLE_NAMES[member.role])}
                <CaretDownIcon aria-hidden className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup
                value={member.role}
                onValueChange={async (value) => {
                  if (!isAssignable(value) || value === member.role) return;
                  try {
                    await team.changeRole(member.id, value);
                    await refresh();
                    toast({
                      title: t("members.roleChanged", {
                        name: member.name,
                        role: t(ROLE_NAMES[value]),
                      }),
                    });
                  } catch (error) {
                    fail(error);
                  }
                }}
              >
                {ASSIGNABLE_ROLES.map((role) => (
                  <DropdownMenuRadioItem key={role} value={role}>
                    {t(ROLE_NAMES[role])}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="compact"
                aria-label={t("members.removeName", { name: member.name })}
              >
                {t("members.remove")}
              </Button>
            }
            title={t("members.removeTitle", { name: member.name })}
            description={t("members.removeBody")}
            confirmLabel={t("members.removeConfirm")}
            onConfirm={async () => {
              try {
                await team.remove(member.id);
                await refresh();
                toast({ title: t("members.removed", { name: member.name }) });
              } catch (error) {
                fail(error);
              }
            }}
          />
        </>
      ) : (
        <span className="text-sm text-fg-secondary">{t(ROLE_NAMES[member.role])}</span>
      )}
    </li>
  );
}

function InviteLinks({ team }: { team: TeamClient }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const groupName = useId();
  const linkId = useId();
  const [role, setRole] = useState<AssignableRole>("member");
  const [made, setMade] = useState<{ url: string; role: AssignableRole; expiresAt: string }>();
  const [pending, setPending] = useState(false);
  const invitations = useQuery({ queryKey: qk.invitations(), queryFn: team.invitations });

  async function makeLink() {
    setPending(true);
    try {
      const result = await team.invite(role);
      setMade({
        url: `${window.location.origin}${result.path}`,
        role,
        expiresAt: result.invitation.expiresAt,
      });
      await queryClient.invalidateQueries({ queryKey: qk.invitations() });
    } catch (error) {
      toast({ title: t(errorMessageKey(error)), tone: "danger" });
    } finally {
      setPending(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t("members.linkCopied") });
    } catch {
      toast({ title: t("members.copyFailed"), tone: "danger" });
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold text-fg">{t("members.inviteHeading")}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <fieldset className="min-w-0">
          <legend className="sr-only">{t("members.inviteRole")}</legend>
          <div className="inline-flex rounded-control border border-border-strong bg-surface p-0.5">
            {(["member", "admin"] as const).map((option) => (
              <label
                key={option}
                className={cn(
                  "inline-flex h-(--size-control-compact) cursor-pointer items-center rounded-chip px-2.5 text-sm text-fg-secondary",
                  "transition-feedback hover:text-fg has-[:checked]:bg-surface-muted has-[:checked]:text-fg",
                  "has-[:focus-visible]:outline-(length:--focus-width) has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-solid",
                )}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={option}
                  checked={role === option}
                  onChange={() => setRole(option)}
                  className="sr-only"
                />
                {t(option === "member" ? "members.inviteAsMember" : "members.inviteAsAdmin")}
              </label>
            ))}
          </div>
        </fieldset>
        <Button variant="secondary" size="compact" pending={pending} onClick={makeLink}>
          <LinkIcon aria-hidden className="size-4" />
          {t("members.makeLink")}
        </Button>
      </div>

      {made ? (
        <div className="flex flex-col gap-2 rounded-card bg-surface-muted p-3">
          <label htmlFor={linkId} className="text-sm font-medium text-fg">
            {t("members.newLink")}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={linkId}
              readOnly
              value={made.url}
              onFocus={(event) => event.target.select()}
              translate="no"
              className="h-(--size-control) min-w-0 flex-1 rounded-control border border-border-strong bg-surface px-2.5 font-mono text-xs text-fg"
            />
            <Button variant="secondary" onClick={() => void copy(made.url)}>
              <CopyIcon aria-hidden className="size-4" />
              {t("members.copyLink")}
            </Button>
          </div>
          <p className="text-xs text-fg-secondary">
            {t("members.newLinkHelp", {
              role: t(ROLE_NAMES[made.role]).toLocaleLowerCase(),
              until: formatDateTime(made.expiresAt),
            })}
          </p>
        </div>
      ) : null}

      <h3 className="text-sm font-semibold text-fg">{t("members.pendingHeading")}</h3>
      {invitations.isError ? (
        <LoadError error={invitations.error} onRetry={() => invitations.refetch()} />
      ) : (invitations.data ?? []).length === 0 ? (
        <p className="text-sm text-fg-muted">{t("members.noPending")}</p>
      ) : (
        <ul
          className="divide-y divide-border rounded-card border border-border"
          aria-label={t("members.pendingHeading")}
        >
          {(invitations.data ?? []).map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
            >
              <span className="min-w-0 flex-1 text-sm text-fg">
                {t("members.pendingLink", {
                  role: t(ROLE_NAMES[invitation.role]),
                  by: invitation.createdBy?.name ?? t("members.someone"),
                  until: formatDateTime(invitation.expiresAt),
                })}
              </span>
              <Button
                variant="ghost"
                size="compact"
                onClick={async () => {
                  try {
                    await team.revoke(invitation.id);
                    await queryClient.invalidateQueries({ queryKey: qk.invitations() });
                    toast({ title: t("members.revoked") });
                  } catch (error) {
                    toast({ title: t(errorMessageKey(error)), tone: "danger" });
                  }
                }}
              >
                {t("members.revoke")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
