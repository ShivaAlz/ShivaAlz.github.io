# Shiva Alemzadeh · Portfolio

A scroll-driven story of my path so far, told with a single particle cloud.

My portrait starts as scattered points that gather into my face as you scroll.
From there the same points travel through each chapter: a globe with the flight
from Shiraz to Magdeburg, then one neon illustration each for my Ph.D., VRVis and
IMS Nanofabrication, and finally a neon portrait at the end.

**Stack:** React 19, TypeScript, Vite, three.js via React Three Fiber, GSAP ScrollTrigger.

**Built with AI-assisted development (Claude Code).** The concept, content,
design and technical decisions are mine; the code was written together with the
assistant and reviewed by me.

## How it works

**One point cloud, many shapes.** Every image is sampled into the same number of
points, so point *i* has a position and a colour in every shape. All of them are
uploaded once as vertex attributes, and the vertex shader blends between them
with `mix()`. Per frame the CPU only updates a handful of uniforms, one progress
value (0 → 1) per chapter.

**Scroll drives the progress.** Each chapter has a GSAP ScrollTrigger with
`scrub`, writing its progress into a plain object (`src/lib/sceneState.ts`) that
the render loop reads. A shape is complete exactly when its section's text is
centred; above or below, the points are mid-flight. Halfway through each
transition the points spread out (`sin(π·t)`) and rejoin into the next shape.

**Sampling images into points** (`src/lib/samplePortrait.ts`)
- *Portrait:* a cutout with a transparent background; only opaque pixels become
  points. Points are importance-sampled: each pixel gets a weight from edges and
  skin tones, and pixels are drawn via a cumulative sum and binary search, so
  detail gets more points than the flat jacket.
- *Neon illustrations:* weighted by brightness squared, so points land on the
  glowing lines.

**The journey globe** (`src/lib/journey.ts`)
- Fibonacci sphere for evenly spaced dots.
- Shiraz and Magdeburg are placed from their real latitude/longitude; the flight
  path follows the great circle between them (slerp), lifted above the surface.
- The landmarks (Hafezieh, Magdeburg Cathedral) stand on the two cities and grow
  out of the globe as the shape forms.
- The airplane's position and heading are computed in the shader every frame on
  the same great circle, with a glowing trail behind it.

**The 16-attribute limit.** WebGL guarantees only around 16 vertex attributes per
shader, and adding the last shape went over it (the shader failed with "Too many
attributes"). The journey's per-point extras (arc progress, landmark rise,
airplane shape) never apply to the same point, so they are packed into one
`vec4` whose `w` component says which kind of point it is.

**Images on top.** When a shape completes, the original image fades in over the
points and the points dim. The illustrations' black background is made
transparent so only the lines sit on the page. Each image then has a small
fragment-shader animation:
- *Light sweep* (Ph.D., VRVis, IMS): a soft diagonal band crosses the image every
  6 s, brightening only the lit neon lines.
- *Colour flow* (closing portrait): the hair's hue is rotated around the grey
  axis in slow waves running down the image (Rodrigues' rotation formula),
  weighted by saturation; an ellipse around the face keeps the skin unchanged.

## Performance and accessibility

- The 3D scene is lazy-loaded (`React.lazy`), so the text paints first; three.js
  is most of the bundle.
- 22,000 points on desktop, 10,000 on small screens; pixel ratio capped at 1.5.
- `prefers-reduced-motion`: no scroll-driven morphs, no sway, airplane or image
  animations, no smooth scrolling; the finished portrait is shown directly.
- A fixed "Contact" link jumps to the LinkedIn, GitHub and email links at the
  end, for visitors who don't scroll through the story.
- The canvas is decorative and hidden from screen readers; all content is
  plain HTML text.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build into dist/
npm run lint
```

## Project structure

```
src/
  App.tsx                  sections and scroll triggers
  components/Scene.tsx     canvas setup, point budget per screen size
  components/PortraitCloud.tsx  shaders, geometry, per-frame updates
  lib/samplePortrait.ts    image → points (portrait and line art)
  lib/journey.ts           globe, flight path, landmarks, airplane
  lib/sceneState.ts        scroll progress shared with the render loop
  assets/                  optimised WebP images
```

## Deployment

Deployed to GitHub Pages with GitHub Actions: build with `npm ci && npm run build`,
upload `dist`, deploy (`actions/configure-pages`, `actions/upload-pages-artifact`,
`actions/deploy-pages`). As a `<username>.github.io` repository the site is
served from `/`, so Vite's `base` stays the default.

## Images

The portrait photo and the illustrations based on it are of me and are not
licensed for reuse. The neon illustrations were generated with an AI image tool.
