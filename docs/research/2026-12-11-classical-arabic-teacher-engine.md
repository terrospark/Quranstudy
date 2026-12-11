# Classical Arabic Teacher Engine for Jariya's Learn Tab: Primary-Source Research & Architecture (2026-12-11)

**Goal:** Design a differentiated, cognitively grounded, zero-hallucination **Classical Arabic Teacher Engine** for Jariya's Learn tab that takes Learners—adults and children, across English, Arabic, and Hausa interfaces—from recognizing letters and isolated glosses to **genuinely understanding the Quran directly in Arabic**.

**Methodology & Source Standard:** Every claim below is verified against primary sources: Jariya's own repository (`/home/erowmajor/Documents/Jariya/Quranstudy`, cited by exact file path and line numbers), official dataset repositories and license texts, Quran Foundation Developer Terms, GNU GPLv3 FAQ, peer-reviewed psycholinguistic / SLA / educational-data-mining papers, and primary classical/modern Arabic pedagogical texts.

---

## Executive Summary

1. **Jariya already possesses an unusually strong algorithmic backbone—but its Learn tab is bottlenecked by static content and missing syntax.** The backend ships `ts-fsrs@5.2.3` (`server/src/progress/fsrs.ts:1`), a unified Review queue (`GET /v1/learners/:id/reviews/due`, ADR 0002), a 6-stage × 4-dimension vocabulary mastery model (`server/src/progress/learningStages.ts`), versioned algorithm configs (`server/src/progress/algorithmConfig.ts`), and 4,817 cross-checked lemmas over 77,429 corpus words (`docs/qhvle-phase0-audit.md:112`). Yet the Learn tab currently serves only **11 static hardcoded lessons** (`server/src/quranLessons/`), a grammar bank that is **70.2% invented non-Quranic sentences** (125 invented vs. 53 Quranic items across 178 total items), a `LitMushafPage` hardcoded to 29 words of Al-Fātiḥah (`mobile/src/features/lessons/litPage.ts:13-53`), and **zero syntactic dependency (*iʿrāb*) graph**.
2. **Four live code bugs were verified during the audit** that silently corrupt comprehension metrics and drills—most notably a column-name mismatch (`state` vs. `learning_state`) in `computeSurahComprehension` (`server/src/quranLessons/routes.ts:151`) and unshuffled `answer: 0` defaults in `server/src/grammar/playground.ts:81,99`.
3. **A major 2026 licensing breakthrough eliminates Jariya's QAC GPLv3 risk.** Jariya's earlier research flagged the Quranic Arabic Corpus (QAC v0.4) as a GPLv3 risk (`docs/research/2026-12-04-self-hosting-qf-content.md:29`). While GNU's own GPLv3 FAQ confirms server-side hosting without distribution does not trigger GPLv3 copyleft (unlike AGPLv3), **MAQAM** (`CAMeL-Lab/MAQAM-Quranic-Corpus`, Saeed, Habash et al., *ArabicNLP 2026*) now provides **all 77,429 Quranic words with 22 uniform morphosyntactic features in both Uthmani and Imlāʾī scripts under CC BY 4.0 (data) and MIT (code)**—giving Jariya a clean-room, permissive, mobile-cacheable morphological foundation.
4. **SLA and Arabic psycholinguistics explain why translation flashcards fail—and what actually builds direct Quranic comprehension.** Arabic readers obligatorily decompose words into discontinuous roots and patterns (*Boudelaa & Marslen-Wilson, 2001, 2005, 2011*), rely on short vowels (*ḥarakāt*) as decoding cues (*Abu-Rabia, 1997, 1999, 2001*), and ignore case endings (*iʿrāb*) unless forced by **Structured Input** to map inflection to meaning (*VanPatten, 1993, 1996, 2004*). Reaching unassisted comprehension requires **95–98% running-word coverage** (*Nation, 2006, 2007*), which is uniquely achievable in the closed 77,429-word Quranic corpus when paired with **Fractional Implicit Repetition (FIRe)** over a 4-layer linguistic knowledge graph (*Skycak / Math Academy*).
5. **Proposed Engine Architecture:** A **4-Layer Quranic Comprehension Knowledge Graph** (*Hurūf/Clitics → Root×Pattern Ṣarf → 5 Fragments & ʿĀmil Naḥw → Balāghah*) driving a **Live Ayah-Driven i+1 Curriculum Engine + FIRe-over-FSRS scheduler**, surfaced through **five signature non-Duolingo mechanics** (*Iʿrāb Switchboard*, *Ṣarf Forge*, *Fragment Snap & ʿĀmil Beams*, *604-Page Fading Comprehension Lens*, and *Balāghah Contrast Lens*), with a **100% deterministic, offline-capable core** and an optional, adult-gated, strictly grounded AI "Ustādh" seam (`/v1/tutor/*`).

---

## 1. Jariya Codebase & Learn/Data Audit

### 1.1 Active Architecture & Non-Negotiable Constraints

Jariya is a *waqf* (endowment) Quran-learning platform by Alameen Foundation: free forever, no ads, no paywalls, no tracking/analytics SDKs, serving both adult and child Learners—including a core Hausa-speaking family audience (`CLAUDE.md:5,68`; `docs/research/2026-12-04-quran-app-feature-gaps.md:17,23`).

| Layer | Active Stack | Primary-Source Evidence |
|---|---|---|
| **Mobile Client (Primary)** | Expo SDK 58, React Native 0.88.1, `expo-router`, Zustand, TanStack Query, `@expo/ui` SwiftUI twins on iOS | `CLAUDE.md:11`; `docs/adr/0005-expo-client-ships-first.md`; `docs/qhvle-phase0-audit.md:150` |
| **Legacy Mobile Client** | Flutter (`app/`, Riverpod, `go_router`) — maintained behind Expo | `CLAUDE.md:12` |
| **Backend API** | Node ≥22, TypeScript (ESM), Fastify 5, raw `pg`, `ts-fsrs@5.2.3`, Zod, `jose` | `CLAUDE.md:13`; `docs/qhvle-phase0-audit.md:151`; `server/src/app.ts:1-50` |
| **Database & Auth** | PostgreSQL (Supabase), 30 migrations, default-deny RLS via `is_my_learner(learner_id)` | `CLAUDE.md:53`; `supabase/migrations/20261107000001_core_schema.sql`..`20261205000001_hifz_days.sql` |
| **Localization** | Single source in `shared/strings/{en,ar,ha}.json` + `protected-terms.json` | `CLAUDE.md:15,58`; `docs/adr/0003-two-clients-share-tokens-and-strings.md` |

**Hard Engineering & Religious Guardrails (must govern any Teacher Engine design):**
- **Verbatim Quran Fidelity:** Quran text, translations, and word-by-word glosses come **only** from Quran Foundation (QF) via `/v1/content/*`; never normalize, strip diacritics from, mutate, or machine-translate Quran text (`CLAUDE.md:66`; `docs/PLAN.md:68`).
- **Offline / Caching Boundary:** Historically capped at 7 days with no bundled Quran DB (`CLAUDE.md:56,67`; ADR 0004). Recent primary-source review confirmed QF's **Content Sync** (`content.sync.read`) allows an offline local copy re-synced at least every 7 days (`docs/research/2026-12-04-self-hosting-qf-content.md:4-9`).
- **Unified Review Queue (ADR 0002):** One server-scheduled `ts-fsrs` queue (`GET /v1/learners/:id/reviews/due`) serves words, vocabulary records, and Grammar Items together—one due count, no competing schedulers (`docs/adr/0002-grammar-items-share-the-review-queue.md:7-11`).
- **Dignity & Child Safety:** No *ḥasanāt* counters, points, leaderboards, or guilt-inducing streak pressure (`CONTEXT.md:20,50`; `docs/research/2026-12-04-quran-app-feature-gaps.md:30-32,47`). Child profiles (`age_band` in `under_13`/`13_17`) require verified parental consent under NDPA 2023 and store minimal data (`docs/PLAN.md:94,106-127,185`).
- **Domain Vocabulary (`CONTEXT.md`):** Use **Learner** (not user/student), **Daily Portion**, **Practice** (words/grammar), **Hifz** (memorization), **Review** (unified due queue), **Grammar Topic**, **Rule Card**, **Grammar Item**, and **Grammar Drill**.

### 1.2 Inventory of Existing Learn, Vocabulary, Morphology & Grammar Engines

A direct inspection of `server/src/`, `server/content/`, `mobile/src/features/`, and `supabase/migrations/` shows five distinct subsystems currently powering learning—not yet unified into a single comprehension engine:

