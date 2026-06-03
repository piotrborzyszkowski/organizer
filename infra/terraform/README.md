# Infrastructure — `assets.nobssoftware.eu`

Terraform for the static, public, read-only asset/config host that backs the
app's [remote config](../../docs/remote-config.md):

```
Private S3 bucket  ->  CloudFront (OAC, HTTPS)  ->  assets.nobssoftware.eu
```

The app fetches:

```
https://assets.nobssoftware.eu/organizer/remote-config.json
```

## What it creates

- **S3 bucket** (`nobssoftware-assets`) — private, versioned, no public access.
- **CloudFront distribution** — Origin Access Control (OAC) reads the bucket;
  short-lived caching (60s default) plus a CORS response-headers policy so the
  web build can fetch cross-origin.
- **ACM certificate** for `assets.nobssoftware.eu` in **us-east-1** (required by
  CloudFront), DNS-validated via Route 53.
- **Route 53** A/AAAA alias records in the existing `nobssoftware.eu` zone.

## Prerequisites

- Terraform >= 1.5 and AWS credentials with rights over S3, CloudFront, ACM,
  and the `nobssoftware.eu` Route 53 hosted zone.
- The `nobssoftware.eu` **public hosted zone already exists** (looked up via a
  data source — not created here).

> ⚠️ This assumes `assets.nobssoftware.eu` is **not already served** by another
> distribution. A Route 53 alias can point at only one target — if the
> subdomain is already in use, reconcile before applying.

## Usage

```bash
cd infra/terraform
terraform init
terraform apply        # override defaults with -var if needed

terraform output
```

Key variables (see `variables.tf`): `bucket_name`, `domain_name`,
`hosted_zone_name`, `aws_region` (bucket region; the cert is always us-east-1),
`price_class`.

State is local by default and **git-ignored**. For team use, configure a
remote backend (e.g. an S3 backend) before applying.

## Publishing config

After `terraform apply`, publish `config/remote-config.json` with the helper
script (auto-detects the bucket + distribution from Terraform outputs):

```bash
npm run config:upload            # validate -> upload -> invalidate
npm run config:upload -- --dry-run
```
