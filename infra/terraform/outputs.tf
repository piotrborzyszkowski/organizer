output "assets_bucket" {
  description = "S3 bucket holding the hosted assets/config."
  value       = aws_s3_bucket.assets.bucket
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID (used for cache invalidation)."
  value       = aws_cloudfront_distribution.assets.id
}

output "cloudfront_domain_name" {
  description = "Raw CloudFront domain (for debugging before DNS propagates)."
  value       = aws_cloudfront_distribution.assets.domain_name
}

output "assets_domain" {
  description = "Public hostname serving the assets."
  value       = var.domain_name
}

output "remote_config_url" {
  description = "Full URL the app fetches remote config from."
  value       = "https://${var.domain_name}/organizer/remote-config.json"
}