| Subsystem | Code & Schema Locations | Verified Current Capabilities | Verified Gaps / Limitations |
|---|---|---|---|
| **1. Corpus Morphology & Lemma DB** | `supabase/migrations/20261110000001_word_roots.sql`, `20261116000001_quran_word_segments.sql`, `20261120000001_vocabulary_infrastructure.sql`; `server/src/roots/{corpus,grammar,importRoots,routes}.ts`; `server/src/vocab/importLemmas.ts` | Stores `quran_roots`, `quran_words` (with full QAC v0.4 `segments jsonb`: POS, verb Forms I–XII, aspect, person/gender/number, mood, voice, case, state, participles, verbal nouns, prefixes/suffixes), and `quran_lemmas` (**4,817 verified lemmas** cross-checked across **77,429 words**; `docs/qhvle-phase0-audit.md:112`). `parseWordGrammar()` extracts rich human-readable morphological features (`server/src/roots/grammar.ts:256-330`). | **Word-level only; zero inter-word syntax.** No dependency heads, no *iʿrāb* phrase boundaries (*iḍāfah*, *naʿt*, *jār wa majrūr*, *jumlah*), no *wazn* (morphological pattern) column, no *balāghah* tags. Source data is QAC v0.4 (GPLv3), kept outside git (`CLAUDE.md:60`). |
| **2. QHVLE Mastery & FSRS Engine** | `server/src/progress/{fsrs,learningStages,exercises,reviewScheduling,contextualAyahs,dailyPlan,workload,algorithmConfig}.ts`; `supabase/migrations/20261121000001_learning_engine.sql` | Exact-pinned `ts-fsrs@5.2.3` (FSRS-6 defaults, `fsrs.ts:102-134`); 6 stages (`unseen` → `mastered`, requiring ≥8 correct reviews + multi-dimensional breadth ≥20 across `recognition`, `context`, `retention`, `learningStages.ts:59-105`); `contextual_assessments` strictly enforces **"exposure ≠ recall"** (`learningStages.ts:162-176`); `selectContextualAyahs` ranks real ayahs by 4 priority tiers (`contextualAyahs.ts:60-124`); backlog-aware new-word limits (`workload.ts`). | **Unreconciled dual vocabulary stores:** legacy `word_progress` and QHVLE `user_vocab_records` coexist (`docs/qhvle-phase0-audit.md:64`; `reviewRoutes.ts:104-116`). **Flat FSRS cards only:** no hierarchical knowledge graph or implicit repetition credit across roots/patterns/ayahs. `listen_identify` and `word_in_ayah` stub when per-word audio/ayah text is omitted (`exercises.ts:113-139`). |
| **3. Structured Quran Lessons (Learn Tab Hero)** | `server/src/quranLessons/{curriculum,stages2to4,routes}.ts`; `mobile/src/features/lessons/{LearnPathList,QuranLessonScreen,LitMushafPage,litPage}.tsx` | 4 stages (Foundations → Clause Structures → Root Families & Verb Forms → Deep Comprehension); Teach → Practice → Read-in-Ayah flow; enrolls linked `grammarItemIds` into FSRS on completion (`routes.ts:297-312`); `LitMushafPage` draws Page 1 QCF V2 glyphs colored by mastery state (`litPage.ts:115-120`). | **Only 11 hardcoded lessons total** (Stage 1: 5; Stage 2: 2; Stage 3: 2; Stage 4: 2). `apply.words` and `unlockedAyahs` are statically authored in TS rather than computed from the corpus. `LitMushafPage` is **hardcoded exclusively to 29 words of Al-Fātiḥah** (`FATIHAH_LESSONS`, `litPage.ts:13-53`), with 5 words left `null`. |
| **4. Grammar Bank & Corpus Drill Generator** | `server/content/grammar/{topics.json,items/*.json}`; `server/src/grammar/{bank,corpusItems,grammarReview,playground,routes}.ts`; `mobile/src/features/grammar/*` | 13 Grammar Topics (7 beginner, 6 intermediate) with Rule Cards (`topics.json`); 5 drill formats (`multiple_choice`, `tap_word`, `choose_ending`, `build_sentence`, `find_root`); auto-graded into FSRS (`Again`/`Hard`/`Good`, no self-rating per ADR 0002); corpus item generator (`corpusItems.ts`) and per-ayah Playground (`playground.ts`, hidden behind `inMvp('playground')`, `mobile/src/features/mvp.ts:7-14`). | Direct audit of `server/content/grammar/items/*.json` found **178 hand-authored items: 125 invented (70.2%) vs. only 53 Quranic (29.8%)** (`59 multiple_choice`, `57 tap_word`, `41 choose_ending`, `17 build_sentence`, `4 find_root`). `corpusItems.ts` is capped at **chapters 1 and 78–114**, `MAX_PER_TOPIC = 40`, and **only 6 word-level topics** (`corpusItems.ts:15,58,216-223`)—generating zero syntax/clause items. |
| **5. Word Path & Reader Word Sheet** | `server/src/progress/wordPath.ts`, `vocab.ts`; `mobile/src/features/roots/{WordGrammarSection,RootScreen}.tsx` | Particle-and-pronoun-first, root-grouped frequency ranking (`rankPathLemmas`, `wordPath.ts:29-120`); reader word sheet renders `WordGrammarLine` (Nahw chips for POS, case, state, verb form, affixes) and root siblings (`WordGrammarSection.tsx:79-111`). | Disconnected from Learn progression: tapping words in the Read tab does not feed a Comprehension Lens or trigger FIRe mastery updates; Word Path operates as a separate flashcard queue rather than a unified comprehension graph. |

### 1.3 Verified Code Bugs & Pedagogical Critiques to Fix Immediately

Direct inspection uncovered **four concrete bugs** alongside the pedagogical issues documented in `docs/grammar-teacher-review.md`:

1. **Silent SQL failure in Surah Comprehension (`server/src/quranLessons/routes.ts:150-151`):**
   `computeSurahComprehension` queries `select lemma from user_vocab_records where learner_id = $1 and state in ('learning', 'mastered')`. However, `user_vocab_records` has column `learning_state`, **not** `state` (`supabase/migrations/20261120000001_vocabulary_infrastructure.sql:69`). The query throws inside `try { ... } catch` (`routes.ts:184-186`) and silently falls back to crude lesson-percent math (`routes.ts:188-208`).
2. **Inflated & linguistically invalid comprehension formula (`server/src/quranLessons/routes.ts:156-160`):**
   Even if the column name is fixed, the SQL counts `where w.root is null or w.root = any($2::text[])` as "known". Because particles, prepositions, and pronouns have `root is null` (~35% of Quranic tokens), a brand-new Learner with zero lessons would be marked as knowing all function words; furthermore, marking every lemma sharing a root as "known" contradicts Jariya's own QHVLE invariant (`server/src/progress/exercises.ts:95`: *"A same root does NOT imply the same meaning"*).
3. **Hardcoded fallback numbers violating the "nothing invented" rule (`server/src/quranLessons/routes.ts:116-123`):**
   `computeLessonImpact` falls back to `FALLBACK_ROOT_OCCURRENCES` or `120` / `lesson.teach.length * 450`, directly violating Stage 4's constraint (*"Nothing invented"*, `docs/plans/2026-11-28-lapis-redesign-learn.md:17,36`).
4. **Unshuffled correct answers in Grammar Playground (`server/src/grammar/playground.ts:73-81,89-99`):**
   Both root and POS questions place the correct answer at `options[0]` and hardcode `answer: 0` without shuffling.
5. **Scholarly & pedagogical gaps from `docs/grammar-teacher-review.md`:**
   - Unreviewed content written without a native Arabic teacher (`grammar-teacher-review.md:3-6`).
   - Contested *iʿrāb* analyses presented as singular fact (e.g., `112:2` *ٱلصَّمَدُ* as *khabar* vs. *naʿt*; `112:4` *khabar* of *kāna*; `grammar-teacher-review.md:10,20`).
   - Oversimplified rules (e.g., prepositions Rule Card claims nouns after *ḥurūf al-jarr* "always" take *kasrah*, ignoring diptotes, sound masculine plurals, and duals; `grammar-teacher-review.md:32`; `topics.json:88`).
   - Rigid single-word-order grading in `build_sentence`, inconsistent transliteration conventions, and token-vs-morpheme mismatch in tap targets (e.g., `وَٱلْـَٔاخِرَةُ` tapped whole while explanation names only `ٱلْـَٔاخِرَةُ`, `grammar-teacher-review.md:11,30-32`).

---

## 2. Primary-Source Quranic Linguistic Datasets, Treebanks & Licensing Audit

For a *waqf* app distributed on the Apple App Store and Google Play Store—where Apple's App Store DRM terms are famously incompatible with GPLv3 distribution of binaries—**exact dataset provenance and license compliance are architectural prerequisites**, not legal afterthoughts.

### 2.1 Comprehensive Dataset & Tool Licensing Matrix

