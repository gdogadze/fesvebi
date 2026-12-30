import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SchoolProfile } from "@/features/schools/components/school-profile";
import { SchoolRounds } from "@/features/schools/components/school-rounds";
import { loadSchool } from "@/features/schools/load-school";

interface SchoolPageProps {
  params: Promise<{ slug: string }>;
}

/** No page at build time: each one is made on its first visit and kept until its tag expires. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: SchoolPageProps): Promise<Metadata> {
  const school = await loadSchool((await params).slug);
  // Here too, or the title would be empty: the page of `not-found.tsx` gives its own.
  if (!school) notFound();
  return { title: school.name };
}

export default async function SchoolPage({ params }: SchoolPageProps) {
  const { slug } = await params;
  const school = await loadSchool(slug);
  if (!school) notFound();
  // Temporary, because the school can take the old slug back: browsers remember a permanent one.
  if (school.slug !== slug) redirect(`/schools/${school.slug}`);
  return (
    <div className="flex max-w-160 flex-col gap-8.5">
      <SchoolProfile school={school} />
      <SchoolRounds school={school} />
    </div>
  );
}
