# OpenSwap

**Free, open-source alternatives to the software you already use.**

Find the paid program you know (Abaqus, Fusion 360, MATLAB, Photoshop, Premiere Pro, and so on) and see the free, open-source alternatives, with a link to open or download each one. Every listed tool is fully free: no paid plan of any kind.

**Open it here: https://hse95.github.io/openswap/**

![Searching for a tool, seeing its free alternative, and opening the full list](assets/demo.gif)

| Desktop | Phone |
| --- | --- |
| ![OpenSwap on a desktop screen](assets/screenshot-desktop.png) | ![OpenSwap on a phone](assets/screenshot-mobile.png) |

## How it works

- Every tile is a paid program, shown by name. Similar programs share one tile (for example Fusion 360, SolidWorks and Onshape), so the same alternative is not repeated.
- Hover over a tile (or tap it on a phone) to see the most established free alternative.
- Click the alternative to open its own site. "+N more" lists every alternative, with license, status, platforms and last activity.
- Search by the name you know. Short names and common misspellings work ("fusion", "abacus", "premier").
- Filter by field, or by tools that run in the browser, tools that AI agents can operate through MCP, and tools that were written largely with AI.
- Each tool has its own link to share, for example `https://hse95.github.io/openswap/#abaqus`.

## Why

AI coding tools now let small teams and single developers release open-source alternatives to large commercial programs. These sit next to established projects that have been maintained for decades. OpenSwap lists both in one place, organized by the software people already use, so that someone new to open source can find a starting point.

Many of the newer projects are early versions. Each alternative carries a status label (Stable, Beta, Alpha), and for engineering analysis and design the user is responsible for verifying results.

## Suggest a tool, or ask for a correction

- [Suggest a tool](https://github.com/hse95/openswap/issues/new?template=suggest-tool.yml)
- [Request a removal or correction](https://github.com/hse95/openswap/issues/new?template=removal-correction.yml)

### What gets listed

1. The alternative is open source: an [OSI-approved license](https://opensource.org/licenses) and public source code. Source-available, "fair-code" and freeware projects are left out.
2. The alternative is **fully free**: no paid plan, tier, edition, cloud or hosted version, credits, paid add-ons or paid download from the project or its maker. Donations and sponsorships are fine.
3. Every claim comes from the project's own pages (site, README, LICENSE). Nothing is guessed.
4. **MCP** is shown only when the project documents its own MCP server.
5. **AI-built** is shown only when the project's own pages or commit history show that AI coding tools wrote much of it.
6. If a tool needs something you supply yourself (a server, or your own AI provider key), the entry says so.
7. Alternatives are ordered by maturity, the most established first.
8. Wording stays neutral: "free, open-source alternative to X". No claims of equal features or accuracy.
9. Paid products are named in plain text only. Their logos, icons, screenshots and brand colors are not used. Images of open-source projects are used only where the license allows it, with credit.

## Keeping it up to date

Everything shown on the site comes from one file, [`data/tools.json`](data/tools.json). Editing that file and pushing to `main` updates the site.

Two GitHub Actions workflows run the rest:

- **Deploy** (`.github/workflows/deploy.yml`): builds and publishes the site on every push to `main`.
- **Weekly check** (`.github/workflows/refresh.yml`): every Monday it checks every link, refreshes GitHub stars and last-activity dates, and flags archived projects, projects with no pushes in 12 months, and license changes. It opens a pull request with the changes and a report. Nothing is merged automatically.

One-time setup for a fork: in **Settings > Pages**, choose **Deploy from a branch** and the `gh-pages` branch. In **Settings > Actions > General > Workflow permissions**, tick **Allow GitHub Actions to create and approve pull requests**.

## Data format

```jsonc
{
  "id": "abaqus",                  // also the share link: /#abaqus
  "name": "Abaqus",                // the paid product, plain text
  "also": ["Ansys Mechanical"],    // similar products that share this tile (optional)
  "vendor": "Dassault Systèmes",
  "aliases": ["abacus", "simulia"], // short names and misspellings, for search
  "category": "engineering",       // ids are in data/site.json
  "description": "Nonlinear finite element analysis",
  "alternatives": [                // most established first
    {
      "name": "CalculiX",
      "url": "https://www.calculix.de/",          // project site
      "repo_url": "https://github.com/...",       // source code
      "mirror_url": null,                         // official GitHub mirror, if the source lives elsewhere
      "description": "One plain sentence on what it does.",
      "license": "GPL-2.0-only",                  // SPDX id
      "license_source": "https://...",            // where the license was read
      "platforms": ["windows", "linux"],          // windows, macos, linux, web
      "web": false, "launch_url": null,           // true + link if it runs in the browser
      "mcp": false, "mcp_source": null,           // true + link to the project's MCP docs
      "ai_built": false, "ai_built_source": null, // true + link to the project's own statement
      "status": "stable",                         // stable, beta or alpha
      "stars": 238, "last_updated": "2026-11-30", // refreshed by the weekly check
      "notes": "Caveats in one short sentence.",
      "image": null                               // or { src, alt, credit, license, source_url }, only if the license allows it
    }
  ]
}
```

`node scripts/validate.mjs` checks the file against these rules, and the build fails if it does not pass.

## Run it locally

No dependencies, only Node 20 or newer.

```bash
node scripts/build.mjs     # writes the site to dist/
node scripts/serve.mjs     # http://localhost:4173/openswap/
node scripts/refresh.mjs   # the weekly check, run by hand
```

The page is plain HTML, CSS and JavaScript with no framework, no tracking and no cookies. The font is [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) (SIL Open Font License), served from this repository.

## Legal

OpenSwap is an independent, personal, non-commercial project. It is not affiliated with, sponsored or endorsed by any company or product named here, or by Kansas State University. All product names and trademarks belong to their owners and are used only to identify the products. Listed open-source projects are third-party; OpenSwap does not control them and is not responsible for their content, security or results. Information is provided as is, without warranty, and may be out of date. Many tools are early versions. For engineering analysis and design, users are responsible for verifying all results. To request a correction or removal, contact samsmith@ksu.edu or open a GitHub issue; requests are handled promptly.

Disclosure: the author maintains two of the listed projects, Nodal and iCalPad. They follow the same rules and are not placed ahead of more established tools.

The full notice is at https://hse95.github.io/openswap/legal/. The site's code and data are under the [MIT License](LICENSE).

Built by Sam Smith at K-State (email me for feedback: samsmith@ksu.edu)