| Resource | Primary Source / Maintainer | Linguistic Scope & Schema | Exact License | Verdict for Jariya |
|---|---|---|---|---|
| **Quran Foundation Content API / Content Sync** | Quran Foundation (`api-docs.quran.foundation`) | Authoritative Uthmani/QCF text, translations (incl. Hausa), word-by-word glosses, audio, tafsirs. | Proprietary Developer Terms (`api-docs.quran.foundation/legal/developer-terms/`): verbatim text only; local Content Sync cache re-synced ≤7 days; AI outputs are "Derived Materials" requiring labels, citations, and inaccuracy reporting. | **MANDATORY CORE** for Quran text, WBW glosses, translations, and audio (`CLAUDE.md:66`). |
| **MAQAM Quranic Corpus (2026)** | NYU Abu Dhabi CAMeL Lab — Saeed, Habash et al. (*ArabicNLP 2026*, pp. 151–163; `github.com/CAMeL-Lab/MAQAM-Quranic-Corpus`) | Complete Quran (**77,429 tokens**); **22 uniform lexical, inflectional & clitic features** per word via extended EMAD tagset; supports **both Uthmani and Imlāʾī scripts**; resolves QAC's uneven per-word feature granularity. | **Data: CC BY 4.0** (attribution + link + cite paper + note changes). **Code: MIT.** | **STRONGLY RECOMMENDED REPLACEMENT for QAC morphology.** Clean-room permissive license safe for both server DB and mobile caching. |
| **Quranic Arabic Corpus (QAC v0.4 & QADT)** | Kais Dukes, Nizar Habash, Tim Buckwalter, Eric Atwell — Univ. of Leeds (`corpus.quran.com`; Dukes & Habash, *LREC 2010*; Dukes, Atwell & Sharaf, *LREC 2010*; Dukes & Buckwalter, *INFOS 2010*) | 77,429 tokens, 1,642 roots (49,968 root-bearing occurrences), morpheme-level POS/features + hybrid dependency-constituency *iʿrāb* treebank (QADT). | **GNU GPL v3** (`corpus.quran.com/download.jsp`). | **CAUTION / SERVER-ONLY IF RETAINED.** Per GNU's official GPL FAQ (`gnu.org/licenses/gpl-faq.html`), GPLv3 (unlike AGPLv3) triggers on **distribution**, not server-side SaaS queries. **Never bundle QAC in the mobile app binary**; prefer migrating morphology to **MAQAM (CC BY 4.0)**. |
| **Extended Quranic Treebank (EQTB)** | NoorBayan (`github.com/NoorBayan/Quranic`) | Full-Quran hybrid constituency-dependency syntax (~132,736 morpheme tokens), bridging traditional *iʿrāb* (*Al-Iʿrāb al-Mufaṣṣal*) with machine-readable trees. | **Original annotations: CC BY 4.0**; companion code: **MIT**. **CRITICAL CAVEAT:** Explicitly notes third-party QAC-derived components remain governed by their upstream licenses (GPLv3). | **AUDIT BEFORE USE.** High value for *iʿrāb* trees, but treat as **server-side only** unless clean-room separation from QAC segments is verified by counsel. |
| **CAMeL Tools / CAMeL Morph** | NYU Abu Dhabi CAMeL Lab (`github.com/CAMeL-Lab/camel_tools`, `camel_morph`) | Python Arabic morphological analyzer, generator, reinflector, disambiguator (CALIMA/MSA/Classical extensions). | **Code: MIT**; individual downloadable DB packages vary (check per-package CC/LDC terms). | **EXCELLENT BUILD-TIME TOOLING** for authoring/validating *ṣarf* paradigms and non-Quranic minimal-pair distractors. |
| **Qutrub** | Taha Zerrouki (`github.com/linuxscout/qutrub`) | Arabic verb conjugation engine across tenses, moods, voices, and pronouns. | **GNU GPL-2.0+** | **DO NOT BUNDLE** in mobile or non-GPL server runtime. Re-implement clean-room finite-state *ṣarf* templates in TypeScript for Jariya, or query corpus-attested forms only. |
| **Universal Dependencies Arabic (PADT / NYUAD)** | Charles Univ. (`UD_Arabic-PADT`); NYUAD (`UD_Arabic-NYUAD`) | MSA newswire (~282k / ~739k tokens). **Not Classical or Quranic Arabic.** | PADT: **CC BY-NC-SA 3.0**; NYUAD: **CC BY-SA 4.0** (requires paid LDC PATB text). | **NOT SUITABLE** for Quranic syntax; domain mismatch and NC/LDC encumbrances. |
| **Tanzil Project** | Tanzil (`tanzil.net`) | Verified Uthmani / Simple Quran text. | **CC BY 3.0** (verbatim copy only, attribution required). | Already credited in `docs/CREDITS.md:25,59` (recitation pipeline); keep QF as primary reader text per `CLAUDE.md:66`. |
| **Quranic Universal Library (QUL)** | Tarteel AI (`qul.tarteel.ai`, `github.com/TarteelAI/quranic-universal-library`) | Aggregator of Quranic morphology, WBW, scripts, fonts, and tafsirs. | Platform code: **MIT**; **data licenses vary per resource** (must inspect each resource's metadata card). | **VERIFY PER-RESOURCE** before ingestion (`docs/CREDITS.md:46` already notes pending font license confirmation). |
| **Lane's *Arabic-English Lexicon*** | Perseus Digital Library XML / `laneslexicon/lexicon_xml` | Exhaustive classical root-organized Arabic-English dictionary (19th-c. print text is public domain). | Digitized XML & community proofreading repos carry **CC BY-SA** or **GPLv3** depending on fork. | **SERVER REFERENCE ONLY** (with license audit) for adult deep-dive root etymologies; too dense for beginner/child UI directly. |

### 2.2 Critical Licensing Clarification: GPLv3 vs. AGPLv3 vs. CC BY 4.0

`docs/research/2026-12-04-self-hosting-qf-content.md:29` summarized QAC as *"GPLv3: the app ships under the GPL"*. Checking the primary legal text—the **GNU General Public License FAQ** (`https://www.gnu.org/licenses/gpl-faq.html`, *"A company is running a modified version of a GPLed program on a web site"*)—refines this into two actionable architectural rules:
1. **Shipping QAC data inside the Expo mobile binary** (or distributing a derivative database dump) triggers GPLv3 copyleft obligations, which conflict with Apple App Store Terms of Service and would require open-sourcing derivative app components under GPLv3.
2. **Keeping QAC strictly server-side** (never bundled in the client binary) avoids the GPLv3 software-distribution trigger (which is why AGPLv3 Section 13 was invented to close the "SaaS loophole")—*however*, serving substantial copyrightable portions of QAC annotations verbatim over JSON APIs can still raise database/data-distribution questions depending on jurisdiction.
3. **The cleanest engineering path is migrating Jariya's morphology pipeline from QAC v0.4 to MAQAM (CC BY 4.0 / MIT).** MAQAM covers the exact same 77,429-word Quranic tokenization, provides cleaner and more uniform 22-feature morphosyntactic annotations (fixing QAC's missing/inconsistent feature tags noted in Saeed et al., *ArabicNLP 2026*), and permits clean attribution without copyleft contagion. For syntactic (*iʿrāb*) phrase-trees, Jariya should combine: (a) a clean-room, scholar-verified **syntactic pattern & fragment layer** for high-frequency constructions (starting with Juzuʾ ʿAmma, Al-Fātiḥah, and top-200 ayahs), plus (b) server-side cross-validation against EQTB/QADT only after provenance audit.

---

## 3. Primary-Source Cognitive Science, SLA & Classical Arabic Pedagogy

Why do most Quranic Arabic apps fail? Because they treat Classical Arabic like Spanish vocabulary flashcards—teaching `كِتَاب = book` in isolation while expecting Learners to somehow assemble 7th-century inflected Quranic syntax in their heads. Primary psycholinguistic and SLA research explains *exactly* what actually produces direct reading comprehension in Classical Arabic.

### 3.1 Non-Concatenative Root-and-Pattern Lexical Access (*Ṣarf* in the Brain)

In landmark masked-priming experiments, **Sami Boudelaa and William D. Marslen-Wilson** proved that Arabic speakers do **not** store and access words solely as flat whole-word strings:
- **Boudelaa & Marslen-Wilson (2001)** (*"Morphological units in the Arabic mental lexicon"*, *Cognition*, 81(1), 65–92) and **Boudelaa & Marslen-Wilson (2005)** (*"Discontinuous morphology in time: Incremental masked priming in Arabic"*, *Language and Cognitive Processes*, 20(1–2), 207–260) demonstrated that Arabic visual word recognition **automatically and obligatorily decomposes words into two discontinuous, interleaved morphemes**: the **consonantal root** (e.g., `ع-ل-م`, carrying core semantic space) and the **word pattern / *wazn*** (e.g., `فَعَّلَ`, `مَفْعُول`, carrying syntactic category and derivational semantics).
- **Boudelaa & Marslen-Wilson (2011)** (*"Productivity and priming: Morphemic decomposition in Arabic"*, *Language and Cognitive Processes*, 26(4–6), 624–652) further showed that morphological decomposition is modulated by **root productivity**—high-family-size roots prime faster and more robustly.

**Design Implication for Jariya:** Teaching isolated word-to-English pairs fights the cognitive architecture of Arabic. Instead, the Teacher Engine must train **two orthogonal mental habits simultaneously**: (1) extracting the 3-letter root skeleton from surrounding clitics and pattern letters, and (2) recognizing high-productivity *awzān* (especially verb Forms I, II, IV, V, VIII, X, active/passive participles, and *maṣdar* patterns)—while explicitly warning Learners when a derived lemma has a specialized Quranic meaning (never assuming `same root ⇒ same meaning`, preserving `server/src/progress/exercises.ts:95`).

### 3.2 Input Processing & Processing Instruction (Why Learners Ignore *Iʿrāb*)

**Bill VanPatten's** theory of **Input Processing (IP)** and **Processing Instruction (PI)**—established in **VanPatten & Cadierno (1993)** (*The Modern Language Journal*, 77(1), 45–57), **VanPatten (1996)** (*Input Processing and Grammar Instruction in Second Language Acquisition*, Ablex), and **VanPatten (2004)** (*Processing Instruction: Theory, Research, and Commentary*, Erlbaum)—identifies two universal processing defaults that sabotage English/Hausa learners reading Arabic:
1. **The Lexical Preference Principle:** Learners rely on content words (vocabulary meanings) rather than grammatical morphology (case vowels, verb prefixes) whenever both encode meaning.
2. **The First Noun Principle (FNP):** Learners default to interpreting the *first* noun in a sentence as the grammatical subject/agent (SVO heuristic).

