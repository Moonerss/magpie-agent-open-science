import fs from "node:fs";
import path from "node:path";

export const OPEN_SCIENCE_IDENTIFIER = "com.ai4s.workbench";
export const SUPPORTED_OPEN_SCIENCE_RANGE = ">=0.7.0 <0.8.0";

const SCHEMA = "https://opencode.ai/config.json";
const PROFILE_POLICY = {
  desktop: { reload: "reopen" },
  server: { reload: "restart" },
};

function joinRoot(...parts) {
  return parts.join("/").replace(/\/+/g, "/").replace(/\/$/, "");
}

function nonEmpty(value) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function resolveDesktopRoot({
  platform = process.platform,
  appData = process.env.APPDATA,
  home = process.env.HOME ?? process.env.USERPROFILE,
  xdgDataHome = process.env.XDG_DATA_HOME,
} = {}) {
  let base;
  if (platform === "win32") {
    base = nonEmpty(appData);
  } else if (platform === "darwin") {
    base = home && joinRoot(home, "Library", "Application Support");
  } else {
    base = nonEmpty(xdgDataHome) ?? (home && joinRoot(home, ".local", "share"));
  }
  return base ? joinRoot(base, OPEN_SCIENCE_IDENTIFIER) : undefined;
}

function resolveServerRoot(stateDir, env, cwd) {
  const raw = nonEmpty(stateDir) ?? nonEmpty(env?.OSD_STATE_DIR);
  if (!raw) return undefined;
  return path.isAbsolute(raw) ? raw : path.resolve(cwd, raw);
}

function stripJsonc(text) {
  let output = text.replace(/^\uFEFF/, "");
  let result = "";
  let quote = false;
  let escaped = false;
  for (let index = 0; index < output.length; index += 1) {
    const char = output[index];
    const next = output[index + 1];
    if (quote) {
      result += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quote = false;
      continue;
    }
    if (char === '"') {
      quote = true;
      result += char;
    } else if (char === "/" && next === "/") {
      while (index < output.length && output[index] !== "\n") index += 1;
      result += "\n";
    } else if (char === "/" && next === "*") {
      index += 2;
      while (index < output.length && !(output[index] === "*" && output[index + 1] === "/")) index += 1;
      index += 1;
    } else {
      result += char;
    }
  }
  return result.replace(/,\s*([}\]])/g, "$1");
}

function readJsonConfig(file) {
  try {
    const bytes = fs.readFileSync(file);
    const text = bytes.toString("utf8");
    const value = JSON.parse(stripJsonc(text));
    if (!value || Array.isArray(value) || typeof value !== "object") return { kind: "unsupported" };
    if (value.$schema !== SCHEMA) return { kind: "unsupported" };
    return { kind: "valid", value };
  } catch {
    return { kind: "malformed" };
  }
}

function isDirectory(file) {
  try { return fs.lstatSync(file).isDirectory(); } catch { return false; }
}

function isRegularFile(file) {
  try { return fs.lstatSync(file).isFile(); } catch { return false; }
}

function readMarker(root) {
  const markerDir = joinRoot(root, "runtime", "xdg-config", "opencode", "osd-plugin");
  const markerFile = joinRoot(markerDir, "package.json");
  if (!isDirectory(markerDir) || !isRegularFile(markerFile)) return { status: "missing" };
  try {
    const marker = JSON.parse(fs.readFileSync(markerFile, "utf8"));
    if (marker.name !== "osd-plugin" || typeof marker.version !== "string") return { status: "unsupported" };
    if (!/^0\.7\./.test(marker.version)) return { status: "unsupported", version: marker.version };
    return { status: "ready", version: marker.version };
  } catch {
    return { status: "malformed" };
  }
}

function inspectCandidate(root, profile) {
  if (!root) return { status: "missing", profile };
  const runtime = joinRoot(root, "runtime");
  const configDir = joinRoot(runtime, "xdg-config", "opencode");
  const dataDir = joinRoot(runtime, "xdg-data");
  try {
    if (fs.lstatSync(root).isSymbolicLink() || fs.lstatSync(runtime).isSymbolicLink() || fs.lstatSync(configDir).isSymbolicLink()) {
      return { status: "unsupported", profile, root, reason: "symlinked-runtime" };
    }
  } catch {
    return { status: "missing", profile, root };
  }
  if (!isDirectory(runtime) || !isDirectory(configDir) || !isDirectory(dataDir)) return { status: "missing", profile, root };
  const marker = readMarker(root);
  if (marker.status !== "ready") return { status: marker.status, profile, root, reason: "runtime-identity", version: marker.version };
  const configFiles = ["opencode.json", "opencode.jsonc"]
    .map((name) => joinRoot(configDir, name))
    .filter(isRegularFile);
  if (configFiles.length === 0) return { status: "missing", profile, root, reason: "config" };
  for (const file of configFiles) {
    const parsed = readJsonConfig(file);
    if (parsed.kind !== "valid") return { status: parsed.kind, profile, root, configFile: file };
  }
  return {
    status: "ready",
    profile,
    root,
    version: marker.version,
    configFiles,
    effectiveConfigFile: configFiles.find((file) => file.endsWith("opencode.jsonc")) ?? configFiles[0],
    reload: PROFILE_POLICY[profile].reload,
  };
}

export function discoverRuntime({
  profile,
  platform = process.platform,
  appData,
  home,
  xdgDataHome,
  stateDir,
  env = process.env,
  cwd = process.cwd(),
  desktopRoot,
  candidateRoots,
} = {}) {
  if (!PROFILE_POLICY[profile]) return { status: "unsupported", profile, reason: "profile" };
  const explicitRoots = Array.isArray(candidateRoots) ? candidateRoots.filter(nonEmpty) : undefined;
  const root = profile === "server"
    ? resolveServerRoot(stateDir, env, cwd)
    : (desktopRoot ?? resolveDesktopRoot({ platform, appData, home, xdgDataHome }));
  const roots = explicitRoots ?? (root ? [root] : []);
  if (roots.length === 0) return { status: "missing", profile, reason: "root" };
  const candidates = roots.map((candidate) => inspectCandidate(candidate, profile));
  const ready = candidates.filter((candidate) => candidate.status === "ready");
  if (ready.length > 1) return { status: "multiple", profile, candidates: ready.map(({ root: candidateRoot }) => candidateRoot) };
  if (ready.length === 1) return ready[0];
  return candidates.find((candidate) => candidate.status === "malformed")
    ?? candidates.find((candidate) => candidate.status === "unsupported")
    ?? candidates[0];
}
