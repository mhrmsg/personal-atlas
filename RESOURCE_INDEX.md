# RESOURCE_INDEX.md — Local Assets & Verified Open-Source Game/3D Catalog

> **How to use**: Read **only the 1–3 relevant local files or external references** below for your active task. See `AGENTS.md` for the escape-hatch protocol.

---

## 1. Local Project Assets & Subsystem Map (`personal-atlas`)

| Task / Capability | Exact Local File / Asset Path | Notes & License |
| :--- | :--- | :--- |
| **Pen-and-Wash & Living Illustration Shaders** | `src/illustration.ts` (`InkComposer` Sobel + paper tooth)<br>`old-world/index.html` + `src/old-world-main.ts` (`OldWorldIllustrationApp` 4-pass pipeline) | Standalone `/old-world/` Living Illustration page: stipple, pillow-bevel G-buffer normals, clay AO, gouache canopy sun/celadon ramp & charcoal contours. |
| **Water, Refraction & Concentric Ripples** | `src/wilderness.ts` (`WATER_FRAG` lake vista)<br>`src/old-world-main.ts` (`WATER_SURFACE_FRAG` optical screen-space refraction) | Depth-guarded screen-space optical water refraction, Beer-Lambert absorption, painterly sky brush glints, concentric foot & bobber ripples. |
| **3D Mechanical Keyboard & Screen Linkage** | `src/wilderness.ts` (`SwitchLabKeyboard3D`)<br>`src/xp-desktop.ts` (`_populateNotepadBody`, `handleMechKeyStroke`) | Preserved main-page 83-key (`16.0u`) standard 75% sculpted Cherry keycaps, 3 colorways (`Retro`, `Celadon`, `Dolch`), live XP Notepad typing. |
| **Old World Moss, 8-Joint Koi, Petticoat Angler & Blender Pipeline** | `scripts/blender/build_old_world_living_assets.py`<br>`scripts/blender/build_old_world_angler.py`<br>`public/assets/wilderness/old_world_living_assets.glb` (`1.08 MB` RGBA WebP)<br>`public/assets/wilderness/old_world_deepseek_angler.glb` (`1.26 MB` Meshopt) | Repeatable Blender Python 3D asset pipeline (`Claude Game Pipeline` pattern): 3-variant Nishikigoi (`TEXCOORD_1` 32-bit fin rig, 8-joint follow-the-leader spine), 3D SDF inter-key/bezel moss, vintage tactile switches, 16-chain maid skirt drape + dual-tier `BVHTree` pleated petticoat & curled rod-grip hands (`CC BY-NC-SA 4.0`). |
| **3D Desk-Walking Windows XP `AI娘` Companions** | `public/assets/wilderness/xp_anime_girls.glb` (`2.85 MB` Meshopt)<br>`src/xp-mascots-3d.ts` (`XpMascotStage3D`) | `Girl_DeepSeek`, `Girl_Claude`, `Girl_GPT`, `Girl_Gemini` walking directly on the 3D honey-oak desk (`y = 0.0026m`) with real-time sunlight shadows, top-layer screen-avoiding speech bubbles, SDF obstacle avoidance + `MeshoptDecoder`. `CC BY-NC-SA 4.0`. |
| **Photoscanned Woodland & 2004 Desk GLB** | `scripts/blender/build_millennium_woodland_scene.py`<br>`scripts/clean-millennium-glb.mjs`<br>`public/assets/wilderness/millennium_dreamcore_scene.glb` (Meshopt + WebP)<br>`src/wilderness.ts` (`FOREST_GROUND_FRAG`, `GRASS_VERT`, `PMREMGenerator`, `2048×2048` `PCFSoftShadowMap`) | 100% Poly Haven CC0 photoscanned furniture, props & woodland (`WoodenTable_01` + `wood_table_001` 2K dual-UV + Cycles OptiX contact shadows, `mid_century_lounge_chair`, `tea_set_01` teapot + teacup/saucer, `Camera_01`, `binder_notebook`, `round_spectacles`, `Lantern_01`, `stationery_supplies`, `wooden_crate_01`, `vintage_radio_transceiver`, `wicker_basket_01`, `decorative_book_set_01`, `portable_cassette_player`, `vintage_stapler`, `retro_multimeter`, `potted_plant_02`, `standing_picture_frame_01`, `desk_lamp_arm_01`, `alarm_clock_01`, `gamepad`, `boombox`, `boulder_01`, `rock_moss_set_01`, `celandine_01`, `tree_small_02`, `island_tree_02`, `fir_sapling_medium`), multi-part 2004 IO1.1 optical wheel mouse + 22,200 GPU-instanced meadow grass blades. |
| **Procedural WebAudio & Mechanical Switch Foley** | `src/sao-audio.ts` (`playMechSwitchSfx`, `setDreamcoreBgm`) | Zero-sample WebAudio synth: `Oil King`, `Cherry MX Blue`, `Holy Panda` switch profiles, spacebar stabs, 4-track Dreamcore FM. |
| **Hidden Action RPG Combat & Boss AI** | `src/sao-raid-stage.ts`<br>`public/assets/wilderness/{nightfall,templar,frost,boar}.glb` | Dual-blade sword skills, parry/dodge frames, boss stagger bars. |

