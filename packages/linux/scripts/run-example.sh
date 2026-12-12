#!/usr/bin/env bash
# Builds the Linux example app, starts stripe listen and the web package's sample server it wraps, and stops both when the window closes.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
web="$root/../web"
export PATH="$HOME/.cargo/bin:$PATH"
port=8787
# The Stripe sandbox's project name (packages/web/README.md "Stripe sandbox").
stripe_project="${STRIPE_PROJECT_NAME:-openiap-poc}"
logs="$root/Example/target/logs"

[ -f "$web/.env.local" ] || { echo 'packages/web/.env.local is missing; see packages/web/README.md "Stripe sandbox".'; exit 1; }
for tool in node stripe cargo curl; do command -v "$tool" >/dev/null || { echo "Not on PATH: $tool. See README \"Run it\"."; exit 1; }; done

echo 'Building the example app...'
cargo build --manifest-path "$root/Example/Cargo.toml"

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
stripe listen --project-name "$stripe_project" --forward-to "localhost:$port/v1/webhooks/stripe" \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,subscription_schedule.updated,subscription_schedule.released,subscription_schedule.completed,subscription_schedule.canceled,charge.refunded,charge.dispute.created,charge.dispute.closed \
  >"$logs/stripe.log" 2>&1 & pids+=($!)

echo "Starting the web package's sample server on http://localhost:$port ..."
(cd "$web" && SANDBOX_RENEWAL=1 exec node --env-file-if-exists=.env.local src/server/main.ts) & server=$!; pids+=("$server")
for _ in $(seq 60); do curl -fs -m 2 "http://localhost:$port/v1/products" >/dev/null && break; sleep 0.5; done
kill -0 "$server" 2>/dev/null || { echo 'The sample server exited; see the output above.'; exit 1; }

echo 'Opening the Linux example. Close its window to stop.'
# WebKitGTK under WSLg renders blank without the DMA-BUF switch.
[ -n "${WSL_DISTRO_NAME:-}" ] && export WEBKIT_DISABLE_DMABUF_RENDERER=1
SERVER_URL="http://localhost:$port" "$root/Example/target/debug/openiap-linux-example"
