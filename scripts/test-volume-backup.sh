#!/bin/bash
# Offline failure-injection test. Docker commands are replaced by local fixtures.
set -euo pipefail
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
mkdir -p "$root"/{deploy,fixture,backups}
cp deploy/backup.sh "$root/deploy/"
cd "$root"
echo example >fixture/users.json
docker() {
  case "$1" in
    compose) echo app-id ;;
    inspect) echo "${MOUNT-volume}" ;;
    exec)
      if [[ $3 == du ]]; then echo '1024 /app/data'; return; fi
      [[ $3 == tar ]] || return 2
      tar -cf - -C fixture .
      if [[ ${FAIL-} == yes ]]; then return 1; fi ;;
    *) return 1 ;;
  esac
}
df() { echo blocks; echo "dev 9999999 1 ${FREE-9999998} 10% /"; }
flock() { [[ ${BUSY-} != yes ]]; }
export -f docker df flock
for n in {01..14}; do touch "backups/data-2001-01-$n.tgz"; done
bash deploy/backup.sh
archive="backups/data-$(date +%F).tgz"
[[ $(tar -xOzf "$archive" ./users.json) == example ]]
[[ ! -e backups/data-2001-01-01.tgz && -f backups/data-2001-01-02.tgz ]]
cp "$archive" previous
reject() {
  if env "$@" bash deploy/backup.sh; then echo 'Expected refusal' >&2; exit 1; fi
  cmp previous "$archive"
  [[ -z $(find backups -name '.pending.*') ]]
}
echo changed >fixture/users.json
reject FAIL=yes
reject FREE=10
reject MOUNT=
reject BUSY=yes
: >fixture/users.json
reject
echo 'Backup restore, rotation and failures passed'
