/**
 * Provider registry — single place where the API looks up the provider
 * adapter to use. Production adapters (Z.ai) live alongside a simulated
 * adapter for local dev.
 *
 * Production mode (`NODE_ENV=production`) refuses to register the simulated
 * adapter. See ADR-0007.
 */

import type { ProviderAdapter } from '@glm-command/protocol';
import { config } from '../config.js';
import { SimulatedProvider } from './simulated/adapter.js';
import { ZaiProvider } from './zai/adapter.js';

class ProviderRegistry {
  private adapters = new Map<string, ProviderAdapter>();

  register(adapter: ProviderAdapter): void {
    if (config.nodeEnv === 'production' && adapter.kind === 'simulated') {
      throw new Error('Refusing to register simulated provider in production. See ADR-0007.');
    }
    this.adapters.set(adapter.kind, adapter);
  }

  get(kind: string): ProviderAdapter | undefined {
    return this.adapters.get(kind);
  }

  list(): ProviderAdapter[] {
    return [...this.adapters.values()];
  }
}

export const providerRegistry = new ProviderRegistry();

providerRegistry.register(new SimulatedProvider());
if (config.zaiApiKey) {
  providerRegistry.register(
    new ZaiProvider({
      apiKey: config.zaiApiKey,
      baseUrl: config.zaiApiBaseUrl,
      defaultModel: config.zaiDefaultModel,
      timeoutMs: config.zaiTimeoutMs,
    }),
  );
}
