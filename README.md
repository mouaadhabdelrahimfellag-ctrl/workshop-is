# HeavyTorque — Automotive & Heavy Equipment Repair Workshop Information System

Full-stack web application built with **React + TypeScript + Tailwind CSS**, **Node.js + Express**, and **SQLite (`node:sqlite`)**.

## Quick Start

1. **Start Backend + Built Frontend (Port 3001):**
   ```bash
   cd server
   node index.js
   ```
   Open `http://localhost:3001` in your browser.

2. **Development Mode (Hot Reload):**
   - Terminal 1: `cd server && node index.js`
   - Terminal 2: `cd client && npm run dev` (opens `http://localhost:5173`, proxying `/api` and `/uploads` to `:3001`)

3. **Run End-to-End Tests:**
   ```bash
   cd server
   node --test test_e2e.mjs
   ```

## Demo Stakeholder Accounts (Password: `Workshop2026!`)
- **Workshop Manager:** `manager@heavytorque.io`
- **Mechanic (Heavy Diesel & Hydraulics):** `karim@heavytorque.io`
- **Mechanic (Powertrain & Diagnostics):** `lucas@heavytorque.io`
- **Inventory Manager:** `inventory@heavytorque.io`
- **Customer:** `marc.bouchard@terrassement-bouchard.fr`

You can also use the **1-click Stakeholder Access** cards on the login screen or the **Quick Switch Role** selector in the sidebar.
