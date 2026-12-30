export const E2E_DATABASE_NAME = 'healthnova_e2e_disposable';
export const E2E_DATABASE_USERNAME = 'healthnova_e2e_runner';
const ALLOWED_ATLAS_OPTIONS = new Map([
  ['authSource', new Set(['admin'])],
  ['retryWrites', new Set(['true'])],
  ['w', new Set(['majority'])],
  ['appName', new Set(['HealthNova-E2E'])],
  ['tls', new Set(['true'])],
]);

export function validateE2eMongoConfig({ mode, uri, atlasHost, username }) {
  if (mode !== '1') throw new Error('E2E_TEST_MODE must be exactly 1.');
  if (typeof uri !== 'string' || !uri) throw new Error('An explicit disposable E2E Atlas URI is required.');
  if (typeof atlasHost !== 'string' || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+mongodb\.net$/i.test(atlasHost)) throw new Error('A specific approved MongoDB Atlas host is required.');
  if (username !== E2E_DATABASE_USERNAME) throw new Error('The dedicated E2E Atlas database username is required.');

  let parsed;
  try { parsed = new URL(uri); } catch { throw new Error('The E2E MongoDB URI is invalid.'); }
  if (parsed.protocol !== 'mongodb+srv:') throw new Error('E2E MongoDB must use the Atlas mongodb+srv:// scheme.');
  if (parsed.hostname !== atlasHost.toLowerCase() || parsed.port) throw new Error('The E2E Atlas URI host does not match the approved Atlas host.');
  let uriUsername = '';
  try { uriUsername = decodeURIComponent(parsed.username); } catch { throw new Error('The E2E Atlas URI username is invalid.'); }
  if (uriUsername !== E2E_DATABASE_USERNAME || !parsed.password) throw new Error('The E2E Atlas URI must use the dedicated database user.');
  if (parsed.pathname !== `/${E2E_DATABASE_NAME}`) throw new Error(`E2E MongoDB must use database ${E2E_DATABASE_NAME}.`);
  if (parsed.hash) throw new Error('URI fragments are not allowed for E2E.');
  const seen = new Set();
  for (const [key, value] of parsed.searchParams) {
    if (seen.has(key) || !ALLOWED_ATLAS_OPTIONS.has(key) || !ALLOWED_ATLAS_OPTIONS.get(key).has(value)) {
      throw new Error('The E2E Atlas URI contains an unapproved option.');
    }
    seen.add(key);
  }
  return Object.freeze({ database: E2E_DATABASE_NAME, host: parsed.hostname, username: E2E_DATABASE_USERNAME });
}
