// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const authState = {
  profile: null,
  error: null as string | null,
  isConfigured: true,
  signInWithGoogle: vi.fn(),
  grantDiagnosticAccess: vi.fn(),
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => authState,
}));

import Login from "@/pages/Login";

afterEach(() => {
  cleanup();
});

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<div>Dashboard page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("parent login", () => {
  it("asks for the child's email and lets returning parents leave it blank", () => {
    authState.signInWithGoogle.mockReset();
    renderLogin();
    fireEvent.click(screen.getByRole("radio", { name: "Parent" }));
    expect(screen.getByLabelText("Child's email, first visit only")).toBeTruthy();
    expect(screen.getByPlaceholderText("child@email.com")).toBeTruthy();
    expect(screen.getByText(/Do not enter your own email/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Sign in with Google" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("starts a returning parent sign-in when the child email is blank", async () => {
    authState.signInWithGoogle.mockReset();
    authState.signInWithGoogle.mockResolvedValue(undefined);
    renderLogin();
    fireEvent.click(screen.getByRole("radio", { name: "Parent" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
    expect(authState.signInWithGoogle).toHaveBeenCalledWith({ returning: true });
  });

  it("sends the child's email on a first parent visit", async () => {
    authState.signInWithGoogle.mockReset();
    authState.signInWithGoogle.mockResolvedValue(undefined);
    renderLogin();
    fireEvent.click(screen.getByRole("radio", { name: "Parent" }));
    fireEvent.change(screen.getByLabelText("Child's email, first visit only"), {
      target: { value: "child@email.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
    expect(authState.signInWithGoogle).toHaveBeenCalledWith({
      studentEmail: "child@email.com",
    });
  });
});
