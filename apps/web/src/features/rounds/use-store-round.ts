import { getSchoolRoundsListQueryKey, type SchoolRoundDto } from "@fesvebi/api-client";
import { useQueryClient } from "@tanstack/react-query";

/** Puts a new or changed round from an answer of the API into the loaded list. */
export function useStoreRound() {
  const queryClient = useQueryClient();
  return (saved: SchoolRoundDto) => {
    queryClient.setQueryData<SchoolRoundDto[]>(getSchoolRoundsListQueryKey(), (current = []) =>
      current.some(({ id }) => id === saved.id)
        ? current.map((other) => (other.id === saved.id ? saved : other))
        : [saved, ...current],
    );
  };
}
