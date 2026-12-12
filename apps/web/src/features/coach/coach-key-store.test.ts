import { describe, expect, it } from "vitest";

import { clearCoachKey, setCoachKey } from "./coach-key-store";

describe("coach-key-store", () => {
  it("guarda una key por proveedor", () => {
    const keys = setCoachKey({}, "deepseek", "sk-deep");
    const both = setCoachKey(keys, "openai", "sk-open");

    expect(both).toEqual({ deepseek: "sk-deep", openai: "sk-open" });
    expect(keys).toEqual({ deepseek: "sk-deep" });
  });

  it("borra la key de un proveedor sin tocar las demás", () => {
    const keys = { deepseek: "sk-deep", openai: "sk-open" };

    expect(clearCoachKey(keys, "deepseek")).toEqual({ openai: "sk-open" });
    expect(clearCoachKey(keys, "anthropic")).toBe(keys);
  });

  it("un valor vacío elimina la key", () => {
    expect(setCoachKey({ deepseek: "sk-deep" }, "deepseek", "")).toEqual({});
  });
});
