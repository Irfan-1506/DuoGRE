<div align="center">
  <img src="web/logo.png" alt="duogre Blue Owl Logo" width="110" height="110" />
  <h1>duogre</h1>
  <p><strong>Master Barron's 333 High-Frequency GRE Words in a Tactile Navy-Blue Duolingo Experience</strong></p>
  <p>
    <a href="#-where-to-find--install-the-apk"><strong>📲 Download APK</strong></a> •
    <a href="#-system-architecture"><strong>🏗️ Architecture</strong></a> •
    <a href="#-system-design--how-it-works"><strong>⚙️ System Design</strong></a> •
    <a href="#-repository-structure"><strong>📂 Repo Structure</strong></a> •
    <a href="#-running--building-from-source"><strong>🚀 Build Guide</strong></a>
  </p>
</div>

---

## 📖 Overview

**duogre** is an offline-first Android and Web vocabulary learning application built around **Barron's 333 High-Frequency GRE Words**. Modeled closely after Duolingo's tactile 3D interface—reimagined in a deep **Navy Blue** theme—it breaks the 333-word list into **67 bite-sized lessons** (5 words per lesson across **14 units**) and pairs every single word with **3 distinct contextual registers** (**999 curated sentences** in total):

- **Generic** — Clear, everyday contemporary usage.
- **Alternate** — Journalistic, scientific, or narrative context.
- **👑 Formal (British Royal)** — Elevated, courtly Westminster / Crown register ideal for cementing nuanced formal GRE tone.

---

## 📲 Where to Find & Install the APK

The pre-built, ready-to-install Android APK is committed directly at the **root of this repository**:

