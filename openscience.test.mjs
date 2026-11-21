import { discoverRuntime, resolveDesktopRoot } from "./runtime-discovery.js";

const runtimeFixture = async (root, files = {}) => {
  const configDir = `${root}/runtime/xdg-config/opencode`;
  const dataDir = `${root}/runtime/xdg-data`;
  await Bun.mkdir(`${configDir}/osd-plugin`, { recursive: true });
  await Bun.mkdir(dataDir, { recursive: true });
  await Bun.write(`${configDir}/opencode.json`, files.config ?? '{"$schema":"https://opencode.ai/config.json"}');
  await Bun.write(`${configDir}/osd-plugin/package.json`, files.marker ?? '{"name":"osd-plugin","version":"0.7.3"}');
};

test("resolves the platform-specific Desktop data root without touching disk", () => {
  expect(resolveDesktopRoot({ platform: "win32", appData: "C:/Users/test/AppData/Roaming" })).toBe("C:/Users/test/AppData/Roaming/com.ai4s.workbench");
  expect(resolveDesktopRoot({ platform: "darwin", home: "/Users/test" })).toBe("/Users/test/Library/Application Support/com.ai4s.workbench");
  expect(resolveDesktopRoot({ platform: "linux", home: "/home/test" })).toBe("/home/test/.local/share/com.ai4s.workbench");
  expect(resolveDesktopRoot({ platform: "linux", home: "/home/test", xdgDataHome: "/tmp/data" })).toBe("/tmp/data/com.ai4s.workbench");
});

test("discovers one verified Desktop runtime and validates its config", async () => {
  const root = `/tmp/openscience-discovery-${crypto.randomUUID()}`;
  await runtimeFixture(root);
  expect(discoverRuntime({ profile: "desktop", platform: "linux", desktopRoot: root })).toMatchObject({
    status: "ready",
    profile: "desktop",
    root,
    reload: "reopen",
    configFiles: [`${root}/runtime/xdg-config/opencode/opencode.json`],
  });
});

test("resolves explicit server state before OSD_STATE_DIR and never creates it", async () => {
  const root = `/tmp/openscience-server-${crypto.randomUUID()}`;
  const envRoot = `/tmp/openscience-env-${crypto.randomUUID()}`;
  await runtimeFixture(root);
  expect(discoverRuntime({ profile: "server", stateDir: root, env: { OSD_STATE_DIR: envRoot }, platform: "linux" })).toMatchObject({ status: "ready", profile: "server", root });
  expect(await Bun.file(`${envRoot}/runtime/xdg-config/opencode/opencode.json`).exists()).toBe(false);
});

test("does not treat the Desktop root as an unconfigured server state", () => {
  expect(discoverRuntime({ profile: "server", platform: "linux", home: "/home/test" })).toEqual({ status: "missing", profile: "server", reason: "root" });
});

test("rejects guessed, malformed, unsupported, and ambiguous candidates distinctly", async () => {
  const guessed = `/tmp/openscience-guessed-${crypto.randomUUID()}`;
  const malformed = `/tmp/openscience-malformed-${crypto.randomUUID()}`;
  const first = `/tmp/openscience-first-${crypto.randomUUID()}`;
  const second = `/tmp/openscience-second-${crypto.randomUUID()}`;
  await Bun.mkdir(`${guessed}/runtime/xdg-config/opencode`, { recursive: true });
  await runtimeFixture(malformed, { config: "{ invalid" });
  await runtimeFixture(first);
  await runtimeFixture(second);
  expect(discoverRuntime({ profile: "desktop", desktopRoot: guessed }).status).toBe("missing");
  expect(discoverRuntime({ profile: "desktop", desktopRoot: malformed }).status).toBe("malformed");
  expect(discoverRuntime({ profile: "desktop", candidateRoots: [first, second] }).status).toBe("multiple");
});

test("validates both JSON and JSONC files when both are consumed", async () => {
  const root = `/tmp/openscience-both-${crypto.randomUUID()}`;
  await runtimeFixture(root);
  await Bun.write(`${root}/runtime/xdg-config/opencode/opencode.jsonc`, '{"$schema":"https://opencode.ai/config.json", // valid comment\n}');
  expect(discoverRuntime({ profile: "desktop", desktopRoot: root }).status).toBe("ready");
  await Bun.write(`${root}/runtime/xdg-config/opencode/opencode.jsonc`, "{ broken");
  expect(discoverRuntime({ profile: "desktop", desktopRoot: root }).status).toBe("malformed");
});
import { expect, test } from "bun:test";
import { agent, connect } from "./openscience.agent.js";
import pkg from "./package.json" with { type: "json" };
import registry from "./registry.json" with { type: "json" };

test("registers the descriptor as a community agent package", () => {
  expect(pkg.magpie.agent).toBe("./openscience.agent.js");
  expect(registry.plugins).toContainEqual(expect.objectContaining({
    package: pkg.name,
    kind: "agent",
    community: true,
  }));
});


const fixture = {
  gateway: { v1: "http://127.0.0.1:3425/v1", key: "magpie-openscience" },
  model: "route/research-group",
  models: [
    { value: "route/research-group", label: "Research group", context: 128000 },
    { value: "provider/model", ref: "catalog-entry" },
  ],
  agent: { id: "openscience", version: "0.1.0", profile: "desktop" },
};

test("registers a model-aware Open Science agent descriptor", () => {
  expect(agent).toMatchObject({
    id: "openscience",
    name: "Open Science",
    config: "~/.config/open-science/magpie-connection.json",
    format: "json",
    model: "model",
  });
  expect(agent.notice).toContain("Reopen Open Science");
});

test("translates supported injected values into a versioned companion intent", () => {
  expect(connect(fixture)).toEqual({
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
    model: "route/research-group",
    models: [
      { id: "route/research-group", name: "Research group", context: 128000 },
      { id: "provider/model", ref: "catalog-entry" },
    ],
    agentMetadata: fixture.agent,
  });
});

test("supports lifecycle updates with only the injected selected model", () => {
  expect(connect({ gateway: fixture.gateway, model: "provider/second" })).toEqual({
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
    model: "provider/second",
  });
});

test("does not invent catalog or agent metadata when Magpie omits them", () => {
  expect(connect({ gateway: fixture.gateway })).toEqual({
    version: 1,
    agent: "openscience",
    gateway: fixture.gateway,
  });
});

test("rejects absent gateway instead of probing or supplying a default", () => {
  expect(() => connect({ model: "provider/model" })).toThrow("Magpie gateway supplied");
});

test("has no Node or filesystem dependencies", async () => {
  const source = await Bun.file(new URL("./openscience.agent.js", import.meta.url)).text();
  expect(source).not.toMatch(/from ["'](node:|fs|path|os)/);
  expect(source).not.toMatch(/\b(process|Bun|setTimeout|setInterval|fetch)\b/);
});
