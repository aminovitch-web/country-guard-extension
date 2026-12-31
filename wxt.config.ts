import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    name: 'Country Guard',
    description: 'Local-first country matching and manual video-chat controls.',
    permissions: ['storage', 'activeTab'],
    host_permissions: ['https://ome.tv/*', 'https://www.ome.tv/*'],
    ...(browser === 'firefox' ? {
      browser_specific_settings: {
        gecko: {
          id: 'ometv-country-guard@local',
          strict_min_version: '121.0',
          data_collection_permissions: {
            required: ['none'],
          },
        },
      },
    } : {}),
  }),
});