- **Repository File Path:** [`duogre.apk`](./duogre.apk) *(~11.5 MB, `minSdk 24` / Android 7.0+, `targetSdk 36`)*
- **Direct Download Link:** [`https://github.com/Irfan-1506/DuoGRE/raw/main/duogre.apk`](https://github.com/Irfan-1506/DuoGRE/raw/main/duogre.apk)
- **Build Output Path (when compiling locally):** Running `./gradlew assembleDebug` automatically produces:
  1. `./duogre.apk` *(copied to the repository root)*
  2. `./app/build/outputs/apk/debug/duogre.apk`

### Installing on Your Android Device
1. **Direct Phone Download:** Open this repository on your Android phone, tap [`duogre.apk`](./duogre.apk) → **Download raw file**, and open the downloaded file to install.
2. **Via USB (`adb`):**
   ```bash
   adb install -r duogre.apk
   ```

---

## 🏗️ System Architecture

**duogre** uses a **Hybrid Offline Native-Web Architecture**: a zero-dependency HTML5/CSS3/ES6 learning engine bundled directly inside an Android native `ComponentActivity` host (`com.duogre.navy`) with native bridges for hardware Text-to-Speech, safe-area window insets, and back-stack navigation. Both the standalone Web app (`web/`) and the Android app (`app/src/main/assets/www/`) share the exact same core codebase.

```mermaid
flowchart TB
    subgraph AndroidHost["Android Native Host (Kotlin • SDK 24–36)"]
        MA["MainActivity.kt<br/>Edge-to-Edge Navy System Bars"]
        FL["Inset-Safe FrameLayout<br/>Absorbs Status, 3-Button Nav, Cutout & IME"]
        WV["Android WebView<br/>file:///android_asset/www/index.html"]
        TTS["AndroidBridge (@JavascriptInterface)<br/>android.speech.tts.TextToSpeech"]
        BACK["OnBackPressedCallback<br/>Delegates to window.handleAndroidBack()"]
    end

    subgraph WebCore["duogre Application Core (HTML5 • CSS3 • Vanilla JS)"]
        UI["Responsive Duolingo UI Shell<br/>Desktop 3-Column ↔ Mobile Top/Bottom Bars"]
        ENGINE["Lesson & State Engine (app.js)<br/>Path • Practice • Quests • Word Bank"]
        AUDIO["Web Audio API Synth<br/>Procedural Correct/Wrong Chimes"]
        SPEECH["Speech Router<br/>AndroidBridge.speak() → Web Speech API Fallback"]
    end

    subgraph DataLayer["Offline Data & Persistence Layer"]
        WORDS["words333.js<br/>333 GRE Words × 3 Registers = 999 Sentences"]
        LS["DOM localStorage<br/>duogre_navy_state_v1 (XP, Streak, Mastery, Mistakes)"]
    end

    MA --> FL --> WV
    WV --> UI
    UI <--> ENGINE
    ENGINE --> AUDIO
    ENGINE --> SPEECH
    SPEECH -->|On Android| TTS
    BACK -->|JS Eval| ENGINE
    ENGINE <-- "Read Curriculum" --> WORDS
    ENGINE <-- "Persist Progress" --> LS
```

### Architectural Layers

1. **Android Native Host Layer (`app/src/main/kotlin/com/duogre/navy/MainActivity.kt`)**
   - **Inset Isolation Container:** Chromium-based Android `WebView` ignores internal view padding when computing CSS `100vh` and `position: fixed; bottom: 0` coordinates. `MainActivity` mounts the `WebView` inside a native `FrameLayout` that consumes `WindowInsetsCompat.Type.systemBars()`, `displayCutout()`, and `ime()` insets—guaranteeing headers, progress bars, and bottom navigation bars never clip behind the Android status bar or 3-button navigation bar.
   - **Native TTS Bridge (`AndroidBridge`):** Because Android `WebView` does not implement browser `window.speechSynthesis`, `MainActivity` exposes `@JavascriptInterface fun speak(text: String)` backed by `android.speech.tts.TextToSpeech` (with Android 11+ `<queries>` `TTS_SERVICE` manifest visibility).
   - **Hardware Back Navigation:** Intercepts system back presses and invokes `window.handleAndroidBack()` in JS so pressing `<` closes open modals, prompts the Duolingo *"Wait, don't go!"* confirmation sheet during active lessons, or returns to the `Learn` tab before exiting the app.

2. **Presentation & Responsive Design System (`styles.css` + `index.html`)**
   - **Navy Blue Tactile Palette:** Deep navy background (`#0A1628`), elevated card surfaces (`#102038` / `#162B4D`), electric cobalt primary (`#3B9EFF` with `#1A6AC9` 3D press border), mint success (`#22D3A6`), royal gold (`#FFC800`), and coral danger (`#FF5C6C`).
   - **Adaptive Breakpoints:**
     - **Desktop (`> 1060px`):** Full 3-column Duolingo layout (Left Navigation Rail, Center Winding S-Curve Path, Right Stats/Quests/Mastery Sidebar).
     - **Tablet & Mobile (`≤ 1060px` / `≤ 720px`):** Collapses sidebars into a frosted sticky **Mobile Top Stats Bar** (`🔥 Streak`, `💎 XP`, `❤️ Hearts`) and a fixed **Mobile Bottom Tab Bar** (`Learn`, `Practice`, `Quests`, `Words`, `Profile`), while lessons open in a full-screen `100dvh` flex overlay.

3. **Data & Persistence Layer (`data/words333.js` + `localStorage`)**
   - **Zero-Network Curriculum:** All 333 words and 999 sentences are pre-compiled into structured objects with exact pre-sliced blank boundaries (`before`, `answer`, `after`), eliminating runtime regex brittleness on inflected forms (e.g., `abate` vs. `abated`).
   - **Client State (`duogre_navy_state_v1`):** Persists `xp`, `streak`, `hearts`, `completedLessons`, `masteredWordIds`, `missedWordIds`, `lessonsToday`, and the `unlockAll` preference across sessions.

---

## ⚙️ System Design & How It Works

### 1. Curriculum Partitioning (333 Words → 67 Lessons → 14 Units)
- **Lessons:** `WORDS` (`333` items) are chunked at `WORDS_PER_LESSON = 5`, producing **66 lessons of 5 words** plus **Lesson 67 with the final 3 words** (`67` lessons total).
- **Units:** Lessons are grouped at `LESSONS_PER_UNIT = 5` into **14 Units**, each topped by a sticky Duolingo unit banner (`SECTION 1, UNIT X`) and a **📖 GUIDEBOOK** modal listing every word, meaning, pronunciation button, and all 3 contextual sentences for that unit.
- **Progression & Free Jump:** Lesson 1 starts unlocked and completing Lesson $N$ unlocks Lesson $N+1$ along the S-curve path; users can also toggle **Unlock all 67 lessons** in Profile or the sidebar to jump freely to any lesson.

### 2. Multi-Register Sentence Schema
Every word entry in `words333.js` stores three distinct registers so learners see how GRE vocabulary behaves across casual, analytical, and formal prose:

```json
{
  "id": 1,
  "word": "Abate",
  "baseWord": "Abate",
  "meaning": "subside, or moderate",
  "sentences": [
    {
      "style": "Generic",
      "text": "The heavy rain began to abate around noon, making the commute home much easier.",
      "before": "The heavy rain began to ",
      "answer": "abate",
      "after": " around noon, making the commute home much easier."
    },
    {
      "style": "Alternate",
      "text": "Once the storm's fury abated, the coastal town started clearing fallen branches and restoring power.",
      "before": "Once the storm's fury ",
      "answer": "abated",
      "after": ", the coastal town started clearing fallen branches and restoring power."
    },
    {
      "style": "Formal (British Royal)",
      "text": "His Majesty directed that hostilities along the border should abate forthwith, pending further diplomatic counsel from the Privy Council.",
      "before": "His Majesty directed that hostilities along the border should ",
      "answer": "abate",
      "after": " forthwith, pending further diplomatic counsel from the Privy Council."
    }
  ]
}
```

### 3. Lesson State Machine & Spaced-Mistake Loop
When a user starts a 5-word lesson (or a 5-word **Practice Hub** drill), `buildStepsForWords()` dynamically generates an **18-step interactive queue** across four exercise modalities:

```mermaid
flowchart LR
    START(["Tap Lesson Node<br/>(5 GRE Words)"]) --> P1["Phase 1: Learn Cards (×5)<br/>Meaning + All 3 Registers + TTS"]
    P1 --> P2["Phase 2: Meaning MCQ (×5)<br/>4 Choices • Keys 1–4"]
    P2 --> P3["Phase 3: Fill in the Gap (×5)<br/>Rotates Generic / Alternate / Royal<br/>Inflection-Matched Distractors"]
    P3 --> P4["Phase 4: Make a Sentence (×3)<br/>Shuffled Word-Bank Tiles"]
    P4 --> GRADE{"Answer Check"}
    GRADE -->|Correct| NEXT["Play Chime • Remove from Missed<br/>Advance Progress Bar"]
    GRADE -->|Wrong| REQUEUE["Lose 1 ❤️ • Add to Missed Bank<br/>Re-queue Step at End of Lesson"]
    REQUEUE --> NEXT
    NEXT -->|More Steps| GRADE
    NEXT -->|Queue Empty| DONE(["Lesson Complete!<br/>+20–25 XP • Mark 5 Words Mastered"])
```

1. **Phase 1 — Meaning & Register Intro (`learn`, 5 steps):** Introduces each word with its Barron's definition, `🔊 Pronounce` button, and all three highlighted example sentences (`Generic`, `Alternate`, `👑 Formal (British Royal)`), each with its own sentence-level `🔊` audio button.
2. **Phase 2 — Meaning Check MCQ (`mcq`, 5 steps):** Shuffles the 5 words and pairs each target meaning with 3 randomly sampled distractor meanings from the remaining 332 words. Supports both touch and keyboard shortcuts (`1`–`4` + `Enter`).
3. **Phase 3 — Contextual Fill in the Gap (`gap`, 5 steps):** Rotates across the `Generic`, `Alternate`, and `Formal (British Royal)` sentences (`idx % 3`), rendering `before + [_____] + after`. Distractor words are passed through `matchInflection()` so tense/capitalization (`-ed`, `-ing`, Title Case) matches the target blank naturally and doesn't give away the answer grammatically.
4. **Phase 4 — Make a Sentence Word Bank (`sentence`, 3 steps):** Selects a different sentence register (`(idx + 1) % 3`) and tokenizes it via `tokenizeSentence()` into balanced 1–3 word tiles (`≤ 8` tiles total) shuffled into an interactive tap-to-place / tap-to-remove tray.
5. **Mistake Re-queueing & Practice Hub:** Any missed question deducts a heart (`❤️`), shows the exact solution in the red Duolingo feedback banner, records the word ID in `missedWordIds`, and **pushes that exercise to the end of `session.steps`** so the learner must answer it accurately before finishing. All missed words also appear in the **Practice** tab for targeted 5-word review drills.

---

## 📂 Repository Structure

```text
DuoGRE/
├── duogre.apk                          # Ready-to-install Android APK (custom Blue Owl icon)
├── README.md                           # Project architecture, system design & usage guide
├── build.gradle.kts                    # Root Gradle configuration
├── settings.gradle.kts                 # Gradle module settings
├── gradle.properties                   # JVM & AndroidX build properties
├── gradlew / gradlew.bat               # Gradle 9.1 wrapper scripts
│
├── web/                                # Standalone Web Application (zero build step)
│   ├── index.html                      # App shell, modals & lesson player markup
│   ├── styles.css                      # Navy Blue 3D Duolingo design system & responsive CSS
│   ├── app.js                          # Curriculum engine, 4-mode lesson generator & audio/TTS
│   ├── logo.png                        # 512×512 Navy Blue Owl brand icon
│   └── data/
│       └── words333.js                 # All 333 Barron's GRE words × 3 registers (999 sentences)
│
└── app/                                # Android Wrapper Module (com.duogre.navy)
    ├── build.gradle.kts                # Android SDK 24–36 config + auto-output to duogre.apk
    └── src/main/
        ├── AndroidManifest.xml         # App manifest + Android 11+ TTS_SERVICE query declaration
        ├── assets/www/                 # Bundled offline web assets loaded by WebView
        ├── kotlin/com/duogre/navy/
        │   └── MainActivity.kt         # Inset-safe FrameLayout + WebView + Native TTS & Back bridge
        └── res/
            ├── drawable/               # Adaptive vector Blue Owl icon (foreground & navy background)
            ├── mipmap-*/               # Square & round WebP launcher icons (mdpi through xxxhdpi)
            └── values/                 # App name (duogre) & Material NoActionBar theme
```

---

## 🚀 Running & Building from Source

### Run the Web Version Locally
No `npm install` or bundler is required. Serve the `web/` folder with any static server (or open `web/index.html` directly):

```bash
python -m http.server 8765 --directory web
```
Then open `http://127.0.0.1:8765` in your browser.

### Build `duogre.apk` from Source
**Prerequisites:** JDK 17+ (tested with JDK 21) and Android SDK Platform `android-36` (`ANDROID_HOME` set).

```bash
# Windows PowerShell
.\gradlew.bat assembleDebug

# macOS / Linux
./gradlew assembleDebug
```
Gradle automatically compiles the project and writes the finished **`duogre.apk`** to both `./duogre.apk` (repo root) and `./app/build/outputs/apk/debug/duogre.apk`.
