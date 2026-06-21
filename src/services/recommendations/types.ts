/**
 * Types for the post-add recommendation integration.
 *
 * The client validates the server response and exposes only a list of
 * render-ready CTAs. Like recognition, this layer NEVER throws and NEVER
 * surfaces an error: recommendations are optional enrichment, so every failure
 * mode collapses to "show nothing" (an empty list).
 */

/** A single render-ready recommendation call-to-action. */
export interface RecommendationCta {
  /** Human-readable CTA text, e.g. `Need screws?`. Rendered exactly as given. */
  label: string;
  /** Validated http/https destination opened in the external browser. */
  url: string;
}

/**
 * Item context sent to the suggestions endpoint. Built from data already
 * available on the add-item flow; everything but `itemName` is optional.
 */
export interface RecommendationRequest {
  itemName: string;
  brand?: string;
  category?: string;
  tags?: string[];
}
