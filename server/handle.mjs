import { getStore } from '@netlify/blobs';
import { route } from './api.mjs';

export default async function handle(request, context) {
  const store = getStore({ name: 'malik-skills-v1', consistency: 'strong' });
  const digest = globalThis.Netlify?.env?.get('MALIK_OWNER_DIGEST') || process.env.MALIK_OWNER_DIGEST;
  return route(request, { store, digest, after: (task) => context.waitUntil(task) });
}
