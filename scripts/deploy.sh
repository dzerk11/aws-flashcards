#!/usr/bin/env bash
# Deploys Flashcards: infrastructure (CloudFormation), the API Lambda code with the decks,
# and the web app (S3 + CloudFront invalidation). Safe to run again after any change.
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/config.env
export AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION"

step() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }

step "Checking the decks"
node scripts/validate-deck.mjs > /dev/null

step "Deploying the CloudFormation stack ($STACK_NAME)"
aws cloudformation deploy \
  --stack-name "$STACK_NAME" \
  --template-file infra/template.yaml \
  --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides \
    DomainName="$DOMAIN_NAME" \
    HostedZoneId="$HOSTED_ZONE_ID" \
    CertificateArn="$CERTIFICATE_ARN" \
    UserPoolId="$USER_POOL_ID" \
    AllowedEmails="$ALLOWED_EMAILS" \
    CheckModel="$CHECK_MODEL" \
    SpeechRegion="${AZURE_SPEECH_REGION:-}"

output() {
  aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
BUCKET=$(output BucketName)
SOURCE_BUCKET=$(output SourceBucketName)
DISTRIBUTION=$(output DistributionId)
FUNCTION=$(output FunctionName)
CLIENT_ID=$(output UserPoolClientId)
POOL_DOMAIN=$(aws cognito-idp describe-user-pool --user-pool-id "$USER_POOL_ID" --query 'UserPool.Domain' --output text)

step "Uploading the API code with the decks"
BUILD=$(mktemp -d)
trap 'rm -rf "$BUILD"' EXIT
# One file: the handler with check.mjs, speak.mjs and their Bedrock and Polly clients bundled in (pinned,
# so the Converse structured-output fields are known). The DynamoDB, S3 and SSM clients come with the runtime.
npx rolldown api/index.mjs --platform node --format esm --minify --no-codeSplitting --file "$BUILD/index.mjs" \
  --external @aws-sdk/client-dynamodb,@aws-sdk/lib-dynamodb,@aws-sdk/client-s3,@aws-sdk/client-ssm > /dev/null
node scripts/build-decks.mjs "$BUILD/decks.json"
(cd "$BUILD" && zip -q -r function.zip index.mjs decks.json)
aws lambda update-function-code --function-name "$FUNCTION" --zip-file "fileb://$BUILD/function.zip" --query 'CodeSize' --output text
aws lambda wait function-updated-v2 --function-name "$FUNCTION"

if [ -d sources ]; then
  step "Uploading source pages to s3://$SOURCE_BUCKET"
  aws s3 sync sources/ "s3://$SOURCE_BUCKET/" --size-only --delete --only-show-errors
fi

step "Building the web app"
VITE_COGNITO_AUTHORITY="https://cognito-idp.$AWS_REGION.amazonaws.com/$USER_POOL_ID" \
VITE_COGNITO_CLIENT_ID="$CLIENT_ID" \
VITE_COGNITO_DOMAIN="https://$POOL_DOMAIN.auth.$AWS_REGION.amazoncognito.com" \
  npm run build

# The cards must only come from the API, behind the sign-in.
if grep -rq '"front"' dist/ || grep -rqF 'Maximum size of a single S3 object' dist/; then
  echo "Card content found in dist/: refusing to publish it." >&2
  exit 1
fi

step "Uploading to s3://$BUCKET"
# Hashed assets never change: cache them for a year. index.html must always be fresh.
aws s3 sync dist/ "s3://$BUCKET/" --delete --exclude index.html --cache-control 'public, max-age=31536000, immutable'
aws s3 cp dist/index.html "s3://$BUCKET/index.html" --cache-control 'no-cache'

step "Invalidating the CloudFront cache"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths '/index.html' '/' --query 'Invalidation.Id' --output text

printf '\n\033[1mDone:\033[0m https://%s\n' "$DOMAIN_NAME"
