// Authentication helpers for Fang: list providers, OAuth login, API-key
// login and logout. Used by the terminal interface's /login command.
import { getModels } from './fang-agent.js';
import { getCredentialStore } from './credential-store.js';

// Every provider with its auth status (and whether it supports OAuth).
export async function listAuthStatus() {
  const models = await getModels();
  const rows = [];

  for (const provider of models.getProviders()) {
    let configured = false;
    let source = '';
    try {
      const auth = await models.getAuth(provider.id);
      configured = !!auth;
      source = auth?.source || '';
    } catch {
      configured = false;
    }
    rows.push({
      id: provider.id,
      name: provider.name || provider.id,
      oauth: !!provider.auth?.oauth,
      configured,
      source,
    });
  }

  return rows.sort((a, b) => Number(b.configured) - Number(a.configured) || a.id.localeCompare(b.id));
}

// Starts the OAuth flow for a provider. `interaction` follows pi-ai's
// AuthInteraction protocol: { prompt(p), notify(event) }.
export async function loginWithOAuth(providerId, interaction) {
  const models = await getModels();
  await models.login(providerId, 'oauth', interaction);
  return true;
}

// Stores an API key for providers without an OAuth flow (e.g. xAI).
export async function loginWithApiKey(providerId, apiKey) {
  await getModels();
  await getCredentialStore().modify(providerId, () => ({
    type: 'api_key',
    key: apiKey.trim(),
  }));
  return true;
}

export async function logoutProvider(providerId) {
  const models = await getModels();
  await models.logout(providerId);
  return true;
}
