# Liefvosje

A red fox curled asleep in falling snow. Its coat is grown strand by strand from a spiral flow field, and every seed gives a different fox.

**Live:** https://liefvosje.julietous.workers.dev

## How it works

- **Fur as a flow field:** each strand follows a direction field shaped by the body. It spirals around the torso, runs along and fans out from the tail, and radiates from the nose. Noise at two scales groups strands into clumps, so the coat reads as fur rather than hatching.
- **Volume without 3D:** signed distance fields describe the body. They supply pseudo-normals for warm and cold lighting, contact shadows and a rim light.
- **A living scene:** the coat grows in layer by layer. After that the fox breathes, an ear twitches, snow settles on its back, and footprints lead into the scene.
- **Seeded:** the seed decides the proportions, curl direction, coat colour, tail wrap and track route. The same seed always gives the same fox.

It is a single HTML page with canvas and vanilla JavaScript, and has no dependencies.

## Run locally

```bash
python -m http.server --directory site
```

## Deployment

Static assets on Cloudflare Workers: `npx wrangler deploy`.
