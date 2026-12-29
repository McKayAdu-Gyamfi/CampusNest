import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const secret = process.env.CONVEX_ADAPTER_SECRET;

describe("schools.findByEmailDomain", () => {
  async function withSchool() {
    const t = convexTest(schema, modules);
    await t.mutation(api.schools.create, { name: "University of Ghana", location: "Legon", email_domain: "st.ug.edu.gh", secret });
    return t;
  }

  it("finds an onboarded school by its exact email domain", async () => {
    const t = await withSchool();
    const found = await t.query(api.schools.findByEmailDomain, { domain: "st.ug.edu.gh", secret });
    expect(found).toMatchObject({ name: "University of Ghana" });
    expect(found!.id).toBeTruthy();
  });

  it("ignores case and a leading @", async () => {
    const t = await withSchool();
    expect(await t.query(api.schools.findByEmailDomain, { domain: "@ST.UG.EDU.GH", secret })).not.toBeNull();
  });

  it("does not match a parent domain, a subdomain, or a lookalike", async () => {
    const t = await withSchool();
    for (const domain of ["ug.edu.gh", "mail.st.ug.edu.gh", "st.ug.edu.gh.evil.com", "gmail.com", ""]) {
      expect(await t.query(api.schools.findByEmailDomain, { domain, secret }), domain).toBeNull();
    }
  });

  it("refuses a call without the adapter secret", async () => {
    const t = await withSchool();
    await expect(t.query(api.schools.findByEmailDomain, { domain: "st.ug.edu.gh", secret: "wrong" })).rejects.toThrow();
  });
});
