import { afterEach, describe, expect, it, vi } from "vitest";
import { emailEnabled, renderEmail, sendEmail } from "./email";

const on = () => {
  vi.stubEnv("BREVO_API_KEY", "key");
  vi.stubEnv("EMAIL_FROM", "forum@example.com");
};
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("email", () => {
  it("needs both settings", () => {
    vi.stubEnv("BREVO_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "");
    expect(emailEnabled()).toBe(false);
    on();
    expect(emailEnabled()).toBe(true);
  });

  it("escapes what people typed and keeps the link in both versions", () => {
    const { html, text } = renderEmail({ lines: ['Hi <img src=x onerror="a">.'], button: { label: "Open", href: "https://example.com/reset?token=a&b=c" } });
    expect(html).not.toContain("<img");
    expect(html).toContain("https://example.com/reset?token=a&#38;b=c");
    expect(text).toContain("https://example.com/reset?token=a&b=c");
  });

  it("passes on why the service refused", async () => {
    on();
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ message: "Key not found" }), { status: 401 }));
    await expect(sendEmail({ to: "a@example.com", subject: "s", lines: [] })).rejects.toThrow("Brevo refused the email (401: Key not found)");
  });
});
