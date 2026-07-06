/**
 * @glm-command/protocol — shared event schemas & domain models.
 *
 * Single source of truth for the Bridge (Rust), the API (Fastify), and the
 * Mobile app (Flutter). Rust mirrors these types in `crates/bridge/src/protocol/`.
 *
 * See docs/ARCHITECTURE.md and docs/DECISIONS.md (ADR-0006) for versioning.
 */

export const PROTOCOL_VERSION = '0.1.0' as const;
export type ProtocolVersion = typeof PROTOCOL_VERSION;

export * from './domain.js';
export * from './events.js';
export * from './provider.js';
