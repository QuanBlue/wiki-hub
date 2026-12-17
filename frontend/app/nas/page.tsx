import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { NasWorkspace } from "@/components/nas/nas-workspace";
import { getCurrentUser } from "@/lib/auth";
import { SITE_NAME } from "@/lib/env";
import { getServerLocale } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "NAS files" };
export const dynamic = "force-dynamic";

export default async function NasPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; connection?: string }>;
}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) redirect("/login");
  const { t } = await getServerLocale();

  return (
    <AppShell siteName={SITE_NAME} user={user} fullWidth>
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="border-border border-b pb-5">
          <p className="text-primary text-xs font-semibold tracking-[0.12em] uppercase">
            {t("nas.pageEyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("nas.pageTitle")}</h1>
          <p className="text-muted-foreground mt-1 max-w-3xl text-sm">{t("nas.pageDescription")}</p>
        </header>
        <NasWorkspace
          key={`${params.tab ?? ""}:${params.connection ?? ""}`}
          initialTab={params.tab}
          initialConnection={params.connection}
        />
      </div>
    </AppShell>
  );
}
