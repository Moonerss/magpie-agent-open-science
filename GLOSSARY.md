# Magpie–Open Science Integration

This context defines how a Magpie agent adapter connects Open Science's local OpenCode runtime to Magpie's model gateway.

## Language

**Open Science backend**:
The OpenCode runtime serving an Open Science Desktop or `osd server` instance.
_Avoid_: Open Science model provider, Open Science agent process

**Magpie agent adapter**:
A Magpie `kind: "agent"` extension that registers an external application on Magpie's Agents page and manages that application's Magpie connection.
_Avoid_: provider plugin, middleware plugin

**Connection intent**:
The adapter-owned declaration of the selected Magpie gateway and model that the companion bridge applies to an Open Science backend.
_Avoid_: Open Science config, user config

**Managed configuration**:
Only the OpenCode provider, Magpie model entries, and default model fields owned by the adapter.
_Avoid_: entire OpenCode config

**Original backup**:
The complete pre-connection configuration retained for recovery and manual rollback.
_Avoid_: merge state

**Merged disconnect**:
Removing or restoring adapter-owned fields while retaining unrelated changes made after connection.
_Avoid_: full-file rollback

**Configuration drift**:
A change to adapter-owned provider wiring that prevents the adapter from identifying or safely maintaining its connection.
_Avoid_: any user model selection change

**Runtime candidate**:
A locally discovered Open Science backend/config root that passes the adapter's identity and schema checks.
_Avoid_: installation guess

**Companion bridge**:
The companion adapter component that reads connection intent and safely applies it to Open Science's OpenCode configuration. Its runtime is an implementation choice, not a requirement of the Magpie Agent contract.
_Avoid_: Magpie gateway plugin

**Control file**:
The adapter-owned local file describing the desired connection, distinct from Open Science's configuration.
_Avoid_: Open Science settings
