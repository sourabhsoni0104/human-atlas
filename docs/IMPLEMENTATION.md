# Human Atlas XR

## Implementation specification for Meta Quest VR + Mixed Reality

This document is the implementation brief for converting the existing Human Atlas web application into an immersive WebXR application for Meta Quest while preserving the existing desktop and mobile experience.

This document is the source of truth for the XR implementation.

---

# 1. Objective

Convert Human Atlas into **Human Atlas XR**, supporting:

1. Existing desktop/mobile 3D viewer
2. Meta Quest mixed reality using passthrough
3. Meta Quest virtual reality
4. Quest controllers
5. Hand tracking where available
6. Spatial anatomy selection
7. Spatial model manipulation
8. Quest Browser deployment
9. Progressive Web App packaging for Meta Horizon Store
10. Performance appropriate for standalone Quest hardware

The target product is:

> **MR-first anatomical exploration with an optional immersive VR anatomy laboratory.**

Do not rewrite the project in Unity.

Do not replace the current Three.js renderer with a new application.

Extend the existing architecture incrementally.

---

# 2. Existing project

Repository:

`ashemag/human-atlas`

Current application stack:

- React
- TypeScript
- Three.js
- Vite
- shadcn/ui
- Vercel
- BodyParts3D anatomy data

Current development requirements:

```bash
node >= 22.13
npm ci
npm run dev
```

Development server:

```text
http://localhost:3016
```

Current validation:

```bash
npm run check
node scripts/validate-atlas.mjs
node scripts/validate-interactions.mjs
npm run build
```

All four commands must continue passing after XR work.

---

# 3. Important existing architecture

Before modifying anything, inspect at minimum:

```text
app/page.tsx
app/scene.tsx
app/anatomy.ts
app/pointer-tap.ts
app/explosion-layout.ts
app/model-download.ts
app/globals.css
web/main.tsx
web/index.html
package.json
vite.config.ts
vercel.json
public/
```

## `app/page.tsx`

Owns application state including:

- visible anatomical systems
- selected structures
- isolate mode
- exploded view
- view orientation
- rotation
- search
- inspector state

Do not create a second independent anatomy state system for XR.

XR interactions must update the same React state already used by desktop.

---

## `app/scene.tsx`

This is the primary Three.js renderer.

It already:

- creates the `WebGLRenderer`
- creates the scene
- creates the camera
- configures lighting
- creates OrbitControls
- downloads anatomy geometry
- batches geometry
- creates picking meshes
- performs raycasting
- maintains part visibility in GPU textures
- maintains selected state in GPU textures
- handles exploded anatomy layouts
- renders the scene
- disposes Three.js resources

XR must integrate into this renderer.

Do not duplicate the anatomy scene in a separate renderer.

---

# 4. Preserve the existing renderer optimizations

The current atlas contains thousands of selectable anatomical pieces and millions of triangles.

The existing implementation reduces draw-call overhead by merging geometry into system batches and using per-part GPU state.

Preserve:

- merged system geometry
- `partTexture`
- `selectionTexture`
- `partIndex`
- current shader modifications
- compressed model loading
- existing picking geometry
- current system visibility logic
- existing explosion layout logic where practical

Do not convert every anatomical structure into an individual rendered Three.js mesh.

Individual picking meshes may remain separate because they are not the primary rendered geometry.

---

# 5. Product modes

Human Atlas XR has three presentation modes:

```text
DESKTOP
MIXED_REALITY
VIRTUAL_REALITY
```

Use a shared type:

```ts
export type XRMode =
  | 'desktop'
  | 'mr'
  | 'vr';
```

Suggested additional XR state:

```ts
export interface XRState {
  supported: boolean;
  mrSupported: boolean;
  vrSupported: boolean;
  presenting: boolean;
  mode: XRMode;
}
```

Keep XR session state separate from anatomical state.

---

# 6. User experience

## Desktop

Desktop behavior must remain essentially unchanged.

Existing users should still be able to:

- orbit
- zoom
- select structures
- search anatomy
- toggle systems
- explode anatomy
- isolate anatomy
- open details

XR must be progressive enhancement.

---

# 7. XR entry UI

Add a new prominent control to the existing interface.

Suggested UI:

```text
Enter XR

[ Mixed Reality ]
[ Virtual Reality ]
```

Only show enabled buttons when runtime feature detection confirms support.

Do not detect Quest using the user agent.

