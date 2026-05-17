# Robot Call Pickup — Next.js Integration Guide

A minimalist white-line-art SVG of a robot answering a call, with a built-in 4-second loop animation (idle → notice → pick up → active call). Background is transparent. No external dependencies — animation is pure SMIL inside the SVG.

## Files

- `robot-call.svg` — the animated illustration (drop-in, self-contained)

## Option 1 — Drop in as a static asset (simplest)

Place `robot-call.svg` in `public/` and use `<img>` or `<Image>`:

```tsx
// app/page.tsx
import Image from "next/image";

export default function Page() {
  return (
    <div className="bg-neutral-950 p-12">
      <Image
        src="/robot-call.svg"
        alt="AI agent picking up a call"
        width={320}
        height={320}
        unoptimized // SMIL animations require unoptimized to keep animating
        priority
      />
    </div>
  );
}
```

> `unoptimized` is important — Next's image optimizer can rasterize SVGs and freeze the animation.

## Option 2 — Inline as a React component (best for control)

Inlining lets you style strokes via `currentColor`, swap the loop on hover, etc.

```tsx
// components/RobotCall.tsx
export default function RobotCall({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 400 400"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* paste contents of robot-call.svg <svg>...</svg> here */}
    </svg>
  );
}
```

Then:

```tsx
<RobotCall className="w-80 h-80 text-white" />
```

Because the strokes use `currentColor`, you can recolor it via Tailwind's `text-*` utilities without touching the SVG.

## Option 3 — Drive it with Framer Motion

If you want JS-controlled animation (e.g. trigger the pickup on a real incoming-call event), strip the `<animate>` / `<animateTransform>` tags from the SVG and animate the same paths via Motion. Each phase corresponds to these arm states:

| Phase    | Right-arm path `d`                  | Hand `(x, y)` | Phone visible | Head rotation |
|----------|-------------------------------------|---------------|---------------|---------------|
| Idle     | `M 156 193 L 138 232 L 133 270`     | (133, 270)    | no            | 0°            |
| Notice   | `M 156 193 L 142 228 L 138 262`     | (138, 262)    | no            | -8° → -4°     |
| Pick up  | `M 156 193 L 148 215 L 168 175`     | (168, 175)    | yes           | -4°           |
| Active   | `M 156 193 L 148 200 L 178 158`     | (178, 158)    | yes           | 0°            |

```tsx
import { motion } from "framer-motion";

const phases = {
  idle:    { d: "M 156 193 L 138 232 L 133 270" },
  notice:  { d: "M 156 193 L 142 228 L 138 262" },
  pickup:  { d: "M 156 193 L 148 215 L 168 175" },
  active:  { d: "M 156 193 L 148 200 L 178 158" },
};

<motion.path
  animate={phases[currentPhase].d}
  transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
/>
```

## Option 4 — Convert to Lottie

The SVG is intentionally built from primitives (rect, circle, line, path) with no filters or gradients, so it converts cleanly. Use any of:

- [LottieFiles SVG to Lottie](https://lottiefiles.com/svg-to-lottie)
- [Aninix](https://aninix.com/) — paste the SVG, animate keyframes, export `.json`
- After Effects + Bodymovin if you want studio-grade control

The four phases above map directly to four keyframe poses on the timeline.

## Styling notes

- Strokes are white (`#ffffff`); change to `currentColor` if you inline it.
- Stroke width `1.6` at 400×400 — scales cleanly to any size.
- Background is fully transparent.
- Total loop: **4 seconds**, infinite.
- ~25% of the cycle is spent on each phase.

## Customizing the loop speed

In `robot-call.svg`, every `<animate>` / `<animateTransform>` has `dur="4s"`. Change all of them to the same new value (e.g. `dur="6s"`) to slow the loop without breaking sync.
