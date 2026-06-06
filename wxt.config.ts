import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Pika',
    permissions: ['storage', 'tabs', 'activeTab'],
    action: {},
  },
  dev: {
    server: {
      host: '127.0.0.1',
    }
  }
});
