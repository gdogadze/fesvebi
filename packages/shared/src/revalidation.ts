import { z } from "zod";

/** The cache tags of the public pages. The web app sets them and the API makes them expire. */
export const cacheTags = {
  /** The page of a school. An old slug has its own page, which redirects to the current one. */
  school: (slug: string) => `school:${slug}`,
  round: (id: string) => `round:${id}`,
};

/** What the API sends to `/api/revalidate` of the web app. */
export const revalidationSchema = z.object({ tags: z.array(z.string().min(1)) });
export type Revalidation = z.infer<typeof revalidationSchema>;
