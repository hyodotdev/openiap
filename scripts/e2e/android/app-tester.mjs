// Amazon App Tester's "Manage Transactions" screen: read the simulated
// purchases, cancel a subscription (App Tester is the store's subscription
// management UI under test), and delete rows a run created so the tester
// account returns to its state before the run.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const APP_TESTER = "com.amazon.sdktestclient";
const MAX_PAGES = 60;
const FIELDS = {
  item_type: "type",
  sku: "sku",
  receipt_id: "receipt",
  status: "status",
  purchase_date: "date",
};

/** Transaction rows in a dump, top to bottom, each with its own Cancel/Delete button when on screen. */
export function parseAppTesterTransactions(nodes) {
  const relevant = nodes
    .filter(
      (node) =>
        node.pkg === APP_TESTER &&
        (FIELDS[node.id] ||
          node.id === "cancel_button" ||
          node.id === "delete_button"),
    )
    .sort((a, b) => a.bounds.y1 - b.bounds.y1 || a.bounds.x1 - b.bounds.x1);
  const rows = [];
  let row = null;
  for (const node of relevant) {
    if (node.id === "item_type") {
      row = { type: node.text };
      rows.push(row);
    } else if (!row) {
      // The top row is cut off; its fields belong to no complete row.
    } else if (node.id === "cancel_button") {
      row.cancel = node;
    } else if (node.id === "delete_button") {
      row.delete = node;
    } else {
      row[FIELDS[node.id]] = node.text;
    }
  }
  return rows.filter((entry) => entry.sku);
}

/** Whether the screen shows the section that follows Manage Transactions, so no row is left below. */
function showsListEnd(nodes) {
  const last = nodes.findLast(({ id }) =>
    /^(transaction_list|refresh_button)$/.test(id),
  );
  return nodes.some(
    (node) =>
      node.id === "accordiontitle_textview" && node.bounds.y1 >= last.bounds.y2,
  );
}

export class AppTester {
  constructor(device, log = () => {}, wait = sleep) {
    this.device = device;
    this.log = log;
    this.wait = wait;
  }

  async findText(pattern) {
    return (await this.device.nodes()).find(
      (node) => node.pkg === APP_TESTER && pattern.test(node.text),
    );
  }

  /** Opens Manage Transactions with a fresh list, starting from the App Tester home screen. */
  async open() {
    const { device } = this;
    device.wake();
    device.shell(`am force-stop ${APP_TESTER}`, { allowFailure: true });
    device.shell(
      `monkey -p ${APP_TESTER} -c android.intent.category.LAUNCHER 1`,
      { allowFailure: true },
    );
    await this.wait(2500);
    const api = await this.findText(/^Appstore SDK API/);
    if (!api)
      throw new Error('App Tester home has no "Appstore SDK API\'s" entry');
    device.tap(api);
    await this.wait(1500);
    if (!(await this.findText(/^Refresh$/))) {
      const manage = await this.findText(/Manage Transactions/);
      if (!manage)
        throw new Error("App Tester has no Manage Transactions section");
      device.tap(manage);
      await this.wait(1500);
    }
    const refresh = await this.findText(/^Refresh$/);
    if (!refresh)
      throw new Error("App Tester Manage Transactions shows no Refresh button");
    device.tap(refresh);
    await this.wait(1500);
  }

  scrollDown() {
    const { device } = this;
    const { width, height } = device.displaySize();
    device.swipe(
      Math.round(width / 2),
      Math.round(height * 0.8),
      Math.round(width / 2),
      Math.round(height * 0.35),
      500,
    );
  }

  /** Every transaction row, read by scrolling to the end of the list; throws rather than return part of it. */
  async transactions() {
    await this.open();
    const byReceipt = new Map();
    const seen = new Set();
    let position = null;
    let unchanged = 0;
    let ended = false;
    for (let page = 0; page < MAX_PAGES && unchanged < 2; page += 1) {
      const nodes = (await this.device.nodes()).filter(
        (node) => node.pkg === APP_TESTER,
      );
      if (
        !nodes.some(({ id }) => /^(transaction_list|refresh_button)$/.test(id))
      )
        throw new Error("App Tester left Manage Transactions while reading it");
      for (const row of parseAppTesterTransactions(nodes)) {
        if (row.receipt) seen.add(row.receipt);
        if (row.receipt && row.status)
          byReceipt.set(row.receipt, {
            type: row.type,
            sku: row.sku,
            receipt: row.receipt,
            status: row.status,
            date: row.date,
          });
      }
      ended = showsListEnd(nodes);
      // Read on until the screen stops moving, so rows still loading are not missed.
      const now = JSON.stringify(
        nodes.map(({ id, text, bounds }) => [id, text, bounds]),
      );
      unchanged = now === position ? unchanged + 1 : 0;
      position = now;
      this.scrollDown();
      await this.wait(700);
    }
    if (unchanged < 2)
      throw new Error(
        `App Tester's list did not end within ${MAX_PAGES} pages; delete old transactions first`,
      );
    if (!ended)
      throw new Error(
        "App Tester stopped scrolling before the end of its list",
      );
    if (seen.size !== byReceipt.size)
      throw new Error("App Tester showed a transaction without its status");
    return [...byReceipt.values()];
  }

  /** App Tester's confirmation button, or undefined when it does not ask within about 5 s. */
  async confirmation() {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await this.wait(1000);
      // Only a dialog's own button counts: another row's Delete must never be mistaken for a confirmation.
      const button = (await this.device.nodes()).find(
        (node) =>
          node.pkg === APP_TESTER &&
          (node.id === "button1" ||
            (/^(ok|yes|confirm)$/i.test(node.text) &&
              !node.id.endsWith("_button"))),
      );
      if (button) return button;
    }
    return undefined;
  }

  /** Taps the row's Cancel or Delete button; true only when a fresh list shows it took effect. */
  async act(receipt, action) {
    await this.open();
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const row = parseAppTesterTransactions(await this.device.nodes()).find(
        (entry) => entry.receipt === receipt,
      );
      const button = row?.[action];
      if (button) {
        this.log(`App Tester: ${action} ${row.sku} (${row.status})`);
        this.device.tap(button);
        const confirm = await this.confirmation();
        if (confirm) {
          this.device.tap(confirm);
          await this.wait(1500);
        }
        const after = (await this.transactions()).find(
          (entry) => entry.receipt === receipt,
        );
        return action === "delete"
          ? !after
          : /CANCEL/i.test(after?.status ?? "");
      }
      // A cancelled subscription row never gets Cancel or Delete buttons.
      if (row && !button && /CANCEL/i.test(row.status ?? "")) return false;
      this.scrollDown();
      await this.wait(700);
    }
    return false;
  }

  close() {
    this.device.shell(`am force-stop ${APP_TESTER}`, { allowFailure: true });
  }
}
