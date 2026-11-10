"use client";

import { useQuery } from "@tanstack/react-query";

import { useRepositories } from "@/client/provider";
import { qk } from "@/client/query";
import { useMe } from "@/client/session";
import type { Member } from "@/shared/schemas/member";

/** The workspace's people (S61-07): who tasks can be assigned to, and whose comments are whose. */
export function useMembers() {
  const { members } = useRepositories();
  return useQuery({ queryKey: qk.members(), queryFn: () => members.list(), staleTime: 60_000 });
}

/**
 * A person's name by id: the signed-in person's from the session, others' from the members list;
 * undefined for someone who is no longer a member (or not loaded yet).
 */
export function useMemberNames(): (id: string | null) => string | undefined {
  const me = useMe();
  const members = useMembers().data ?? [];
  const names = new Map(members.map((member: Member) => [member.id, member.name]));
  return (id) => (id === null ? undefined : id === me.id ? me.name : names.get(id) || undefined);
}
