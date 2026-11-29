# Buddie IQ website

The public site for Buddie IQ: battery-free soil probes, one plug-in hub per floor, and a platform for plant care companies and facility teams. Offices and enterprise come first, homes later.

It is a static site with no build step and no runtime dependencies.

| Piece | Where |
|---|---|
| Home page | `index.html`, `css/site.css`, `js/site.js` |
| Platform demo (simulated readings) | `app/index.html`, `app/app.css`, `app/app.js` |
| Renders, hero films, share image | `media/` |
| Font (Archivo, SIL Open Font License) | `fonts/` |

## Rules

- Buddie IQ is in design. Hardware figures are design estimates, and the demo runs on simulated readings. The "Where we are" note on the home page says so once.
- Never invent customers, measurements or results. Demo sites are described generically ("Law office"), never named after a real company.
- No public page mentions NASA, patents or the hosting hardware. No em dashes.
- Scripts, styles and fonts come from this site only: no third-party scripts, styles or fonts, and no inline script.
- Check every second of a film before it goes on the page.

## Run it locally

Any static server works, for example `npx serve .` or `python3 -m http.server`, then open `/` and `/app/`.

## Media

The office film, the probe cutaway and the hub and extender stills are our own three.js renders. The demo screenshot in `media/app-*.webp` is taken from `/app/#building`.
