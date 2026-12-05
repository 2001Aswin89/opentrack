// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommandsProvider } from "@/lib/commands/commands";

import { SearchField } from "./search-field";

/** The URL is slow to change, as on a busy device: the test decides when `value` catches up. */
function setup() {
  const onChange = vi.fn();
  const view = (value: string) => (
    <CommandsProvider>
      <SearchField value={value} onChange={onChange} />
    </CommandsProvider>
  );
  const { rerender } = render(view(""));
  return {
    onChange,
    urlBecomes: (value: string) => rerender(view(value)),
    field: () => screen.getByRole<HTMLInputElement>("searchbox"),
    user: userEvent.setup(),
  };
}

describe("SearchField", () => {
  afterEach(cleanup);

  it("S15-04 an update coming back late never undoes newer typing", async () => {
    const { onChange, urlBecomes, field, user } = setup();
    await user.type(field(), "Sample t");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("Sample t"));
    await user.type(field(), "ask 4");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("Sample task 4"));
    await user.type(field(), "999");

    urlBecomes("Sample t");
    expect(field().value).toBe("Sample task 4999");
    urlBecomes("Sample task 4");
    expect(field().value).toBe("Sample task 4999");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("Sample task 4999"));
  });

  it("S15-04 a change from outside still resets the field", async () => {
    const { onChange, urlBecomes, field, user } = setup();
    await user.type(field(), "invoice");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("invoice"));
    urlBecomes("invoice");

    urlBecomes("");
    expect(field().value).toBe("");
    urlBecomes("design");
    expect(field().value).toBe("design");
  });
});