Use WebXR feature detection.

Conceptually:

```ts
navigator.xr?.isSessionSupported('immersive-ar')
navigator.xr?.isSessionSupported('immersive-vr')
```

If WebXR is unavailable, do not break the regular viewer.

---

# 8. Mixed Reality should be the default Quest experience

The primary XR mode is:

```text
immersive-ar
```

The physical room should remain visible through passthrough.

Initial anatomy placement:

- approximately life-size
- upright
- positioned comfortably in front of the user
- feet approximately aligned to floor level
- approximately 1.5 to 2 meters from the initial viewer position

The user must be able to reposition and resize the atlas.

Do not add a fake virtual room in mixed reality mode.

Hide desktop-only scenery in MR where appropriate:

- large ground disc
- platform
- decorative rings
- unnecessary environment geometry

Keep anatomy lighting readable.

---

# 9. VR mode

The secondary immersive mode is:

```text
immersive-vr
```

VR should provide an anatomy laboratory environment.

For the first implementation, keep the environment intentionally lightweight.

Required:

- neutral background
- comfortable floor reference
- readable anatomy lighting
- anatomy placed in front of user
- spatial controls

Do not spend significant performance budget on elaborate environment assets.

The anatomy is the product.

---

# 10. Create an XR module

Do not allow `scene.tsx` to become an unmaintainable monolith.

Create:

```text
app/xr/
```

Suggested layout:

```text
app/xr/
  types.ts
  support.ts
  session.ts
  input.ts
  picking.ts
  manipulation.ts
  ui.ts
```

Exact file boundaries may change if a cleaner architecture emerges.

Responsibilities:

## `support.ts`

- runtime WebXR detection
- MR availability
- VR availability
- optional feature detection

## `session.ts`

- create XR sessions
- end sessions
- session lifecycle
- reference spaces
- session events

## `input.ts`

- controller creation
- hand input
- select events
- squeeze/grip events
- input-source lifecycle

## `picking.ts`

- XR ray creation
- anatomy raycasting
- hover/highlight state
- structure selection

## `manipulation.ts`

- grab atlas
- move atlas
- rotate atlas
- scale atlas
- reset atlas transform

## `ui.ts`

- spatial menu
- labels
- XR control surfaces

---

# 11. Enable Three.js WebXR

Inside the existing renderer:

```ts
renderer.xr.enabled = true;
```

The current renderer uses the browser animation loop and conditionally renders only when the desktop scene becomes dirty.

XR cannot rely on that behavior because the headset pose changes every frame.

Refactor rendering to support two paths.

## Desktop

Preserve current optimization where possible:

```text
requestAnimationFrame
↓
update state
↓
render only when needed
```

## XR

Use the Three.js XR animation loop:

```ts
renderer.setAnimationLoop(...)
```

While an XR session is presenting:

- render every XR frame
- update XR controllers/hands
- update interaction rays
- update grabbed objects
- render headset pose continuously

Do not manually use the desktop camera pose while XR is presenting.

Three.js/WebXR must control the XR camera.

When XR ends, restore normal desktop rendering behavior.

---

# 12. Create an atlas root transform

Currently anatomy objects are added directly to the main scene.

Introduce a common transform root:

```ts
const atlasRoot = new THREE.Group();
scene.add(atlasRoot);
```

All anatomy-rendering meshes, markers and anatomy-relative objects should be children of `atlasRoot`.

This allows XR to:

- position the entire human
- rotate the human
- scale the human
- reset placement

Do not modify source anatomical coordinates for world placement.

The existing explosion offsets remain anatomy-local.

Hierarchy should resemble:

```text
scene
│
├── environment
├── xrRig
├── xrUI
│
└── atlasRoot
    ├── skeletal batch
    ├── muscular batch
    ├── cardiovascular batch
    ├── ...
    └── markers
```

Picking meshes need transforms consistent with `atlasRoot`.

---

# 13. Controller support

Implement both controller slots:

```text
controller 0
controller 1
```

Use:

```ts
renderer.xr.getController(0)
renderer.xr.getController(1)
```

and grip objects if required.

Each controller should have a lightweight ray.

Example visual:

```text
controller
   \
    \
     \
      anatomy
```

Ray appearance:

- thin
- subtle
- visible only during relevant interaction

Avoid giant laser beams.

---

# 14. XR anatomy selection

Refactor the current anatomy picking logic so desktop and XR can share as much code as possible.

