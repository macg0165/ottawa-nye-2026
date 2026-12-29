# Ottawa NYE 2026 — Non-Club Field Guide (`nye.macgillivary.dev`)

Mobile-first static reference website built from the **Ottawa Non-Club NYE Guide** (verified Dec 27, 2026).

## What's Included

- **`site/index.html` — Venues & Interactive Map**
  - All **81 non-club venues** across Lansdowne/The Glebe/Old Ottawa South, Downtown/Centretown, and ByWard Market/Lowertown.
  - **5-dimension filtering**: Location, Closing Time, Cover Charge, Walk-In Friendliness, and Priciness (`$`–`$$$$`), plus instant text search, quick presets, and sorting.
  - Every venue card includes venue name, Google Maps link, brief description, Dec 31 event details (or regular walk-in service info), cover/hours/availability specs, and source attribution.
  - **Interactive Leaflet map** synced live to active filters, with color-coded corridor pins, O-Train stations, free municipal parking garages, and mobile List/Map toggle.
- **`site/info.html` — Night-Of Playbook & Weather**
  - **Ottawa NYE Weather Forecast** (Environment Canada & The Weather Network snapshot for Thu Dec 31, 2026, plus 1-tap live refresh via Open-Meteo).
  - Night-of clock timeline (2 PM Sens game through 7 AM parking gate drop).
  - Ontario 3:00 AM last-call rule, free OC Transpo after 6 PM, O-Train cutoffs, Night Bus routes, Para Transpo Dec 30 booking deadline, free garages, closures/traps, 5 curated itineraries, and persistent localStorage action checklist.

## Preview Locally

```bash
python3 -m http.server 8080 --directory site
```

Then open `http://localhost:8080`.

## Deploy to `nye.macgillivary.dev` on AWS

### Option A — GitHub Actions (Automatic on push to `main`)

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) validates JavaScript syntax and runs `./deploy-aws.sh` automatically on pushes to `main` (or via manual **Actions → Deploy to nye.macgillivary.dev (AWS) → Run workflow**).

In GitHub **Settings → Secrets and variables → Actions**, add **either**:
- **Recommended (OIDC):** `AWS_ROLE_TO_ASSUME` — IAM role ARN trusting GitHub OIDC for `macg0165/ottawa-nye-2026`, **or**
- **Access Keys:** `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`

The IAM role/user needs permissions for CloudFormation, S3 (`nye.macgillivary.dev`), CloudFront, ACM (`us-east-1`), and Route 53 (`macgillivary.dev`).

### Option B — Deploy Manually from Your Machine

1. Make sure AWS CLI v2 is authenticated to the AWS account hosting the `macgillivary.dev` Route 53 zone.
2. Run:

```bash
chmod +x deploy-aws.sh
./deploy-aws.sh
```

Both methods create/update:
- Private S3 bucket `nye.macgillivary.dev` with CloudFront Origin Access Control (OAC)
- DNS-validated ACM SSL certificate in `us-east-1`
- CloudFront distribution with HTTP/3, HTTPS redirect, and custom `404.html`
- Route 53 `A` and `AAAA` alias records for `nye.macgillivary.dev`
- Syncs `site/` and invalidates CloudFront cache
