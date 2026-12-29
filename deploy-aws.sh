#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Deploy Ottawa NYE 2026 static site to https://nye.macgillivary.dev via AWS
# Requires: aws CLI v2 authenticated to the account owning macgillivary.dev
# Must run in us-east-1 (required for CloudFront ACM certificates).
# =============================================================================

SUBDOMAIN="nye.macgillivary.dev"
ROOT_DOMAIN="macgillivary.dev"
STACK_NAME="ottawa-nye-2026-site"
REGION="us-east-1"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_DIR="${SCRIPT_DIR}/site"

echo "Checking AWS identity..."
aws sts get-caller-identity --output table

echo "Looking up Route 53 Hosted Zone ID for ${ROOT_DOMAIN}..."
HOSTED_ZONE_ID=$(aws route53 list-hosted-zones-by-name \
  --dns-name "${ROOT_DOMAIN}." \
  --query "HostedZones[?Name=='${ROOT_DOMAIN}.'] | [0].Id" \
  --output text | sed 's|/hostedzone/||')

if [[ -z "${HOSTED_ZONE_ID}" || "${HOSTED_ZONE_ID}" == "None" ]]; then
  echo "ERROR: Could not find Route 53 Hosted Zone for ${ROOT_DOMAIN}." >&2
  exit 1
fi
echo "Found Hosted Zone ID: ${HOSTED_ZONE_ID}"

echo "Deploying CloudFormation stack '${STACK_NAME}' in ${REGION}..."
aws cloudformation deploy \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --template-file "${SCRIPT_DIR}/cloudformation-static-site.yaml" \
  --parameter-overrides \
    Subdomain="${SUBDOMAIN}" \
    HostedZoneId="${HOSTED_ZONE_ID}" \
  --no-fail-on-empty-changeset

BUCKET_NAME=$(aws cloudformation describe-stacks \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \
  --output text)

DISTRIBUTION_ID=$(aws cloudformation describe-stacks \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --query "Stacks[0].Outputs[?OutputKey=='DistributionId'].OutputValue" \
  --output text)

echo "Syncing static assets to s3://${BUCKET_NAME}..."
# Sync CSS, JS, and assets with 1-day browser cache
aws s3 sync "${SITE_DIR}" "s3://${BUCKET_NAME}" \
  --region "${REGION}" \
  --delete \
  --exclude "*.html" \
  --cache-control "public, max-age=86400"

# Sync HTML files with short cache so updates appear quickly
aws s3 sync "${SITE_DIR}" "s3://${BUCKET_NAME}" \
  --region "${REGION}" \
  --exclude "*" \
  --include "*.html" \
  --cache-control "public, max-age=300, must-revalidate"

echo "Invalidating CloudFront cache (${DISTRIBUTION_ID})..."
aws cloudformation describe-stacks --region "${REGION}" --stack-name "${STACK_NAME}" >/dev/null
aws cloudfront create-invalidation \
  --distribution-id "${DISTRIBUTION_ID}" \
  --paths "/*" >/dev/null

echo ""
echo "Deployment complete!"
echo "Live URL: https://${SUBDOMAIN}"
