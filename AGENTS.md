# AGENTS.md — Personal Atlas (`mhrmsg.com`)

## 1. Progressive Resource Disclosure (Baseline, Not a Cage)

> **Treat `RESOURCE_INDEX.md` as your baseline, not a CAGE.**
> Before building any new 3D scene, character rig, shader, audio cue, or UI subsystem, check `RESOURCE_INDEX.md` and read **only the 1 to 3 relevant files/sections** for the task instead of scanning the entire codebase or reinventing procedural placeholders from scratch.
> If a local resource is outdated, weak, or you know a cleaner approach or open-source tool online, **do not force the local file** — pitch or pull the upgrade first (verifying permissive CC0 / MIT / CC-BY attribution), then write code.

## 2. Architecture & Verification Redlines

1. **Two-Volume Interactive Experience**:
   - **Volume I (`src/city.ts`, `src/landmarks.ts`, `src/illustration.ts`, `src/particles.ts`)**: Pen-and-wash miniature city (`InkComposer` Sobel ink + cross-hatching + 16,384 GPGPU particles).
   - **Volume II (`src/wilderness.ts`, `src/xp-desktop.ts`, `src/xp-mascots-3d.ts`, `src/sao-link-start.ts`, `src/sao-raid-stage.ts`)**: Sunlit 2004 woodland desk, `CSS3DRenderer` Windows XP desktop, 82-key SwitchLab 3D custom mechanical keyboard with live screen-typing linkage, `@lifelikeone` × `@eddietree` "Old World" miniature seated DeepSeek娘 keyboard angler + Clearwater caustic koi pond, 3D pop-out `AI娘` taskbar companions, and hidden Drive `D:\` SAO Floor 74 action game.
   - **Independent Directory (`projects/`, `scripts/generate-projects.mjs`)**: Zero-JS/Three.js static cloud works index (`/projects/`).

2. **Headless Node Verification Compatibility (`scripts/verify-experience.mjs`)**:
   - `verify-experience.mjs` imports `src/wilderness.ts` via `data:text/javascript;base64,...` in headless Node and only rewrites `"three"`, `"three/addons/loaders/GLTFLoader.js"`, `"three/addons/utils/BufferGeometryUtils.js"`, and `"./motion"`.
   - Always guard browser globals (`typeof window !== "undefined"`, `typeof document !== "undefined"`) inside `src/wilderness.ts`.

3. **Mandatory Verification Suite Before Deployment**:
   ```sh
   npm run build
   npm run check:city
   npm run check:experience
   npm run check:projects
   npm run check:previews
   ```

4. **Aesthetic & Attribution Discipline**:
   - Enforce frameless editorial navigation (`1px` hairlines, tracked typography, zero emojis as UI icons, zero pastel pill tags).
   - Preserve explicit license credits (`CC0`, `MIT`, `CC BY-NC-SA 4.0`) for third-party 3D models and shaders.
