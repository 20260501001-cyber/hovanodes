import { describe, expect, it } from "vitest";
import { guessFamily, parseEnv, envToText } from "../src/lib/software";

describe("software helpers", () => {
  it("parses KEY=value lines", () => {
    expect(parseEnv("MINECRAFT_VERSION=1.21.4\n bad line\nBUILD_NUMBER = latest\n")).toEqual({ MINECRAFT_VERSION: "1.21.4", BUILD_NUMBER: "latest" });
    expect(parseEnv(envToText({ A: "1", B: "x=y" }))).toEqual({ A: "1", B: "x=y" });
  });
  it("guesses family from egg name", () => {
    expect(guessFamily("Paper")).toBe("java");
    expect(guessFamily("Forge Minecraft")).toBe("modded");
    expect(guessFamily("Vanilla Bedrock")).toBe("bedrock");
    expect(guessFamily("Velocity")).toBe("proxy");
    expect(guessFamily("Vanilla Minecraft")).toBe("vanilla");
  });
});
