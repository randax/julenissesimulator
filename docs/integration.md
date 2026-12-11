# Add Julius’ slede to nissekomm

The simulator exports a React client component and an optional App Router page. It uses WebGL, Web Audio and a module worker, with no additional runtime dependencies. It runs inside the existing nissekomm layout and provider.

## Install

From the simulator checkout, run `node scripts/export-nissekomm.mjs` to create `artifacts/nissekomm`. Copy the exported `src/components/sleigh` and `src/app/slede` directories into the host. The integration zip has the same directory structure. Copy `public/models/juleferd.glb` as well. The browser loads it at `/models/juleferd.glb`. Keep the simulator folder together, including CSS and `world-worker.ts`. The exporter strips the TypeScript extensions used by the demo's Node tests and preserves the worker URL. Host tsconfig, build settings, middleware, authentication and dependencies need no changes.

The supplied page serves `/slede`. To integrate an existing route, render this instead.

```tsx
import SleighSimulator from "@/components/sleigh/SleighSimulator";

export default function SledePage() {
  return <SleighSimulator />;
}
```

Use a Client Component when accepting mission results. The host may pin a route using a numeric seed. Daily mode uses its own shared UTC date seed. A replay keeps the current seed. New launches otherwise randomize the village layout.

```tsx
"use client";

import SleighSimulator from "@/components/sleigh/SleighSimulator";
import type { FlightReport } from "@/components/sleigh/mission";

export default function SledeMission() {
  function record(result: FlightReport) {
    if (result.success) {
      // Call your authenticated mission handler here.
      console.info(result.mode, result.seed, result.points);
    }
  }
  return <SleighSimulator seed={2412} className="nissekomm-sleigh" onComplete={record} />;
}
```

The component fills its container width and defaults to 100svh. Set a height on the supplied class to reserve space for navigation. The simulator handles keyboard input while focused. Audio starts only on request. The game releases animation frames, graphics resources, worker and audio on unmount. The host must permit same-origin scripts and workers. If worker creation fails, terrain is generated synchronously.

## Results and storage

`onComplete` fires once after the last airborne gift settles for each completed attempt, including a crash, timeout or manually ended free flight. A checkpoint retry starts another attempt. Returning directly to the workshop abandons the run. The six original result fields remain available. `arrived` requires a landing on time. `success` also requires the requested number of homes. `points` includes bonuses. `totalHouses` covers the finite route or the current streaming window in open modes. See `mission.ts` for the full typed report.

Preferences and top-five results are stored locally under `julius.v2.*`. The standalone game's optional shared rankings use GET and POST at /api/sleigh-scores. The component alone falls back to local records if the host does not supply this endpoint. The separate Sites worker and D1 migration are outside the component export. Local pilot names, achievements and finishes remain in browser storage. Validate scores on the server if used for consequential rewards.

## Verification

Run the host's `pnpm typecheck` and `pnpm build` and check the route list for `/slede`. Test launching, changing camera, sound opt-in, keyboard focus, touch controls, photo export, and leaving the route. The demo's native tests stay in the simulator repository.
