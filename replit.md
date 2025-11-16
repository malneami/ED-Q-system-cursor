# ED Queue System - Replit Migration

## Overview
The ED Queue System is an Emergency Department Queue Management System designed to streamline patient flow. It comprises a backend API, an admin dashboard, and a public display board. The system aims to enhance efficiency in emergency departments by providing real-time queue management, patient tracking, and clear communication through display boards. Key capabilities include patient registration, priority scoring, multi-zone queue management, and real-time updates.

## User Preferences
None documented yet.

## Metrics and Key Performance Indicators (KPIs)

### Definitions
- **Metric**: A measurable value that tracks operational performance (e.g., average wait time, patient count, service utilization).
- **KPI (Key Performance Indicator)**: A critical metric with a defined performance goal that directly impacts patient care quality and operational efficiency.

### System KPIs and Performance Goals

1. **Average Triage Wait Time per Zone**
   - **Definition**: Time from patient registration to first triage call
   - **Goal**: < 10 minutes
   - **Clinical Impact**: Ensures rapid initial assessment for all patients

2. **Average Visit Duration (Length of Stay)**
   - **Definition**: Time from initial call to completion/discharge
   - **Goal**: Varies by CTAS level and zone
   - **Clinical Impact**: Measures overall ED efficiency and patient flow

3. **Patient Throughput**
   - **Definition**: Number of patients processed per hour/day
   - **Goal**: Maximize without compromising care quality
   - **Clinical Impact**: Indicates ED capacity utilization

4. **CTAS Distribution**
   - **Definition**: Count of patients by CTAS level (1-5)
   - **Goal**: Monitor acuity mix for resource planning
   - **Clinical Impact**: Helps predict staffing and resource needs

5. **Door-to-Doctor Time**
   - **Definition**: Time from registration to physician call (post-triage assignment to destination zone)
   - **Goal**: CTAS 4-5 patients seen within 60 minutes
   - **Clinical Impact**: Ensures timely physician assessment based on acuity

6. **Ancillary Service Utilization**
   - **Definition**: Lab, Radiology, and Nebulization order counts and status tracking
   - **Goal**: Monitor resource usage and identify bottlenecks
   - **Clinical Impact**: Optimizes ancillary service workflow and capacity planning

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
- **Priority Boost System**: Allows for manual priority boosting with reasons, timestamping, and user tracking, visually indicated by a flame badge.
- **Keyboard Shortcuts**: Global shortcuts for navigation and productivity across admin pages.
- **Voice Diagnostics & Installation Guide**: Comprehensive voice diagnostics page (`/voice-diagnostics`) that detects and lists all available browser TTS voices (Arabic, English, and other languages) with individual test buttons. Includes detailed OS-specific installation guides for Windows 10/11, macOS, and Linux to help users install free high-quality Arabic voice packs. Features progressive disclosure with show/hide toggles for long voice lists, browser compatibility tips, and troubleshooting section.
- **Smart Calling System**: Context-aware TTS announcements that adapt based on call history and patient urgency. System tracks call count through CallEvent records and uses different Arabic phrasing for first calls ("توجه إلى" - proceed to) versus recalls ("يرجى التوجه فوراً" - please proceed immediately). For CTAS 1-2 urgent cases, speech rate and volume are automatically increased by 10% (with safe caps at 1.5x rate and 100% volume) to convey urgency. Announcements use token numbers only without patient names for privacy.
- **Ancillary Service Tracking**: Full Lab, Radiology, and Nebulization order tracking integrated into the Flow Board for called patients. Each called patient card includes an expandable panel (accessed via chevron button) with status dropdowns (None/Ordered/Pending/Completed) for each ancillary service. The feature is contextually placed on called patients (actively being treated) rather than waiting patients (not yet seen). Real-time updates via SSE ensure all staff see status changes immediately. All changes are logged in the audit trail with detailed descriptions.
- **Label System**: Flexible tagging system with predefined labels (Lab, Rad, Neb) for quick visual identification. Labels appear as color-coded chips in the header of called patient cards (next to the "Called" badge) and are always visible for immediate recognition. Label management (add/remove) is accessible via the expandable panel. The system supports custom labels for future categorization needs.
- **Metrics & KPI Dashboard**: Comprehensive real-time analytics dashboard displaying 6 key performance indicators with defined performance goals. Features include: (1) Average Triage Wait Time per zone with <10 minute goal, (2) Door-to-Doctor Time from registration to physician call with <60 minute goal for CTAS 4-5 patients, (3) Average Visit Duration from first call to completion, (4) Patient Throughput (patients per hour/day), (5) CTAS Distribution showing patient acuity mix, (6) Ancillary Service Utilization tracking Lab/Radiology/Nebulization orders by status. The dashboard provides time range filters (Today, Last 24h, This Week, This Month, Custom Range), color-coded goal indicators (green for met, red for not met), and real-time SSE updates every 30 seconds with connection status indicator. All metrics use efficient indexed database queries and support multiple triage zones.

