import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { MessagesWorkspace } from "@/components/messages/messages-workspace";
import { getCurrentUser } from "@/lib/auth";
import { SITE_NAME } from "@/lib/env";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; u?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const resolved = await searchParams;
  const initialConversationId =
    typeof resolved.c === "string" && resolved.c.trim()
      ? resolved.c.trim()
      : null;
  const initialUsername =
    typeof resolved.u === "string" && resolved.u.trim()
      ? resolved.u.trim()
      : null;

  return (
    <AppShell
      siteName={SITE_NAME}
      user={user}
      fullWidth
      lockViewport
      contentClassName="p-0 sm:p-0"
    >
      <MessagesWorkspace
        initialConversationId={initialConversationId}
        initialUsername={initialUsername}
      />
    </AppShell>
  );
}
