import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const webRoot = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(webRoot, '../../.env') });

const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const port = process.env.WEB_PORT && process.env.WEB_PORT.trim() !== '' ? process.env.WEB_PORT.trim() : '3000';

if (!/^[1-9]\d*$/.test(port) || Number(port) > 65535) {
  console.error('WEB_PORT deve ser um inteiro entre 1 e 65535');
  process.exit(1);
}

const hostname = process.env.WEB_HOST && process.env.WEB_HOST.trim() !== '' ? process.env.WEB_HOST.trim() : '0.0.0.0';

const child = spawn('next', [mode, '--port', port, '--hostname', hostname], {
  cwd: webRoot,
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
