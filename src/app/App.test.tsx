import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigationType } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "./App";

const homeHeading = "Better form starts with better feedback.";
const squatHeading = "Side-view bodyweight squat";

function LocationProbe() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  return (
    <output data-testid="location">{`${navigationType} ${pathname}`}</output>
  );
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  );
}

const currentLocation = () => screen.getByTestId("location").textContent;

const pageHeading = (name: string) =>
  screen.queryByRole("heading", { level: 1, name });

describe("homepage", () => {
  it("introduces the squat MVP without claiming analysis is available", () => {
    renderAt("/");

    expect(pageHeading(homeHeading)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Squat form" }).getAttribute("href"),
    ).toBe("/analysis/squat");
    expect(screen.getByText(/not connected yet/i)).toBeTruthy();
  });
});

describe("navigation", () => {
  it("opens the squat analysis page from the exercise card", () => {
    renderAt("/");

    fireEvent.click(screen.getByRole("link", { name: "Squat form" }));

    expect(currentLocation()).toBe("PUSH /analysis/squat");
    expect(pageHeading(squatHeading)).toBeTruthy();
    expect(pageHeading(homeHeading)).toBeNull();
    expect(document.title).toBe("Squat analysis · FormCheck");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it.each(["Back to home", "FormCheck home"])(
    "returns to the homepage using the %s link",
    (linkName) => {
      renderAt("/analysis/squat");

      fireEvent.click(screen.getByRole("link", { name: linkName }));

      expect(currentLocation()).toBe("PUSH /");
      expect(pageHeading(homeHeading)).toBeTruthy();
      expect(document.title).toBe("FormCheck");
    },
  );

  it("replaces an unknown route with the homepage", () => {
    renderAt("/analysis/unknown");

    expect(currentLocation()).toBe("REPLACE /");
    expect(pageHeading(homeHeading)).toBeTruthy();
  });
});

describe("squat analysis page", () => {
  it("explains camera setup and keeps starting disabled", () => {
    renderAt("/analysis/squat");

    expect(pageHeading(squatHeading)).toBeTruthy();
    expect(screen.getByText(/side-on to the camera/i)).toBeTruthy();
    expect(screen.getByText(/entire body/i)).toBeTruthy();
    expect(screen.getByText(/adequate lighting/i)).toBeTruthy();
    expect(screen.getByText(/camera preview will appear here/i)).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Start analysis" })
        .disabled,
    ).toBe(true);
  });
});
