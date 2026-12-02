# ANWB Draw
Interactive Dutch/English prototype. Fictional sample profiles, original user drawings, camera and upload, four movement styles, three environments, reactions, collaborative background editor and local character management.

## Run
Serve the repository root with a static HTTP server (e.g. python -m http.server 8000). No build step. Camera requires HTTPS or localhost.

## GitHub Pages
Repository Settings → Pages → Build and deployment → Deploy from a branch → main → / (root) → Save. GitHub will display the published URL.

## Shared world
Connect a Supabase project, enable anonymous sign-ins, execute supabase.sql, then set the project URL and public publishable key in config.js. Never commit a service-role key. Enable CAPTCHA and rate limits for public usage. The demo uses localStorage until configured. Reports can be reviewed and content removed by a project administrator in the Supabase table editor. User drawings are PNGs and are animated without redrawing. Local editing is tied to the browser or anonymous account, not a portable edit link. Shared mode needs integration testing before public use.

## Design
Primary colors extracted from provided logo, support colors from supplied palette. Logo is a reduced PNG from supplied SVG. Arial fallback until official font is available. Plain HTML/CSS/JS was chosen for direct static deployment without build tooling. This is a prototype, not an official ANWB service.