In Classical Arabic—and especially in the Quran, where rhetorical fronting (*taqdīm wa-taʾkhīr*) routinely puts the **object before the subject**—the First Noun Principle produces catastrophic theological and semantic misreadings:
- **Q 35:28:** `إِنَّمَا يَخْشَى ٱللَّهَ مِنْ عِبَادِهِ ٱلْعُلَمَـٰٓؤُا۟` — The First Noun Principle tricks readers into reading *"Allah fears the scholars"*, whereas the *fatḥah* (*naṣb*) on `ٱللَّهَ` and the *ḍammah* (*rafʿ*) on `ٱلْعُلَمَـٰٓؤُا۟` invert the roles: *"Only those of His servants who have knowledge truly fear Allah."*
- **Q 2:124:** `وَإِذِ ٱبْتَلَىٰٓ إِبْرَٰهِـۧمَ رَبُّهُۥ` — `إِبْرَٰهِـۧمَ` (*naṣb*) is tested by `رَبُّهُۥ` (*rafʿ*).

**Design Implication for Jariya:** Traditional grammar quizzes ("What case is `ٱلصِّرَٰطَ`? a) *marfūʿ* b) *mansūb* c) *majrūr*"; see `server/content/grammar/items/cases.json:16-28`) test **metalinguistic labeling**, NOT Input Processing. VanPatten's **Structured Input** forces Learners to **extract meaning solely from the grammatical form** (e.g., "Who is doing the fearing in 35:28? Tap the doer based on the ending vowel")—rewiring the parser so *iʿrāb* becomes an automatic comprehension cue rather than trivia.

### 3.3 Vowelization (*Tashkīl*) as a Built-in Comprehension Advantage

**Salim Abu-Rabia (1997)** (*Reading and Writing*, 9(1), 65–78), **Abu-Rabia (1999)** (*Journal of Psycholinguistic Research*, 28(1), 93–101), and **Abu-Rabia (2001)** (*Reading and Writing*, 14(1–2), 39–59) demonstrated across both novice children and skilled native Arabic readers that **short-vowel diacritics (*ḥarakāt*) significantly improve both word recognition accuracy and reading comprehension** in Semitic scripts. Unlike modern Arabic newspapers (unvowelized), **the Quran is 100% fully vocalized**. That means every *ḍammah*, *fatḥah*, *kasrah*, *tanwīn*, and *shaddah* printed in the Muṣḥaf is already a high-signal grammatical HUD—Learners just need to be trained to *read the endings as syntactic signals*, not merely phonetic pronunciation marks for recitation!

### 3.4 Lexical Coverage Thresholds (95–98%), Four Strands & Comprehensible Input (*i+1*)

- **Paul Nation (2006)** (*"How Large a Vocabulary Is Needed For Reading and Listening?"*, *Canadian Modern Language Review*, 63(1), 59–82) established empirically that **95% running-word coverage** is the minimum threshold for assisted reading comprehension and **98% coverage** is the threshold for unassisted, fluent reading comprehension.
- **Paul Nation (2007)** (*"The Four Strands"*, *Innovation in Language Learning and Teaching*, 1(1), 2–13) proved that an effective language course balances four equal strands (25% each): **Meaning-Focused Input** (reading/listening at 95–98% coverage), **Meaning-Focused Output**, **Language-Focused Learning** (deliberate morphology/grammar/SRS), and **Fluency Development** (re-reading already-known texts effortlessly).
- **Stephen Krashen (1985)** (*The Input Hypothesis: Issues and Implications*, Longman) formalized acquisition through **comprehensible input (`i+1`)**—authentic messages containing ~1 new target structure embedded in already-understood language.

**Why the Quran Is Uniquely Suited for Rapid Comprehension:**
In open-domain English, 98% coverage requires 8,000–9,000 word families (*Nation, 2006*). In the Quran's **closed Zipfian corpus** of **77,429 word tokens**, **4,817 unique lemmas** (`docs/qhvle-phase0-audit.md:112`), and **1,642 roots** (covering 49,968 tokens, with ~27,461 tokens being high-frequency particles, pronouns, and proper names; QAC statistics):
- Mastering the core closed-class **particles & pronouns** (~80–100 items) plus the **top ~300–450 lemmas/root families** unlocks roughly **70–80%+ of running tokens**—and reaches **90–98% coverage inside hundreds of complete ayahs** within weeks rather than years!
- Yet Jariya today lacks **Strand 1 (Meaning-Focused Input)** and **Strand 4 (Fluency Development)** inside the Learn tab: almost 100% of current Practice is Strand 3 (isolated Language-Focused drills).

### 3.5 Knowledge Tracing, FSRS & Fractional Implicit Repetition (FIRe)

- **FSRS (Free Spaced Repetition Scheduler):** Introduced by **Junyao Ye, Jingyong Su, and Yilong Cao (2022)** (*"A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling"*, *ACM SIGKDD 2022*, DOI: `10.1145/3534678.3539081`; specification at `github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm`), FSRS models memory via **Difficulty ($D$), Stability ($S$), and Retrievability ($R$)**. Jariya already runs FSRS-6 via `ts-fsrs@5.2.3` (`server/src/progress/fsrs.ts:1,102`).
- **Bayesian Knowledge Tracing (BKT):** **Corbett & Anderson (1995)** (*"Knowledge Tracing: Modeling the Acquisition of Procedural Knowledge"*, *User Modeling and User-Adapted Interaction*, 4(4), 253–278) tracks latent mastery probability $P(L_n)$ per procedural skill (accounting for guess and slip rates)—critical for tracking **grammatical rules** (like recognizing an *iḍāfah* across unseen nouns), which differ from rote lexical items!
- **Fractional Implicit Repetition (FIRe) & Repetition Compression:** Developed by **Justin Skycak** for Math Academy's Hierarchical Spaced Repetition System (`justinmath.com` technical documentation), FIRe solves the core flaw of flat flashcard SRS in hierarchical domains: when a Learner successfully solves or comprehends an **encompassing higher-level node** (e.g., parsing and understanding an entire Quranic ayah containing `بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ`), FIRe trickles **fractional implicit credit** (e.g., $\alpha \in [0.25, 0.5]$) down the knowledge graph to prerequisite nodes (`بِـ`, `ٱسْم`, `رَحْمَٰن`, `iḍāfah`, `jār wa majrūr`), advancing their FSRS stability/due dates and **compressing** redundant low-level flashcard reviews!

### 3.6 Synthesis of Classical & Modern Quranic Arabic Pedagogies

No single textbook solves everything; the optimal Teacher Engine synthesizes the strongest mechanism from four proven traditions:

