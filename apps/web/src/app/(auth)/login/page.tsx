import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { splitCallbackError, toCallbackPath } from "@/features/auth/callback-path";
import { LoginPanel } from "@/features/auth/components/login-panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { callbackURL, error } = await searchParams;
  const callback = splitCallbackError(toCallbackPath(callbackURL));
  return (
    <div className="flex max-w-160 flex-col gap-4.5 text-[17px]">
      <LoginPanel
        callbackPath={callback.path}
        initialError={typeof error === "string" ? error : callback.error}
      />
    </div>
  );
}
