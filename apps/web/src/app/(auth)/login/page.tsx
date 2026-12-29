import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { toCallbackPath } from "@/features/auth/callback-path";
import { LoginPanel } from "@/features/auth/components/login-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { callbackURL, error } = await searchParams;
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <LoginPanel
        callbackPath={toCallbackPath(callbackURL)}
        initialError={typeof error === "string" ? error : undefined}
      />
    </div>
  );
}
