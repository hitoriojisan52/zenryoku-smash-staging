#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
test "$GITHUB_REPOSITORY" = hitoriojisan52/zenryoku-smash-staging
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_RUN_ATTEMPT" = 1
test "$GITHUB_EVENT_NAME" = push
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git -C "$GITHUB_WORKSPACE" ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"
test -n "$GAS_STAGE_CLASPRC_JSON"
test -n "$GAS_STAGE_SCRIPT_ID"
test -n "$GAS_STAGE_DEPLOYMENT_ID"
[[ "$RECEIPT_BOOTSTRAP_COMMITMENT" =~ ^[a-f0-9]{64}$ ]]
[[ "$RECEIPT_PUBLIC_KEY" =~ ^[a-f0-9]{130}$ ]]
export HOME="$RUNNER_TEMP/receipt-discovery-home"
WORK="$RUNNER_TEMP/receipt-discovery-work"
test ! -e "$HOME" && test ! -e "$WORK"
mkdir -m 700 "$HOME" "$WORK"
trap 'rm -rf "$HOME" "$WORK"' EXIT
printf '%s' "$GAS_STAGE_CLASPRC_JSON" > "$HOME/.clasprc.json"
unset GAS_STAGE_CLASPRC_JSON
cd "$WORK"
if ! clasp --json list-scripts > "$HOME/list.json" 2>"$HOME/err"; then echo 'RECEIPT_DISCOVERY_LIST_FAILED'; exit 1; fi
node -e 'const fs=require("fs"),a=JSON.parse(fs.readFileSync(process.argv[1])).filter(x=>x.name==="全力☆スマッシュ 領収書専用補助GAS（独立検証20261124）");if(a.length!==1||!(/^[A-Za-z0-9_-]{30,150}$/).test(a[0].id)||[process.env.GAS_STAGE_SCRIPT_ID,process.env.GAS_STAGE_DEPLOYMENT_ID].includes(a[0].id))process.exit(1);fs.writeFileSync(".clasp.json",JSON.stringify({scriptId:a[0].id,rootDir:"."}));' "$HOME/list.json" 2>/dev/null
if ! clasp --json list-deployments > "$HOME/deployments.json" 2>"$HOME/err"; then echo 'RECEIPT_DISCOVERY_DEPLOYMENTS_FAILED'; exit 1; fi
node -e 'const fs=require("fs"),v=JSON.parse(fs.readFileSync(process.argv[1])).filter(x=>Number.isInteger(x.versionNumber)&&x.versionNumber>0);if(v.length!==1||v[0].description!=="native-stage-receipt-v1"||!(/^[A-Za-z0-9_-]{30,180}$/).test(v[0].deploymentId)||[process.env.GAS_STAGE_SCRIPT_ID,process.env.GAS_STAGE_DEPLOYMENT_ID].includes(v[0].deploymentId))process.exit(1);fs.writeFileSync(process.env.HOME+"/version",String(v[0].versionNumber));fs.writeFileSync(process.env.HOME+"/deployment",v[0].deploymentId);' "$HOME/deployments.json" 2>/dev/null
verify_files(){
 node -e 'const fs=require("fs"),assert=require("assert/strict"),root=process.env.GITHUB_WORKSPACE+"/gas-native-receipt-stage/",needle="__RECEIPT_BOOTSTRAP_COMMITMENT__";try{const src=fs.readFileSync(root+"Code.gs","utf8");assert.equal(src.split(needle).length,2);assert.deepEqual(fs.readdirSync(".").filter(x=>!x.startsWith(".")).sort(),["Code.js","appsscript.json"]);assert.equal(fs.readFileSync("Code.js","utf8").trim(),src.replace(needle,process.env.RECEIPT_BOOTSTRAP_COMMITMENT).trim());assert.deepEqual(JSON.parse(fs.readFileSync("appsscript.json")),JSON.parse(fs.readFileSync(root+"appsscript.json")));}catch{process.exit(1)}'
}
if ! clasp pull > "$HOME/pull.log" 2>"$HOME/err" || ! verify_files; then echo 'RECEIPT_DISCOVERY_HEAD_DRIFT'; exit 1; fi
if ! clasp pull --versionNumber "$(cat "$HOME/version")" > "$HOME/pull.log" 2>"$HOME/err" || ! verify_files; then echo 'RECEIPT_DISCOVERY_VERSION_DRIFT'; exit 1; fi
node "$GITHUB_WORKSPACE/scripts/native-receipt-deployment-capsule.cjs" seal "$HOME/deployment"
echo 'RECEIPT_DISCOVERY_VERIFIED: exact dedicated deployment, read only'
