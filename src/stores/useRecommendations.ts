/**
 * Global state for the post-add recommendation CTA tray.
 *
 * The tray lives at the app root (so it can appear over whichever screen the
 * user lands on after saving an item), and this store is the bridge between the
 * add-item success path and that tray.
 *
 * Design notes:
 * - The fetch is fully non-blocking: `requestRecommendations` is fire-and-forget
 *   and never rejects, so the add-item flow is never coupled to it.
 * - Failure / timeout / empty results leave the tray hidden — no error UI.
 * - Dismissals are remembered per item for the current app session, so the tray
 *   never auto-reopens for an item the user already dismissed. A new item
 *   context can show the tray again.
 */
import { create } from 'zustand';

import { fetchRecommendations } from '../services/recommendations';
import type { RecommendationCta, RecommendationRequest } from '../services/recommendations';

interface RecommendationsState {
  /** CTAs currently backing the tray (already validated, max 3). */
  ctas: RecommendationCta[];
  /** Identifies the item the current CTAs belong to (e.g. the new item id). */
  itemKey: string | null;
  /** Whether the tray is shown. */
  visible: boolean;
  /** Item keys dismissed during this session; never re-shown. */
  dismissedKeys: Set<string>;

  /**
   * Fire-and-forget: kicks off a recommendation fetch for an item and, on a
   * successful response with at least one CTA, reveals the tray. Safe to call
   * (and ignore the returned promise) from the add-item success path.
   */
  requestRecommendations: (itemKey: string, input: RecommendationRequest) => Promise<void>;
  /** Hide the tray and suppress it for this item for the rest of the session. */
  dismiss: () => void;
}

// Tracks the latest request so a slow earlier fetch can't clobber a newer item's
// tray (or reappear after the user moved on). Module-scoped, not in the store.
let currentToken = 0;
let inflight: AbortController | null = null;

export const useRecommendations = create<RecommendationsState>((set, get) => ({
  ctas: [],
  itemKey: null,
  visible: false,
  dismissedKeys: new Set<string>(),

  requestRecommendations: async (itemKey, input) => {
    // Already dismissed for this item in this session — never auto-reopen.
    if (get().dismissedKeys.has(itemKey)) return;

    // Supersede any in-flight request for a previous item.
    inflight?.abort();
    const controller = new AbortController();
    inflight = controller;
    const token = ++currentToken;

    const ctas = await fetchRecommendations(input, { signal: controller.signal });

    // Ignore stale responses and anything dismissed while the request ran.
    if (token !== currentToken) return;
    inflight = null;
    if (ctas.length === 0 || get().dismissedKeys.has(itemKey)) return;

    set({ ctas, itemKey, visible: true });
  },

  dismiss: () => {
    const { itemKey, dismissedKeys } = get();
    const nextDismissed = new Set(dismissedKeys);
    if (itemKey) nextDismissed.add(itemKey);
    // Drop any in-flight fetch so a late response can't reopen the tray.
    inflight?.abort();
    inflight = null;
    currentToken++;
    set({ visible: false, ctas: [], dismissedKeys: nextDismissed });
  },
}));
