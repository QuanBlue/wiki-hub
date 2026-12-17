import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { NasItemViewer } from "@/components/nas/nas-item-viewer";
import { getCurrentUser } from "@/lib/auth";
import { SITE_NAME } from "@/lib/env";

export const metadata: Metadata = { title: "NAS file" };
export const dynamic = "force-dynamic";

/** A NAS file or folder shared with me (or by me). The API decides who may open it. */
export default async function NasSharedItemPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const [user, { itemId }] = await Promise.all([getCurrentUser(), params]);
  if (!user) redirect("/login");

  return (
    <AppShell siteName={SITE_NAME} user={user} fullWidth>
      <div className="mx-auto w-full max-w-6xl">
        <NasItemViewer key={itemId} itemId={itemId} />
      </div>
    </AppShell>
  );
}
