# SRM University AP - Graduate Outcomes (GO) Management System

## Project Overview
The Graduate Outcomes Management System is a comprehensive, full-stack web application built for SRM University AP. It enables students to upload achievements (internships, placements, certifications, etc.) and allows faculty and HODs to verify them. The platform tracks real-time progress against core Graduate Outcomes (GOs) to prepare the university for NBA and NAAC accreditation.

## Technology Stack

### Frontend (Client-Side)
- **Framework:** React 19 with TypeScript
- **Build Tool:** Vite for lightning-fast HMR and optimized production builds
- **Styling:** Tailwind CSS 4 for rapid UI development and responsive design
- **Animations:** Framer Motion for premium micro-interactions, modal transitions, and dynamic components
- **Icons:** Lucide React for clean, consistent SVG iconography
- **Routing:** React Router DOM (v7) for secure, role-based navigation and nested layouts
- **Data Visualization:** Recharts for rendering Outcome Radar graphs and metric distributions
- **HTTP Client:** Axios with JWT interceptors for secure API communication

### Backend (Server-Side)
- **Runtime:** Node.js (v20)
- **Framework:** Express.js for robust REST API routing and middleware management
- **Language:** TypeScript for end-to-end type safety
- **Database:** MySQL 8.0 for relational data storage (ACID compliant)
- **Database Driver:** `mysql2/promise` for asynchronous SQL queries without ORM overhead
- **Authentication:** JSON Web Tokens (JWT) for stateless, secure session management
- **Password Security:** `bcryptjs` for cryptographic password hashing
- **File Uploads:** `multer` for handling `multipart/form-data` and processing student certificate uploads
- **Containerization:** Docker & Docker Compose for orchestrated, consistent local development environments

## Key Features Implemented

### 1. Role-Based Dashboards
- **Student Dashboard:** View pending/verified documents, track personal GO attainment via Radar charts, and upload new achievements.
- **Faculty Dashboard:** Review pending submissions from students in their department, approve/reject documents with comments.
- **HOD Dashboard:** Department-wide overview, track cohort GO metrics, and oversee faculty verification queues.
- **Admin Dashboard:** Manage users, system logs, and platform configurations.
- **Public Portal:** View aggregate university statistics securely.

### 2. Profile & Security Management
- Comprehensive profile viewing and editing capabilities.
- Simulated 6-digit OTP phone number verification.
- Secure password updating flows.
- Session persistence options ("Remember Me" functionality).

### 3. End-to-End Integration
- Frontend and backend are completely decoupled but integrated via RESTful APIs.
- JWT tokens are automatically injected into protected requests.
- Full support for multipart file uploads, allowing students to submit proof of their achievements directly to the server.

### 4. Infrastructure & Deployment Ready
- Configured with `docker-compose` to seamlessly launch the MySQL database (auto-seeded with schema) and the Node.js API simultaneously.
- Clean environment variable management (`.env.example`).
- 100% strict TypeScript compilation across both frontend and backend codebases.

---
*Generated automatically upon project completion.*
