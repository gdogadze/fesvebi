import { isDeepStrictEqual } from "node:util";

/** Whether an update would change anything. A field that was not sent is `undefined`. */
export function hasChanges<Stored extends object>(
  stored: Stored,
  changes: { [Field in keyof Stored]?: Stored[Field] | undefined },
): boolean {
  return (Object.keys(changes) as (keyof Stored)[]).some(
    (field) => changes[field] !== undefined && !isDeepStrictEqual(changes[field], stored[field]),
  );
}
