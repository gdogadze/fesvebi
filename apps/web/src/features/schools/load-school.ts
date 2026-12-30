import {
  type PublicSchool,
  publicSchoolSchema,
  SCHOOL_NOT_FOUND,
} from "@fesvebi/shared/public-school";
import { cacheTags } from "@fesvebi/shared/revalidation";
import { schoolSlugSchema } from "@fesvebi/shared/school-slug";
import { loadFromApi, LoadError } from "@/lib/load-from-api";

/**
 * A failed revalidation is not repeated, so removed text would stay public for good. After this
 * time the next visitor still gets the old page once, and that visit makes the new one.
 */
const MAX_AGE_SECONDS = 3600;

/**
 * The school that has the slug or once had it, or `null`. Only a clear answer of the API is `null`,
 * because the page that it gives is cached: any other failure is an error, which is not.
 */
export async function loadSchool(slug: string): Promise<PublicSchool | null> {
  if (!schoolSlugSchema.safeParse(slug).success) return null;
  try {
    return await loadFromApi(`schools/${slug}`, publicSchoolSchema, {
      next: { revalidate: MAX_AGE_SECONDS, tags: [cacheTags.school(slug)] },
    });
  } catch (error) {
    if (error instanceof LoadError && error.code === SCHOOL_NOT_FOUND) return null;
    throw error;
  }
}
