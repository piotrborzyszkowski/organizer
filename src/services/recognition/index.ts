/** Public surface of the recognition integration layer. */
export { recognize } from './recognitionClient';
export type { RecognizeOptions } from './recognitionClient';
export { getDeviceId } from './deviceId';
export type {
  RecognitionOutcome,
  RecognitionFailureReason,
  RecognizedFields,
} from './types';
