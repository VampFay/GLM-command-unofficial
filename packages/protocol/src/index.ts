/**
 * @glm-command/protocol — shared event schemas & domain models.
 *
 * Single source of truth for the Bridge (Rust), the API (Fastify), and the
 * Mobile app (Flutter). Rust mirrors these types in `crates/bridge/src/protocol/`.
 *
 * See docs/ARCHITECTURE.md and docs/DECISIONS.md (ADR-0006) for versioning.
 */

export { PROTOCOL_VERSION, type ProtocolVersion } from './version.js';
export * from './domain.js';
export * from './events.js';
export * from './provider.js';
export * from './validation.js';