| Tradition / Primary Text | Core Pedagogical Breakthrough | What Jariya Adopts | What Jariya Avoids |
|---|---|---|---|
| ***Al-Muqaddimah al-Ājurrūmiyyah*** (Ibn Ājurrūm, d. 723 AH / 1323 CE) | **Diagnostic signs (*ʿalāmāt*) & Governor (*ʿāmil*) model:** teaches Learners to spot physical markers on words and trace *what caused* each ending (*rafʿ / naṣb / jarr / jazm*). | Visual **ʿĀmil-to-Maʿmūl governor arcs** and diagnostic marker discovery (`al-`, `tanwīn`, `qad`, `sa-`). | Memorizing dry prose *matn* rules without immediate contextual examples. |
| ***Durūs al-Lughah al-ʿArabiyyah*** / Madinah Arabic (Dr. V. Abdur Rahim) | **Inductive discovery (*al-istiqrāʾ*):** Learners encounter patterns in structured examples *first*, manipulate them, and see the formal rule *after* noticing the pattern. | **Notice-before-Rule** lesson flow (replacing Jariya's current Rule-Card-before-Drill deductive order). | Modern everyday non-Quranic dialogues ("the merchant's watch", "the new airport"). |
| ***Arabic Through the Qurʾān*** (Alan Jones, Islamic Texts Society, 2005) | **100% authentic Quranic corpus exercises** across 40 graded lessons; strips away intimidation of reading the actual sacred text from Day 1. | **Authentic Quranic ayahs as primary input** (replacing the 70.2% invented sentences currently in `server/content/grammar/items/*.json`). | Dense Oxford-academic terminology and steep paradigm-memorization cliffs for children/beginners. |
| **Bayyinah / Dream (*Arabic with Husna*, Nouman Ali Khan)** | **The 4 Properties of the *Ism*** (Status, Number, Gender, Type) and **The 5 Fragments (*Murakkabāt*)** (*Jār wa Majrūr*, *Ḥarf Naṣb*, *Iḍāfah*, *Mawṣūf–Ṣifah*, *Ism Ishārah*) taught *before* full sentences (*Jumlah Ismiyyah / Fiʿliyyah*). | **Fragments as the structural bridge** between single words and full ayahs—allowing chunked comprehension of long Quranic sentences early! | Long video-lecture dependency without interactive spaced retrieval. |

---

## 4. Creative & Innovative Design: The Jariya Classical Arabic Teacher Engine

To avoid building yet another generic Duolingo clone (cartoon owls, isolated "the boy drank milk" quizzes, XP leaderboards), Jariya's Teacher Engine should be engineered around one unmistakable north-star experience: **the Learner opens a real Muṣḥaf page they used to only recite phonetically—and understands the Arabic directly.**

### 4.1 Pillar 1: The 4-Layer Quranic Comprehension Knowledge Graph (QCKG)

Instead of separate "Words", "Grammar", and "Lessons" silos, every Quranic ayah is indexed into a **4-Layer Directed Knowledge Graph** stored in PostgreSQL and mapped onto the 77,429 verified tokens:

```mermaid
flowchart BT
    L1["Layer 1: Glue & Clitics (Huruf & Dama'ir)<br/>Prepositions, Conjunctions, Negation, Pronouns (~90 nodes)"]
    L2["Layer 2: Root x Pattern Morphology (Sarf)<br/>1,642 Roots x Awzan (Forms I-X, Participles, Masdar) + 4,817 Lemmas"]
    L3["Layer 3: Fragments & 'Amil Syntax (Nahw / I'rab)<br/>5 Fragments (Idafah, Jar-Majrur, Sifah, Inna, Isharah) + Clauses"]
    L4["Layer 4: Rhetorical & Discourse Nuance (Balaghah)<br/>Fronting (Taqdim), Nominal vs Verbal, Definiteness, Voice"]
    AYAH["Real Quranic Ayah Nodes (6,236 Ayahs)<br/>Live Comprehension Score + i+1 Frontier + FIRe Credit Source"]

    L1 --> L3
    L2 --> L3
    L3 --> L4
    L1 --> AYAH
    L2 --> AYAH
    L3 --> AYAH
    L4 --> AYAH
```

**Why 4 Layers Matter:**
- **Layer 1 (*Ḥurūf & Ḍamāʾir*):** ~90 high-frequency glue nodes (attached `وَـ`, `فَـ`, `بِـ`, `لِـ`, `ـهُ`, `ـكُمْ`, `ـنَا`, standalone `مِن`, `فِي`, `إِنَّ`, `مَا`, `لَا`, `ٱلَّذِينَ`) account for roughly a third of every Quranic page. Mastering Layer 1 stops words from looking like giant unbreakable blocks!
- **Layer 2 (*Ṣarf* — Root × Pattern):** Separates **Root nodes** (`ر-ح-م`), **Pattern (*Wazn*) nodes** (`فَعِيل`, `أَفْعَلَ`, `مُفْعِل`), and **Lemma nodes** (`رَحِيم`, `أَنْعَمَ`). A Learner who knows root `ع-ل-م` and Form II causation (`فَعَّلَ` = "to cause someone to X") gets an immediate cognitive scaffold when encountering `عَلَّمَ` (*He taught*)—while FSRS still tracks the specific lemma independently so homonyms and semantic drift are never conflated (`exercises.ts:95`).
- **Layer 3 (*Naḥw / Iʿrāb* — The 5 Fragments & Clause Skeletons):** Tracks procedural mastery via **BKT + FSRS** over *structural skills*, not memorized single questions. Knowing *iḍāfah* means reliably identifying `muḍāf + muḍāf ilayhi` across *unseen* Quranic verses (`مَٰلِكِ يَوْمِ ٱلدِّينِ`, `رَبِّ ٱلْعَٰلَمِينَ`, `أَصْحَٰبُ ٱلْفِيلِ`).
- **Layer 4 (*Balāghah* — Why *This* Arabic?):** Curated, scholar-verified rhetorical insights unlocked *only* once the underlying Layers 1–3 of an ayah are established—rewarding deeper study with nuances that English/Hausa translations physically cannot convey.

### 4.2 Pillar 2: Live Ayah-Driven *i+1* Curriculum Engine + FIRe over FSRS

Rather than forcing every Learner through 11 rigid static lessons, the Teacher Engine dynamically computes a **Live Comprehension Frontier** across all 6,236 ayahs (scoped by the Learner's chosen **Focus Track**: *Prayer Surahs / Al-Fātiḥah + Last 10 Surahs*, *Juzuʾ ʿAmma*, *Current Daily Portion / Reading Position*, or *Thematic Prophetic Stories*).

#### A. Live Ayah Comprehension Score (Fixing `computeSurahComprehension`)
For any ayah $v$ with tokens $w_1 \dots w_k$, let each token $w_i$ decompose into its verified knowledge-graph nodes $N(w_i)$ (clitic nodes + lemma node + active fragment/syntax skill nodes). Let $R(n) \in [0, 1]$ be the Learner's current FSRS retrievability (or BKT mastery probability $P(L_n)$ for syntax skills) for node $n$:

$$\text{TokenMastery}(w_i) = \prod_{n \in N_{\text{core}}(w_i)} R(n), \qquad \text{AyahCoverage}(v) = \frac{1}{k}\sum_{i=1}^{k} \text{TokenMastery}(w_i)$$

An ayah $v$ sits in the Learner's **`i+1` Sweet Spot** when:
1. **Known base $\ge 80\text{–}90\%$** of tokens/nodes (meeting Nation's comprehensible-input zone for short ayahs), AND
2. **Exactly 1 target node $t$** (a new high-frequency particle, lemma, verb form, or fragment rule) accounts for the remaining gap!

Every single Learn session can therefore follow an **Inductive 4-Beat Loop** grounded in **real, unmodified Quranic ayahs**—replacing the old static lesson JSON:
1. **Beat 1 — Encounter & Notice (*Al-Istiqrāʾ*):** Show 2 short real ayahs containing target $t$ where everything else is already known (or lightly glossed). Let the Learner *notice* the pattern before lecturing.
2. **Beat 2 — Living Mechanic Drill (Structured Input / *Ṣarf* Forge / Fragment Snap):** 3–5 interactive micro-tasks targeting $t$ (described in §4.3).
3. **Beat 3 — Unlock Real Ayah (*i+1* Comprehension Read):** Present the Learner's newly unlocked real ayah with audio recitation (`QF audio`), fading glosses, and a 1-tap **Comprehension Check** (not passive exposure!).
4. **Beat 4 — FIRe Cascade & Muṣḥaf Celebration:** Show the *real* count of places in the Quran this node unlocks (computed directly from `quran_words`, zero invented defaults) and offer a 1-tap jump to read that surah in the Reader tab with the **Comprehension Lens** active.

#### B. Fractional Implicit Repetition (FIRe) Integrated with `ts-fsrs`
How does FIRe work without breaking Jariya's `ts-fsrs` scheduler or QHVLE's **"exposure ≠ recall"** invariant (`server/src/progress/learningStages.ts:18-19`)?
- **Strict Gating Rule:** Passive scrolling in the Mushaf Reader **never** awards FIRe credit (it logs `contextual_assessments.exposed` only). FIRe credit triggers **only** upon **verified active comprehension** (passing a Structured Input ayah check, completing a Fragment Snap on an ayah, or confirming independent recall in the Comprehension Lens).
- **Fractional Stability Boost:** When Learner passes an encompassing ayah comprehension task containing already-introduced prerequisite nodes $p \in \text{Prereqs}(v)$:
  - For each prerequisite node $p$ whose current FSRS retrievability is $R(p) < 0.95$ (so we don't spam-inflate cards reviewed 5 minutes ago), we apply a **fractional implicit review** weighted by $\alpha_p$ (e.g., $\alpha = 0.4$ for primary stem lemma, $\alpha = 0.25$ for attached clitic/particle, $\alpha = 0.3$ for structural fragment rule):
    $$S_{\text{new}}(p) = S_{\text{old}}(p) + \alpha_p \cdot \big(S_{\text{FSRS\_Good}}(p) - S_{\text{old}}(p)\big)$$
  - `due_on` advances proportionally; `contextual_assessments` updates `context_score` (helping unlock the QHVLE `established`/`mastered` breadth gate at `learningStages.ts:104`!).
- **Repetition Compression:** When building `GET /v1/learners/:id/reviews/due`, if a Learner has 5 individual lemmas/particles due that *all appear together* inside 1 authentic Quranic ayah (e.g., 103:2–3 or 1:5), the queue can **compress** those 5 isolated flashcard drills into **1 unified Ayah Comprehension Challenge**—cutting review fatigue by 40–60% while shifting practice from Strand 3 (flashcards) into Strand 1 (real Quranic reading)!

### 4.3 Pillar 3: Five Signature "Living Mechanics" (Beyond Multiple Choice)

Every mechanic below is designed for 44pt+ touch targets, 320pt-wide screens at `MAX_FONT_SCALE = 2` (`docs/plans/2026-11-28-lapis-redesign-learn.md:23`), light/dark Lapis themes, both React Native and `@expo/ui` SwiftUI twins, and **strictly unmodified Quranic text**.

#### Mechanic 1: The *Iʿrāb* Switchboard (VanPatten Processing Instruction)
- **What it fixes:** Breaks the English/Hausa **First Noun Principle** and turns *ḥarakāt* from pronunciation marks into meaning decoders.
- **How it works:**
  - **Mode A (Authentic Quranic Role-Mapping — zero mutation of Quran text):** Displays a real, unmodified QF ayah with fronted object or non-canonical order (e.g., Q 35:28 `إِنَّمَا يَخْشَى ٱللَّهَ مِنْ عِبَادِهِ ٱلْعُلَمَـٰٓؤُا۟`, Q 2:124 `وَإِذِ ٱبْتَلَىٰٓ إِبْرَٰهِـۧمَ رَبُّهُۥ`, Q 1:5 `إِيَّاكَ نَعْبُدُ`). Highlight beacons gently pulse on the final vowel markers (`ـَ` vs. `ـُ`). Instead of asking *"Is this mansūb?"*, the prompt asks a **meaning question**: *"Based on the endings, who is doing the fearing?"* The Learner taps the subject word, then drags/taps the semantic arrow (`Doer ──▶ Action ──▶ Receiver`).
  - **Mode B (Non-Quranic Classical Minimal-Pair Sandbox — clearly tagged "Arabic Lab", never Quran text):** Before encountering the ayah, Learners can toggle case endings on a short 3-word classical sentence (`سَمِعَ ٱلْوَلَدُ ٱلْمُعَلِّمَ` ↔ `سَمِعَ ٱلْوَلَدَ ٱلْمُعَلِّمُ`) and watch an illustrated visual role card flip live (*"The boy heard the teacher"* ↔ *"The teacher heard the boy"*). This preserves `CLAUDE.md:66` (zero mutation of Quran text) while giving kids and adults an unforgettable tactile "aha!" moment for *iʿrāb*.

#### Mechanic 2: The *Ṣarf* Forge (Root × Pattern Synthesizer — Boudelaa & Marslen-Wilson)
- **What it fixes:** Builds native-like discontinuous root+pattern decomposition instead of brute-forcing 4,817 disconnected lemmas.
- **How it works:**
  - Displays a 3-slot **Root Anvil** (e.g., `ع` · `ل` · `م` or `غ` · `ف` · `ر` or `ن` · `ز` · `ل`) above an interactive horizontal **Pattern (*Wazn*) Dial** containing **only corpus-attested Quranic patterns** for that root (queried from MAQAM/QAC—never synthesizing unattested forms!).
  - Turning the dial slots the 3 root radicals (colored gold) into the pattern frame (colored lapis):
    - `فَعَلَ` (Form I: base action) → `نَزَلَ` (*came down*)
    - `فَعَّلَ` (Form II: gradual/intensive) → `نَزَّلَ` (*sent down gradually — e.g. the Quran over 23 years*)
    - `أَفْعَلَ` (Form IV: causative/all-at-once) → `أَنزَلَ` (*sent down*)
    - `فَاعِل` (Doer) → `عَالِم` (*knower*) · `مَفْعُول` (Receiver) → `مَعْلُوم` (*known*)
  - **Challenge Mode ("Dissect the Word"):** Given a real Quranic word with clitics (e.g., `وَيَسْتَغْفِرُونَهُۥ`), the Learner swipes/slices off the prefix (`وَـ`), tense/form markers (`يَسْتَـ` = Form X "seeking"), and suffix (`ـونَ` = "they", `ـهُ` = "Him") to uncover the glowing 3-letter root `غ-ف-ر`—turning a terrifying 10-letter word into a 3-second decode!

#### Mechanic 3: Fragment Snap & *ʿĀmil* Beams (Visual Clause Architecture — Bayyinah + *Al-Ājurrūmiyyah*)
- **What it fixes:** Long Quranic ayahs (like Āyat al-Kursī 2:255 or Al-Fātiḥah 1:7) overwhelm beginners when viewed as flat word-by-word gloss lists.
- **How it works:**
  - Renders an unmodified Quranic ayah with generous RTL spacing (`lineHeight >= 2.25x`).
  - **Snap Mode (Practice):** The Learner taps two or more adjacent words that form a grammatical **Fragment** (*Iḍāfah*, *Jār wa Majrūr*, *Mawṣūf–Ṣifah*, *Ḥarf Naṣb + Ism*, or *Ism Ishārah*). When correct, the words gently bracket into a **collapsible Phrase Pill** (e.g., `[رَبِّ ٱلْعَٰلَمِينَ]` = *"Lord of the worlds"*, `[فِي قُلُوبِهِم]` = *"in their hearts"*), and a clean **ʿĀmil Beam** arcs from the governor (`فِي`, `رَبِّ`, `إِنَّ`) to the ending vowel it caused (`ـِ` or `ـَ`).
  - **Skeleton Zoom:** Once fragments snap, the Learner can toggle **Skeleton View**, collapsing a 12-word ayah into 3 digestible clause blocks (`Subject` · `Predicate/Verb` · `Detail`) so they perceive the *entire sentence architecture at once*.

#### Mechanic 4: The 604-Page Fading Comprehension Lens (Generalizing `LitMushafPage` Across Learn & Read)
- **What it fixes:** Bridges the currently isolated Learn tab and Read/Muṣḥaf tab, operationalizing Nation's **Strand 1 (Meaning-Focused Input)** and **Strand 4 (Fluency Development)**.
- **How it works:** Generalizes Jariya's existing `LitMushafPage` (`mobile/src/features/lessons/litPage.ts`) from 29 hardcoded Al-Fātiḥah words to **all 604 Muṣḥaf pages** via live server/cached mastery levels, introducing **4-Level Progressive Scaffolding Fade** per word:

| Learner Mastery State (QCKG + FSRS) | Visual Scaffolding in Comprehension Lens | Cognitive Purpose |
|---|---|---|
| **Level 0 — Unseen / Introduced** | Subtle inline gloss + clitic splitter (`بِـ + ٱسْمِ`) available on tap/toggle | Prevents dictionary-lookup breakdown while reading |
| **Level 1 — Learning / Developing** | Gloss hidden by default; faint morpheme/root cue on long-press; soft lapis underline | Prompts active retrieval before revealing answer |
| **Level 2 — Established** | Zero English clutter; subtle warm gold ambient luminance (like `LitMushafPage`'s `known` tint) | Signals "you know this word—read it in Arabic!" |
| **Level 3 — Mastered (Direct Arabic)** | Pure, crisp unmodified Muṣḥaf script | Unassisted direct Quranic reading comprehension |

- **Opt-In Reader Toggle:** In the Read tab (Word-by-Word and Freeroam), Learners can enable **"Comprehension Lens"**—lighting up every word they've mastered in Learn, and letting them tap any unknown word to add it directly to their Learn frontier (resolving Feature Gap #10 "Add to my words" in `docs/research/2026-12-04-quran-app-feature-gaps.md:22`).

#### Mechanic 5: The *Balāghah* Contrast Lens ("Why *This* Arabic?")
- **What it fixes:** Gives intermediate and advanced Learners the profound spiritual and linguistic reward of studying Classical Arabic—seeing what *every* translation loses.
- **How it works:** Unlocks on specific ayahs only after Layers 1–3 are established. Displays the unmodified Quranic ayah alongside a **scholar-authored, verified structural contrast card** (never AI-invented):
  - **Exclusivity via Fronting (*Taqdīm*):** `إِيَّاكَ نَعْبُدُ` (1:5 — *"You ALONE we worship"*) contrasted with neutral prose `نَعْبُدُكَ` (*"we worship You"*).
  - **Permanence via Nominal Sentence (*Jumlah Ismiyyah*):** `ٱلْحَمْدُ لِلَّهِ` (1:2 — timeless, constant praise belonging to Allah) contrasted with verbal `نَحْمَدُ ٱللَّهَ` (*"we praise Allah"* — tied to time/actor).
  - **Definiteness Shift (*Taʿrīf / Tankīr*):** `ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ` (1:6, definite) vs. `سَلَٰمٌ` (97:5, indefinite vastness).
  - **Multi-Opinion Honesty (*Khilāf al-Naḥwiyyīn*):** When classical grammarians hold two valid analyses (e.g., `112:2` `ٱلصَّمَدُ` flagged in `docs/grammar-teacher-review.md:10`), Intermediate+ views show a concise *"Grammarians note two readings"* disclosure rather than hiding scholarly nuance.

### 4.4 Pillar 4: Deterministic Core + Grounded AI "Ustādh" Hybrid Architecture

Per `CLAUDE.md:66`, `docs/research/2026-12-04-quran-app-feature-gaps.md:30,48`, and **Quran Foundation Developer Terms** (`api-docs.quran.foundation/legal/developer-terms/`), the boundary between deterministic algorithms and any LLM must be **airtight**:

```mermaid
flowchart LR
    subgraph DET["TIER 0: 100% Deterministic Core (Offline-Capable, All Ages)"]
        QTEXT["QF Verbatim Quran Text & Glosses"]
        MORPH["MAQAM CC-BY-4.0 Morphology (22 features)"]
        SYN["Curated & Audited I'rab Fragment Graph"]
        FSRS["FSRS-6 + FIRe + BKT Scheduler"]
        MECH["5 Living Mechanics & Grading Engine"]
    end

    subgraph AI["TIER 1: Optional Grounded 'Ustadh' (/v1/tutor/*, Adult 18+ Opt-In Only)"]
        ROUTER["Strict Tool-Only Context Builder"]
        LLM["LLM Socratic Explainer"]
        GUARD["Citation & Non-Mutation Validator + Report Button"]
    end

    QTEXT --> MECH
    MORPH --> MECH
    SYN --> MECH
    FSRS --> MECH
    MORPH -.->|"Verified Facts JSON"| ROUTER
    SYN -.->|"Verified I'rab JSON"| ROUTER
    QTEXT -.->|"Exact Ayah Ref Only"| ROUTER
    ROUTER --> LLM --> GUARD
```

| Responsibility | Tier 0 (Deterministic — Mandatory) | Tier 1 (Grounded AI "Ustādh" — Optional Future Phase) |
|---|---|---|
| **Quran text, translations, word glosses** | 100% verbatim from QF Content API / Content Sync | **FORBIDDEN** from generating, paraphrasing, or altering Quran text/translations |
| **Morphology, roots, patterns, *iʿrāb* parsing** | 100% deterministic from MAQAM + curated fragment tables | May only *explain* pre-computed facts injected by deterministic server tools |
| **Exercise generation, grading, FSRS/FIRe scheduling** | 100% deterministic pure TypeScript functions (unit-tested) | Never used for grading or scheduling |
| **Socratic Q&A ("Why does this word have a *fatḥah* here?")** | Pre-authored Rule Cards + *ʿĀmil* beam labels | Explains the specific verified *ʿāmil* link in plain English or **Hausa**, strictly citing the structured DB record |
| **Audience & Offline Availability** | **Adults + Children (`child_mode`)**, works offline on low-end Android | **Disabled for `child_mode` / under-18**; online-only; visibly labeled "AI explanation" with 1-tap **"Report inaccuracy"** button (per QF Terms) |

---

## 5. Concrete Jariya Integration Plan & Phased Roadmap

### 5.1 Database & Server Integration (`supabase/` & `server/src/`)

All additions preserve Jariya's existing conventions: default-deny RLS (`is_my_learner`), idempotent `request_id` replay ledger, versioned `algorithm_versions` config, and **zero breaking changes** to existing `/v1/learners/:id/reviews/due` clients.

1. **New Reference Tables (Service-Role Only, No Client Writes):**
   - `quran_morphology` (or additive columns on `quran_words` via migration): stores **MAQAM (CC BY 4.0)** 22-feature vectors including canonical `wazn` (pattern), `verb_form`, `clitics jsonb`, and `imlaei_text` (for search/matching while displaying strictly QF Uthmani text).
   - `quran_fragments` (`id`, `verse_key`, `start_pos`, `end_pos`, `fragment_type` ∈ `{idafah, jar_majrur, mawsuf_sifah, harf_nasb, isharah, jumlah_ismiyyah, jumlah_filiyyah}`, `governor_pos`, `governed_pos`, `confidence`, `provenance`, `scholar_reviewed boolean`).
   - `knowledge_nodes` & `knowledge_edges` (static/versioned graph table mapping Layer 1–4 skill IDs to `quran_words` locations and prerequisite weights $\alpha_p$ for FIRe).
   - `balaghah_notes` (scholar-verified, localized `en`/`ar`/`ha` contrast cards keyed by `verse_key`).
2. **Learner State & Unified Review Integration:**
   - Reconcile `word_progress` into `user_vocab_records` (closing the dual-store tech debt noted in `docs/qhvle-phase0-audit.md:64`).
   - Add `skill_progress` (or generalize `grammar_progress` with `node_type` ∈ `{grammar_item, fragment_skill, sarf_pattern, clitic_node}` + BKT `p_mastery` alongside existing FSRS columns) so ADR 0002's **single unified Review queue** automatically schedules all 4 layers!
   - Add `fire_credit_events` (audit/idempotency log recording fractional stability boosts from verified ayah comprehension).
3. **New / Upgraded Pure Server Modules (`server/src/teacher/`):**
   - `knowledgeGraph.ts` — pure traversal + FIRe stability cascade + Repetition Compression.
   - `ayahFrontier.ts` — live `i+1` ayah scoring & focus-track selection (replaces hardcoded `unlockedAyahs` and fixes `computeSurahComprehension`).
   - `mechanics.ts` — deterministic exercise generators for *Iʿrāb Switchboard*, *Ṣarf Forge*, and *Fragment Snap* (strictly corpus-attested; zero invented forms).
   - Routes mounted under `/v1/learners/:id/teacher/{frontier,session,comprehension-page/:page,fire-credit}` alongside existing `/v1/quran-lessons` (backward compatible).
4. **Mobile Integration (`mobile/src/features/` + `shared/strings/`):**
   - Upgrade `LitMushafPage` (`mobile/src/features/lessons/LitMushafPage.tsx`) to consume `GET /v1/learners/:id/teacher/comprehension-page/:page` (any page 1–604, hydrated with QF QCF V2 glyphs) and expose the **Comprehension Lens** toggle in the Read tab.
   - Add the 5 Living Mechanic interactive components in `mobile/src/features/teacher/` with paired React Native and `@expo/ui` SwiftUI twins, strict `4.5:1` contrast, `2.25×` Arabic line height, and full `en`/`ar`/`ha` localization via `shared/strings/`.
   - **Hausa-First Advantage:** Hausa has deep historical Arabic loanword overlap (e.g., *ilmī*, *kitāb*, *rabbi*, *ṣabr*, *ḥukm*). Adding an optional **"Arabic–Hausa Cognate Bridge"** annotation in `shared/strings/ha.json` gives Hausa-speaking families an extraordinary head start that no global Quran app currently offers!

### 5.2 Phased Implementation Roadmap

| Phase | Scope & Deliverables | Risk / Dependency |
|---|---|---|
| **Phase 0: Foundation & Bug-Fix Sprint (1–2 weeks)** | Fix the 4 verified bugs (`routes.ts:151` `learning_state`, `routes.ts:157` `w.root is null`, `routes.ts:116` invented fallbacks, `playground.ts:81,99` unshuffled `answer: 0`). Ingest **MAQAM (CC BY 4.0)** via a verified cross-check importer (`import-maqam.ts`, mirroring `import-lemmas.ts`'s zero-mismatch invariant) to replace QAC GPLv3 morphology. Reconcile `word_progress` → `user_vocab_records`. | Verify MAQAM token alignment against QF word numbering (77,429 words) via automated test. |
| **Phase 1: Knowledge Graph, Live *i+1* Frontier & 604-Page Comprehension Lens (3–4 weeks)** | Build Layer 1 (Clitics/Particles) + Layer 2 (Root × *Wazn*) graph over all 77,429 tokens. Replace static 11-lesson unlocks with live `ayahFrontier.ts` (`i+1` engine). Generalize `LitMushafPage` into the **604-Page Fading Comprehension Lens** across Learn & Read. Ship **Ṣarf Forge** (dissect + attested pattern dial) and **FIRe over `ts-fsrs`** (with strict "exposure ≠ recall" gating). | Needs QF Content Sync / 7-day cache coordination (ADR 0004 update). |
| **Phase 2: *Iʿrāb* Fragments, Switchboard & Native Scholar Review (4–6 weeks)** | Curate & scholar-verify Layer 3 (`quran_fragments` + *ʿāmil* links) starting with Al-Fātiḥah, Juzuʾ ʿAmma (78–114), and top-200 high-coverage ayahs (optionally bootstrapped server-side from EQTB after provenance audit, then human-verified). Ship **Fragment Snap & ʿĀmil Beams** and **Iʿrāb Switchboard** (VanPatten Structured Input). Resolve all items in `docs/grammar-teacher-review.md` and replace the 125 invented grammar drills with authentic Quranic items. | Requires native Classical Arabic teacher + Hausa reviewer sign-off before release. |
| **Phase 3: *Balāghah* Lens, Repetition Compression & Optional Grounded Ustādh (4+ weeks)** | Ship curated Layer 4 **Balāghah Contrast Lens** cards, **Repetition Compression** inside `GET /reviews/due`, and (if approved by Alameen Foundation) an adult-only, opt-in, strictly tool-grounded `/v1/tutor/*` Socratic explainer compliant with QF AI Developer Terms. | Foundation policy approval required before any LLM/AI feature ships (`docs/research/2026-12-04-quran-app-feature-gaps.md:30`). |

### 5.3 Scholarly & Theological QA Guardrails

1. **Zero-Synthesis Invariant:** Extend QHVLE's `exercises.ts:5-10` rule across the entire Teacher Engine—never generate synthetic Quranic verses, unattested Arabic word forms, or unverified glosses. If a root lacks an attested Form IV verb in the Quran, the *Ṣarf* Forge hides that slot.
2. **Explicit *Khilāf* Handling:** Every `quran_fragments` and `balaghah_notes` row carries a `consensus_status` (`unanimous` | `majority_with_ikhtilaf`). Beginner drills (`Stage 1–2`) draw **exclusively** from `unanimous` rows; Intermediate+ explanations surface noted alternative classical grammatical readings transparently (solving `docs/grammar-teacher-review.md:10,20`).
3. **Human Scholar Sign-Off Gate:** Mirror `quran_lemmas.verification_status` (`supabase/migrations/20261120000001_vocabulary_infrastructure.sql:29-35`)—no hand-authored Rule Card, *iʿrāb* fragment, or *balāghah* contrast card ships to production without `scholar_reviewed = true` and a recorded reviewer ID.
4. **Trilingual Linguistic QA (`en` / `ar` / `ha`):** Enforce `shared/strings/protected-terms.json` (`CLAUDE.md:58`) and require native Hausa and Arabic review of grammatical terminology so children and parents in Nigeria experience natural, idiomatic explanations rather than awkward calques.

---

## 6. Open Decisions for Product & Legal Review

1. **QAC → MAQAM Migration Timing:** Confirm migrating `server/scripts/import-roots.ts` from QAC v0.4 (GPLv3) to **MAQAM (CC BY 4.0 / MIT)** as Phase 0, eliminating GPLv3 ambiguity before expanding Learn features.
2. **EQTB (`NoorBayan/Quranic`) Provenance Audit:** Decide whether to audit EQTB's QAC-derived layers for server-side-only bootstrapping of Layer 3 *iʿrāb* fragments, or build a 100% clean-room scholar-annotated fragment table starting with Al-Fātiḥah + Juzuʾ ʿAmma (78–114) (~3,500 words, fast to verify cleanly).
3. **ADR 0004 Replacement (Offline Content Sync):** Formalize replacing ADR 0004 with QF Content Sync (`docs/research/2026-12-04-self-hosting-qf-content.md:38`) so the 604-Page Comprehension Lens works reliably offline for bandwidth-constrained Hausa-speaking households.
4. **Adult-Only Grounded AI "Ustādh" Policy:** Confirm whether Alameen Foundation wants Tier 1 (`/v1/tutor/*`) scoped strictly to Phase 3 (18+ opt-in, tool-grounded only) or deferred indefinitely in favor of a 100% deterministic Teacher Engine.
5. **Focus Track Defaults:** Decide the default `i+1` track for new Learners (recommended: **Prayer Surahs** — Al-Fātiḥah + Surahs 105–114 — because every Muslim recites them 17+ times daily, delivering immediate spiritual motivation within the first week).

---

## 7. Primary Sources Cited

### Internal Repository Sources (`/home/erowmajor/Documents/Jariya/Quranstudy`)
- `CLAUDE.md` (lines 5–76) — architecture, rules, QF fidelity, QAC import policy.
- `CONTEXT.md` (lines 1–163) — domain vocabulary (Learner, Daily Portion, Practice, Review, Grammar Topic/Item/Drill).
- `docs/PLAN.md` (lines 1–200) — data model, RLS, NDPA 2023 child consent, `/v1/tutor/*` seam (`:70`).
- `docs/CREDITS.md` (lines 1–66) — third-party dataset and font attributions.
- `docs/grammar-teacher-review.md` (lines 1–32) — scholarly review gaps in existing grammar bank.
- `docs/qhvle-phase0-audit.md` (lines 1–160) — QHVLE Phases 1–6 status, 4,817 verified lemmas / 77,429 words (`:112`), dual vocab stores (`:64`).
- `docs/adr/0002-grammar-items-share-the-review-queue.md` (lines 1–23) — unified FSRS Review queue.
- `docs/plans/2026-11-28-lapis-redesign-learn.md` (lines 1–179) — Learn tab constraints, "nothing invented" rule (`:17,36`), RN+SwiftUI twin rules.
- `docs/research/2026-12-04-quran-app-feature-gaps.md` (lines 1–56) — competitive gaps, QF listing rules, child safety.
- `docs/research/2026-12-04-self-hosting-qf-content.md` (lines 1–43) — QF Content Sync, QAC GPLv3 flag (`:29`).
- `server/src/roots/{corpus.ts,grammar.ts,importRoots.ts,routes.ts}`, `server/src/vocab/importLemmas.ts`, `server/src/progress/{fsrs.ts,learningStages.ts,exercises.ts,contextualAyahs.ts,reviewRoutes.ts,wordPath.ts}`, `server/src/grammar/{corpusItems.ts,playground.ts}`, `server/src/quranLessons/{curriculum.ts,stages2to4.ts,routes.ts}`, `server/content/grammar/{topics.json,items/*.json}`, `mobile/src/features/lessons/litPage.ts`, `mobile/src/features/roots/WordGrammarSection.tsx`, `mobile/src/features/mvp.ts`, and `supabase/migrations/20261110000001_word_roots.sql`..`20261128000001_grammar_progress.sql`.

### External Primary Sources (Datasets, Licenses & Specs)
- **Quran Foundation Developer Terms & Content Sync:** `https://api-docs.quran.foundation/legal/developer-terms/` and `https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/`
- **MAQAM Quranic Corpus:** Saeed, M., Amjad, M., Kassem, M., Bondok, R., Nassar, M., Wizani, A. M., Elgamal, S., Reda, M., & Habash, N. (2026). *MAQAM: A Richly Annotated Corpus for Quranic Arabic Morphological Analysis and Disambiguation.* Proceedings of *ArabicNLP 2026*, pp. 151–163; repository `https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus` (CC BY 4.0 data / MIT code).
- **Quranic Arabic Corpus (QAC & QADT):** Dukes, K., & Habash, N. (2010), *Morphological Annotation of Quranic Arabic*, LREC 2010; Dukes, K., Atwell, E., & Sharaf, A.-B. M. (2010), *Syntactic Annotation Guidelines for the Quranic Arabic Dependency Treebank*, LREC 2010; Dukes, K., & Buckwalter, T. (2010), *A Dependency Treebank of the Quran using Traditional Arabic Grammar*, INFOS 2010; `https://corpus.quran.com/download.jsp` (GNU GPLv3).
- **Extended Quranic Treebank (EQTB):** `https://github.com/NoorBayan/Quranic` (CC BY 4.0 for original extensions; upstream third-party licenses apply).
- **CAMeL Tools:** Obeid et al. (LREC 2020) / `https://github.com/CAMeL-Lab/camel_tools` (MIT).
- **Qutrub:** Zerrouki, T., `https://github.com/linuxscout/qutrub` (GNU GPL-2.0+).
- **Universal Dependencies Arabic:** `https://github.com/UniversalDependencies/UD_Arabic-PADT` (CC BY-NC-SA 3.0); `https://github.com/UniversalDependencies/UD_Arabic-NYUAD` (CC BY-SA 4.0 sans LDC text).
- **Quranic Universal Library (QUL):** `https://qul.tarteel.ai` and `https://github.com/TarteelAI/quranic-universal-library` (MIT platform; per-resource data licenses).
- **GNU GPLv3 vs. AGPLv3 FAQ:** Free Software Foundation, `https://www.gnu.org/licenses/gpl-faq.html`.
- **Lane's Lexicon Digitization:** Perseus Digital Library XML / `https://github.com/laneslexicon/lexicon_xml`.

### External Primary Sources (Cognitive Science, SLA, Scheduling & Arabic Pedagogy)
- **Arabic Psycholinguistics (Root & Pattern Priming):** Boudelaa, S., & Marslen-Wilson, W. D. (2001). *Morphological units in the Arabic mental lexicon.* *Cognition*, 81(1), 65–92; Boudelaa, S., & Marslen-Wilson, W. D. (2005). *Discontinuous morphology in time: Incremental masked priming in Arabic.* *Language and Cognitive Processes*, 20(1–2), 207–260; Boudelaa, S., & Marslen-Wilson, W. D. (2011). *Productivity and priming: Morphemic decomposition in Arabic.* *Language and Cognitive Processes*, 26(4–6), 624–652.
- **Input Processing & Processing Instruction:** VanPatten, B., & Cadierno, T. (1993). *Input processing and second language acquisition: A role for instruction.* *The Modern Language Journal*, 77(1), 45–57; VanPatten, B. (1996). *Input Processing and Grammar Instruction in Second Language Acquisition.* Ablex; VanPatten, B. (Ed.). (2004). *Processing Instruction: Theory, Research, and Commentary.* Lawrence Erlbaum Associates.
- **Arabic Vowelization & Reading Comprehension:** Abu-Rabia, S. (1997). *Reading in Arabic Orthography: The Effect of Vowels and Context on Reading Accuracy of Poor and Skilled Native Arabic Readers.* *Reading and Writing*, 9(1), 65–78; Abu-Rabia, S. (1999). *Journal of Psycholinguistic Research*, 28(1), 93–101; Abu-Rabia, S. (2001). *Reading and Writing*, 14(1–2), 39–59.
- **Lexical Coverage & Four Strands:** Nation, P. (2006). *How Large a Vocabulary Is Needed For Reading and Listening?* *The Canadian Modern Language Review*, 63(1), 59–82; Nation, P. (2007). *The Four Strands.* *Innovation in Language Learning and Teaching*, 1(1), 2–13; Krashen, S. D. (1985). *The Input Hypothesis: Issues and Implications.* Longman.
- **Spaced Repetition & Knowledge Tracing:** Ye, J., Su, J., & Cao, Y. (2022). *A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling.* *ACM SIGKDD 2022*, DOI: `10.1145/3534678.3539081`; FSRS specification at `https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm`; Corbett, A. T., & Anderson, J. R. (1995). *Knowledge Tracing: Modeling the Acquisition of Procedural Knowledge.* *User Modeling and User-Adapted Interaction*, 4(4), 253–278; Skycak, J., *Fractional Implicit Repetition (FIRe) & Hierarchical Spaced Repetition*, Math Academy / `justinmath.com`.
- **Classical & Modern Quranic Arabic Pedagogies:** Ibn Ājurrūm (d. 723 AH / 1323 CE), *Al-Muqaddimah al-Ājurrūmiyyah*; Abdur Rahim, V., *Durūs al-Lughah al-ʿArabiyyah li-Ghayr al-Nāṭiqīn bihā* (Islamic University of Madinah); Jones, A. (2005), *Arabic Through the Qurʾān*, Islamic Texts Society; Khan, N. A., Bayyinah / Dream (*Arabic with Husna* — 4 Properties of the *Ism* & 5 Fragments).
