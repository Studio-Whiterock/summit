import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { MANIFEST_HOST_PERMISSIONS } from './src/lib/hosts';

// `wxt zip` makes the store package. It builds into its own folder so .output/chrome-mv3 keeps its key.
const storeZip = process.argv.includes('zip');

export default defineConfig({
  srcDir: 'src',
  outDirTemplate: storeZip ? '{{browser}}-mv{{manifestVersion}}-store' : undefined,
  // WXT builds Manifest V2 for Firefox unless told otherwise; summit is MV3 everywhere.
  manifestVersion: 3,
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: ({ browser }) => {
    const firefox = browser === 'firefox';
    return {
      name: 'summit',
      description:
        "Tailors your resume to the job you're looking at, truthfully, and fills the application for your review.",
      // Firefox gets a sidebar instead of the side panel, and has no chrome.identity.getAuthToken for Drive.
      permissions: ['storage', 'unlimitedStorage', 'activeTab', 'scripting', 'alarms', ...(firefox ? [] : ['sidePanel', 'identity'])],
      host_permissions: firefox ? MANIFEST_HOST_PERMISSIONS.filter((h) => !h.startsWith('https://www.googleapis.com/')) : [...MANIFEST_HOST_PERMISSIONS],
      optional_host_permissions: ['<all_urls>'],
      action: { default_title: 'Open summit' },
      ...(firefox
        ? {
            browser_specific_settings: {
              gecko: {
                // The add-on id on addons.mozilla.org. It can't change after the first upload.
                id: 'summit@studio-whiterock',
                // 140 is the first desktop release with built-in data consent (data_collection_permissions).
                strict_min_version: '140.0',
                // What leaves the browser, and only to the AI provider and sync destinations the user picks (spec §11).
                data_collection_permissions: {
                  required: ['personallyIdentifyingInfo', 'locationInfo', 'authenticationInfo', 'websiteContent', 'browsingActivity'],
                },
              },
            },
          }
        : {}),
      ...(!firefox && process.env.WXT_GOOGLE_CLIENT_ID
        ? {
            oauth2: {
              client_id: process.env.WXT_GOOGLE_CLIENT_ID,
              scopes: ['https://www.googleapis.com/auth/drive.file'],
            },
          }
        : {}),
      // Keeps the extension id stable for unpacked builds so the Google OAuth client keeps matching.
      // Never in the store zip: the store rejects `key` on a new item and assigns its own id.
      ...(!firefox && process.env.WXT_MANIFEST_KEY && !storeZip ? { key: process.env.WXT_MANIFEST_KEY } : {}),
    };
  },
});
