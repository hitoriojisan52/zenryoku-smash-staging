#!/usr/bin/env bash
# Standalone helper only. One approved creation, never retry unknown results.
set -Eeuo pipefail
umask 077
export HOME="$RUNNER_TEMP/receipt-helper-home"
WORK="$RUNNER_TEMP/receipt-helper-work"
TITLE='全力☆スマッシュ 領収書専用補助GAS（独立検証20261124）'
test "$GITHUB_REF" = refs/heads/main
test "$GITHUB_RUN_ATTEMPT" = 1
test "$RECEIPT_HELPER_ACTION" = 'approved-create-receipt-helper-20261124'
test "$(git -C "$GITHUB_WORKSPACE" rev-parse HEAD)" = "$GITHUB_SHA"
test "$(git -C "$GITHUB_WORKSPACE" ls-remote origin refs/heads/main | cut -f1)" = "$GITHUB_SHA"
test -n "$GAS_STAGE_CLASPRC_JSON"
test -n "$GAS_STAGE_SCRIPT_ID"
test -n "$GAS_STAGE_DEPLOYMENT_ID"
[[ "$RECEIPT_BOOTSTRAP_COMMITMENT" =~ ^[a-f0-9]{64}$ ]]
test ! -e "$HOME" && test ! -e "$WORK"
mkdir -m 700 "$HOME" "$WORK"
trap 'rm -rf "$HOME" "$WORK"' EXIT
printf '%s' "$GAS_STAGE_CLASPRC_JSON" > "$HOME/.clasprc.json"
unset GAS_STAGE_CLASPRC_JSON
node -e 'try{JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))}catch{process.exit(1)}' "$HOME/.clasprc.json" 2>/dev/null
export TITLE
cd "$WORK"
# No existing project or parent ID is used as the target.
if ! clasp --json list-scripts > "$HOME/list.json" 2>"$HOME/err"; then
 echo 'RECEIPT_HELPER_READONLY_LIST_FAILED (no creation attempted)'; exit 1
fi
node -e 'const v=JSON.parse(require("fs").readFileSync(process.argv[1]));if(!Array.isArray(v)||v.some(x=>!x.id||!x.name)||v.some(x=>x.name===process.env.TITLE)){console.error("RECEIPT_HELPER_EXISTING_OR_INVALID_INVENTORY_NO_GO");process.exit(1)}' "$HOME/list.json" 2>/dev/null
echo 'RECEIPT_HELPER_CREATE_START (do not retry if result unknown)'
if ! clasp --json create-script --type standalone --title "$TITLE" > "$HOME/create.json" 2>"$HOME/err"; then
 echo 'RECEIPT_HELPER_CREATE_UNKNOWN (read-only reconciliation required)'; exit 1
fi
node -e 'const fs=require("fs"),x=JSON.parse(fs.readFileSync(".clasp.json")),y=JSON.parse(fs.readFileSync(process.argv[1]));if(!/^[A-Za-z0-9_-]{30,150}$/.test(x.scriptId)||x.scriptId!==y.scriptId||x.parentId||y.parentId||x.scriptId===process.env.GAS_STAGE_SCRIPT_ID||x.scriptId===process.env.GAS_STAGE_DEPLOYMENT_ID)process.exit(1)' "$HOME/create.json"
echo 'RECEIPT_HELPER_CREATED (new standalone project only)'
# Prove the newly created target has only the default files.
node -e 'const fs=require("fs");const files=fs.readdirSync(".").filter(x=>!x.startsWith("."));if(!files.includes("appsscript.json")||files.some(x=>!["appsscript.json","Code.js","Code.gs"].includes(x)))process.exit(1);for(const f of files.filter(x=>x!=="appsscript.json")){const s=fs.readFileSync(f,"utf8").trim();if(s&&!/^function\s+myFunction\s*\(\s*\)\s*\{\s*\}$/.test(s))process.exit(1);fs.unlinkSync(f)}'
node -e 'const fs=require("fs"),root=process.env.GITHUB_WORKSPACE+"/gas-native-receipt-stage/";const src=fs.readFileSync(root+"Code.gs","utf8"),needle="__RECEIPT_BOOTSTRAP_COMMITMENT__";if(src.split(needle).length!==2)process.exit(1);fs.writeFileSync("Code.js",src.replace(needle,process.env.RECEIPT_BOOTSTRAP_COMMITMENT));fs.copyFileSync(root+"appsscript.json","appsscript.json");fs.copyFileSync("Code.js",process.env.HOME+"/expected.js")'
if ! clasp push --force > "$HOME/push.log" 2>"$HOME/err"; then
 echo 'RECEIPT_HELPER_PUSH_UNKNOWN (new project exists; do not create again)'; exit 1
fi
if ! clasp pull > "$HOME/pull.log" 2>"$HOME/err"; then echo 'RECEIPT_HELPER_READBACK_FAILED'; exit 1; fi
node -e 'const fs=require("fs"),assert=require("assert/strict"),root=process.env.GITHUB_WORKSPACE+"/gas-native-receipt-stage/";assert.equal(fs.readFileSync("Code.js","utf8").trim(),fs.readFileSync(process.env.HOME+"/expected.js","utf8").trim());assert.deepEqual(JSON.parse(fs.readFileSync("appsscript.json")),JSON.parse(fs.readFileSync(root+"appsscript.json")));'
echo 'RECEIPT_HELPER_SOURCE_VERIFIED'
# Initially deploy only the locked helper. No Drive file operation or key is possible.
if ! clasp --json create-deployment --description 'native-stage-receipt-v1' > "$HOME/deploy.json" 2>"$HOME/err"; then
 echo 'RECEIPT_HELPER_DEPLOY_UNKNOWN (read-only reconciliation required; do not recreate)'; exit 1
fi
node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1]));if(!/^[A-Za-z0-9_-]{30,200}$/.test(x.deploymentId)||x.deploymentId===process.env.GAS_STAGE_DEPLOYMENT_ID||x.description!=="native-stage-receipt-v1"||!Number.isInteger(x.versionNumber))process.exit(1)' "$HOME/deploy.json"
echo 'RECEIPT_HELPER_DEPLOYED_LOCKED (owner authorization and key initialization pending)'