---

## 2. Verified Free & Open-Source External Catalog (Bookmarks + Licenses)

### Characters, Rigging & Animation
- **Handcraft** (`https://kevintngo.github.io/handcraft/`, **MIT**): 64 reusable 60fps hand animations for Blender, glTF & Web.
- **Humanoit** (`https://github.com/azakhary/humanoit`, **MIT code** / check 3rd-party asset terms): Browser 3D character, hair & cloth editor + MCP server.
- **SkinTokens** (`https://github.com/VAST-AI-Research/SkinTokens`, **MIT**): Open-source AI auto-rigging & skinning for 3D meshes.
- **Mesh2Motion** (`https://mesh2motion.org/`, **MIT code / CC0 assets**): Open-source browser auto-rigger & glTF animation exporter.
- **AccuRIG** (`https://actorcore.reallusion.com/auto-rig`, **Freeware**): Clean desktop auto-rigger with high-accuracy finger weights.
- **Mixamo** (`https://www.mixamo.com/`, **Free account, closed source**): Fast biped auto-rig & mocap animation library.

### Real Scans, 3D Assets & PBR
- **Poly Haven** (`https://polyhaven.com/`, **CC0**): 8K HDRIs, seamless PBR textures & photoscanned nature/props (used in Volume II clearing).
- **ambientCG** (`https://ambientcg.com/`, **CC0**): Seamless PBR material & HDRI archive.
- **Open Source 3D Assets** (`https://github.com/ToxSam/open-source-3D-assets`, **CC0 registry — verify per pack**): 991+ GLB models indexed in JSON with built-in `AGENTS.md`.
- **TRELLIS.2** (`https://github.com/microsoft/TRELLIS.2`, **MIT**): 4B image-to-3D model with full PBR & GLB export.
- **Kenney Assets** (`https://kenney.nl/assets`, **CC0**): Modular 3D, 2D, UI & audio prototyping packs.

### Shaders, Lighting & VFX
- **Clearwater** (`https://github.com/Aureliengmz/clearwater`, **MIT**): Single-file WebGL2 water with caustics & Fresnel (inspires our shallow keyboard koi pond).
- **Tidewater** (`https://github.com/dgreenheck/tidewater`, **MIT**): WebGPU + WGSL FFT ocean, volumetric clouds, sky & GTAO.
- **Speedball GI** (`https://github.com/norio/speedball-gi`, **MIT**): Real-time DDGI bounce lighting in Three.js WebGPU.
- **Shadertoy** (`https://www.shadertoy.com/`, **Ref**): Canonical procedural GLSL sandbox.
- **Godot Shaders** (`https://godotshaders.com/`, **CC0 / MIT / GPLv3 — check per shader**): Stylized toon, water & foliage shader patterns.
- **EmberGen Free VDBs** (`https://jangafx.com/software/embergen/download/free-vdb-animations`, **CC0**): Volumetric smoke, fire & explosion VDBs.
- **Effekseer** (`https://effekseer.github.io/en/`, **MIT**): Open-source 3D particle VFX editor with WebGL runtime.
- **Keijiro's Repos** (`https://github.com/keijiro`, **MIT / Unlicense**): Procedural VFX, noise & stylized rendering experiments.

