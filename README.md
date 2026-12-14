# Orbit

[Play the private build](https://slingshot-orbits-7ea3.flowinglapel18.chatgpt.site/) · [Write a level](LEVELS.md) · [Run the tests](#verification)

Orbit is a slow orbital puzzle game for phones and desktops. You control a small celestial body that can eject some of its mass in any direction. The body has no nose, steering angle or turn time. Eject mass to the left and you accelerate to the right. Your existing velocity and the pull of nearby bodies determine where you actually go.

The pleasure of the game is in planning a journey. A few seconds of waiting can change which side of a planet you pass, how much speed you gain and whether you have enough fuel left to brake. You can pause, try a maneuver, examine it from the destination’s point of view and adjust it before spending any mass.

The game runs entirely in the browser using JavaScript, HTML, CSS and Canvas 2D. The level picker calls it **Orbit**. The first level, web app manifest and offline export retain the earlier name **The Slingshot**.

## Start here

Open [dist/index.html](dist/index.html) in a browser, or serve the game from the repository root with a local static server. For example, with Python 3 installed, run the following command and open [localhost:8000](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

There are no packages to install or build steps required for play. **The files in `dist/` are the editable game source.** The static site serves this directory directly. Tests, documentation and the optional export script live at the repository root.

Choose a level and tap or click its objective card to start. On a keyboard, press Space. The simulation begins immediately. Pause whenever you want to plan.

### Three playable levels

| Level | Journey | What makes it different |
| --- | --- | --- |
| [01 · The Slingshot](https://slingshot-orbits-7ea3.flowinglapel18.chatgpt.site/#1) | Leave your orbit around Nara, gain speed at Vela, brake into orbit around Lyra and meet the moving gate. | The game checks that Vela did enough work on you during the encounter. All three planets exert gravity at every distance. |
| [02 · Far Tide](https://slingshot-orbits-7ea3.flowinglapel18.chatgpt.site/#2) | Start alongside Nara in orbit around Sol. Use Vela to reach distant Lyra and save enough mass to capture. | Nara is a passive marker. The fuel budget puts Lyra beyond direct reach. A useful assist is physically necessary even though the game does not require an assist flag to open the gate. |
| [03 · Breakaway](https://slingshot-orbits-7ea3.flowinglapel18.chatgpt.site/#3) | Use five starting fuel units to intercept Nara’s orbiting supply. Swing past Vela and escape Sol. | A close pass can supply enough speed. A wider pass can pick up extra fuel for a final burn. Entering a closed orbit within Vela’s assist zone disqualifies that pass. |

In the first two levels, flying through the blue circle is only the approach. Establish a bound orbit that clears the planet and fits inside the capture zone. Complete a continuous quarter turn to unlock the gate, then make contact with it. An interrupted attempt loses partial progress. **An unlocked gate stays open** through departures, corrections and retries until you restart the level.

In Breakaway, cross the outer circle traveling away from Sol with enough energy to escape. Crossing it on a long ellipse that will bring you back does not count. The first fuel pickup supplies 40 units and the two around Vela supply 32 each. Each can be collected once.

## Flying and planning

A short tap or click in flight ejects mass **toward** that point. The player recoils **away** from it. On the current levels, an isolated correction costs 0.10 fuel units. Taps less than 460 milliseconds apart step up to 0.11, 0.12 and finally 0.13 units per tap. The displayed cost accumulates over the sequence.

For a larger maneuver, pause with the lower-left button or Space. The planner starts with zero delay, heading and fuel. Pausing an already scheduled maneuver reopens its remaining delay and burn settings.

1. **Wait** with the left slider. Watch the dashed path extend to the blue ignition circle. Delay is measured in simulation seconds, up to 12.
2. **Aim** with the compass. The mint arrow points in the direction of acceleration. The amber arrow sits on the ejection side. Angles increase clockwise from straight up.
3. **Choose fuel** with the blue slider on the right. Its full travel represents the supply expected at ignition, including pickups during the wait. Its number is the mass to spend. The yellow gauge shows your actual live supply in fuel units.
4. **Inspect the solid trajectory.** Switch to a planet’s frame to judge the encounter. The frame change preserves the maneuver.
5. **Press Play or Space** to commit. The player coasts through the countdown. At ignition, the impulse, fuel deduction and plume occur together. A zero-fuel plan simply resumes flight.

For fine adjustments, start dragging a vertical slider and move your finger inward toward the center before continuing vertically. Drag horizontally near the center of the compass to trim the heading. The clear control discards a plan. Undo restores the previous burn checkpoint. Failure offers a retry when a checkpoint exists.

### Controls at a glance

| Action | Touch | Mouse or keyboard |
| --- | --- | --- |
| Pause, resume or commit | Lower-left button | Space or click the button |
| Correct course | Short tap on the map | Left click |
| Pan | Two-finger drag | Drag in flight, or right-drag or Shift-drag in either mode |
| Zoom | Pinch | Scroll at the desired point, or use `+` and `-` |
| Change reference frame | Bottom-right focus list | Focus list, `0` for the system or `1`–`3` for available planets |
| Change simulation speed | Drag the clock or tap for the exponential slider | Same with the mouse, or `[` and `]` to halve or double speed |
| Adjust delay | Left slider | Drag the slider or use Q and E |
| Adjust heading | Turn the compass or tap its rim | Drag or click the compass, or use Left and Right |
| Adjust burn | Blue slider | Drag the slider or use Down and Up |
| Make smaller keyboard adjustments | — | Hold Shift with the planning keys |
| Return to levels or restart | Home at upper left, restart at upper right | Same buttons. Escape closes a popup, clears a plan or opens Home |

The clock spans 1/16× to 8×. Changing speed affects how quickly time passes on screen. The simulation uses the same integration step throughout.

### Reading the map

- **Dashed and solid lines** distinguish the coast before ignition from the predicted path afterward. The small blue ring marks the burn point.
- **Faint blue through bright yellow** encodes increasing acceleration. A body can be moving very fast along a faint blue segment. Color measures how rapidly its velocity is changing.
- **Gold diamonds** are fuel. A gold marker along the forecast shows an anticipated pickup.
- **Amber and blue circles** mark the assist and capture zones. The violet gate travels around its host and turns mint when unlocked. Breakaway uses a large outer escape circle instead.
- **A reference frame** follows the selected body. Every forecast point is drawn relative to where that body will be at the same future instant. A complicated stellar path can become a simple loop around a planet in its own frame.

The map remains visible while planning. Success and failure use visual effects followed by actions such as retry, replay or next level. The game currently has no soundtrack.

## How the design evolved

The starting point was the experience of the Solar and Epicycles levels in *Osmos*. We studied their pacing, visual restraint, interaction and music. We set aside Chaos and focused on the appeal of anticipating orbital alignments. Orbit developed its own objectives around navigation, mass expenditure and precisely timed encounters.

Alexander played successive builds, often on a phone, and reported what was difficult to read, awkward to control or unexpectedly easy. We used those observations to change the game and turn important discoveries into repeatable tests. Several decisions came directly from those sessions.

- **Give the player time to think.** Short drag gestures were too sensitive for transfer planning. An early planner covered much of the map. We tried a compact wheel, then separate Wait, Aim, Fuel and Combined modes. Today pause exposes the compass and both edge sliders together.
- **Give each gesture a predictable meaning.** Taps near planets could change frames, begin a burn or pan accidentally. Frame selection moved to its own control. Two fingers navigate on touchscreens. Corrections spend a small, predictable amount of mass.
- **Make arrival a maneuver.** Merely approaching Lyra used to finish the journey. Orbit capture and a moving gate made braking and rendezvous part of the puzzle. A missed gate collision led to checking contact between simulation samples. A later report of the exit relocking led to permanent unlocks within an attempt.
- **Let the physics create the challenge.** Far Tide grew out of the request for a level where a gravity assist was indispensable. Breakaway originally put the first pickup directly in the player’s path. Playtesting showed that waiting solved the encounter. The pickup now travels farther out, and the player gets a small reserve to reach it.
- **Make the prediction trustworthy.** A delayed burn once jumped directly to the future player state. The live simulation now travels through the wait. The forecast shows both parts of the maneuver, and the plume appears at ignition.
- **Keep motion calm.** Small input changes can send a distant trajectory in a very different direction. The planner eases inputs and briefly fades the divergent portion of the forecast. Acceleration colors use a fixed scale and neighboring samples so they stay consistent while aiming, zooming and changing frames.

### Milestones in Git

The early publishing workflow gave many commits the same subject. These revisions identify useful points to inspect with `git show`.

| Revision | Change |
| --- | --- |
| `94e3ae4` | First hosted single-level prototype |
| `01bf884` → `8bff073` | Compact planning wheel and delay adjustment fixes |
| `41e29d4` → `dc30b67` | Orbital exit, corrections, visual endings and expanded planning controls |
| `56a372f` → `5164dab` | Far Tide, clearer aiming and more predictable gestures |
| `ae3c2fc` → `e8ca918` | Shared simulation, level descriptions and persistent gate unlock |
| `3bf94fb` → `08d43e8` | Breakaway, orbiting fuel and the revised Nara interception |
| `7303d60` → `ffc06fd` | Full-screen controls and scheduled ignition |
| `401796a` → `8aee076` | Desktop controls and acceleration-colored forecasts |

## Inside the simulation

The early prototype contained branches for individual levels. The current controller passes a description to `createSimulation`. A level names its bodies by stable IDs and specifies their motion, gravitational relationships, player properties, pickups and mission. The engine resolves those relationships before play.

**Gravity is directional.** A fixed star can govern prescribed planetary orbits while remaining stationary. A free body lists the sources that accelerate it. A relationship may have a strength multiplier, a maximum range and a smooth fade at its edge. Two bodies can attract each other if both list the other. Prescribed circles can be nested around moving parents.

This is a deliberate simulation model. A prescribed planet follows its path even when another body pulls on the player. That asymmetry can disturb a parking orbit. When designing a level, tune the incoming forces and test long coasts. The [example system](orbit.example.json) isolates a stable orbit around a drifting primary with a nearby moon whose gravitational field has limited reach.

**Fuel is mass.** The impulse magnitude is exhaust speed multiplied by the natural logarithm of the mass ratio before and after the burn. The same expenditure produces a larger velocity change as the player gets lighter. Internally, fuel is stored as a fraction of tank capacity on a 0–100 scale. The gauges convert it to mass units.

**Live flight and prediction share the integrator.** The engine advances in 0.02-second drift–kick–drift steps. It can take a shorter final step to land exactly on a scheduled burn. Forecasts use separate snapshots so previewing a pickup, collision or gate crossing leaves live play untouched.

**The renderer estimates acceleration** from differences between world velocities over time. It smooths nearby magnitudes separately on either side of ignition. This keeps the impulse from producing a false band of high gravitational acceleration. Rendering and reference-frame selection never alter the forces.

### Repository map

| File | Responsibility |
| --- | --- |
| [dist/index.html](dist/index.html) and [dist/style.css](dist/style.css) | Canvas, menus, objective card, gauges and responsive layout |
| [dist/levels.js](dist/levels.js) | Three playable level descriptions, objectives and author hints |
| [dist/physics.js](dist/physics.js) | Gravity, integration, propellant, pickups, contact and mission rules |
| [dist/game.js](dist/game.js) | Game loop, forecast, camera, scheduled burns, input and rendering coordination |
| [dist/wheel.js](dist/wheel.js) | Planner values, slider precision, heading interpolation, gauges and clock |
| [dist/art.js](dist/art.js) | Procedural stars and planets, compass, fuel, gates and end effects |
| [dist/manifest.webmanifest](dist/manifest.webmanifest) | Standalone display metadata and app icons |
| [.openai/hosting.json](.openai/hosting.json) | Existing private site identity and static directory |
| [bundle.js](bundle.js) | Optional HTML export with inline styles and game scripts |

## Verification

Run the following commands at the repository root. The tests use Node’s built-in modules and have been run with Node 22.

```sh
node physics.test.js
node wheel.test.js
node burn.test.js
```

- [physics.test.js](physics.test.js) covers winning routes, long coasts, the direct-reach bound in Far Tide, flybys, capture, gate contact, pickups, escape, directed forces and snapshot isolation.
- [wheel.test.js](wheel.test.js) checks slider limits, fine adjustment, compass wrapping, clock scaling and absolute fuel readouts.
- [burn.test.js](burn.test.js) exercises the controller with a deterministic clock. It checks ignition timing, preview agreement, cancellation, input handling and acceleration colors.

These tests do not measure how the game feels. For changes to controls or rendering, also try a narrow portrait screen and a laptop. Check that a pinch leaves the plan intact, a mouse drag spends no fuel, switching frames preserves the burn, and a delayed burn produces no exhaust before the countdown ends. Watch a close pass at slow speed for flicker or sudden changes in the forecast.

### Extending the game

Use [LEVELS.md](LEVELS.md) for the complete description format and [orbit.example.json](orbit.example.json) for a small example. Add a description to the array in [dist/levels.js](dist/levels.js). The order determines the level number and URL fragment. Keep existing entries in place to preserve shared links.

For a new puzzle, verify at least one complete route and test the obvious shortcut. If the design depends on a maneuver being necessary, try coasting, skipping a pickup or disabling the assisting body. The level descriptions and physics tests contain solution details.

The engine currently supports assists, orbital capture, moving gates and stellar escape. New objective types need shared simulation and presentation code. Early ideas such as guiding a separate object into orbit or disrupting its orbit remain unexplored.

### Offline export

Run `node bundle.js` to generate `The-Slingshot.html` at the repository root. It embeds the game code and styles. The manifest and app icons remain separate hosting assets. The generated HTML is a local export. The hosted game reads the files in `dist/` directly.
