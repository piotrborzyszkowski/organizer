#!/usr/bin/env node
/**
 * Validates config/remote-config.json and publishes it to the assets bucket,
 * then invalidates the CloudFront cache so clients pick up the change on their
 * next background refresh.
 *
 *   config/remote-config.json
 *     -> s3://<bucket>/organizer/remote-config.json   (application/json)
 *     -> CloudFront invalidation of /organizer/remote-config.json
 *
 * Resulting URL: https://assets.nobssoftware.eu/organizer/remote-config.json
 *
 * Requirements: the AWS CLI installed and configured with credentials.
 *
 * Configuration (env vars override Terraform outputs, which are auto-detected):
 *   ASSETS_BUCKET                S3 bucket name        (tf output assets_bucket)
 *   CLOUDFRONT_DISTRIBUTION_ID   distribution to bust  (tf output cloudfront_distribution_id)
 *   CONFIG_S3_KEY                object key            (default organizer/remote-config.json)
 *
 * Flags:
 *   --dry-run    validate + print what would happen, but make no AWS calls
 *
 * Run: npm run config:upload
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const terraformDir = resolve(root, 'infra/terraform');

const CONFIG_PATH = resolve(root, 'config/remote-config.json');
const CONFIG_S3_KEY = process.env.CONFIG_S3_KEY ?? 'organizer/remote-config.json';
const DRY_RUN = process.argv.includes('--dry-run');

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/** Read a Terraform output value, returning null if unavailable. */
function terraformOutput(name) {
  try {
    return execFileSync('terraform', [`-chdir=${terraformDir}`, 'output', '-raw', name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/** Light schema check, mirroring the app's defensive parser. */
function validateConfig(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    fail(`config/remote-config.json is not valid JSON: ${err.message}`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail('Remote config must be a JSON object.');
  }
  if ('version' in parsed && typeof parsed.version !== 'number') {
    fail('"version" must be a number when present.');
  }
  const values =
    parsed.values && typeof parsed.values === 'object' && !Array.isArray(parsed.values)
      ? parsed.values
      : parsed;
  if ('ItemAddingStartFromCamera' in values && typeof values.ItemAddingStartFromCamera !== 'boolean') {
    fail('"ItemAddingStartFromCamera" must be a boolean.');
  }
  return parsed;
}

const raw = readFileSync(CONFIG_PATH, 'utf8');
const parsed = validateConfig(raw);
console.log(`✓ Validated config/remote-config.json (version ${parsed.version ?? 'none'})`);

const bucket = process.env.ASSETS_BUCKET ?? terraformOutput('assets_bucket');
const distributionId =
  process.env.CLOUDFRONT_DISTRIBUTION_ID ?? terraformOutput('cloudfront_distribution_id');

if (!bucket) {
  fail('No bucket. Set ASSETS_BUCKET or run `terraform apply` in infra/terraform first.');
}
if (!distributionId) {
  fail('No distribution ID. Set CLOUDFRONT_DISTRIBUTION_ID or run `terraform apply` first.');
}

const s3Uri = `s3://${bucket}/${CONFIG_S3_KEY}`;
const invalidationPath = `/${CONFIG_S3_KEY}`;

if (DRY_RUN) {
  console.log('— dry run —');
  console.log(`  upload     ${CONFIG_PATH} -> ${s3Uri}`);
  console.log(`  invalidate ${distributionId} ${invalidationPath}`);
  process.exit(0);
}

function aws(args) {
  execFileSync('aws', args, { stdio: 'inherit' });
}

console.log(`→ Uploading to ${s3Uri}`);
aws([
  's3',
  'cp',
  CONFIG_PATH,
  s3Uri,
  '--content-type',
  'application/json',
  '--cache-control',
  'public, max-age=60',
]);

console.log(`→ Invalidating ${invalidationPath} on ${distributionId}`);
aws(['cloudfront', 'create-invalidation', '--distribution-id', distributionId, '--paths', invalidationPath]);

console.log(`✓ Published. https://assets.nobssoftware.eu/${CONFIG_S3_KEY}`);
