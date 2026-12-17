import { api } from "@/lib/api-client";
import type { ActiveSeasonalTheme } from "@/types/api";

/**
 * Show an upcoming holiday's effect from today while automatic mode stays in
 * charge: the effect still ends on its scheduled day. Returns the theme the
 * workspace should render now.
 */
export function startSeasonalEarly(eventId: string): Promise<ActiveSeasonalTheme> {
  return api.post<ActiveSeasonalTheme>("/api/v1/settings/seasonal-theme/early-start", {
    event_id: eventId,
  });
}

/** Undo an early start; the holiday goes back to its scheduled window. */
export function cancelSeasonalEarlyStart(eventId: string): Promise<ActiveSeasonalTheme> {
  return api.delete<ActiveSeasonalTheme>(
    `/api/v1/settings/seasonal-theme/early-start/${encodeURIComponent(eventId)}`,
  );
}
