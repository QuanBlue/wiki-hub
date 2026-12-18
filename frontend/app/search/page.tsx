import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { SearchPage, type SearchSpaceOption } from "@/components/search/search-page";
import { getCurrentUser } from "@/lib/auth";
import { SITE_NAME } from "@/lib/env";
import { listSpaces } from "@/lib/spaces";

export const metadata: Metadata = { title: "Search" };
export const dynamic = "force-dynamic";

export default async function SearchRoute() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // The space filter's choices; without them the search still works across every space.
  let spaces: SearchSpaceOption[] = [];
  try {
    spaces = (await listSpaces(false, 200))
      .map((space) => ({ key: space.key, name: space.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    console.error("Failed to load spaces for the search filter", error);
  }

  return (
    <AppShell fullWidth siteName={SITE_NAME} user={user}>
      <Suspense>
        <SearchPage spaces={spaces} />
      </Suspense>
    </AppShell>
  );
}
