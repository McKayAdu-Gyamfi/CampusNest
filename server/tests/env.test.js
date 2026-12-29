import { spawnSync } from "node:child_process";
import { describe, it, expect } from "vitest";
import { validateEnv, parseOrigins, parseTrustProxy } from "../src/config/env.js";

const good = () => ({
  NODE_ENV: "production",
  CONVEX_URL: "https://example-deployment-123.convex.cloud",
  CONVEX_ADAPTER_SECRET: "a".repeat(10) + "Q9" + "z".repeat(24),
  BETTER_AUTH_SECRET: "b".repeat(8) + "K7" + "y".repeat(24),
  BETTER_AUTH_URL: "https://api.kayacampus.example",
  CORS_ORIGIN: "https://app.kayacampus.example",
  CLIENT_URL: "https://app.kayacampus.example",
  TRUST_PROXY: "1",
  COOKIE_DOMAIN: "kayacampus.example",
  PAYSTACK_SECRET_KEY: "sk_live_" + "c".repeat(30),
  SMTP_HOST: "smtp.mail.example",
  MAIL_FROM: "KayaCampus <no-reply@kayacampus.example>",
});

const without = (key) => {
  const env = good();
  delete env[key];
  return env;
};

describe("validateEnv (production)", () => {
  it("accepts a complete, correct production setup", () => {
    const { errors, warnings } = validateEnv(good());
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it.each([
    "CONVEX_URL",
    "CONVEX_ADAPTER_SECRET",
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "CORS_ORIGIN",
    "TRUST_PROXY",
    "PAYSTACK_SECRET_KEY",
  ])("refuses to start without %s", (key) => {
    const { errors } = validateEnv(without(key));
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(" ")).toContain(key);
  });

  it("refuses short or placeholder secrets", () => {
    const short = validateEnv({ ...good(), BETTER_AUTH_SECRET: "tooshort" });
    expect(short.errors.join(" ")).toContain("BETTER_AUTH_SECRET is too short");

    const placeholder = validateEnv({ ...good(), CONVEX_ADAPTER_SECRET: "changeme".padEnd(40, "x") });
    expect(placeholder.errors.join(" ")).toContain("CONVEX_ADAPTER_SECRET looks like a placeholder");
  });

  it("requires https where traffic is public", () => {
    expect(validateEnv({ ...good(), BETTER_AUTH_URL: "http://api.kayacampus.example" }).errors.join(" ")).toContain("BETTER_AUTH_URL must be an https");
    expect(validateEnv({ ...good(), CORS_ORIGIN: "http://app.kayacampus.example" }).errors.join(" ")).toContain("must be https");
    expect(validateEnv({ ...good(), CLIENT_URL: "http://app.kayacampus.example" }).errors.join(" ")).toContain("CLIENT_URL must be an https");
  });

  it("refuses wildcard, local and path-carrying origins", () => {
    expect(validateEnv({ ...good(), CORS_ORIGIN: "*" }).errors.join(" ")).toContain("not *");
    expect(validateEnv({ ...good(), CORS_ORIGIN: "https://localhost:5173" }).errors.join(" ")).toContain("local address");
    expect(validateEnv({ ...good(), CORS_ORIGIN: "https://app.kayacampus.example/app" }).errors.join(" ")).toContain("without a path");
  });

  it("accepts several origins", () => {
    const env = { ...good(), CORS_ORIGIN: "https://app.kayacampus.example, https://staging.kayacampus.example" };
    expect(validateEnv(env).errors).toEqual([]);
  });

  it("rejects a malformed TRUST_PROXY and accepts 0", () => {
    expect(validateEnv({ ...good(), TRUST_PROXY: "yes" }).errors.join(" ")).toContain("whole number");
    expect(validateEnv({ ...good(), TRUST_PROXY: "0" }).errors).toEqual([]);
  });

  it("rejects a cookie domain that does not contain the API host", () => {
    const { errors } = validateEnv({ ...good(), COOKIE_DOMAIN: "other.example" });
    expect(errors.join(" ")).toContain("COOKIE_DOMAIN must contain the host of BETTER_AUTH_URL");
  });

  it("rejects a cookie domain that is not a bare domain", () => {
    expect(validateEnv({ ...good(), COOKIE_DOMAIN: "https://kayacampus.example" }).errors.join(" ")).toContain("bare domain");
  });

  it("warns when a web origin is outside the cookie domain", () => {
    const { errors, warnings } = validateEnv({ ...good(), CORS_ORIGIN: "https://app.kayacampus.example,https://elsewhere.example" });
    expect(errors).toEqual([]);
    expect(warnings.join(" ")).toContain("outside COOKIE_DOMAIN");
  });

  it("warns, but does not stop, for missing mail and a non-live payment key", () => {
    const env = { ...good(), PAYSTACK_SECRET_KEY: "sk_test_" + "d".repeat(30) };
    delete env.SMTP_HOST;
    const { errors, warnings } = validateEnv(env);
    expect(errors).toEqual([]);
    expect(warnings.join(" ")).toContain("SMTP_HOST is not set");
    expect(warnings.join(" ")).toContain("not a live key");
  });

  it("never puts a setting's value into a message", () => {
    const env = { ...good(), BETTER_AUTH_SECRET: "super-secret-short" };
    const { errors } = validateEnv(env);
    expect(errors.join(" ")).not.toContain("super-secret-short");
  });
});

describe("validateEnv (development)", () => {
  it("does not demand TRUST_PROXY or https", () => {
    const env = { ...good(), NODE_ENV: "development", BETTER_AUTH_URL: "http://localhost:3000", CORS_ORIGIN: "http://localhost:5173" };
    delete env.TRUST_PROXY;
    delete env.COOKIE_DOMAIN;
    delete env.PAYSTACK_SECRET_KEY;
    expect(validateEnv(env).errors).toEqual([]);
  });

  it("still flags a missing session secret", () => {
    const env = { NODE_ENV: "development", CONVEX_URL: "https://x.convex.cloud", CONVEX_ADAPTER_SECRET: "q".repeat(40), BETTER_AUTH_URL: "http://localhost:3000" };
    expect(validateEnv(env).errors.join(" ")).toContain("BETTER_AUTH_SECRET is not set");
  });
});

describe("parseOrigins", () => {
  it("defaults to the Vite dev server", () => {
    expect(parseOrigins(undefined)).toEqual(["http://localhost:5173"]);
  });

  it("splits, trims and drops blanks", () => {
    expect(parseOrigins(" https://a.example , ,https://b.example ")).toEqual(["https://a.example", "https://b.example"]);
  });
});

describe("parseTrustProxy", () => {
  it("returns null when unset, a number otherwise", () => {
    expect(parseTrustProxy(undefined)).toBeNull();
    expect(parseTrustProxy("")).toBeNull();
    expect(parseTrustProxy("0")).toBe(0);
    expect(parseTrustProxy("2")).toBe(2);
  });

  it("rejects anything that is not a whole number", () => {
    expect(() => parseTrustProxy("true")).toThrow();
    expect(() => parseTrustProxy("-1")).toThrow();
    expect(() => parseTrustProxy("1.5")).toThrow();
  });
});

describe("start-up check (real process)", () => {
  const run = (env) =>
    spawnSync(process.execPath, ["--input-type=module", "-e", 'await import("./src/loadEnv.js"); await import("./src/config/startupCheck.js"); console.log("STARTED")'], {
      cwd: new URL("..", import.meta.url),
      env: { PATH: process.env.PATH, ...env },
      encoding: "utf8",
      timeout: 30000,
    });

  it("production refuses to start with bad settings, says why, and never prints a value", () => {
    const result = run({ NODE_ENV: "production", BETTER_AUTH_SECRET: "short-fake-secret-value", CONVEX_ADAPTER_SECRET: "another-fake-secret-value" });
    expect(result.status).toBe(1);
    const output = `${result.stdout}${result.stderr}`;
    expect(output).toContain("Refusing to start");
    expect(output).toContain("TRUST_PROXY is not set");
    expect(output).toContain("BETTER_AUTH_SECRET is too short");
    expect(output).not.toContain("short-fake-secret-value");
    expect(output).not.toContain("another-fake-secret-value");
    expect(output).not.toContain("STARTED");
  });

  it("development only warns and carries on", () => {
    const result = run({ NODE_ENV: "development", BETTER_AUTH_SECRET: "short-fake-secret-value" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("STARTED");
    expect(result.stdout).toContain("this would stop a production start");
  });
});
