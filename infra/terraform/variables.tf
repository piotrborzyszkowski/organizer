variable "aws_region" {
  description = "Region for the S3 bucket. (The CloudFront cert always uses us-east-1.)"
  type        = string
  default     = "eu-central-1"
}

variable "hosted_zone_name" {
  description = "Existing Route 53 public hosted zone, without a trailing dot."
  type        = string
  default     = "nobssoftware.eu"
}

variable "domain_name" {
  description = "Fully-qualified hostname that serves the hosted assets/config."
  type        = string
  default     = "assets.nobssoftware.eu"
}

variable "bucket_name" {
  description = "S3 bucket that stores the hosted assets. Must be globally unique."
  type        = string
  default     = "nobssoftware-assets"
}

variable "price_class" {
  description = "CloudFront price class (PriceClass_100 = NA + EU edges, cheapest)."
  type        = string
  default     = "PriceClass_100"
}

variable "tags" {
  description = "Tags applied to all created resources."
  type        = map(string)
  default = {
    Project   = "where-i-left-it"
    Component = "remote-config"
    ManagedBy = "terraform"
  }
}
