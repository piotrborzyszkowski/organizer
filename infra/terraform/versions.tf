terraform {
  required_version = ">= 1.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# ACM certificates used by CloudFront MUST live in us-east-1, regardless of
# where the bucket is. This aliased provider is used only for the certificate.
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}
