import { describe, it, expect } from "bun:test";
import { verify } from "../src/verifier.ts";
import { makeFakeVerifierClient } from "./fakes.ts";

describe("verifier.verify (§14.6 Verifier Agent)", () => {
  it("returns pass=true and reason='verifier-pass' when the model replies PASS", async () => {
    const v = await verify("goal", "candidate", makeFakeVerifierClient("PASS"));
    expect(v.pass).toBe(true);
    expect(v.reason).toBe("verifier-pass");
  });

  it("returns pass=false and the model's reason when reply starts with REJECT:", async () => {
    const v = await verify(
      "goal",
      "candidate",
      makeFakeVerifierClient("REJECT: hallucinated facts"),
    );
    expect(v.pass).toBe(false);
    expect(v.reason).toBe("hallucinated facts");
  });

  it("treats any non-PASS, non-REJECT reply as a reject with the raw text as reason", async () => {
    // Defensive: a misbehaving verifier still produces a deterministic verdict.
    const v = await verify(
      "goal",
      "candidate",
      makeFakeVerifierClient("maybe?"),
    );
    expect(v.pass).toBe(false);
    expect(v.reason).toBe("maybe?");
  });

  it("treats an empty content block as reject reason='empty'", async () => {
    const v = await verify("goal", "candidate", makeFakeVerifierClient(""));
    expect(v.pass).toBe(false);
    expect(v.reason).toBe("empty");
  });
});
