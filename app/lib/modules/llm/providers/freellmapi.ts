import type { LanguageModel } from 'ai';
import { BaseProvider, getOpenAILikeModel } from '~/lib/modules/llm/base-provider';
import { PROVIDER_METADATA } from '~/lib/modules/llm/provider-metadata';
import type { ModelInfo } from '~/lib/modules/llm/types';
import type { IProviderSetting } from '~/types/model';
import { logger } from '~/utils/logger';

interface FreeLLMAPIModel {
  id: string;
  name?: string;
  context_window?: number | null;
  available?: boolean;
}

export default class FreeLLMAPIProvider extends BaseProvider {
  constructor() {
    super(PROVIDER_METADATA.FreeLLMAPI);
  }

  async getDynamicModels(
    apiKeys?: Record<string, string>,
    settings?: IProviderSetting,
    serverEnv: Record<string, string> = {},
  ): Promise<ModelInfo[]> {
    const { baseUrl, apiKey } = this.getProviderBaseUrlAndKey({
      apiKeys,
      providerSettings: settings,
      serverEnv,
      defaultBaseUrlKey: 'FREELLMAPI_API_BASE_URL',
      defaultApiTokenKey: 'FREELLMAPI_API_KEY',
    });

    if (!baseUrl || !apiKey) {
      return [];
    }

    try {
      const response = await fetch(`${baseUrl}/models?available=true`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: this.createTimeoutSignal(),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const { data } = (await response.json()) as { data: FreeLLMAPIModel[] };

      return data
        .filter((model) => model.available !== false)
        .map((model) => {
          // "auto" reports no window until the router knows its members.
          const context = model.context_window || 65536;

          return {
            name: model.id,
            label: model.name || model.id,
            provider: this.name,
            maxTokenAllowed: context,

            // A site needs long answers, but never more than a quarter of the window.
            maxCompletionTokens: Math.min(16384, Math.max(4096, Math.floor(context / 4))),
          };
        });
    } catch (error) {
      logger.info(`${this.name}: could not list models`, error);
      return [];
    }
  }

  getModelInstance(options: {
    model: string;
    serverEnv: Env;
    apiKeys?: Record<string, string>;
    providerSettings?: Record<string, IProviderSetting>;
  }): LanguageModel {
    const { baseUrl, apiKey } = this.getProviderBaseUrlAndKey({
      apiKeys: options.apiKeys,
      providerSettings: options.providerSettings?.[this.name],
      serverEnv: this.convertEnvToRecord(options.serverEnv),
      defaultBaseUrlKey: 'FREELLMAPI_API_BASE_URL',
      defaultApiTokenKey: 'FREELLMAPI_API_KEY',
    });

    if (!baseUrl || !apiKey) {
      throw new Error(`Missing API key configuration for ${this.name} provider`);
    }

    return getOpenAILikeModel(baseUrl, apiKey, options.model);
  }
}
