#!/bin/sh
# Copies what the demo runs into ./vendor (git-ignored), from local checkouts; nothing here touches those repos:
#   - from the backstage app: the Clearance and Autopilot plugins (plugins/clearance/src, plugins/autopilot/src) and
#     the app's theme, brand marks and sidebar logo (packages/app/src/modules);
#   - from clearance-ui: the package source at the tag the backstage app pins (packages/app/package.json).
set -eu
BACKSTAGE=${BACKSTAGE:-../../../backstage}
UI=${CLEARANCE_UI:-../../../clearance-ui}
PIN=$(sed -n 's/.*"@jfillman\/clearance-ui": "jfillman\/clearance-ui#\([^"]*\)".*/\1/p' "$BACKSTAGE/packages/app/package.json" | head -1)
rm -rf vendor
mkdir -p vendor/plugins vendor/app vendor/clearance-ui
cp -r "$BACKSTAGE/plugins/clearance/src" vendor/plugins/clearance
cp -r "$BACKSTAGE/plugins/autopilot/src" vendor/plugins/autopilot
cp -r "$BACKSTAGE/packages/app/src/modules/brand" "$BACKSTAGE/packages/app/src/modules/theme" vendor/app/
cp "$BACKSTAGE/packages/app/src/modules/nav/LogoFull.tsx" "$BACKSTAGE/packages/app/src/modules/nav/LogoIcon.tsx" vendor/app/
sed -i.bak "s#'../brand/#'./brand/#" vendor/app/LogoFull.tsx vendor/app/LogoIcon.tsx && rm -f vendor/app/*.bak
if [ -n "$PIN" ] && git -C "$UI" rev-parse -q --verify "refs/tags/$PIN" >/dev/null; then
  git -C "$UI" archive "$PIN" src | tar -x -C vendor/clearance-ui
else
  echo "clearance-ui tag ${PIN:-?} not in $UI; using its working tree" >&2
  PIN="working tree"
  cp -r "$UI/src" vendor/clearance-ui/src
fi
find vendor -name '*.test.ts' -o -name '*.test.tsx' | xargs rm -f
{
  echo "backstage $(git -C "$BACKSTAGE" log -1 --format='%h (%cs)')"
  echo "clearance-ui $PIN"
} > vendor/VERSION
cat vendor/VERSION
