# Vercel Deployment & Paytm Gateway Verification Guide

This guide explains how to deploy the **DClub Storefront** (`@dclub/web`) to **Vercel** from this monorepo and how to ensure your website passes **Paytm Payment Gateway verification**.

---

## 1. Understanding the Monorepo Concept

### Why is this a Monorepo?
In a traditional project, your Next.js website lives in the root directory. 
In this project, you have a **monorepo** managed with Turborepo:
```
dclub/
├── package.json              <-- Root workspace manager
├── turbo.json                <-- Turborepo pipeline cache
├── packages/                 <-- Shared code imported by apps
│   ├── config/               <-- Brand name, legal links, addresses
│   ├── ui/                   <-- Shared buttons, cards, layout components
│   ├── schema/               <-- Validation schemas
│   ├── types/                <-- TypeScript interfaces
│   └── utils/                <-- Helper functions
└── apps/
    ├── web/                  <-- The Next.js Storefront (Deploy this to Vercel)
    ├── api/                  <-- Fastify backend API (runs with local PostgreSQL)
    └── admin/                <-- Admin panel
```

When you deploy to Vercel, you are **only deploying `apps/web`**, but Vercel needs access to the `packages/` folder so it can compile `@dclub/ui` and `@dclub/config`.

---

## 2. Step-by-Step Vercel Deployment

### Step 1: Import the Repository
1. Log in to your [Vercel Dashboard](https://vercel.com).
2. Click **"Add New..."** → **"Project"**.
3. Select your `dclub` GitHub / Git repository.

### Step 2: Configure Project Settings (CRITICAL)
Before clicking "Deploy", configure the following in the project settings screen:

1. **Framework Preset**: `Next.js` (automatically detected).
2. **Root Directory**:
   - Click **"Edit"** next to Root Directory.
   - Select **`apps/web`**.
   - Make sure **"Include source files outside of the Root Directory in the Build Step"** is **CHECKED** (enabled). This allows Vercel to access `packages/ui` and `packages/config`.
3. **Build Command**:
   - Vercel will automatically detect Turborepo. If you customize it, set:
     ```bash
     cd ../.. && npx turbo run build --filter=@dclub/web
     ```
4. **Output Directory**: Leave as default (`.next`).

### Step 3: Add Environment Variables
In the **Environment Variables** section on Vercel, add:
| Variable Name | Value | Description |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.yourdomain.com/api/v1` *(or leave blank / local IP during test)* | Your deployed Fastify backend API |

The backend now uses local PostgreSQL and local media storage. A Vercel-hosted frontend cannot reach `localhost` on the backend machine; configure a secured public API hostname routed to the machine, or run the frontend locally on the same computer. Do not add database credentials to frontend environment variables.

> [!NOTE]
> **Zero Downtime Fallback**: Even if your backend is not deployed or is offline, all **4 mandatory policy pages and About page will load instantly** because they are pre-rendered statically with the official policy documents.

### Step 4: Deploy
Click **"Deploy"**. Vercel will build and assign you a URL (e.g. `https://dclub-storefront.vercel.app`).

---

## 3. Paytm Payment Gateway Verification Checklist

When Paytm calls and visits your website to verify your merchant account, their verification officer performs a manual inspection against RBI/Payment Aggregator guidelines.

### Checklist:
- [x] **Website Live & Responsive**: Deployed on a fast, reliable URL (Vercel or custom domain).
- [x] **Merchant Identity Matches KYC**:
  - **Business Entity**: `Krishiv Enterprise`
  - **Brand**: `DClub`
  - **Proprietor / Owner**: `Mr. Sahil Ambaliya`
  - **Business Type**: `Sole Proprietorship`
- [x] **All 4 Mandatory Policies Live & Linked in Footer**:
  1. **Terms & Conditions**: `/terms` or `/terms-and-conditions`
  2. **Privacy Policy**: `/privacy` or `/privacy-policy`
  3. **Cancellation & Refund Policy**: `/cancellation-and-refund` or `/refund`
  4. **Shipping & Delivery Policy**: `/shipping-and-delivery` or `/shipping`
- [x] **About Us Page**: `/about` clearly visible in header navigation and footer.
- [x] **Contact Us Page**: `/contact` with operational address, customer support email, and phone number.
- [x] **Catalog & Pricing**: Products displayed with transparent pricing in Indian Rupees (`INR` / `₹`).
- [x] **Cart & Checkout**: Working shopping cart and checkout UI.

### Test Links to Click Before Submitting to Paytm:
1. `https://<your-vercel-domain>/terms`
2. `https://<your-vercel-domain>/privacy`
3. `https://<your-vercel-domain>/cancellation-and-refund`
4. `https://<your-vercel-domain>/shipping-and-delivery`
5. `https://<your-vercel-domain>/about`
6. `https://<your-vercel-domain>/contact`

---

## 5. Applying Database Migrations

The backend database uses PostgreSQL SQL migrations. From the repository root, start the local database and apply pending migrations with:

```powershell
.\database\scripts\start-local.ps1
npm --prefix database run migrate
```
