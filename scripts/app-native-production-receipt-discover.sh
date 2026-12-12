#!/usr/bin/env bash
# Existing organization helper only. No create, push, deploy or Drive file mutations.
set -Eeuo pipefail
umask 077
export HOME="$RUNNER_TEMP/production-receipt-home"
WORK="$RUNNER_TEMP/production-receipt-work"
GENERATED="$RUNNER_TEMP/production-receipt-generated"
CANDIDATE="$RUNNER_TEMP/production-receipt-v2-candidate"
TITLE='全力☆スマッシュ 領収書専用補助GAS（本番・団体）'
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_RUN_ATTEMPT" = 1
test "$GITHUB_REPOSITORY" = hitoriojisan52/zenryoku-smash-staging
test "$GITHUB_EVENT_NAME" = workflow_dispatch
case "$RECEIPT_HELPER_APPROVAL" in
  20261203-prd-receipt-connect) test "$RECEIPT_HELPER_ACTION" = connect ;;
  20261203-prd-receipt-inspect) test "$RECEIPT_HELPER_ACTION" = inspect ;;
  *) exit 1 ;;
esac
test "$GITHUB_SHA" = "$RECEIPT_EXPECTED_SHA"
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git -C "$GITHUB_WORKSPACE" ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"
test -n "$ZS_APP_PROD_GAS_CLASPRC_JSON"
[[ "$RECEIPT_BOOTSTRAP_COMMITMENT" =~ ^[a-f0-9]{64}$ ]]
test ! -e "$HOME" && test ! -e "$WORK"
mkdir -m 700 "$HOME" "$WORK"
trap 'rm -rf "$HOME" "$WORK" "$GENERATED" "$CANDIDATE"' EXIT
node "$GITHUB_WORKSPACE/scripts/app-native-production-receipt.cjs" generate "$GENERATED"
node "$GITHUB_WORKSPACE/scripts/app-native-production-receipt.cjs" generate-v2-candidate "$CANDIDATE"
printf '%s' "$ZS_APP_PROD_GAS_CLASPRC_JSON" > "$HOME/.clasprc.json"
unset ZS_APP_PROD_GAS_CLASPRC_JSON
node -e 'try{JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))}catch{process.exit(1)}' "$HOME/.clasprc.json" 2>/dev/null
export TITLE
cd "$WORK"
if ! clasp show-authorized-user --json > "$HOME/account.json" 2>"$HOME/err"; then echo "PRODUCTION_GOOGLE_ACCOUNT_UNAVAILABLE"; exit 1; fi
node "$GITHUB_WORKSPACE/scripts/app-native-production-receipt.cjs" verify-account "$HOME/account.json"
# Exact existing project and deployment. No update on drift or ambiguity.
if ! clasp --json list-scripts > "$HOME/list.json" 2>"$HOME/err"; then echo 'PRODUCTION_RECEIPT_LIST_FAILED'; exit 1; fi
node -e 'const fs=require("fs"),v=JSON.parse(fs.readFileSync(process.argv[1]));if(!Array.isArray(v)||v.some(x=>!x.id||!x.name))process.exit(1);const a=v.filter(x=>x.name===process.env.TITLE);if(a.length!==1||!/^[A-Za-z0-9_-]{30,150}$/.test(a[0].id))process.exit(1);fs.writeFileSync(".clasp.json",JSON.stringify({scriptId:a[0].id,rootDir:"."}));' "$HOME/list.json" 2>/dev/null
if ! clasp --json list-deployments > "$HOME/deployments.json" 2>"$HOME/err"; then echo 'PRODUCTION_RECEIPT_DEPLOYMENTS_FAILED'; exit 1; fi
node -e 'const fs=require("fs"),v=JSON.parse(fs.readFileSync(process.argv[1]));if(!Array.isArray(v))process.exit(1);const a=v.filter(x=>Number.isInteger(x.versionNumber)&&x.versionNumber>0);if(a.length!==1||a[0].description!=="native-production-receipt-v2"||!/^[A-Za-z0-9_-]{30,180}$/.test(a[0].deploymentId))process.exit(1);fs.writeFileSync(process.env.HOME+"/version",String(a[0].versionNumber));fs.writeFileSync(process.env.HOME+"/deployment",a[0].deploymentId);' "$HOME/deployments.json" 2>/dev/null
verify_files(){
 node -e 'const fs=require("fs"),assert=require("assert/strict");assert.deepEqual(fs.readdirSync(".").filter(x=>!x.startsWith(".")).sort(),["Code.js","appsscript.json"]);assert.equal(fs.readFileSync("Code.js","utf8").trim(),fs.readFileSync(process.argv[1]+"/Code.js","utf8").trim());assert.deepEqual(JSON.parse(fs.readFileSync("appsscript.json")),JSON.parse(fs.readFileSync(process.argv[1]+"/appsscript.json")));' "$1" 2>/dev/null
}
if ! clasp pull > "$HOME/pull.log" 2>"$HOME/err"; then echo 'PRODUCTION_RECEIPT_HEAD_DRIFT'; exit 1; fi
EXPECTED="$GENERATED"
PROBE_MODE="$RECEIPT_HELPER_ACTION"
if ! verify_files "$EXPECTED"; then
 test "$RECEIPT_HELPER_ACTION" = inspect
 EXPECTED="$CANDIDATE"
 PROBE_MODE=inspect-v2
 if ! verify_files "$EXPECTED"; then echo 'PRODUCTION_RECEIPT_HEAD_DRIFT'; exit 1; fi
fi
if ! clasp pull --versionNumber "$(cat "$HOME/version")" > "$HOME/pull.log" 2>"$HOME/err" || ! verify_files "$EXPECTED"; then echo 'PRODUCTION_RECEIPT_VERSION_DRIFT'; exit 1; fi
test "$(git -C "$GITHUB_WORKSPACE" ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"
echo 'PRODUCTION_RECEIPT_DEPLOYMENT_VERIFIED'
node "$GITHUB_WORKSPACE/scripts/app-native-production-receipt-connect.cjs" "$HOME/deployment" "$PROBE_MODE"
