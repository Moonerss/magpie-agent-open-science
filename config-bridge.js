import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PROVIDER = "magpie";
const OWNED_DEFAULT = ["model", "small_model"];
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

function managedProviderMatches(current, expected) {
  if (!current || !expected) return false;
  const stableCurrent = structuredClone(current);
  const stableExpected = structuredClone(expected);
  const currentModels = stableCurrent.models ?? {};
  const expectedModels = stableExpected.models ?? {};
  delete stableCurrent.models;
  delete stableExpected.models;
  if (JSON.stringify(stableCurrent) !== JSON.stringify(stableExpected)) return false;
  for (const id of Object.keys(expectedModels)) if (JSON.stringify(currentModels[id]) !== JSON.stringify(expectedModels[id])) return false;
  return true;
}

function parseJsonc(source) {
  let clean = source.replace(/^﻿/, "");
  let out = "", quoted = false, escaped = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i], n = clean[i + 1];
    if (quoted) { out += c; if (escaped) escaped = false; else if (c === "\\") escaped = true; else if (c === '"') quoted = false; }
    else if (c === '"') { quoted = true; out += c; }
    else if (c === "/" && n === "/") { while (i < clean.length && clean[i] !== "\n") i++; out += "\n"; }
    else if (c === "/" && n === "*") { i += 2; while (i < clean.length && !(clean[i] === "*" && clean[i + 1] === "/")) i++; i++; }
    else out += c;
  }
  return JSON.parse(out.replace(/,\s*([}\]])/g, "$1"));
}

function readConfig(file) {
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Unsafe config target");
  const bytes = fs.readFileSync(file);
  const config = parseJsonc(bytes.toString("utf8"));
  if (!config || Array.isArray(config) || typeof config !== "object" || config.$schema !== "https://opencode.ai/config.json") throw new Error("Unsupported OpenCode config schema");
  return { bytes, config, fingerprint: hash(bytes) };
}

