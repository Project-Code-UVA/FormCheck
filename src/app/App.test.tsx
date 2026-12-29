import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("application shell", () => {
  it("introduces the squat MVP without claiming analysis is available", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Better form starts with better feedback.",
      }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Squat form" })).toBeTruthy();
    expect(screen.getByText(/not connected yet/i)).toBeTruthy();
  });
});