### Open-Source 3D Worlds & Gameplay Refs
- **Three.js Playground** (`https://github.com/ryanfitzpatrickio/threejs-playground`, **MIT**): WebGPU/TSL + Rapier city chunks & parkour.
- **Tokyo Platform** (`https://github.com/norio/tokyo-platform`, **MIT code / CC0 assets**): First-person Three.js architectural station & atmospheric lighting ref.
- **Bruno Simon Folio 2025** (`https://github.com/brunosimon/folio-2025`, **MIT**): Stylized Three.js interactive world, physics & tactile diorama craft.
- **Godot Demo Projects** (`https://github.com/godotengine/godot-demo-projects`, **MIT**): Clean reference implementations for 2D/3D gameplay loops.
- **GameDev Craft** (`https://ndragun92.github.io/gamedev-craft/`, **MIT / Open Ref**): Curated interactive game-feel, camera, shader & gameplay engineering patterns.

### UI, UX, Design, Math & Audio
- **UI & Accessibility**: [Game UI Database](https://www.gameuidatabase.com/) (Ref), [Interface In Game](https://interfaceingame.com/) (Ref), [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/) (Free), [Game-icons.net](https://game-icons.net/) (CC BY 3.0 — attribution required), [Lospec](https://lospec.com/) (Free palettes).
- **Architecture & Procedural Math**: [Game Programming Patterns](https://gameprogrammingpatterns.com/), [The Level Design Book](https://book.leveldesignbook.com/), [Red Blob Games](https://www.redblobgames.com/), [The Book of Shaders](https://thebookofshaders.com/), [Inigo Quilez](https://iquilezles.org/) (SDFs, raymarching & noise).
- **Audio & Foley**: [Sonniss GDC Bundle](https://sonniss.com/gameaudiogdc/) (Royalty-free, no credit, no AI training), [Freesound](https://freesound.org/) (filter CC0), [OpenGameArt](https://opengameart.org/) (filter CC0), [ChipTone](https://sfbgames.itch.io/chiptone) (CC0 retro/UI synth).

### Pipeline, Optimization & 3D Agent Tooling
- **glTF-Transform** (`https://gltf-transform.dev/`, **MIT**): CLI & JS SDK (`npm run assets:optimize`) for RGBA WebP compression, `dedup`/`weld`/`prune` & `EXT_meshopt_compression` (`MeshoptDecoder` wired into `GLTFLoader`). *Note*: Skip `KHR_mesh_quantization` on meshes whose raw `position` coordinates bypass `modelMatrix` in custom vertex shaders (`old_world_living_assets.glb` koi).
- **Editors & Material Authoring**: [Blockbench](https://blockbench.net/) (GPL tool, exports yours), [Material Maker](https://www.materialmaker.org/) (MIT), [TrenchBroom](https://trenchbroom.github.io/) (GPLv3), [LDtk](https://ldtk.io/) (MIT), [Tiled](https://www.mapeditor.org/) (GPL), [RenderDoc](https://renderdoc.org/) (MIT GPU debugger).
- **AI 3D Pipelines**: [Claude Game Pipeline](https://github.com/msveshnikov/claude-game-pipeline) (MIT Blender Python pipeline), [Awesome 3D Skills](https://github.com/zhuyansen/awesome-3d-skills) (240+ 3D MCP servers & agent skills).
