# Swapnil 3D Protagonist — Character Design & Rigging Guide

**Target File:** `birthday/public/models/character/swapnil-boy.glb`  
**Occasion:** Swapnil's Birthday (3 January)  
**Aesthetic:** Original Pixar-inspired stylized 3D protagonist (soft rounded cartoon proportions, oversized expressive eyes, tactile PBR materials, consistent identity across every scene).

---

## 1. Visual Reference Synthesis

Local reference boards archived in `docs/references/`:
- [swapnil-ref-01-portraits.jpg](./references/swapnil-ref-01-portraits.jpg) — Swapnil's real likeness: thick swept-up dark hair, warm medium-tan skin, expressive dark eyes, friendly smile, **clear-frame eyeglasses**, festive mint-green vest & sky-blue shirt styling.
- [swapnil-ref-02-birthday-lantern.jpg](./references/swapnil-ref-02-birthday-lantern.jpg) — Birthday night & twilight lantern mood: `"Happy Birthday"` warm neon lighting, cozy navy lounge wear, crimson hooded toggle coat holding a **golden brass lantern**.
- [swapnil-ref-03-pixar-style.png](./references/swapnil-ref-03-pixar-style.png) — Target 3D proportion & silhouette guide: Pixar-style young boy proportions, sculpted hair tufts, oversized sparkling eyes, cobalt-blue pullover hoodie with white drawstrings, cuffed khaki cargo pants, and crisp blue-and-white sneakers.

---

## 2. Proportions & Silhouette Spec

- **World Scale:** `1.0 unit = 1.0 meter`, Y-up, character facing `+Z`, soles resting cleanly at `Y = 0.0`.
- **Target Height:** `1.28 m` total stylized height.
- **Head-to-Body Ratio:** `~1 : 3.4` (large appealing head for emotional readability on mobile & desktop).
- **Silhouette Rules:**
  - Soft rounded jawline and cheeks; zero razor-sharp edges.
  - Sculpted volumetric hair locks sweeping upward and slightly right, matching Swapnil's hair silhouette.
  - Large almond-rounded eyes with distinct **sclera**, **dark espresso iris (`#2E1A12`)**, and a transparent **`clearcoat: 1.0` corneal dome** so scene lightformers create living catchlights.
  - **Clear-Frame Eyeglasses (`Glasses_Mesh`):** Separate child mesh parented to `Head` bone (`transmission: 0.65`, `roughness: 0.12`, crystal-clear frames `#E2E8F0`) so they stay anchored during head turns and can be toggled cleanly.

---

## 3. Consistent Color & PBR Material Palette

| Region | Base Hex | Roughness | Metalness | Special PBR Settings |
| :--- | :--- | :--- | :--- | :--- |
| Skin (warm medium-tan) | `#C98C6B` | `0.58` | `0.00` | Subtle warm blush `#DF7D6A` on cheeks; optional `sheen: 0.25` |
| Hair (dark espresso brown) | `#261813` | `0.48` | `0.05` | Anisotropic/soft highlight feel via subtle specular |
| Eye Iris | `#2E1A12` | `0.15` | `0.00` | Outer cornea sphere: `clearcoat: 1.0, roughness: 0.04` |
| Hoodie (Hero Cobalt Blue) | `#1D4ED8` | `0.82` | `0.00` | Bind `/textures/fabric-weave.webp`, `sheen: 0.45`, white drawstrings `#F8FAFC` |
| Pants (Cuffed Khaki Cargo) | `#C2A378` | `0.80` | `0.00` | Bind `/textures/fabric-weave.webp`, rolled cuffs above ankles |
| Sneakers (Blue & Crisp White) | `#2563EB` / `#FFFFFF` | `0.38` | `0.04` | Matte white rubber outsole (`roughness: 0.65`) |
| Alternate Prop: Golden Lantern | `#D97706` | `0.24` | `0.85` | Warm core emissive `#FBBF24` (provided in `props/decorative-props.glb`) |

---

## 4. Technical Mesh, Texture & Rigging Requirements

