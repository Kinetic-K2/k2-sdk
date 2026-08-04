#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
INTERNAL_PATTERN='control'"-tower"'|kine'"-plane"'|kine'"-k2"'|vault'"-vm"'|defi'"-ops"'|k2'"-liquidation-engine"'|cock'"pit"'|kuu'"hex"'|han'"nu"'|ei'"no6?"'|krist'"ine"'|lind'"say"'|vol'"ta"'|yubi'"key"'|Working'"Man"'|/Us'"ers/"'|~/'"Development"'|~/'"Secure"'|(^|[^+])ssh'"://"'|\.'"omp"'|buzz\.'"|pl"'ane([^[:alnum:]_]|$)|10\.'"0\.2\."'|Tail'"scale"'|tail'"net"
SECRET_PATTERN='S'"B[A-Z0-9]{54}"
KEY_PATTERN='-----'"BEGIN"

run_gate() {
  pattern=$1
  grep_options=$2
  set +e
  grep "$grep_options" \
    --exclude-dir=.git \
    --exclude-dir=node_modules \
    --exclude-dir=dist \
    --exclude=privacy-gate.sh \
    -e "$pattern" "$ROOT"
  status=$?
  set -e
  case "$status" in
    0)
      echo "Privacy gate failed." >&2
      exit 1
      ;;
    1)
      ;;
    *)
      echo "Privacy gate could not scan the repository." >&2
      exit "$status"
      ;;
  esac
}

run_gate "$INTERNAL_PATTERN" -rniE
run_gate "$SECRET_PATTERN" -rnE
run_gate "$KEY_PATTERN" -rnE
echo "Privacy gate passed."
