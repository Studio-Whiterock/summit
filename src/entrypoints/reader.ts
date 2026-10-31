// Injected on demand (scripting.executeScript) into the open job page; returns what readPosting found.
import { detectSite } from '../lib/sites/detect';
import { readPosting } from '../lib/sites/readers';

export default defineUnlistedScript(() => {
  const site = detectSite(location.href);
  return { url: location.href, site, read: readPosting(document, site) };
});
