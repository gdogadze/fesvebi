import { type SchoolRole, schoolRoleSchema } from "@fesvebi/shared/auth";
import { authClient } from "@/lib/auth-client";

export interface MemberSchool {
  /** The ID of its organization. */
  id: string;
  name: string;
}

export interface SchoolContext {
  /** Every school that the user is a member of. */
  schools: MemberSchool[];
  /** The one that the API works with in this session. */
  active: (MemberSchool & { role: SchoolRole }) | null;
}

/** Reads the schools of the signed-in user, or gives `null` without a session. */
export async function loadSchoolContext(): Promise<SchoolContext | null> {
  const current = dataOf(await authClient.getSession());
  if (!current) return null;
  const schools = (dataOf(await authClient.organization.list()) ?? []).map(({ id, name }) => ({
    id,
    name,
  }));
  // The session can still name a school that has removed the user.
  const active = schools.find(({ id }) => id === current.session.activeOrganizationId);
  if (!active) return { schools, active: null };
  const member = dataOf(
    await authClient.organization.getActiveMemberRole({ query: { organizationId: active.id } }),
  );
  return { schools, active: { ...active, role: schoolRoleSchema.parse(member?.role) } };
}

function dataOf<Data>({
  data,
  error,
}: {
  data: Data;
  error: { code?: string; status: number } | null;
}): Data {
  if (error) {
    const { code, status } = error;
    // Like an error of the API client, so the query knows a refusal and an ended session.
    throw Object.assign(new Error(code ?? "UNKNOWN_ERROR"), { status, info: { code } });
  }
  return data;
}
