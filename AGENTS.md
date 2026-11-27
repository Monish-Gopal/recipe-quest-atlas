# Project rules
- Recipes live in the `recipes` table as a JSON `data` column keyed by (user_id, id); why: keeps the flexible Recipe shape without schema churn and syncs across devices.
- Sign-in is email/password only; why: the app is hosted on GitHub Pages, where Lovable's managed Google sign-in redirect does not work.
- Auth redirects use `window.location.origin + import.meta.env.BASE_URL`; why: the site is served under the /recipe-quest-atlas/ base path.
