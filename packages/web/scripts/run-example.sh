#!/usr/bin/env bash
# Starts stripe listen and the sample server, then opens the web example in the default browser; Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.bun/bin:$PATH"
logs=.data/logs
project="${STRIPE_PROJECT_NAME:-openiap-poc}"

[ -f .env.local ] || { echo 'packages/web/.env.local is missing; see README "Stripe sandbox".'; exit 1; }
for tool in node stripe curl; do command -v "$tool" >/dev/null || { echo "Not on PATH: $tool. See README \"Run it\"."; exit 1; }; done
# The server and everything pointed at it use one port, also when .env.local changes it.
port="$(node "--env-file-if-exists=.env.local" -p 'process.env.PORT || 8787')"
export PORT="$port" PUBLIC_URL="http://localhost:$port"
if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
  echo "Port $port is in use; stop the process that listens on it, or set another PORT in packages/web/.env.local."
  exit 1
fi

mkdir -p "$logs"
pids=()
cleanup() { kill "${pids[@]}" 2>/dev/null || true; echo 'Stopped stripe listen and the sample server.'; }
trap cleanup EXIT

echo "Starting stripe listen (log: $logs/stripe.log)..."
stripe listen --project-name "$project" --forward-to "localhost:$port/v1/webhooks/stripe" \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,subscription_schedule.updated,subscription_schedule.released,subscription_schedule.completed,subscription_schedule.canceled,charge.refunded,charge.dispute.created,charge.dispute.closed \
  >"$logs/stripe.log" 2>&1 & stripe=$!; pids+=("$stripe")

echo "Starting the sample server on http://localhost:$port ..."
SANDBOX_RENEWAL=1 node --env-file-if-exists=.env.local src/server/main.ts & server=$!; pids+=("$server")
ready=
for _ in $(seq 60); do
  kill -0 "$server" 2>/dev/null || break
  if curl -fs -m 2 "http://localhost:$port/v1/products" >/dev/null; then ready=1; break; fi
  sleep 0.5
done
[ -n "$ready" ] || { echo "The sample server did not answer on port $port; see the output above."; exit 1; }
# Purchases also settle without webhooks, which would hide a missing listener until a refund or dispute.
listening=
for _ in $(seq 60); do
  if grep -q 'Ready!' "$logs/stripe.log"; then listening=1; break; fi
  kill -0 "$stripe" 2>/dev/null || break
  sleep 0.5
done
[ -n "$listening" ] || { echo "stripe listen did not become ready; see $logs/stripe.log."; exit 1; }

url="http://localhost:$port/?account=dev-account"
if [ "$(uname)" = Darwin ]; then open "$url"; else xdg-open "$url"; fi
echo 'Opened the web example. Press Ctrl+C to stop.'
while kill -0 "$server" 2>/dev/null && kill -0 "$stripe" 2>/dev/null; do sleep 1; done
kill -0 "$stripe" 2>/dev/null || { echo "stripe listen stopped; see $logs/stripe.log."; exit 1; }
