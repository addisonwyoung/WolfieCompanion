# Wolfie Companion

**[Open Wolfie Companion](https://wolfiecompanion.vercel.app)**

## Deployment Notes

Features using our Render-hosted backend, including library occupancy, may load slowly on the first request while the free-tier service wakes from inactivity. The interactive campus map may also take a moment to fully load on initial access.

## Overview

Wolfie Companion brings academic planning, student connections, and campus resources together for Stony Brook University students. Built for CSE 416, it helps students find classmates, organize coursework, and build a community, especially when arriving as a new, transfer, or commuter student. Student features require a verified `@stonybrook.edu` Google account.

## Features

- Editable profiles, private avatars, and controls for profile sharing, discovery, and communication.
- Semester-aware courses with professor/section selection, manual entry, and optional schedule-image OCR with review before saving.
- Classmate discovery and ranked recommendations, friend requests, persistent direct/group messaging, and Study Buddies groups with meeting-time suggestions.
- Assignments and exams, an agenda/calendar, persistent in-app reminders, and an optional email-reminder integration.
- Anonymous course reviews with verified-enrollment checks, moderation, and review editing/deletion.
- Campus Explorer with searchable locations and maps, plus Study Spot Finder with university library occupancy and historical charts.

Enrollment verification is an application workflow, not official university registration verification. OCR, maps, review moderation, and email delivery depend on their configured external services.

## Documentation

### Technical repository documentation

- [Client reference](client/README.md) and [server reference](server/README.md): implementation, configuration, commands, and integration details.
- [Local setup and configuration assessment](docs/m5-reproducibility.md): backend provisioning, environment inventory, and reproducibility limitations. This dated assessment predates deployment and authenticated hosted OCR; use the package references for current commands and deployment behavior.
- [Account and Google OAuth setup](docs/supabase-accounts.md): database policies, identity requirements, and provider configuration.
- [Testing plan and results](docs/test-plan-and-results.md): testing approach and recorded fixes; package references list automated checks.
- [Privacy and authorization](docs/student-privacy-authorization.md), [academic items and reminders](docs/academic-items.md), and [library occupancy](docs/library-occupancy.md): feature contracts and verification details.
- [OpenSpec specifications](openspec/specs) and [change records](openspec/changes): feature requirements, decisions, and implementation history.

### Semester milestone documentation

- [Comprehensive semester milestone documentation (Google Docs)](https://docs.google.com/document/d/1f1Zdz_4PdJH9bZhbOOEHJWyLW39ugBp4Z5NcvtF415Y/edit?usp=sharing) — development throughout the semester
- [Milestone 1 proposal](docs/m1-doc.md)
- [Milestone 2 historical design](docs/m2-doc.md): original September 28 architecture and technology decisions
- [Design document](docs/design-doc.md): original design and prototype context with later amendments; the architecture below describes the current implementation
- [Milestones 3–4 feature implementation](docs/m3-m4-feature-implementation.md)
- [Milestone 5 reproducibility assessment](docs/m5-reproducibility.md)
- [Final report and retrospective](docs/final-report.md)

## Contributors

Harvey Cao, Karen Elshemy, Mina Jaromy, and Addison Young.

## Deployment and architecture

The React client is hosted on Vercel, with `/api` requests forwarded to Express on Render. Most application data flows directly between the client and Supabase under row-level security and restricted database functions. Express handles operations that need private credentials or external-service access. Prisma remains a tooling scaffold; the current API does not use it for application data access.

## Architecture Diagram
<img width="3088" height="2731" alt="Wolfie_Companion_architecture" src="https://github.com/user-attachments/assets/9fdbce0d-59be-405c-8969-bf57a7f40fae" />

## Technology Stack and Reasoning

### Frontend: React + TypeScript + Vite

- React builds the application pages for sign-in, profiles, courses, classmates, friendships, direct and group messages, study groups, reminders, course reviews, recommendations, and campus resources.
- TypeScript adds type checking, which helps catch mistakes while we work with user, course, and schedule data.
- Vite runs the client during development and builds it for deployment.
- The Supabase JavaScript client lets the frontend sign in, read and update permitted data, call database functions, upload avatars, and receive real-time updates.
- The campus map uses Leaflet/React-Leaflet and MapLibre, with map styles and tiles from MapTiler.

### Backend: Node.js + Express + TypeScript

- Express provides selected `/api` routes for operations that need server-side handling.
- The API handles course-review publishing and moderation, avatar and authorized peer-picture operations, schedule-image OCR preview/import, and the Stony Brook Libraries occupancy and history proxy.
- Express keeps private service credentials on the server and checks requests before performing those operations.
- Most other application data requests go from the frontend directly to Supabase and are protected by database permissions.

### Database: Supabase PostgreSQL

- PostgreSQL stores profiles, course enrollment, friendships, messages, study groups, academic items and reminders, course reviews, and campus locations.
- Our data has relationships between students, courses, and groups, so a relational database fits the application.
- Row-level security (RLS), database functions, and RPCs check access for operations made directly through Supabase.
- Course recommendations use database RPC results and client-side ranking logic.

### Authentication: Supabase Auth + Google OAuth

- Supabase Auth manages Google sign-in and user sessions.
- Database checks restrict student features to eligible accounts.

### File Storage: Supabase Storage

- Supabase Storage holds private avatar images.
- The client can access a student's own image, while authorized peer-picture operations go through Express.

### Real-Time Updates: Supabase Realtime

- Supabase Realtime sends database-change updates used by messaging and friendship features.
- The current application does not use the Socket.IO server from our initial M2 plan.

### Email Reminders: Supabase Cron, Edge Functions, and Brevo

- Academic reminders appear in the application.
- The repository also includes an optional email path: Supabase Cron invokes an Edge Function, which checks reminders and sends email through Brevo to opted-in recipients.
- Email delivery needs deployment and provider configuration before it is available. The application does not send native push notifications.

### Other Services

- **OpenAI Moderation API:** checks course-review text through the Express server before publishing.
- **Google Cloud Vision:** can extract course text from schedule images when configured. Students can enter courses manually without OCR.
- **Stony Brook Libraries service:** provides occupancy and historical data through the Express proxy, which caches results in memory.
- **MapTiler:** supplies map styles and tiles; campus location records are stored in Supabase.