- **Triangle Budget:** `18,000 – 40,000` triangles total (`≤ 2.5 MB` Draco-compressed `.glb`).
- **Textures:** Max `1024×1024` (WebP/PNG), sRGB for albedo, linear for roughness/normal.
- **Required Humanoid Skeleton Bones:**
  - Core: `Hips` → `Spine` → `Chest` → `Neck` → `Head` (with optional `Eye_L`, `Eye_R` and `HandSocket_R` empty for holding props like `GoldenLantern` or `CakeKnife`)
  - Arms: `Shoulder_L/R` → `UpperArm_L/R` → `LowerArm_L/R` → `Hand_L/R`
  - Legs: `Thigh_L/R` → `Shin_L/R` → `Foot_L/R` → `Toe_L/R`
  - *(Standard Mixamo `mixamorig:*` and Blender/Rigify names are automatically recognized by `BoyCharacterController.ts`.)*
- **Required Facial Morph Targets (Blendshapes):**
  - `blink` (or `eyeBlinkLeft` + `eyeBlinkRight`) — driven automatically every `2.8–5.5s`
  - `smile` (or `mouthSmile`) — baseline warm smile + boosted during `looking_happy` / `celebrating`
  - `surprised` (or `browInnerUp` + `jawOpen`) — driven during `looking_surprised`
  - `cheekPuff` + `mouthFunnel` — driven during `blowing_candles`

---

## 5. Required 12 Skeletal Animation Clips

All clips must be exported inside `swapnil-boy.glb` (in-place animations, root motion kept at origin):

| # | State Key (`BoyCharacterController`) | Accepted Clip Aliases | Loop Mode | Target Duration | Choreography Notes |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `idle_breathing` | `idle_breathing`, `Idle`, `Breathing Idle` | `repeat` | `3.0s` | Gentle chest rise/fall, weight shift, relaxed arms |
| 2 | `walking` | `walking`, `Walk`, `Happy Walk` | `repeat` | `1.0s` | Buoyant Pixar walk cycle, arm swing, slight bounce |
| 3 | `running` | `running`, `Run`, `Jog` | `repeat` | `0.7s` | Energetic forward lean, crisp arm/knee drive |
| 4 | `waving` | `waving`, `Wave`, `Hello Wave` | `once` | `1.6s` | Warm friendly right-hand wave + head tilt |
| 5 | `looking_surprised` | `looking_surprised`, `Surprised`, `Gasp` | `once` | `1.5s` | Subtle step back, hands slightly raised, wide eyes |
| 6 | `looking_happy` | `looking_happy`, `Happy`, `Joy` | `repeat` | `2.2s` | Bouncy cheerful stance + beaming smile expression |
| 7 | `pointing` | `pointing`, `Point`, `Pointing` | `once` | `1.4s` | Extended arm guiding viewer toward cake/memories |
| 8 | `dancing` | `dancing`, `Dance`, `Happy Dance` | `repeat` | `2.4s` | Playful rhythmic groove matching `birthday-song.mp3` |
| 9 | `clapping` | `clapping`, `Clap`, `Clapping` | `repeat` | `1.2s` | Enthusiastic chest-height hand claps |
| 10 | `cake_cutting` | `cake_cutting`, `CutCake`, `CakeCut` | `once` | `2.2s` | Forward lean with right-hand gentle downward slice arc |
| 11 | `celebrating` | `celebrating`, `Celebrate`, `Victory`, `Cheer` | `repeat` | `2.0s` | Arms raised cheering jump/fist pump |
| 12 | `blowing_candles` | `blowing_candles`, `BlowCandles`, `Blow` | `once` | `2.4s` | Deep inhale lean-in + `cheekPuff`/`mouthFunnel` exhale |

---

## 6. Exporting from Blender (Quick Checklist)

1. Apply Scale/Rotation (`Ctrl+A`) so root is `1.0`, feet at `Z=0` (Blender Z-up exports to Y-up automatically).
2. Pack all textures as `WebP` or `PNG` (`≤ 1024px`).
3. Put all 12 actions on NLA tracks or export with `Animations > Always Sample Animations` enabled and `Draco Compression` (`Compression Level: 6`) checked.
4. Save directly to `D:\Tapswi\newchannle\birthday\public\models\character\swapnil-boy.glb` and verify in `http://localhost:5173/?mode=assets`.
