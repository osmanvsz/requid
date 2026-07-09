module.exports = {
  apps: [
    {
      name: 'app',
      // Load .env on every (re)start so PM2 doesn't keep stale values.
      script: '/bin/bash',
      args: ['-lc', 'set -a; source ./.env; set +a; exec bun start'],
      cwd: '/home/ubuntu/app/requid',
      autorestart: true,
      watch: false,
    },
  ],
};
