/**
 * Single source of truth for the protocol version. Lives in its own leaf
 * module so every other module can import it without forming cycles.
 *
 * Rust mirror: crates/bridge/src/protocol/mod.rs :: PROTOCOL_VERSION.
 */
export const PROTOCOL_VERSION = '0.1.0' as const;
export type ProtocolVersion = typeof PROTOCOL_VERSION;
