import { api } from "@/lib/api-client";
import type { CollabDiscardResult, CollabStatus } from "@/types/api";

export function getCollabStatus(
  spaceKey: string,
  pageSlug: string,
): Promise<CollabStatus> {
  return api.get<CollabStatus>(
    `/api/v1/spaces/${encodeURIComponent(spaceKey)}/pages/${encodeURIComponent(pageSlug)}/collab/status`,
  );
}

export function discardCollabDraft(
  spaceKey: string,
  pageSlug: string,
): Promise<CollabDiscardResult> {
  return api.post<CollabDiscardResult>(
    `/api/v1/spaces/${encodeURIComponent(spaceKey)}/pages/${encodeURIComponent(pageSlug)}/collab/discard`,
  );
}