function safeKey(value) { return typeof value === "string" && value.length > 0 && !/[\\\0]/.test(value); }
function artifactPaths(file) {
  const dir = path.join(path.dirname(file), ".magpie-openscience");
  return { dir, manifest: path.join(dir, "manifest.json"), journal: path.join(dir, "journal.json"), backup: path.join(dir, "original.bak"), lock: path.join(dir, "lock") };
}
function writeDurable(file, bytes) {
  const fd = fs.openSync(file, "wx", 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function atomicWrite(file, bytes, beforeReplace) {
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${crypto.randomUUID()}.tmp`);
  const fd = fs.openSync(temp, "wx", 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  try {
    beforeReplace?.();
    fs.renameSync(temp, file);
  } catch (error) { try { fs.unlinkSync(temp); } catch {} throw error; }
}
function readManifest(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return null; throw new Error("Malformed ownership manifest; refusing mutation"); }
}
function sameManagedWiring(current, expected) {
  if (!current || !expected) return current === expected;
  return current.npm === expected.npm
    && current.options?.baseURL === expected.options?.baseURL
    && current.options?.apiKey === expected.options?.apiKey;
}

function mergeIntent(config, intent, manifest) {
  if (!intent || !intent.gateway || typeof intent.gateway.v1 !== "string" || typeof intent.gateway.key !== "string") throw new Error("Valid Magpie gateway intent required");
  const provider = config.provider ?? (config.provider = {});
  const prior = manifest?.owned ?? {};
  const expected = prior.expected ?? {};
  const current = config.provider?.[PROVIDER];
  if (manifest && !managedProviderMatches(current, expected.provider)) {
    const currentModels = current?.models ?? {};
    const expectedModels = expected.provider?.models ?? {};
    const stableCurrent = { ...(current ?? {}) }; delete stableCurrent.models;
    const stableExpected = { ...(expected.provider ?? {}) }; delete stableExpected.models;
    if (JSON.stringify(stableCurrent) !== JSON.stringify(stableExpected)) {
      const keys = new Set([...Object.keys(stableCurrent), ...Object.keys(stableExpected)]);
      for (const key of keys) if (JSON.stringify(stableCurrent[key]) !== JSON.stringify(stableExpected[key]) && key !== "models") throw new Error("Managed provider conflict");
    }
    for (const id of Object.keys(expectedModels)) {
      const actual = currentModels[id] ?? {};
      const baseline = expectedModels[id] ?? {};
      const keys = new Set([...Object.keys(actual), ...Object.keys(baseline)]);
      for (const key of keys) if (JSON.stringify(actual[key]) !== JSON.stringify(baseline[key])) {
        if (key !== "name" && key !== "context" && key !== "ref" && key !== "rate" && key !== "rateWas") throw new Error("Managed provider conflict");
      }
    }
  }
  const original = prior.original ?? { providerPresent: own(provider, PROVIDER), provider: current, defaults: {} };
  const modelMap = {};
  for (const entry of intent.models ?? []) {
    if (!entry || !safeKey(entry.id)) throw new Error("Unsupported model entry");
    const model = {};
    for (const key of ["name", "context", "ref", "rate", "rateWas"]) if (entry[key] !== undefined) model[key] = entry[key];
    modelMap[entry.id ?? entry.value] = model;
  }
  const models = { ...(current?.models ?? {}) };
  for (const id of prior.models ?? []) if (!own(modelMap, id)) models[id] = { ...(models[id] ?? {}), options: { ...(models[id]?.options ?? {}), disabled: true } };
  for (const id of Object.keys(modelMap)) { models[id] = { ...(models[id] ?? {}), ...modelMap[id] }; if (models[id].options?.disabled === true) { const options = { ...models[id].options }; delete options.disabled; if (Object.keys(options).length) models[id].options = options; else delete models[id].options; } }
  const targetModel = intent.model;
  if (targetModel !== undefined && typeof targetModel !== "string") throw new Error("Invalid selected model");
  if (targetModel && !own(models, targetModel)) models[targetModel] = {};
  const nextProvider = {
    ...(current ?? {}), npm: "@ai-sdk/openai-compatible", options: { ...(current?.options ?? {}), baseURL: intent.gateway.v1, apiKey: intent.gateway.key }, models,
  };
  const next = structuredClone(config);
  next.provider ??= {};
  next.provider[PROVIDER] = nextProvider;
  const originalDefaults = original.defaults;
  const defaults = {};
  if (!manifest) for (const key of OWNED_DEFAULT) originalDefaults[key] = { present: own(next, key), value: next[key] };
  for (const key of OWNED_DEFAULT) {
    if (key === "model" && targetModel && (!manifest || next[key] === expected.defaults?.[key])) next[key] = `${PROVIDER}/${targetModel}`;
    defaults[key] = next[key];
  }
  const newManifest = { version: 1, target: path.resolve(intent.configFile), fingerprint: hash(Buffer.from(JSON.stringify(next))), owned: { original, expected: { provider: nextProvider, defaults }, models: Object.keys(modelMap) } };
  return { next, manifest: newManifest };
}

export class ConfigBridge {
  constructor({ configFile, stateDir, beforeReplace } = {}) {
    if (!configFile || !stateDir) throw new Error("configFile and stateDir are required");
    this.configFile = path.resolve(configFile);
    this.paths = artifactPaths(this.configFile);
    this.stateDir = path.resolve(stateDir);
    this.beforeReplace = beforeReplace;
    this.paths.dir = path.join(this.stateDir, "openscience-config");
    this.paths.manifest = path.join(this.paths.dir, "manifest.json");
    this.paths.journal = path.join(this.paths.dir, "journal.json");
    this.paths.backup = path.join(this.paths.dir, "original.bak");
    this.paths.lock = path.join(this.paths.dir, "lock");
  }

  connect(intent) { return this.#mutate(intent, false); }
  update(intent) { return this.#mutate(intent, false); }
  disconnect() { return this.#mutate(null, true); }

  recover() {
    const journal = this.#readJournal();
    if (!journal) return { status: "clean" };
    const current = readConfig(this.configFile);
    if (current.fingerprint === journal.afterFingerprint) {
      if (journal.action === "disconnect") { try { fs.unlinkSync(this.paths.manifest); } catch (error) { if (error.code !== "ENOENT") throw error; } }
      else if (journal.manifest) atomicWrite(this.paths.manifest, Buffer.from(journal.manifest, "base64"));
      fs.unlinkSync(this.paths.journal);
      return { status: "completed" };
    }
    if (current.fingerprint !== journal.beforeFingerprint) throw new Error("Recovery conflict; journal and backup retained");
    atomicWrite(this.configFile, Buffer.from(journal.afterBytes, "base64"));
    if (journal.action === "disconnect") { try { fs.unlinkSync(this.paths.manifest); } catch (error) { if (error.code !== "ENOENT") throw error; } }
    else if (journal.manifest) atomicWrite(this.paths.manifest, Buffer.from(journal.manifest, "base64"));
    fs.unlinkSync(this.paths.journal);
    return { status: "completed" };
  }

  #readJournal() { try { return JSON.parse(fs.readFileSync(this.paths.journal, "utf8")); } catch (error) { if (error.code === "ENOENT") return null; throw new Error("Malformed journal; refusing mutation"); } }
  #mutate(intent, disconnect) {
    fs.mkdirSync(this.paths.dir, { recursive: true, mode: 0o700 });
    let lockFd;
    try { lockFd = fs.openSync(this.paths.lock, "wx", 0o600); }
    catch { throw new Error("Configuration bridge is locked"); }
    try {
      if (this.#readJournal()) throw new Error("Pending journal requires recover() before mutation");
      const before = readConfig(this.configFile);
      const manifest = readManifest(this.paths.manifest);
      if (manifest && manifest.target !== this.configFile) throw new Error("Manifest target mismatch");
      if (disconnect) {
        if (!manifest) return { status: "disconnected", changed: false };
        const next = structuredClone(before.config);
        const owned = manifest.owned;
        const currentProvider = next.provider?.[PROVIDER];
        const expectedProvider = owned.expected.provider;
        if (!managedProviderMatches(currentProvider, expectedProvider)) {
          const currentStable = { ...currentProvider }; delete currentStable.models;
          const expectedStable = { ...expectedProvider }; delete expectedStable.models;
          if (JSON.stringify(currentStable) !== JSON.stringify(expectedStable)) throw new Error("Managed provider conflict");
        }
        const expectedModelIds = new Set([...(owned.models ?? []), ...Object.keys(expectedProvider.models ?? {})]);
        for (const id of expectedModelIds) {
          const actual = currentProvider.models?.[id] ?? {};
          const baseline = expectedProvider.models?.[id] ?? {};
          for (const key of new Set([...Object.keys(actual), ...Object.keys(baseline)])) {
            if (JSON.stringify(actual[key]) !== JSON.stringify(baseline[key]) && !["name", "context", "ref", "rate", "rateWas", "options", "userTag"].includes(key)) throw new Error("Managed provider model conflict");
          }
        }
        for (const key of Object.keys(expectedProvider)) {
          if (!["npm", "options", "models"].includes(key) && JSON.stringify(currentProvider[key]) !== JSON.stringify(expectedProvider[key])) throw new Error("Managed provider schema conflict");
        }
        for (const key of Object.keys(currentProvider)) {
          if (!["npm", "options", "models", ...Object.keys(expectedProvider).filter((item) => !["npm", "options", "models"].includes(item))].includes(key)) throw new Error("Managed provider schema conflict");
        }
        if (JSON.stringify(currentProvider.options) !== JSON.stringify(expectedProvider.options)) throw new Error("Managed provider credential conflict");
        const extraModels = Object.fromEntries(Object.entries(currentProvider.models ?? {}).filter(([id]) => !expectedModelIds.has(id)));
        for (const key of OWNED_DEFAULT) if (key === "model" && typeof next[key] === "string" && next[key].startsWith(`${PROVIDER}/`) && own(currentProvider.models ?? {}, next[key].slice(PROVIDER.length + 1)) && currentProvider.models[next[key].slice(PROVIDER.length + 1)]?.options?.disabled !== true) {
          const saved = owned.original.defaults[key]; if (saved.present) next[key] = saved.value; else delete next[key];
        } else if (next[key] === owned.expected.defaults[key]) {
          const saved = owned.original.defaults[key]; if (saved.present) next[key] = saved.value; else delete next[key];
        } else if (key === "model" && typeof next[key] === "string" && next[key].startsWith(`${PROVIDER}/`)) throw new Error("Managed default conflict");
        const restoredProvider = owned.original.providerPresent ? structuredClone(owned.original.provider) : {};
        const restoredModels = { ...(restoredProvider.models ?? {}) };
        for (const id of expectedModelIds) {
          const originalModel = restoredModels[id];
          const currentModel = currentProvider.models?.[id];
          if (originalModel && currentModel) {
            const preserved = {};
            for (const key of ["options", "userTag"]) if (currentModel[key] !== undefined && JSON.stringify(currentModel[key]) !== JSON.stringify(expectedProvider.models?.[id]?.[key])) preserved[key] = currentModel[key];
            restoredModels[id] = { ...originalModel, ...preserved };
          } else if (!originalModel && currentModel) {
            const preserved = {};
            for (const key of ["options", "userTag"]) if (currentModel[key] !== undefined && JSON.stringify(currentModel[key]) !== JSON.stringify(expectedProvider.models?.[id]?.[key])) preserved[key] = currentModel[key];
            if (Object.keys(preserved).length) restoredModels[id] = preserved;
            else delete restoredModels[id];
          }
        }
        restoredProvider.models = restoredModels;
        if (owned.original.providerPresent && Object.keys(extraModels).length) restoredProvider.models = { ...(restoredProvider.models ?? {}), ...extraModels };
        if (owned.original.providerPresent) next.provider[PROVIDER] = restoredProvider;
        else delete next.provider[PROVIDER];
        if (Object.keys(next.provider).length === 0) delete next.provider;
        this.#commit(before, next, null);
        try { fs.unlinkSync(this.paths.manifest); } catch {}
        return { status: "disconnected", changed: true };
      }
      if (manifest && before.fingerprint !== manifest.owned.expectedFingerprint) {
        const provider = before.config.provider?.[PROVIDER];
        const allowedModel = typeof before.config.model === "string" && before.config.model.startsWith(`${PROVIDER}/`) && own(provider?.models ?? {}, before.config.model.slice(PROVIDER.length + 1));
        if (!managedProviderMatches(provider, manifest.owned.expected.provider) || !allowedModel) throw new Error("Configuration drift or concurrent edit");
      }
      if (!manifest) {
        try { writeDurable(this.paths.backup, before.bytes); } catch (error) { if (error.code !== "EEXIST") throw error; }
      }
      const { next, manifest: updated } = mergeIntent(before.config, { ...intent, configFile: this.configFile }, manifest);
      updated.owned.expectedFingerprint = hash(Buffer.from(JSON.stringify(next)));
      this.#commit(before, next, updated);
      return { status: manifest ? "updated" : "connected", changed: true, backup: this.paths.backup };
    } finally { try { fs.closeSync(lockFd); } catch {} try { fs.unlinkSync(this.paths.lock); } catch {} }
  }
  #commit(before, next, manifest) {
    const latest = readConfig(this.configFile);
    if (latest.fingerprint !== before.fingerprint) throw new Error("Concurrent configuration edit detected");
    const bytes = Buffer.from(`${JSON.stringify(next, null, 2)}\n`);
    const journal = { version: 1, action: manifest ? "connect" : "disconnect", manifest: manifest ? Buffer.from(JSON.stringify(manifest, null, 2)).toString("base64") : null, beforeFingerprint: before.fingerprint, afterFingerprint: hash(bytes), afterBytes: bytes.toString("base64") };
    const journalBytes = Buffer.from(JSON.stringify(journal));
    try { const fd = fs.openSync(this.paths.journal, "wx", 0o600); fs.writeFileSync(fd, journalBytes); fs.fsyncSync(fd); fs.closeSync(fd); }
    catch (error) { throw new Error(`Cannot create durable journal: ${error.message}`); }
    try {
      atomicWrite(this.configFile, bytes, () => {
        if (this.beforeReplace) this.beforeReplace(this.configFile);
        if (readConfig(this.configFile).fingerprint !== before.fingerprint) {
          throw new Error("Concurrent configuration edit detected");
        }
      });
      if (manifest) atomicWrite(this.paths.manifest, Buffer.from(JSON.stringify(manifest, null, 2)));
      else { try { fs.unlinkSync(this.paths.manifest); } catch {} }
      fs.unlinkSync(this.paths.journal);
    } catch (error) { throw new Error(`Configuration write interrupted; run recover(): ${error.message}`); }
  }
}
