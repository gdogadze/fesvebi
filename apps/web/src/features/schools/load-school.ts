import {
  type PublicSchool,
  publicSchoolSchema,
  SCHOOL_NOT_FOUND,
} from "@fesvebi/shared/public-school";
import { cacheTags } from "@fesvebi/shared/revalidation";
import { schoolSlugSchema } from "@fesvebi/shared/school-slug";
import { loadFromApi, LoadError } from "@/lib/load-from-api";

/**
 * The school that has the slug or once had it, or `null`. Only a clear answer of the API is `null`,
 * because the page that it gives is cached: any other failure is an error, which is not.
 */
export async function loadSchool(slug: string): Promise<PublicSchool | null> {
  if (!schoolSlugSchema.safeParse(slug).success) return null;
  try {
    return await loadFromApi(`schools/${slug}`, publicSchoolSchema, {
      next: { tags: [cacheTags.school(slug)] },
    });
  } catch (error) {
    if (error instanceof LoadError && error.code === SCHOOL_NOT_FOUND) return null;
    throw error;
  }
}