Create a reusable function conceptually similar to:

```ts
pickAnatomy(ray: THREE.Ray): string | null
```

It should reuse:

- existing `pickers`
- bounds
- visibility state
- integumentary filtering behavior

Desktop selection should call the same core picking function after converting pointer coordinates into a ray.

XR selection should construct the ray from the controller or hand input pose.

On selection:

```ts
onSelect(partId)
```

must still flow back into the existing React state.

Do not maintain a separate XR-selected anatomy value.

---

# 15. Selection feedback

When an XR ray intersects anatomy:

- subtly highlight the candidate structure
- selection should remain clearly visible
- selected anatomy should continue using the existing selection GPU state where possible

Avoid expensive outline post-processing for the first implementation.

Prefer the existing selection shader system.

---

# 16. Hand tracking

Support WebXR hands where available.

Use:

```ts
renderer.xr.getHand(0)
renderer.xr.getHand(1)
```

Required initial hand behavior:

- pointing/pinch can select anatomy
- hand availability should not disable controllers
- switching input sources should not crash the session

Do not assume hands are always enabled.

Use runtime input-source detection.

Controller interaction is the mandatory baseline.

Hand tracking is progressive enhancement.

---

# 17. Atlas manipulation

The entire atlas must be spatially manipulable.

Minimum interactions:

## One-hand / one-controller grab

Grab the atlas and move it.

## Rotation

While grabbed, allow rotation around the vertical axis.

## Two-hand scaling

When two manipulation inputs are active:

```text
distance between hands increases
→ scale atlas up

distance decreases
→ scale atlas down
```

Clamp scale.

Suggested initial range:

```text
0.15x to 3x
```

This supports:

- tabletop anatomy
- normal human scale
- giant organ/anatomy inspection

Avoid unbounded scale values.

---

# 18. Interaction priority

The interaction system must know whether the user intends to:

1. select anatomy
2. manipulate atlas
3. interact with spatial UI

Suggested priority:

```text
XR UI
↓
explicit grab/manipulation
↓
anatomy selection
↓
empty space
```

UI should not accidentally select anatomy behind it.

---

# 19. Spatial XR menu

The existing desktop HTML sidebar cannot be the only control mechanism in immersive mode.

Create a lightweight world-space XR menu.

First version should support:

```text
Human Atlas XR

Systems
Search / common structures
Explode
Isolate
Reset
MR / VR
Exit XR
```

At minimum expose:

```text
All
Skeleton
Organs
Cardiovascular
Respiratory
Digestive

Explode
Reset
Exit
```

Do not recreate every desktop control before shipping the first prototype.

---

# 20. Spatial UI implementation

Prefer the smallest dependable implementation.

For the initial implementation, world-space panels may use:

- Three.js planes
- CanvasTexture-generated text
- simple raycastable buttons

Do not add a large UI framework unless necessary.

If this becomes too complex or brittle, evaluate Meta Immersive Web SDK spatial UI as a later refactor.

The first objective is a stable Human Atlas XR prototype, not framework migration.

---

# 21. Structure information card

When anatomy is selected in immersive mode, display a small world-space information card.

Minimum:

```text
HEART

Cardiovascular system

[ Isolate ]
[ Close ]
```

Use existing anatomy metadata.

The information panel should:

- face the user
- remain readable
- not obscure the selected anatomy
- stay at a comfortable distance

Avoid attaching a large panel directly to the user's face.

---

# 22. Exploded view in XR

Preserve the current explode state.

The current desktop explosion layout is screen-space oriented and may not be ideal in immersive XR.

For the initial version:

### Explode 0 to ~0.45

Keep current system-separation behavior.

This already creates useful anatomical separation.

### Fully exploded mode

If the existing 2D packing layout looks bad in XR, implement an XR-specific spatial layout.

Suggested concept:

```text
                   nervous

        respiratory        cardiovascular

                   BODY

        digestive          urinary

                   skeletal
```

Individual pieces can then spread within their system zone.

Do not block the initial XR milestone on a perfect fully exploded spatial layout.

---

# 23. MR placement

After entering MR:

1. create a `local-floor` reference space when supported
2. place anatomy in front of the user
3. align approximate foot height with floor
4. allow manual grab placement
5. expose Reset Placement

Plane detection and anchors are optional enhancements after basic MR is stable.

Do not make room scanning mandatory for MVP.

---

