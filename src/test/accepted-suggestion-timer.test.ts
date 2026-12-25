import { afterEach, describe, expect, it, vi } from "vitest";
import { scheduleAcceptedSuggestionRemoval } from "@/data/accepted-suggestion-timer";

describe("accepted suggestion visibility", () => {
  afterEach(() => vi.useRealTimers());

  it("keeps confirmation for five seconds, then removes only that accepted suggestion", () => {
    vi.useFakeTimers();
    const remove = vi.fn();
    scheduleAcceptedSuggestionRemoval(["suggestion-a"], remove);

    vi.advanceTimersByTime(4999);
    expect(remove).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(remove).toHaveBeenCalledWith(["suggestion-a"]);
  });
});
