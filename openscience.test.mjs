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
