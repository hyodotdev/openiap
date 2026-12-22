/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  products: [] as Array<Record<string, unknown>>,
  upsert: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useOutletContext: () => ({
    project: { _id: "projects_test", name: "Martie", slug: "martie" },
    canEdit: true,
  }),
}));

vi.mock("convex/react", () => ({
  useAction: () => vi.fn(),
  useMutation: (reference: string) =>
    reference === "products.upsertProduct" ? mocks.upsert : vi.fn(),
  useQuery: (reference: string) =>
    reference === "products.listProducts"
      ? mocks.products
      : reference === "products.listPayloadSummaries"
        ? []
        : null,
}));

vi.mock("@/convex", () => ({
  api: {
    products: {
      query: {
        listProducts: "products.listProducts",
        listProductClientPayloadSummaries: "products.listPayloadSummaries",
      },
      mutation: {
        upsertProduct: "products.upsertProduct",
        setProductState: "products.setProductState",
        deleteProduct: "products.deleteProduct",
      },
      jobs: {},
      asc: {},
    },
  },
}));

vi.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mocks.toastError(...args) },
}));

import ProjectProducts from "./products";

function fill(placeholder: string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value },
  });
}

describe("ProjectProducts editor", () => {
  beforeEach(() => {
    mocks.products = [
      {
        _id: "products_yearly",
        productId: "com.example.yearly",
        platform: "IOS",
        type: "Subscription",
        title: "Yearly",
        state: "Active",
        billingPeriod: "P1Y",
        updatedAt: 1,
      },
    ];
    mocks.upsert.mockReset().mockResolvedValue(undefined);
    mocks.toastError.mockReset();
  });
  afterEach(cleanup);

  function editYearly() {
    render(<ProjectProducts />);
    fill("com.example.premium", "com.example.yearly");
    fill("Premium Monthly", "Yearly");
    fill("Premium", "group");
  }
  const save = () =>
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));

  it("keeps a stored billing period the operator did not change", async () => {
    editYearly();
    save();
    await waitFor(() => expect(mocks.upsert).toHaveBeenCalledTimes(1));
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({
      productId: "com.example.yearly",
      billingPeriod: "P1Y",
    });
  });

  it("keeps the type of a product the store already has", async () => {
    mocks.products = [
      { ...mocks.products[0], type: "Consumable", storeRef: "123" },
    ];
    render(<ProjectProducts />);
    fill("com.example.premium", " com.example.yearly ");
    fill("Premium Monthly", "Coins");
    save();
    await waitFor(() => expect(mocks.upsert).toHaveBeenCalledTimes(1));
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({
      productId: "com.example.yearly",
      type: "Consumable",
    });
  });

  it("lets the operator mark an imported Play product consumable", async () => {
    mocks.products = [
      {
        ...mocks.products[0],
        platform: "Android",
        type: "NonConsumable",
        storeRef: "coins",
      },
    ];
    render(<ProjectProducts />);
    fireEvent.change(screen.getByDisplayValue("iOS"), {
      target: { value: "Android" },
    });
    fill("com.example.premium", "com.example.yearly");
    fill("Premium Monthly", "Coins");
    const type = screen.getByDisplayValue("Non-consumable");
    expect(within(type).queryByText("Subscription")).toBeNull();
    fireEvent.change(type, { target: { value: "Consumable" } });
    save();
    await waitFor(() => expect(mocks.upsert).toHaveBeenCalledTimes(1));
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({ type: "Consumable" });
  });

  it("rejects a price it cannot read instead of dropping it", () => {
    editYearly();
    fill("9.99", "9,99");
    save();
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith(
      expect.stringContaining("9.99"),
    );
  });
});