# 24. Optional MR enhancements

After baseline MR works, add these in order:

## A. Plane detection

Allow users to identify:

- floor
- table
- wall

## B. Tabletop placement

If placed on a table:

- automatically use smaller atlas scale
- keep anatomy upright

## C. Spatial anchors

Allow anatomy placement to persist more naturally within a room/session where available.

These are Phase 2 features.

They must not prevent users from entering MR when unavailable.

---

# 25. Session configuration

Request only genuinely required WebXR features.

Recommended baseline:

```ts
requiredFeatures: ['local-floor']
```

Use optional features for enhancements.

Examples:

```text
hand-tracking
anchors
plane-detection
high-fixed-foveation-level
```

Do not fail session creation because an optional capability is unavailable.

Use feature detection.

---

# 26. Performance is a first-class requirement

The existing atlas contains approximately:

```text
2.3 million triangles
2,234 selectable pieces
~33 MB compressed geometry
```

Standalone Quest rendering is significantly more demanding than desktop rendering.

Performance work must happen during implementation, not after all features are complete.

---

# 27. Quest performance strategy

Implement or evaluate:

## Renderer pixel ratio

Use a lower XR-appropriate resolution strategy than desktop if needed.

Do not blindly use:

```ts
devicePixelRatio
```

inside XR.

---

## Fixed foveated rendering

When supported, use WebXR/Quest fixed foveated rendering conservatively.

Feature detect it.

Do not make it mandatory.

---

## Materials

Minimize:

- transparency
- shader complexity
- extra lights
- post-processing
- dynamic shadows

Do not add real-time shadows during MVP.

---

## Draw calls

Preserve current merged anatomy batches.

Do not convert anatomy to thousands of rendered objects.

---

## Integumentary transparency

The integumentary system currently uses transparency.

Transparency can be expensive in XR.

Profile it specifically.

Consider:

- lower-cost opacity
- disabling skin when multiple internal systems are shown
- alternate dither/cutout approach if needed

Do not reduce educational usefulness without measuring first.

---

## Geometry loading

Keep current compressed chunk loading.

Later optimization may include:

- prioritizing visible systems
- lazy loading systems
- lower-detail geometry
- alternate Quest geometry package

Do not rewrite the model pipeline before measuring the existing package on Quest.

---

# 28. Performance instrumentation

Add development-only XR diagnostics.

Track approximately:

```text
FPS
frame time
draw calls
triangles
loaded chunks
XR mode
visible anatomy systems
```

Expose through a development flag.

Example:

```text
?debugXR=1
```

Do not show debug stats in production by default.

---

# 29. Performance target

Target Meta Quest 3 first.

Goal:

```text
stable headset-native experience with no persistent judder
```

Aim for the headset's normal immersive refresh cadence, with 72 FPS as the minimum optimization target for the first Quest 3 build.

If the complete atlas cannot maintain the target:

1. measure bottleneck
2. reduce XR rendering resolution
3. apply foveation
4. simplify expensive materials
5. reduce unnecessary systems
6. introduce XR-specific LOD

Do not prematurely destroy anatomical fidelity.

---

# 30. LOD strategy

If LOD becomes required:

Create an XR-specific optimization pipeline without replacing desktop geometry.

Possible structure:

```text
public/models/
  desktop/
  xr/
```

or:

```text
public/models/
  atlas/
    lod0
    lod1
```

Rules:

- close isolated organ = highest useful detail
- full body at distance = lower detail
- hidden anatomy = zero rendering cost where possible

LOD is not required for the first successful XR session.

Measure first.

---

# 31. Audio and haptics

Optional but desirable after selection works.

Controller feedback:

- tiny haptic pulse when anatomy is selected
- slightly different pulse for UI activation

Do not continuously vibrate.

Audio:

- subtle UI confirmation only
- no background music required

---

# 32. Comfort rules

Do not move the user's XR camera artificially.

Avoid:

- forced camera animation
- sudden camera translation
- forced spinning
- aggressive locomotion

Move the anatomy, not the user.

This product does not need artificial locomotion for MVP.

---

# 33. Switching MR and VR

Provide a spatial control:

```text
MR
VR
```

Switching modes may require ending the current XR session and starting another.

Handle cleanly:

```text
MR session
↓
end
↓
request VR
```

and vice versa.

No stale controllers, hands, panels or animation loops may survive the previous session.

---

# 34. Exit XR

