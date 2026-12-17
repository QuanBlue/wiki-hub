import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { NasItemViewer } from "@/components/nas/nas-item-viewer";
import { getCurrentUser } from "@/lib/auth";
import { SITE_NAME } from "@/lib/env";

export const metadata: Metadata = { title: "NAS file" };
export const dynamic = "force-dynamic";

/** A "people in WikiHub with the link" link: any signed-in account holding it may open the item. */
export default async function NasOrganizationLinkPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [user, { token }] = await Promise.all([getCurrentUser(), params]);
  if (!user) redirect(`/login`);

  return (
    <AppShell siteName={SITE_NAME} user={user} fullWidth>
      <div className="mx-auto w-full max-w-6xl">
        <NasItemViewer key={token} linkToken={token} />
      </div>
    </AppShell>
  );
}
