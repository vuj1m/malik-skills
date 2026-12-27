import handle from '../../server/handle.mjs';
export default handle;
export const config = {
  path: '/owner-signin',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: 'ip', windowSize: 60, windowLimit: 10 },
};