Provide an obvious:

```text
Exit XR
```

control.

When session ends:

- restore desktop UI
- restore OrbitControls
- restore desktop scenery
- restore desktop renderer behavior
- keep anatomy selection/state when sensible
- clean XR input resources
- remove XR rays
- remove XR UI

Do not reload the whole page merely to exit XR.

---

# 35. React integration

`app/page.tsx` should own XR high-level state.

Suggested additions:

```ts
const [xrState, setXRState] = useState<XRState>(...)
```

The scene component can expose callbacks:

```ts
onXRSupport(...)
onXRSessionStart(...)
onXRSessionEnd(...)
```

and commands through props or a small imperative ref.

Do not put browser session objects into global React state unless necessary.

`XRSession` and Three.js objects should remain inside the rendering layer.

---

# 36. Suggested AnatomyScene API

Refactor carefully toward something similar to:

```ts
interface Props {
  atlas: Atlas;
  state: SceneState;

  requestedXRMode?: 'mr' | 'vr' | null;

  onSelect: (id: string) => void;
  onProgress: (n: number) => void;
  onError: (message: string) => void;

  onXRSupport?: (support: XRSupport) => void;
  onXRSessionStart?: (mode: 'mr' | 'vr') => void;
  onXRSessionEnd?: () => void;
}
```

Exact API is flexible.

Keep data flow understandable.

---

# 37. PWA support

Add:

```text
public/manifest.webmanifest
```

Minimum manifest:

```json
{
  "name": "Human Atlas XR",
  "short_name": "Human Atlas XR",
  "start_url": "/?xr=mr",
  "scope": "/",
  "display": "standalone",
  "background_color": "#000000",
  "theme_color": "#000000",
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "type": "image/png",
      "sizes": "192x192"
    },
    {
      "src": "/icons/icon-512.png",
      "type": "image/png",
      "sizes": "512x512"
    }
  ]
}
```

Add the manifest reference to the application HTML.

Create appropriate icons.

Do not generate fake Meta branding.

Use Human Atlas branding.

---

# 38. PWA immersive launch

The normal website must not automatically throw regular browser users into XR.

When:

```text
?xr=mr
```

is present and the application is running in the Meta immersive PWA environment, attempt to launch MR after initialization.

Fallback:

```text
MR unavailable
→ attempt VR if appropriate
→ otherwise display regular application
```

Regular Meta Quest Browser users should still use the explicit Enter XR button.

---

# 39. Quest packaging

Do not commit signing secrets.

Packaging uses Meta Quest Bubblewrap.

Install:

```bash
npm install --global @meta-quest/bubblewrap-cli
```

Initialize the Quest package using the production manifest:

```bash
bubblewrap init \
  --manifest=https://human-atlas-seven.vercel.app/manifest.webmanifest \
  --metaquest
```

Select:

```text
App mode: immersive
```

Build:

```bash
bubblewrap build
```

Expected output includes a signed APK.

Sideload using:

```bash
adb install app-release-signed.apk
```

The exact filename/path may differ depending on Bubblewrap output.

---

# 40. Digital Asset Links

Quest PWA packaging requires origin verification.

After creating the signing certificate:

1. obtain SHA-256 certificate fingerprint
2. add the fingerprint to Bubblewrap
3. generate `assetlinks.json`
4. deploy it to:

```text
/.well-known/assetlinks.json
```

For this repository that means Vercel must serve:

```text
https://human-atlas-seven.vercel.app/.well-known/assetlinks.json
```

Do not commit private keystores.

Do not commit signing passwords.

An `assetlinks.json` file itself is public and may be committed after the final package identity is known.

---

# 41. Environment and secrets

Never commit:

```text
*.keystore
*.jks
signing passwords
Meta credentials
private keys
```

Update `.gitignore` if necessary.

Example:

```gitignore
*.keystore
*.jks
quest-build/
```

Do not ignore public application metadata required for deployment.

---

# 42. Testing matrix

Every milestone must test desktop first.

## Desktop Chrome

Verify:

- model loads
- orbit works
- zoom works
- selection works
- search works
- system toggles work
- explode works
- isolate works
- reset works

## Mobile

Verify existing touch behavior is not broken.

## Quest Browser

Verify:

- page loads
- XR support is detected
- MR entry works
- VR entry works
- exit works
- controllers appear
- controller ray works
- structure selection works
- manipulation works
- spatial UI works

