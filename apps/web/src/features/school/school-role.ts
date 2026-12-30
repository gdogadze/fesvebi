import type { SchoolRole } from "@fesvebi/shared/auth";
import { createContext, useContext } from "react";

/** Given by the frame of the panel, which knows the active school. */
export const SchoolRoleContext = createContext<SchoolRole | null>(null);

/** The role of the user in the active school. It only hides what the API would refuse. */
export function useSchoolRole(): SchoolRole {
  const role = useContext(SchoolRoleContext);
  if (!role) throw new Error("The page is outside of the school frame");
  return role;
}
