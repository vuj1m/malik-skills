# Malik Skills

[Browse the library](https://malik-skills.netlify.app/) · [Installation guide](https://malik-skills.netlify.app/#guide) · [العربية](../README.md)

Malik Skills is an Arabic library of free ChatGPT skills. Visitors can search by name or description, sort by date or file size, and share a link to a specific skill. Downloads are available without signing in.

[![Malik Skills search and the Malik Web download card](preview.png)](https://malik-skills.netlify.app/)

## Try Malik Web

[Malik Web](https://malik-skills.netlify.app/#skill-malik-web) helps you design websites in Arabic and English. Download and review the package, then add it to a ChatGPT account that supports skills. Select it in a new chat and try this prompt.

> Design a bilingual website for a café in Sana'a. Use coffee and cream colors, show drink prices and photos, and link to a map. Make the menu easy to read on a phone and use right-to-left layout for Arabic.

## Run locally

Use Node.js 22 to match the Netlify configuration. Run these commands from the project root.

```sh
npm ci
npm test
npm run build
npx netlify-cli dev
```

Tests use a temporary local store. The build verifies the bundled archive and static assets. Open the local URL printed by Netlify CLI to run the frontend and functions together.

Owner access is optional. To test it, set `MALIK_OWNER_DIGEST` in a local `.env` file to the lowercase SHA-256 hex digest of a separate, randomly generated test key. Keep the key outside the repository.

## Project layout

- [public](../public/) contains the RTL interface, owner dashboard and locally hosted fonts.
- [netlify/functions](../netlify/functions/) routes requests to the [server](../server/) modules for sessions, validation and storage.
- [bundled](../bundled/) contains the original Malik Web archive. Later uploads live in Netlify Blobs and can change independently of the source code.
- [test](../test/) covers browsing, owner access, uploads, edits, visibility and package validation.
