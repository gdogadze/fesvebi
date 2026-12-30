import { createContext, useContext } from "react";

/** Given by the frame of the panel, which knows the schools of the user. */
export const LeaveSchoolContext = createContext<() => Promise<void>>(() => {
  throw new Error("The page is outside of the school frame");
});

/** Closes the active school after the user has given up its membership. */
export const useLeaveSchool = () => useContext(LeaveSchoolContext);
