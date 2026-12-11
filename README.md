# Julius’ slede

A Norwegian-language, true 3D sleigh simulator inspired by the supplied Snøfall references. A third-person follow camera shows Julius and his helper riding in a wooden sleigh, pulled by three articulated reindeer through a snowy village and mountain valley. Built as a self-contained React client component with a Next.js App Router demo.

## Run

Node.js 22.6+ is required for the native TypeScript tests; Node.js 24 is recommended. The browser must support WebGL and module workers.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For the production static demo, run `npm run build` then `npm start`.

## Play

Start with **Sledeskolen** for a short assisted lesson. **Julaften** asks you to deliver to 5, 12 or 24 different homes and land before midnight. **Stormreisen** locks storm weather, **Presisjonskast** allows 15 throws over 4 km, and **Dagens utfordring** uses the same UTC date seed, weather and unassisted normal difficulty for every player. **Frittflyging** permits U-turns with no life loss. **Endeløs reise** streams additional terrain until you run out of lives or finish from pause.

- W/S or up/down controls pitch. A/D or left/right banks into turns. Shift boosts, Space brakes. Rest the reindeer after sustained boosts.
- Aim with the mouse or I/J/K/L. Hold E or the left mouse button to charge and release. Touch uses the directional pad, relative aiming pad and throw button.
- Q cycles between standard, heavy, fragile, magic and express gifts. Eight gifts fit in the sack. The helper automatically reloads it in 3.5 seconds.
- C switches between rear, cockpit, side and parcel cameras. F pauses for an orbiting photo with PNG export. H toggles the instruments. P or Escape pauses.
- A standard gamepad uses the left stick for flight, right stick for aim, triggers for speed and A for throws.
- The map offers west, river and east routes. With flight assistance enabled, neutral controls follow the selected path. For manual landing, approach the centre of the valley at less than 145 km/h, level the runners and descend slower than 5 m/s.

Each house counts once within 10 metres. Roof hits earn 1,000 points and chimneys earn 2,000. Ground scores taper to zero at 30 metres. Repeated throws earn only improvements. Fresh deliveries can earn bonuses for high speed, storms, hidden cabins, fragile gifts, express deliveries and five or ten consecutive successes. A safe landing adds up to 2,000 points. Open **Min slede** to switch between up to eight local pilots, inspect badges and choose a finish. Land once for Midnattsblå. Deliver to ten houses and finish a side mission for Nordlys. Profiles and preferences stay on this device. From the results screen you can optionally publish a personal best with a generated nickname. Each mode and difficulty has its own top ten. Scores are self-reported and intended for friendly play.

The world features six regions, seeded villages, wildlife, animated residents and airborne couriers. Automatic graphics adapts to frame rate. Mobile, medium, high and ultra presets control shadows, particles, resolution and forest range. High and ultra include a screen-space colour and bloom pass. All scenery and music are generated locally. Snow, time of day, flight assistance, slow motion, aiming, contrast and music can be adjusted from settings. Timed missions synchronize the automatic sky with their deadline.

## Model close-ups

During a flight press F or select Foto. Choose Julius og hjelperen, Reinsdyr or Sleden under Fotomotiv. Adjust the orbit and distance to examine the imported models. See [asset authoring](docs/assets.md) for the GLB and editable Blender scene.

## Integrate with nissekomm

Run `node scripts/export-nissekomm.mjs` and copy the exported files. See [the integration guide](docs/integration.md) for the App Router page, optional seed and result callback.

## Checks

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Native tests cover flight and landing physics, collisions, camera and animation, delivery scoring, mission results, weather, geometry budgets and streamed terrain. The custom renderer uses procedural geometry, lighting and materials. Collision shapes approximate the visual meshes. Graphics performance depends on WebGL support and device memory.


## Winter world and missions

Julaften pauses at Granskogen and Isfjorden for route decisions. The other modes have their own secondary goals. Norwegian dialogue has subtitles and uses the browser's available speech voices when sound and speech are enabled. Six original synthesized arrangements change with region. Snow, gusts and visibility respond to position and altitude.

High and Ultra request half-float rendering and depth textures for tone mapping and ambient occlusion. The renderer falls back when these are unavailable. Materials, simulated sky reflections, accumulating snow, waterfall motion and cloud layers are procedural. Village traffic is decorative.

## Leaderboard

Use Node 24 for the built preview. Run `npm run build` and `npm start` to serve the game with local SQLite. The client-only development server has no ranking endpoint. The Sites deployment uses the worker in `dist/server`, static files in `dist/client` and the DB binding with migrations in `drizzle`. Only opt-in submissions send a random pilot identifier, board key and gameplay statistics. The server hashes the identifier, keeps one best per board, and never receives the local nickname. Clearing browser storage loses local progress. There is no account recovery or competitive anti-cheat.
