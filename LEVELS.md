# Describing an orbital level

Add an object to the array in `levels.js`. Its position sets the level number and URL fragment. The picker, frame buttons, route, prediction, hints and Next level button read that array. Each object can round-trip through JSON. The standalone export embeds the array so it works offline.

For a small working example, copy the object in [orbit.example.json](orbit.example.json) into the array. It has a drifting planet, a moon with a local gravity field and a 20-orbit stability objective. The two playable levels show transfers, assists and a moving gate.

## System

- Give the level a short `title`, a positive `limit` measured from the coordinate origin, a `bodies` array, a `player` and a `mission`.
- Use consistent game distances, seconds and radians. Physics advances in 0.02-second steps. The screen rotates the simulation by 114°. Burn headings are screen degrees clockwise from up.
- The optional `intro` array supplies the objective shown before play. The `hints` array stores route notes for the level author. `previewSeconds` sets the long transfer forecast before approach (default 36). Optional `framing` points are rotated world coordinates to include in the initial camera bounds.

## Bodies and motion

Each body needs a unique string `id`, a positive collision radius `size` and a nonnegative gravitational parameter `mu` in distance³/second². Reserve `player` for the controlled body. Optional `name` defaults to the ID and must be unique. Avoid the reserved names `win` and `lost`. Choose a `skin` from `star`, `rock` (default), `gas` and `rings`. Appearance has no physical effect.

Choose one motion model per body.

- A fixed body has optional `x` and `y`, both defaulting to zero.
- For a prescribed circle use `orbit: {parent:'sol', radius:150, phase:0, direction:1}`. Angular speed is determined by the parent's mu. Phase defaults to zero on the positive x axis and direction defaults to +1. Use −1 to reverse it. Orbits may nest around moving parents. Parent chains must be acyclic.
- For a free body use `start: {x:0, y:80, vx:3, vy:0}` and an optional `gravity` list. A free body without sources coasts. Only the player collides with bodies. Other bodies can pass through each other.

## Directed gravity

Put each incoming link on its receiver. These two entries give the receiver unrestricted gravity from Sol and half-strength gravity from a moon, fading smoothly from distance 23 to 28.

```js
gravity: [
  {from:'sol'},
  {from:'moon', strength:0.5, range:28, fade:5}
]
```

Omit a source to ignore it completely. Strength defaults to 1, range to unlimited and fade to 0. Fade is the width of the smooth transition inside the range. Each direction is independent. Two free bodies can attract one another by listing each other. A free body can list `player` to feel its remaining mass. Fixed and prescribed bodies follow their specified paths even when other bodies attract the player.

## Player

Set `radius`, `dryMass`, `fuelMass`, `exhaustSpeed`, `gravity` and `start`. The yellow gauge measures fuel in mass units up to `fuelMass`. The yellow gauge stays at the live value during planning. The blue slider spans the supply predicted at ignition, including pickups collected during the wait, and displays the burn in mass units. A burn uses the rocket equation. The player can start with the same four coordinates as a free body or with `start: {around:'planet', radius:20, phase:0, direction:-1}`. This initializes a circular velocity relative to the parent using the player's gravity link. Other active sources can perturb it immediately.

## Fuel pickups

Set optional `player.initialFuel` to a percentage from 0 to 100. It defaults to 100. Add a top-level `fuel` array with one entry per pickup, for example `{body:"nara", radius:16, phase:0.14, width:4, amount:40}`. Each follows a circular orbit around its named body. Use direction −1 for reverse motion. Width is the contact radius. Amount is a percentage of tank capacity. Each pickup is consumed once and capped at a full tank. An uncommitted prediction keeps its own copy of this history.

## Mission

Choose `target` by ID and set `approach` to the radius where approach guidance begins. Include capture, gate or both. For stellar escape, use the escape objective below instead. Add an assist if desired.

- `assist: {body:'vela', radius:46, work:10}` measures work per unit mass done by that source inside the radius. The threshold is evaluated on leaving. Use `cumulative:true` to sum passes or `optional:true` to track the assist without locking the destination.
- `capture: {radius:51, degrees:90}` requires a continuous bound orbit covering the specified angle. The estimated periapsis must clear the surface and apoapsis must fit inside both the capture radius and the full-strength gravity region. Leaving the capture radius resets an unfinished orbit. Once opened, the gate stays open through departures, course changes, undo and retry until a fresh level start. With no gate, capture wins.
- `gate: {radius:30, width:5, phase:0.7, direction:-1}` places an exit on a prescribed orbit around the target. Width is the contact radius. Swept contact wins once the other requirements are met. Without capture, set approach at least as large as gate radius plus width plus player radius.

- For an escape mission set `target` to the star and use `escape: {radius:335}`. Place the radius outside the planetary fields and inside the system limit. The player must be outbound beyond this radius with nonnegative orbital energy relative to the star. Use an unlimited gravity link from the star. The optional assist flag `flyby:true` disqualifies a pass if its estimated closed orbit fits inside the assist zone.

These are the available objective types. Add new mechanics to the shared simulation before using them in descriptions. A valid description alone does not guarantee a solvable mission.

## Verification

Run `node physics.test.js`, `node wheel.test.js` and `node burn.test.js` from the game workspace. Run `node bundle.js` to regenerate the offline HTML. The browser version loads the source files directly.