### System Design Choices
- **Real-time Updates**: Extensive use of Server-Sent Events (SSE) for live queue updates across all admin pages and the display board, ensuring smooth, continuous data flow without page reloads.
- **CTAS-based Priority**: Core system logic revolves around CTAS (Canadian Triage and Acuity Scale) for patient prioritization, with a mechanism for manual priority boosts that preserve CTAS bands.
- **Bilingual Support**: Integrated Arabic language support in database schema, API, settings, and display board for names, room codes, and TTS.
- **Unified Admin Portal**: The public display board has been integrated as a page within the admin portal to simplify architecture and access.

### Database Schema
- **Zone**: Emergency department zones with `nameAr` for Arabic support.
- **Room**: Individual rooms within zones with `codeAr` for Arabic support.
- **Ticket**: Patient queue tickets, including fields for `manualPriorityBoost`, `manualPriorityBoostReason`, `manualPriorityBoostedAt`, `manualPriorityBoostedById`, and `registrationDate` for tracking ticket creation time.
- **QueueEntry**: Manages patient positions within queues.
- **CallEvent**: Logs all patient call and transfer actions.
- **TicketAncillaryOrder**: Tracks Lab, Radiology, and Nebulization orders for each patient with status tracking (NONE/ORDERED/PENDING/COMPLETED).
- **Label**: Predefined labels for patient categorization (Lab, Rad, Neb) with color codes.
- **TicketLabel**: Many-to-many relationship between tickets and labels for flexible tagging.
- **User**: Stores staff user details, including `role` (ADMIN, DOCTOR, NURSE, RECEPTIONIST) and `active` status.
- **AuditLog**: System audit trail.
- **SystemSettings**: Stores hospital-wide configurations including `tokenResetTime`, `autoDeleteTicketsAfterHours`, `currentDailyToken`, `lastResetDate` for daily token reset and auto-delete functionality, and voice settings (`englishVoiceName`, `arabicVoiceName`, `speechRate`, `speechPitch`, `speechVolume`) for TTS customization.

### Technical Implementation Notes
- **Atomic Token Generation**: Token issuance uses Prisma transactions with atomic increment operations to prevent duplicate tokens under concurrent load. The `currentDailyToken` field is incremented within a transaction with row-level locking, ensuring thread-safe token generation.
- **Background Scheduler**: A background job runs every minute to check for daily reset time and auto-delete conditions, ensuring tokens reset at the configured time and old tickets are automatically purged.
- **Legacy Data Handling**: Auto-delete logic handles both new tickets (with `registrationDate`) and legacy tickets (falling back to `createdAt`) for backward compatibility.
- **Triage Page Data Loading**: The Triage page fetches waiting patients from the Triage zone's queue endpoint (`/queues/{triageZoneId}`) instead of a generic tickets endpoint. This ensures accurate display of patients awaiting triage assessment. The implementation caches the zones state to minimize redundant API calls during SSE updates.
- **Display Board Real-Time Updates**: The display board shows only the most recently called patient in large, room-visible text. Backend sorts called tickets by call timestamp (ascending), ensuring the last array element is always the newest call. SSE updates provide instant (<2s) refresh across all pages.

## External Dependencies
- **PostgreSQL**: Replit's managed PostgreSQL database.
- **Next.js**: Frontend framework.
- **React**: UI library.
- **Express.js**: Backend web application framework.
- **Prisma ORM**: Database toolkit for Node.js and TypeScript.
- **Tailwind CSS**: Utility-first CSS framework for styling.
- **Web Speech API**: Used for text-to-speech functionality on the display board, particularly for Arabic announcements.