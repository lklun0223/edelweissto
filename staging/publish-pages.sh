#!/usr/bin/env bash
set -euo pipefail

[[ ${STAGING_REPOSITORY:-} =~ ^([a-zA-Z0-9-]+)/edelweissto-preview$ ]] ||
  { echo 'Set WORKIE_STAGING_REPOSITORY to a separate OWNER/edelweissto-preview.' >&2; exit 1; }
owner=${BASH_REMATCH[1],,}
if [[ "$owner" == lklun0223 ]]; then
  echo 'Staging requires a GitHub Pages origin separate from lklun0223.github.io.' >&2
  exit 1
fi
: "${GH_TOKEN:?Configure WORKIE_STAGING_TOKEN for the target repository.}"
[[ -f .workie-staging/.nojekyll && -f .workie-staging/index.html ]]

pages_url="https://${owner}.github.io/edelweissto-preview/"
actual=$(gh api "repos/$STAGING_REPOSITORY/pages" --jq '[.html_url, .build_type, .source.branch, .source.path, (.cname // "")] | join("|")')
if [[ "$actual" != "${pages_url}|legacy|main|/|" ]]; then
  echo "Expected $pages_url to deploy from target main / with no custom domain." >&2
  exit 1
fi
[[ $(gh api "repos/$STAGING_REPOSITORY" --jq '.private') == false ]]

target=$(mktemp -d)
git -c 'credential.helper=' -c 'credential.helper=!gh auth git-credential' clone --quiet --single-branch   --branch main "https://github.com/$STAGING_REPOSITORY.git" "$target"
# Only replace tracked staging content in the dedicated, freshly cloned repository.
git -C "$target" rm -q -r --ignore-unmatch .
cp -R .workie-staging/. "$target/"
printf '%s\n' "$(git rev-parse HEAD)" > "$target/workie-source.txt"
git -C "$target" add -A
if ! git -C "$target" diff --cached --quiet; then
  git -C "$target" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit -qm "Deploy Workie $(git rev-parse --short HEAD)"
  git -C "$target" -c 'credential.helper=' -c 'credential.helper=!gh auth git-credential' push origin HEAD:refs/heads/main
fi
printf 'Pages deployment target: %s\n' "$pages_url"
