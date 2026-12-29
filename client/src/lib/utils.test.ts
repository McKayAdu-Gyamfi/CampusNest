import { describe, expect, it } from "vitest";
import { firstName, getInitials } from "./utils";

describe("firstName", () => {
  it("takes the first word of a full name", () => {
    expect(firstName("Ama Boateng")).toBe("Ama");
    expect(firstName("  Kofi   Mensah Owusu ")).toBe("Kofi");
  });

  it("capitalises the first letter and keeps the rest", () => {
    expect(firstName("ama boateng")).toBe("Ama");
    expect(firstName("McKay Adu")).toBe("McKay");
  });

  it("uses the part before the @ of an email, up to the first separator", () => {
    expect(firstName("ama.boateng@st.school.edu.gh")).toBe("Ama");
    expect(firstName("kofi_mensah@school.edu.gh")).toBe("Kofi");
    expect(firstName("student@campusnest.test")).toBe("Student");
  });

  it("returns an empty string when there is nothing to use", () => {
    expect(firstName("")).toBe("");
    expect(firstName("   ")).toBe("");
    expect(firstName(undefined)).toBe("");
    expect(firstName(null)).toBe("");
    expect(firstName("@school.edu.gh")).toBe("");
  });
});

describe("getInitials", () => {
  it("still gives two letters, or a question mark while the user loads", () => {
    expect(getInitials("Ama Boateng")).toBe("AB");
    expect(getInitials(undefined)).toBe("?");
  });
});
