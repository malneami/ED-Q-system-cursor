# ED Queue System - Replit Migration

## Overview
The ED Queue System is an Emergency Department Queue Management System designed to streamline patient flow. It comprises a backend API, an admin dashboard, and a public display board. The system aims to enhance efficiency in emergency departments by providing real-time queue management, patient tracking, and clear communication through display boards. Key capabilities include patient registration, priority scoring, multi-zone queue management, and real-time updates.

## User Preferences
None documented yet.

## System Architecture

### Monorepo Structure
The project is organized as a monorepo:
- `apps/api`: Express.js backend.
- `apps/web-admin`: Next.js admin dashboard, now integrating the display board.
- `apps/web-display`: (Deprecated, merged into `web-admin`)
- `packages/shared`: Contains shared types and utilities.

### Technology Stack
- **Backend**: Node.js, Express.js, Prisma ORM.
- **Frontend**: Next.js 14, React 18, TypeScript.
- **Styling**: Tailwind CSS v3 with custom theme and dark mode support.
- **Database**: PostgreSQL (Replit managed).
- **Package Manager**: npm workspaces.

### UI/UX Decisions and Features
- **Admin Dashboard**: Modern, responsive design with a component library, dark/light theme, and real-time SSE updates. Includes features like search, filtering, bulk operations, and keyboard shortcuts.
- **Display Board (Integrated into Admin Portal)**:
    - Professional redesign with large typography for token numbers and destinations for across-room visibility.
    - Visual hierarchy with gradient backgrounds, prominent headers, and clear borders.
    - Real-time connection status indicator.
    - Enhanced "Now Calling" section with pulse animation for new calls, and CTAS color coding (red for CTAS 1, orange for CTAS 2, etc.).
    - Bilingual display support (English and Arabic) with RTL formatting and Arabic TTS.
    - Waiting time estimates for Triage, Fast Track, and Clinic zones based on average patient time.
- **Patient Registration with Auto-Triage**:
    - Drag-and-drop CSV/PDF upload with instant preview and client-side parsing (CSV) or server-side parsing (PDF).
    - Comprehensive validation with detailed error messaging for partial failures.
    - Automatic assignment to Triage zone on registration (single or bulk) so nurses can immediately use "Call Next".
    - Smart queue management: patients automatically removed from Triage queue when assigned to destination zone.
- **Settings Feature**: Comprehensive management for zones, rooms, system-wide configurations (hospital name, token prefix, daily token reset time, auto-delete thresholds), and user management with role assignment (ADMIN, DOCTOR, NURSE, RECEPTIONIST).
- **Daily Token Reset System**: Automatic daily token counter reset at configurable time (default 7:00 AM) with background scheduler running every minute. Token numbering restarts from configurable start value while preserving existing patients until auto-deleted.
- **Auto-Delete System**: Configurable automatic deletion of ALL tickets (waiting + completed) after specified hours (default 24 hours). Handles both new tickets (with registrationDate) and legacy tickets (using createdAt as fallback).
- **Dashboard Alerts**: Warning banner for old uncalled patients from previous days, with metrics showing last reset date and daily token count.
- **Flow Board**: Two-column layout displaying waiting queue and a dedicated side panel for called patients until completion. Inline CTAS editing for triaged patients.
- **Call Again Feature**: Allows staff to re-announce called patients who didn't respond to initial calls. Tracks call count with visual badge indicator (e.g., "Called 2x"), increments Ticket.callCount atomically, logs each re-call in CallEvent with action "call_again", and broadcasts updates via SSE for real-time UI sync across all clients.
- **Priority Boost System**: Allows for manual priority boosting with reasons, timestamping, and user tracking, visually indicated by a flame badge.
- **Keyboard Shortcuts**: Global shortcuts for navigation and productivity across admin pages.

### System Design Choices
- **Real-time Updates**: Extensive use of Server-Sent Events (SSE) for live queue updates across all admin pages and the display board, ensuring smooth, continuous data flow without page reloads.
- **CTAS-based Priority**: Core system logic revolves around CTAS (Canadian Triage and Acuity Scale) for patient prioritization, with a mechanism for manual priority boosts that preserve CTAS bands.
- **Bilingual Support**: Integrated Arabic language support in database schema, API, settings, and display board for names, room codes, and TTS.
- **Unified Admin Portal**: The public display board has been integrated as a page within the admin portal to simplify architecture and access.

### Database Schema
- **Zone**: Emergency department zones with `nameAr` for Arabic support.
- **Room**: Individual rooms within zones with `codeAr` for Arabic support.
- **Ticket**: Patient queue tickets, including fields for `manualPriorityBoost`, `manualPriorityBoostReason`, `manualPriorityBoostedAt`, `manualPriorityBoostedById`, `registrationDate` for tracking ticket creation time, and `callCount` for tracking how many times a patient has been called.
- **QueueEntry**: Manages patient positions within queues.
- **CallEvent**: Logs all patient call and transfer actions, including "call_again" actions for re-announcements.
- **User**: Stores staff user details, including `role` (ADMIN, DOCTOR, NURSE, RECEPTIONIST) and `active` status.
- **AuditLog**: System audit trail.
- **SystemSettings**: Stores hospital-wide configurations including `tokenResetTime`, `autoDeleteTicketsAfterHours`, `currentDailyToken`, and `lastResetDate` for daily token reset and auto-delete functionality.

### Technical Implementation Notes
- **Atomic Token Generation**: Token issuance uses Prisma transactions with atomic increment operations to prevent duplicate tokens under concurrent load. The `currentDailyToken` field is incremented within a transaction with row-level locking, ensuring thread-safe token generation.
- **Atomic Call Count Tracking**: Call Again feature uses Prisma's atomic increment (`callCount: { increment: 1 }`) to prevent race conditions when multiple staff members re-call the same patient simultaneously.
- **Background Scheduler**: A background job runs every minute to check for daily reset time and auto-delete conditions, ensuring tokens reset at the configured time and old tickets are automatically purged.
- **Legacy Data Handling**: Auto-delete logic handles both new tickets (with `registrationDate`) and legacy tickets (falling back to `createdAt`) for backward compatibility.
- **Database Migration Strategy**: Development uses `npx prisma db:push` to synchronize schema changes directly to the database per project guidelines. For production deployment, versioned Prisma migrations should be generated and applied using `prisma migrate deploy` to ensure schema consistency across all environments.

## External Dependencies
- **PostgreSQL**: Replit's managed PostgreSQL database.
- **Next.js**: Frontend framework.
- **React**: UI library.
- **Express.js**: Backend web application framework.
- **Prisma ORM**: Database toolkit for Node.js and TypeScript.
- **Tailwind CSS**: Utility-first CSS framework for styling.
- **Web Speech API**: Used for text-to-speech functionality on the display board, particularly for Arabic announcements.