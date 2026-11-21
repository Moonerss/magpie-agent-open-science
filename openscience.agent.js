// Magpie loads agent descriptors in a restricted embedded JS runtime.
const INTENT_VERSION = 1;
const AGENT_ID = "openscience";

export const agent = {
  id: AGENT_ID,
  name: "Open Science",
  config: "~/.config/open-science/magpie-connection.json",
  format: "json",
  model: "model",
  notice: "Reopen Open Science after connecting so its bundled OpenCode runtime reloads the connection.",
};

function validGateway(gateway) {
  return gateway && typeof gateway.v1 === "string" && gateway.v1.length > 0 &&
    typeof gateway.key === "string" && gateway.key.length > 0;
}


function copyModels(models) {
  if (!Array.isArray(models)) return undefined;
  return models.map((model) => {
    if (!model || typeof model !== "object" || typeof model.value !== "string") return undefined;
    const entry = { id: model.value };
    if (typeof model.label === "string") entry.name = model.label;
    if (model.context !== undefined) entry.context = model.context;
    if (model.ref !== undefined) entry.ref = model.ref;
    for (const key of ["rate", "rateWas"]) {
      if (model[key] !== undefined) entry[key] = model[key];
    }
    return entry;
  }).filter(Boolean);
}

export function connect(input) {
  const { gateway, model, models, agent } = input ?? {};
  if (!validGateway(gateway)) {
    throw new Error("Open Science requires the Magpie gateway supplied by the agent contract");
  }

  const intent = {
    version: INTENT_VERSION,
    agent: AGENT_ID,
    gateway: { v1: gateway.v1, key: gateway.key },
  };
  if (typeof model === "string" && model.length > 0) intent.model = model;
  const catalog = copyModels(models);
  if (catalog !== undefined) intent.models = catalog;
  if (agent && typeof agent === "object") {
    const metadata = {};
    for (const key of ["id", "version", "profile"]) {
      if (typeof agent[key] === "string") metadata[key] = agent[key];
    }
    if (Object.keys(metadata).length > 0) intent.agentMetadata = metadata;
  }
  return intent;
}
