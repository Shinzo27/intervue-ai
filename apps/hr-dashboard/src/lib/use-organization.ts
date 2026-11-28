"use client";

import { authClient, useSession } from "./auth-client";
import { useResource } from "./use-resource";

export interface Member {
  id: string;
  role: string;
  userId: string;
  createdAt: string;
  user: { id: string; name: string; email: string; image?: string | null };
}

export interface Invitation {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
}

export interface FullOrganization {
  id: string;
  name: string;
  slug: string;
  members: Member[];
  invitations: Invitation[];
}

/** The active organization with members and invitations, plus the signed-in user's role in it. */
export function useOrganization() {
  const { data: session } = useSession();
  const orgId = (session?.session as { activeOrganizationId?: string | null } | undefined)?.activeOrganizationId ?? null;
  const resource = useResource(orgId ? `org:${orgId}` : null, async () => {
    const { data, error } = await authClient.organization.getFullOrganization();
    if (error || !data) throw new Error(error?.message ?? "Couldn't load the organization.");
    return data as unknown as FullOrganization;
  });
  const myRole = resource.data?.members.find((m) => m.userId === session?.user?.id)?.role;
  return { ...resource, myRole, userId: session?.user?.id };
}
