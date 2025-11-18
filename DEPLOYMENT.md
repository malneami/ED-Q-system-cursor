# ED Queue System - Deployment Guide

## Overview
This guide covers deploying the ED Queue System to production. The system consists of:
- **API Server** (Express.js) - Port 3000
- **Admin Dashboard** (Next.js) - Port 5000/5001
- **Display Board** (Next.js) - Port 3001
- **PostgreSQL Database**

## Prerequisites

1. **Node.js** >= 18.17.0
2. **PostgreSQL** >= 12
3. **npm** or **yarn**

## Environment Variables

### API Server (`apps/api`)
Create `.env` file in `apps/api/`:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/edq?schema=public"
PORT=3000
NODE_ENV=production
```

### Admin Dashboard (`apps/web-admin`)
Create `.env.local` file in `apps/web-admin/`:
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_API_STREAM_URL=http://localhost:3000/display/stream
```

### Display Board (`apps/web-display`)
Create `.env.local` file in `apps/web-display/`:
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_API_STREAM_URL=http://localhost:3000/display/stream
```

**For Production:**
- Replace `localhost` with your actual domain/IP
- Use HTTPS URLs for production
- Ensure all services can communicate with each other

## Database Setup

1. **Create PostgreSQL Database:**
```bash
createdb edq
# Or using psql:
psql -U postgres
CREATE DATABASE edq;
```

2. **Run Prisma Migrations:**
```bash
cd apps/api
DATABASE_URL="postgresql://user:password@localhost:5432/edq?schema=public" npx prisma migrate deploy
```

3. **Generate Prisma Client:**
```bash
cd apps/api
DATABASE_URL="postgresql://user:password@localhost:5432/edq?schema=public" npx prisma generate
```

## Building for Production

### 1. Install Dependencies
```bash
npm install
```

### 2. Build All Applications
```bash
# Build API
npm run -w @ed-q/api build

# Build Admin Dashboard
npm run -w @ed-q/web-admin build

# Build Display Board
npm run -w @ed-q/web-display build
```

## Running in Production

### Option 1: Using npm scripts (Development/Testing)

**Terminal 1 - API Server:**
```bash
cd apps/api
DATABASE_URL="postgresql://user:password@localhost:5432/edq?schema=public" npm start
```

**Terminal 2 - Admin Dashboard:**
```bash
cd apps/web-admin
npm start
```

**Terminal 3 - Display Board:**
```bash
cd apps/web-display
npm start
```

### Option 2: Using PM2 (Recommended for Production)

1. **Install PM2:**
```bash
npm install -g pm2
```

2. **Create PM2 Ecosystem File** (`ecosystem.config.js`):
```javascript
module.exports = {
  apps: [
    {
      name: 'edq-api',
      script: 'dist/server.js',
      cwd: './apps/api',
      env: {
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:password@localhost:5432/edq?schema=public',
        PORT: 3000
      },
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M'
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
      watch: false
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
      watch: false
    }
  ]
};
```

3. **Start with PM2:**
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # Follow instructions to enable auto-start on boot
```

4. **PM2 Commands:**
```bash
pm2 list          # View running apps
pm2 logs          # View logs
pm2 restart all    # Restart all apps
pm2 stop all      # Stop all apps
pm2 delete all    # Remove all apps
```

### Option 3: Docker Deployment

Create `Dockerfile` in root:
```dockerfile
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY apps/*/package.json ./apps/*/
COPY packages/*/package.json ./packages/*/

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build all applications
RUN npm run -w @ed-q/api build
RUN npm run -w @ed-q/web-admin build
RUN npm run -w @ed-q/web-display build

# Production image
FROM node:18-alpine

WORKDIR /app

# Copy built files and dependencies
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/web-admin/.next ./apps/web-admin/.next
COPY --from=builder /app/apps/web-admin/public ./apps/web-admin/public
COPY --from=builder /app/apps/web-admin/package.json ./apps/web-admin/
COPY --from=builder /app/apps/web-display/.next ./apps/web-display/.next
COPY --from=builder /app/apps/web-display/public ./apps/web-display/public
COPY --from=builder /app/apps/web-display/package.json ./apps/web-display/

EXPOSE 3000 5000 3001

CMD ["node", "apps/api/dist/server.js"]
```

Create `docker-compose.yml`:
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: edq
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

  api:
    build: .
    command: node apps/api/dist/server.js
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/edq?schema=public
      PORT: 3000
      NODE_ENV: production
    ports:
      - "3000:3000"
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - ./apps/api/prisma:/app/apps/api/prisma

  admin:
    build: .
    command: sh -c "cd apps/web-admin && npm start"
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_API_URL: http://localhost:3000
      NEXT_PUBLIC_API_STREAM_URL: http://localhost:3000/display/stream
    ports:
      - "5000:5000"
    depends_on:
      - api

  display:
    build: .
    command: sh -c "cd apps/web-display && npm start"
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_API_URL: http://localhost:3000
      NEXT_PUBLIC_API_STREAM_URL: http://localhost:3000/display/stream
    ports:
      - "3001:3001"
    depends_on:
      - api

volumes:
  postgres_data:
```

**Deploy with Docker:**
```bash
docker-compose up -d
```

## Reverse Proxy Setup (Nginx)

For production, use Nginx as a reverse proxy:

```nginx
# /etc/nginx/sites-available/edq
server {
    listen 80;
    server_name your-domain.com;

    # Admin Dashboard
    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # API
    location /api {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # SSE support
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 24h;
    }

    # Display Board
    location /display {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable and restart:
```bash
sudo ln -s /etc/nginx/sites-available/edq /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

## SSL/HTTPS Setup (Let's Encrypt)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

## Cloud Deployment Options

### Heroku
1. Create `Procfile`:
```
web: cd apps/api && node dist/server.js
admin: cd apps/web-admin && npm start
display: cd apps/web-display && npm start
```

2. Deploy:
```bash
heroku create
heroku addons:create heroku-postgresql
git push heroku main
```

### Railway
1. Connect GitHub repository
2. Add PostgreSQL service
3. Set environment variables
4. Deploy automatically on push

### DigitalOcean App Platform
1. Connect repository
2. Configure build commands
3. Add PostgreSQL database
4. Set environment variables

## Post-Deployment Checklist

- [ ] Database migrations applied
- [ ] Environment variables configured
- [ ] All services running
- [ ] Database connection working
- [ ] Admin dashboard accessible
- [ ] Display board accessible
- [ ] API endpoints responding
- [ ] SSE streaming working
- [ ] Voice announcements working (if enabled)
- [ ] SSL certificate installed (production)
- [ ] Firewall rules configured
- [ ] Backups configured

## Troubleshooting

### Database Connection Issues
- Verify DATABASE_URL format
- Check PostgreSQL is running
- Verify network connectivity
- Check firewall rules

### SSE Not Working
- Verify NEXT_PUBLIC_API_STREAM_URL
- Check proxy buffering is disabled
- Verify CORS settings
- Check browser console for errors

### Build Errors
- Clear `.next` folders: `rm -rf apps/*/.next`
- Clear node_modules: `rm -rf node_modules apps/*/node_modules`
- Reinstall: `npm install`
- Rebuild: `npm run -w @ed-q/api build`

## Support

For issues or questions, check the main README or project documentation.

