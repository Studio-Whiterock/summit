import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { MANIFEST_HOST_PERMISSIONS } from './src/lib/hosts';

// `wxt zip` makes the store package. It builds into its own folder so .output/chrome-mv3 keeps its key.
const storeZip = process.argv.includes('zip');

export default defineConfig({
  srcDir: 'src',
  outDirTemplate: storeZip ? '{{browser}}-mv{{manifestVersion}}-store' : undefined,
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: () => ({
    name: 'summit',
    description:
      "Tailors your resume to the job you're looking at, truthfully, and fills the application for your review.",
    permissions: ['sidePanel', 'storage', 'unlimitedStorage', 'identity', 'activeTab', 'scripting', 'alarms'],
    host_permissions: [...MANIFEST_HOST_PERMISSIONS],
    optional_host_permissions: ['<all_urls>'],
    action: { default_title: 'Open summit' },
    ...(process.env.WXT_GOOGLE_CLIENT_ID
      ? {
          oauth2: {
            client_id: process.env.WXT_GOOGLE_CLIENT_ID,
            scopes: ['https://www.googleapis.com/auth/drive.file'],
          },
        }
      : {}),
    // Keeps the extension id stable for unpacked builds so the Google OAuth client keeps matching.
    // Never in the store zip: the store rejects `key` on a new item and assigns its own id.
    ...(process.env.WXT_MANIFEST_KEY && !storeZip ? { key: process.env.WXT_MANIFEST_KEY } : {}),
  }),
});
