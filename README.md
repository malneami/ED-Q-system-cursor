# ED Queue System

Emergency Department Queue Management System - A comprehensive solution for managing patient flow in emergency departments.

## Features

- 🏥 **Real-time Queue Management** - Live updates via Server-Sent Events (SSE)
- 📋 **Patient Registration** - Bulk CSV/PDF upload with auto-triage assignment
- 🎯 **CTAS-based Priority** - Canadian Triage and Acuity Scale integration
- 📊 **Multi-zone Management** - Organize patients by zones and rooms
- 🔊 **Smart Voice Announcements** - Arabic/English TTS with context-aware messaging
- 📺 **Public Display Board** - Large-screen display for patient calling
- 👥 **User Management** - Role-based access (Admin, Doctor, Nurse, Receptionist)
- 🏷️ **Label System** - Flexible patient categorization
- 📈 **Ancillary Tracking** - Lab, Radiology, and Nebulization order tracking
- ⚡ **Priority Boost** - Manual priority adjustment with audit trail
- 🔄 **Auto Token Reset** - Daily token counter reset
- 🗑️ **Auto-cleanup** - Automatic deletion of old tickets

## Quick Start

### Prerequisites
- Node.js >= 18.17.0
- PostgreSQL >= 12
- npm

### Installation

1. **Clone the repository:**
```bash
git clone <repository-url>
cd ED-Q-system-1\ 2
```

2. **Install dependencies:**
```bash
npm install
```

3. **Set up database:**
```bash
# Create database
createdb edq

# Run migrations
cd apps/api
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/edq?schema=public" npx prisma migrate deploy
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/edq?schema=public" npx prisma generate
```

4. **Configure environment variables:**
   - `apps/api/.env` - Database URL and API settings
   - `apps/web-admin/.env.local` - API URLs
   - `apps/web-display/.env.local` - API URLs

5. **Build for production:**
```bash
npm run -w @ed-q/api build
npm run -w @ed-q/web-admin build
npm run -w @ed-q/web-display build
```

6. **Start services:**
```bash
# Terminal 1 - API
cd apps/api
npm start

# Terminal 2 - Admin Dashboard
cd apps/web-admin
npm start

# Terminal 3 - Display Board
cd apps/web-display
npm start
```

## Development

```bash
# Start API in development mode
npm run dev:api

# Start Admin Dashboard
npm run dev:admin

# Start Display Board
npm run dev:display
```

## Project Structure

```
ED-Q-system-1 2/
├── apps/
│   ├── api/              # Express.js backend API
│   ├── web-admin/        # Next.js admin dashboard
│   └── web-display/      # Next.js public display board
├── packages/
│   └── shared/           # Shared types and utilities
└── package.json          # Root workspace configuration
```

## Key Pages

- **Admin Dashboard** (`/`) - Main dashboard
- **Registration** (`/registration`) - Patient registration with CSV/PDF upload
- **Triage** (`/triage`) - Triage queue management
- **Flow Board** (`/flow`) - Zone-based queue management
- **Display Board** (`/display`) - Public display for patient calling
- **Settings** (`/settings`) - System configuration

## Technology Stack

- **Backend**: Node.js, Express.js, Prisma ORM
- **Frontend**: Next.js 14, React 18, TypeScript
- **Styling**: Tailwind CSS v3
- **Database**: PostgreSQL
- **Real-time**: Server-Sent Events (SSE)

## Documentation

- [Deployment Guide](./DEPLOYMENT.md) - Production deployment instructions
- [Replit Documentation](./replit.md) - Detailed system architecture

## License

Private - All rights reserved

## Support

For deployment and configuration help, see [DEPLOYMENT.md](./DEPLOYMENT.md)

