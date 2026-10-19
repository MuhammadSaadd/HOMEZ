// fetch() lookalike that goes through `vercel curl` so tests can reach a protected preview deployment.
import { spawnSync } from 'node:child_process';
export function makeVFetch(base) {
  return async (url, init = {}) => {
    const path = url.replace(base, '');
    const args = ['curl', path, '--deployment', base, '--', '-s', '-i', '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) homeX-launch-test', '-X', init.method || 'GET'];
    for (const [k, v] of Object.entries(init.headers || {})) args.push('-H', `${k}: ${v}`);
    if (init.body) args.push('--data-binary', '@-');
    const cli = process.platform === 'win32' ? [process.execPath, [`${process.env.APPDATA}/npm/node_modules/vercel/dist/index.js`, ...args]] : ['vercel', args];
    const r = spawnSync(cli[0], cli[1], { input: init.body, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
    const out = r.stdout || '';
    const idx = out.lastIndexOf('\r\n\r\n') >= 0 ? out.lastIndexOf('HTTP/') : 0;
    const raw = out.slice(idx);
    const [head, ...rest] = raw.split(/\r?\n\r?\n/);
    const body = rest.join('\n\n');
    const lines = head.split(/\r?\n/);
    const status = Number(lines[0].split(' ')[1]);
    const headers = new Map();
    for (const l of lines.slice(1)) { const i = l.indexOf(':'); if (i > 0) headers.set(l.slice(0, i).toLowerCase(), l.slice(i + 1).trim()); }
    return { status, headers: { get: (k) => headers.get(k.toLowerCase()) ?? null }, text: async () => body, json: async () => JSON.parse(body) };
  };
}
