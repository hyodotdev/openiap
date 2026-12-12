#!/usr/bin/env bash
# Starts stripe listen and the sample server, then opens the web example in the default browser; Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.bun/bin:$PATH"
port=8787
logs=.data/logs
project="${STRIPE_PROJECT_NAME:-openiap-poc}"

[ -f .env.local ] || { echo 'packages/web/.env.local is missing; see README "Stripe sandbox".'; exit 1; }
for tool in node stripe curl; do command -v "$tool" >/dev/null || { echo "Not on PATH: $tool. See README \"Run it\"."; exit 1; }; done

mkdir -p "$logs"
# Frees the port from an earlier run without fetching anything.
if command -v fuser >/dev/null; then
  fuser -k "$port/tcp" >/dev/null 2>&1 || true
elif command -v lsof >/dev/null; then
  lsof -ti "tcp:$port" -sTCP:LISTEN | xargs -r kill 2>/dev/null || true
fi
pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; echo 'Stopped stripe listen and the sample server.'; }
trap cleanup EXIT

echo "Starting stripe listen (log: $logs/stripe.log)..."
stripe listen --project-name "$project" --forward-to "localhost:$port/v1/webhooks/stripe" \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,subscription_schedule.updated,subscription_schedule.released,subscription_schedule.completed,subscription_schedule.canceled,charge.refunded,charge.dispute.created,charge.dispute.closed \
  >"$logs/stripe.log" 2>&1 & pids+=($!)

echo "Starting the sample server on http://localhost:$port ..."
SANDBOX_RENEWAL=1 node --env-file-if-exists=.env.local src/server/main.ts & server=$!; pids+=("$server")
for _ in $(seq 60); do curl -fs -m 2 "http://localhost:$port/v1/products" >/dev/null && break; sleep 0.5; done
kill -0 "$server" 2>/dev/null || { echo 'The sample server exited; see the output above.'; exit 1; }

url="http://localhost:$port/?account=dev-account"
if [ "$(uname)" = Darwin ]; then open "$url"; else xdg-open "$url"; fi
echo 'Opened the web example. Press Ctrl+C to stop.'
wait "$server"
