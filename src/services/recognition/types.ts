/**
 * Types for the organizer recognition integration.
 *
 * The client maps every server response and failure mode into a single
 * `RecognitionOutcome` discriminated union so screens never branch on raw HTTP
 * status codes or parse server JSON themselves.
 */

/** Normalized, validated shape of a successful recognition payload. */
export interface RecognizedFields {
  suggestedName: string | null;
  category: string | null;
  /** Free-form tags. Stored as backend metadata; not surfaced in the UI. */
  tags: string[];
  certainty: number;
}

/** Why a recognition attempt failed, after status-code mapping. */
export type RecognitionFailureReason =
  | 'bad_request' // 400 — invalid/missing image or device id
  | 'unauthorized' // 401 — wrong/missing app key (configuration issue)
  | 'payload_too_large' // 413 — image over the size limit
  | 'upstream' // 502 — vision model failure (retried within budget)
  | 'network' // transport error
  | 'timeout' // exceeded the configured budget
  | 'image' // could not read/encode the local image
  | 'invalid_response'; // 2xx but unparseable/malformed body

/**
 * Single result type the capture flow consumes. Recognition NEVER throws: the
 * user must always be able to fall back to manual entry, so the client resolves
 * to one of these instead of rejecting.
 */
export type RecognitionOutcome =
  | ({ kind: 'recognized' } & RecognizedFields) // certainty >= threshold
  | { kind: 'unrecognized'; certainty: number } // recognized:false or low confidence
  | { kind: 'rate_limited' } // 429 — show a brief "slow down" state, do not retry
  | { kind: 'failed'; reason: RecognitionFailureReason };
