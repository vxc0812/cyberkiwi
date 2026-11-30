import { spawn } from 'node:child_process';

const command = process.platform === 'win32' ? 'tsx.cmd' : 'tsx';
const child = spawn(command, ['server.ts'], {
  env: {
    ...process.env,
    ENABLE_RAW_READ_API: process.env.ENABLE_RAW_READ_API ?? 'true',
  },
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