## Quest hands

Verify:

- hand source appears
- pinch/select works
- controllers can return without page reload

## Quest PWA

Verify:

- app installs
- app launches
- immersive session starts correctly
- asset-link verification succeeds
- exit/re-entry works

---

# 43. Automated validation

The final implementation must pass:

```bash
npm run check
node scripts/validate-atlas.mjs
node scripts/validate-interactions.mjs
npm run build
```

Add XR-specific unit tests for pure logic.

Examples:

```text
XR capability result mapping
atlas transform scaling clamps
two-hand scale calculation
controller ray conversion
XR mode transitions
session cleanup state
```

Avoid trying to mock an entire WebXR runtime for every test.

Keep WebXR browser integration testing separate from pure logic tests.

---

# 44. Add a developer XR simulator

Where practical, allow desktop development without a headset.

At minimum provide debug controls capable of exercising:

- enter simulated XR state
- simulate controller ray
- simulate select
- simulate atlas transform

If adopting Meta IWSDK later, its desktop XR emulation can replace portions of this.

Do not block the project on owning a headset for every code change.

Real Quest hardware validation is still mandatory before claiming XR completion.

---

# 45. Error handling

All XR errors should be understandable.

Examples:

```text
Mixed reality is not supported on this browser.

Virtual reality is not available on this device.

The XR session could not start.

Hand tracking is unavailable. Controllers can still be used.

The XR session ended unexpectedly.
```

Do not expose giant browser exception traces to normal users.

Log detailed information in development.

---

# 46. Accessibility

Desktop accessibility must remain intact.

XR should support:

- controller input
- hand input where available
- large spatial hit targets
- readable text
- strong contrast
- no interaction requiring extremely precise motion

Avoid tiny spatial buttons.

---

# 47. Medical positioning

Human Atlas is educational.

Preserve messaging that it is:

```text
not a diagnostic tool
not a surgical tool
```

Do not add diagnostic claims.

---

# 48. Attribution

Preserve all BodyParts3D attribution.

Do not remove:

```text
ATTRIBUTION.md
```

or existing attribution references.

Any Quest distribution must retain applicable attribution.

---

# 50. Definition of MVP

The MVP is complete when this exact flow works on Meta Quest:

```text
Open Human Atlas
↓
Enter Mixed Reality
↓
Human appears in physical room
↓
Point controller at chest
↓
Heart highlights
↓
Select heart
↓
Heart becomes selected
↓
Isolate heart
↓
Grab atlas / heart presentation
↓
Scale anatomy larger
↓
Reset
↓
Switch to VR
↓
Anatomy appears in virtual lab
↓
Exit XR
↓
Desktop interface continues working
```

---

# 51. Stretch goal

After MVP:

```text
Launch MR
↓
place human at life size
↓
select cardiovascular system
↓
hide other systems
↓
select heart
↓
isolate
↓
grab heart
↓
scale heart to 5x
↓
explode anatomy
↓
select left ventricle
↓
display spatial information card
```

This is the target showcase experience.

---

# 52. IWSDK decision

Meta currently provides the Immersive Web SDK for Three.js-based immersive experiences.

Do not migrate the entire existing project to IWSDK during Phases 1 through 5 unless direct WebXR integration becomes materially harder than using IWSDK.

Reason:

The existing Human Atlas renderer contains custom:

- geometry batching
- shader state
- picking
- anatomy loading
- React integration

A full framework migration introduces unnecessary risk before the XR interaction model is proven.

After MVP, evaluate IWSDK specifically for:

- spatial UI
- hand/controller abstraction
- scene understanding
- physics
- XR emulation
- future spatial features

Keep the architecture modular enough that this migration remains possible.

---

# 60. Final goal

The final architecture should remain:

```text
                     HUMAN ATLAS
                          │
                   React anatomy state
                          │
                  Three.js renderer
                          │
                   Anatomy engine
                          │
             ┌────────────┴────────────┐
             │                         │
          Desktop                    WebXR
                                       │
                          ┌────────────┴────────────┐
                          │                         │
                         MR                         VR
                          │                         │
                     Passthrough               Virtual Lab
                          │                         │
                          └────────────┬────────────┘
                                       │
                                  Meta Quest
                                       │
                         Quest Browser / PWA
                                       │
                              Meta Horizon Store
```

Build the smallest solid version of this architecture first.

Then polish it.

The anatomy itself is the star.