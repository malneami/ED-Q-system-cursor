module.exports = {
  apps: [
    {
      name: 'edq-api',
      script: 'dist/server.js',
      cwd: './apps/api',
      env: {
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/edq?schema=public',
        PORT: 3000
      },
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true
    },
    {
      name: 'edq-admin',
      script: 'node_modules/.bin/next',
      args: 'start -p 5000 -H 0.0.0.0',
      cwd: './apps/web-admin',
      env: {
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: 'http://localhost:3000',
        NEXT_PUBLIC_API_STREAM_URL: 'http://localhost:3000/display/stream'
      },
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      error_file: './logs/admin-error.log',
      out_file: './logs/admin-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true
    },
    {
      name: 'edq-display',
      script: 'node_modules/.bin/next',
      args: 'start -p 3001 -H 0.0.0.0',
      cwd: './apps/web-display',
      env: {
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: 'http://localhost:3000',
        NEXT_PUBLIC_API_STREAM_URL: 'http://localhost:3000/display/stream'
      },
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      error_file: './logs/display-error.log',
      out_file: './logs/display-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true
    }
  ]
};

