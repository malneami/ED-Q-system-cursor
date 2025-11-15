# ED Queue System - Replit Migration

## Overview
An Emergency Department Queue Management System with:
- Backend API (Express.js + Prisma + PostgreSQL)
- Admin dashboard (Next.js)
- Public display board (Next.js)

Migrated from Vercel to Replit on November 14, 2024.

## Recent Changes
- **2024-11-15**: Fixed Display Board Duplicate Announcements
  - **Root Cause**: EventSource was recreating connection whenever sound mode changed, causing duplicate announcements
  - **Solution**: Removed soundMode dependency from EventSource useEffect, maintains single stable SSE connection
  - **Implementation**: Added soundModeRef to track current sound mode without triggering reconnections
  - **Result**: Each patient token is now announced exactly once when first called
  - **Benefits**: Stable connection, no more duplicate voice/chime announcements, sound mode changes still work correctly

- **2024-11-15**: Added Quick Call Feature to Triage Page
  - **Call Next Button**: Added "📞 Call Next" button in Triage page header for quick patient calling
  - **Automatic Zone Selection**: Automatically calls to "Triage" zone (or first available zone if Triage doesn't exist)
  - **One-Click Operation**: No room selection needed - simple one-click call action
  - **User Feedback**: Shows success message with zone name ("✅ Patient called to [Zone]")
  - **Error Handling**: Displays user-friendly errors (e.g., "no waiting tickets" when queue is empty)
  - **Processing State**: Button disabled during call with "Calling..." text to prevent duplicate calls
  - **Workflow**: Staff can quickly call next patient directly from Triage page without switching to Flow Board

- **2024-11-15**: Display Board Layout Optimization - Removed Zone Cards
  - **Removed Zone Cards**: Eliminated all individual zone sections to reduce clutter and simplify display
  - **Responsive Grid Layout**: Implemented 3:1 grid layout (75% NOW CALLING, 25% sidebar) that prevents overlap
    - Large screens (xl+): Side-by-side layout with proper column spacing
    - Small screens: Vertical stack (NOW CALLING on top, sidebar below)
  - **Narrow Right Sidebar**: Compact 288px sidebar with three stacked sections:
    - **Waiting for Triage** (Purple theme): Shows next patient prominently + up to 12 additional tokens
    - **Recently Called** (Blue theme): Displays last 3 called patients with destination info
    - **Next Up** (Green theme): Shows next 2-3 patients ready to be called
  - **Recently Called History**: New feature tracking last 3 called patients via `recentlyCalledHistoryRef`
  - **Layout Fix**: Replaced fixed positioning with CSS Grid to prevent sidebar overlap on any viewport size

- **2024-11-15**: Fixed Display Board Stability and Single-Patient Focus
  - **Removed Auto-Refresh**: Eliminated automatic page reload feature that was causing disruptive "close/reopen" behavior
  - **SSE-Only Updates**: Display board now relies entirely on Server-Sent Events for smooth, real-time updates
  - **Single Patient Display**: NOW CALLING shows only ONE patient at a time (the most recent call) for maximum clarity
  - **Even Larger Text**: Token number increased to text-9xl (10rem), destination to text-5xl for better visibility
  - **Stable Connection**: No more page reloads - display stays connected continuously via SSE

- **2024-11-15**: Redesigned Display Board with Improved Layout
  - **Large NOW CALLING Section**: Moved to top with full-width prominence, 8xl token numbers (very large for visibility)
  - **One-Time Announcements**: Voice/chime plays once per patient call (tracked via announcedTokensRef)
  - **Manual Replay**: Each NOW CALLING card has 🔊 button to manually re-announce
  - **Next Up Sidebar**: Right sidebar shows next 2-3 patients ready to be called (green theme)
  - **Compact Waiting Queue**: Left section (70% width) with smaller tokens for space efficiency
  - **Better Arabic TTS**: Slower speech rate (0.85) for clearer pronunciation, proper Arial font for Arabic text
  - **Visual Hierarchy**: Blue for NOW CALLING, green for Next Up, purple for triage, CTAS color coding
  - **User Experience**: More human-friendly design with better spacing, gradients, and visual clarity

- **2024-11-15**: Added Arabic Language Support
  - **Database Schema**: Added `nameAr` field to Zone table and `codeAr` field to Room table (optional strings)
  - **Backend API**: All zone/room endpoints accept and return Arabic names in requests/responses
  - **Display Stream**: nowCalling includes `zoneNameAr` and `roomCodeAr` for bilingual display and TTS
  - **Settings Page**: 
    - Added Arabic name input fields for zones and rooms with RTL text support (`dir="rtl"`, right-aligned)
    - Arabic placeholders in Arabic language (e.g., "مثال: الفرز، الحالات الحادة")
    - All CRUD operations persist Arabic data correctly
  - **Display Board**:
    - Bilingual display shows Arabic names below English names with proper RTL formatting
    - Arabic TTS using Web Speech API: announces "المريض رقم [token] إلى [zone] غرفة [room]"
    - Sound mode selector: Chime only / Arabic voice only / Both (persisted in localStorage)
    - TTS prefers Arabic names, falls back to English if Arabic not available
  - **User Workflow**: Staff can enter Arabic names in Settings → Display board automatically shows and announces bilingual names

## Recent Changes
- **2024-11-15**: Merged Display Board into Admin Portal with Professional Redesign
  - **Unified Portal**: Display board now integrated as `/display` page within admin app (port 5000)
  - **Navigation**: Added "Display Board" link (📺 icon) to admin navigation menu
  - **Professional UI Redesign**: 
    - **Large Typography**: Token numbers 3-4x larger (text-6xl), destinations (text-3xl), headers (text-4xl) for across-room visibility
    - **Visual Hierarchy**: Gradient backgrounds, prominent section headers, clear borders and shadows
    - **Patient Count Badges**: Real-time count badges on all sections (Waiting, Now Calling, zones)
    - **Connection Status**: Live/Disconnected indicator with animated green/red dot
    - **Enhanced Now Calling**: Larger cards with pulse animation for newly called patients, 6xl token numbers
    - **CTAS Color Coding**: Patient cards dynamically colored by triage level (CTAS 1=red, 2=orange, 3=yellow, 4=green, 5=blue) with prominent CTAS badge
    - **Zone Cards**: Improved spacing, larger headings (text-2xl), separate waiting/next-up counts
    - **Color Theme**: Purple for triage waiting, CTAS-appropriate colors for active calls, gradient backgrounds
    - **Smooth Animations**: Scale+pulse effect on new calls (limited to 3 iterations), hover effects, fade transitions
  - **All Features Preserved**: SSE real-time updates, fullscreen mode, sound controls, clock, hospital name from settings
  - **Simplified Architecture**: Removed separate web-display workflow - everything accessible from single admin portal

- **2024-11-15**: Completed Settings Feature
  - **Database Schema**: Added SystemSettings table for hospital-wide configuration, extended User table with role enum (ADMIN/DOCTOR/NURSE/RECEPTIONIST) and active status
  - **Settings Page**: Three-tab interface (Zones & Rooms, System Settings, User Management) with modal forms for create/edit operations
  - **API Endpoints**: Complete CRUD operations for zones, rooms, users, and system settings with input validation
  - **Zones & Rooms Management**: Add/edit/delete zones and rooms with validation preventing deletion of zones with existing rooms or active patients
  - **System Settings**: Configure hospital name, token prefix, auto-increment start, and display board refresh rate
  - **User Management**: Create/edit users with role assignment and activate/deactivate functionality
  - **Navigation**: Settings link added to header with ⚙️ icon
  - **TODO**: Authentication middleware needed for production use (endpoints currently lack authorization)

- **2024-11-15**: Completed Flow Board Workflow Enhancements
  - **Two-Column Layout**: Responsive grid layout with waiting queue (2/3 width) and called patients side list (1/3 width)
  - **Called Patients Side List**: Called patients remain visible in dedicated side panel until marked complete (not hidden after call)
  - **CTAS Editing in Flow**: Inline dropdown allows CTAS level changes for already-triaged patients in waiting queue
  - **Visual Design**: Called patients displayed in blue-themed cards with token, CTAS, priority boost indicator, and action buttons
  - **Actions**: Complete, Transfer, and No-show buttons available for both waiting and called patients

- **2024-11-15**: Completed Phase 2 Enhanced Functionality
  - **Real-time SSE Integration**: Live queue updates with connection indicators across all admin pages
  - **Search & Filtering**: Debounced SearchBar component with result counters on Triage page
  - **Bulk Operations**: Multi-select checkboxes, bulk CTAS/zone assignment, bulk transfer/complete with error handling
  - **Priority Boost System**: 
    - Database schema with boost metadata (reason, timestamp, user FK)
    - API validation requiring boost reason
    - CTAS-preserving priority scoring (bands never overlap)
    - PriorityBoostModal with accessibility and duplicate prevention
    - Visual indicators (🔥 badge) for boosted patients
  - **Keyboard Shortcuts System**:
    - Global shortcuts: T (Triage), F (Flow), R (Registration), D (Dashboard)
    - Search focus: / key focuses search on Triage page
    - Help modal: ? key shows all shortcuts, ESC to close
    - Smart input detection (disabled in form fields)
    - Help button in header with categorized shortcuts display

- **2024-11-15**: Completed Phase 1 UI Modernization
  - Installed and configured Tailwind CSS v3 for both web-admin and web-display
  - Created comprehensive reusable component library (Button, Card, Input, Select, Table, Badge, etc.)
  - Implemented dark/light theme toggle with SSR-safe ThemeProvider
  - Refactored all admin pages (dashboard, registration, triage, flow board) with modern responsive design
  - Fixed PostCSS configuration for Tailwind v3 compatibility
  - Added proper SSR guards for Next.js server-side rendering

- **2024-11-14**: Migrated from Vercel to Replit
  - Changed database from SQLite to PostgreSQL (Replit built-in database)
  - Configured Next.js apps to bind to 0.0.0.0 for Replit compatibility
  - Updated API port from 4000 to 3000 (Replit port constraints)
  - Admin dashboard runs on port 5000 (exposed to public)
  - Display board configured for port 5001
  - Fixed TypeScript compilation errors
  - Set up environment variables for API URLs

## Project Architecture

### Monorepo Structure
```
├── apps/
│   ├── api/              # Express backend (port 3000)
│   ├── web-admin/        # Admin interface (port 5000)
│   └── web-display/      # Public display (port 5001)
└── packages/
    └── shared/           # Shared types and utilities
```

### Technology Stack
- **Backend**: Node.js, Express, Prisma ORM
- **Frontend**: Next.js 14, React 18, TypeScript
- **Styling**: Tailwind CSS v3 with custom theme and dark mode support
- **Database**: PostgreSQL (Replit managed)
- **Package Manager**: npm (workspaces)

### Database Schema
- **Zone**: Emergency department zones (Triage, Acute, etc.)
- **Room**: Individual rooms within zones
- **Ticket**: Patient queue tickets with priority boost metadata
  - manualPriorityBoost: Int (0-100)
  - manualPriorityBoostReason: String (required when boosting)
  - manualPriorityBoostedAt: DateTime
  - manualPriorityBoostedById: String (User FK)
- **QueueEntry**: Queue positions for tickets in zones
- **CallEvent**: Audit log of patient calls/transfers
- **User**: Staff users (linked to priority boosts)
- **AuditLog**: System audit trail

### Key Features
1. Patient registration and token generation
2. CTAS-based priority scoring with manual priority boosts
3. Multi-zone queue management
4. Real-time display updates via Server-Sent Events (SSE)
5. CSV/XLSX/PDF import for bulk registration
6. Transfer and recall functionality
7. Bulk operations (assign CTAS/zone, transfer, complete)
8. Search and filtering with debouncing
9. Keyboard shortcuts for navigation and productivity
10. Priority boost system with audit trail

## Environment Configuration

### Required Environment Variables
- `DATABASE_URL`: PostgreSQL connection string (auto-configured by Replit)
- `NEXT_PUBLIC_API_URL`: API base URL for frontend apps
- `NEXT_PUBLIC_API_STREAM_URL`: SSE stream endpoint for real-time updates

### Port Configuration
- API: 3000 (internal)
- Admin Dashboard: 5000 (public-facing via Replit webview)
- Display Board: 5001 (internal)

## Development Workflows

### Active Workflows
1. **api**: Runs the Express backend (`npm run dev:api`)
2. **web-admin**: Runs the admin dashboard with integrated display board (`npm run dev:admin`)

### Commands
- `npm run dev:api`: Start API server with hot reload
- `npm run dev:admin`: Start admin dashboard
- `npm run dev:display`: Start display board
- `cd apps/api && npx prisma migrate dev`: Create new database migration
- `cd apps/api && npx prisma studio`: Open Prisma Studio for database management

## Replit-Specific Configurations
- Next.js configured with `-p <port> -H 0.0.0.0` for proper binding
- Database uses Replit's managed PostgreSQL instead of SQLite
- Environment variables linked via `.env.local` symlinks to app directories
- API uses Replit-supported port 3000 instead of original 4000

## User Preferences
None documented yet.
