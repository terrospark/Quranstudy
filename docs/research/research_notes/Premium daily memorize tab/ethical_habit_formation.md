# Ethical Daily-Habit Formation for a Quran Memorization (Hifz) App

Scope: evidence-based ways to make learners want to come back every day without streak pressure, points, leaderboards, guilt notifications or other dark patterns. Researched 2026-12-05.

Evidence labels used below:
- **[STRONG]**: peer-reviewed meta-analysis, or a pre-registered or large field experiment
- **[MODERATE]**: a single peer-reviewed study, or a company A/B test reported first-hand
- **[WEAK/OPINION]**: blogs, design essays, secondhand company figures, developer guidelines
- "(prior knowledge, not re-fetched)" means I am citing a well-known paper from memory with its DOI link. Its numbers were not checked against the source in this session. Verify before quoting.

---

## 1. Self-determination theory (SDT) and the overjustification effect

### Takeaway
Rewards you expect for simply doing the task (points or badges for opening the app, finishing a session, or a streak) reliably reduce intrinsic motivation, at d ≈ -0.3 to -0.4. Unexpected rewards and informational verbal feedback do not, and verbal feedback actually increases it (d ≈ +0.33). Intrinsic motivation is the best predictor of *quality* of performance, and incentives mainly drive *quantity*. For hifz, quality (accurate, durable memorization) is the goal, so the design should feed autonomy, competence and relatedness rather than handing out tokens.

### Cited Findings
- **[STRONG]** Deci, Koestner & Ryan (1999), meta-analysis of 128 experiments. Tangible rewards (92 studies) undermined free-choice intrinsic motivation: d = -0.34 (CI -0.39 to -0.28). Engagement-contingent rewards: d = -0.40. Completion-contingent: d = -0.36. Performance-contingent: d = -0.28. Verbal rewards (positive feedback, k = 21): d = +0.33. Unexpected and task-noncontingent rewards had no effect. Undermining was stronger in children than in college students. — [Deci, Koestner & Ryan 1999, Psych Bull 125(6):627-668 (PDF)](https://home.ubalt.edu/tmitch/642/articles%20syllabus/Deci%20Koestner%20Ryan%20meta%20IM%20psy%20bull%2099.pdf); [Wikipedia: Cognitive evaluation theory](https://en.wikipedia.org/wiki/Cognitive_evaluation_theory)
  - These findings were contested. A published comment, "Uses and Abuses of Meta-Analysis", disputes them (Cameron, Eisenberger and colleagues' line of work) — [ResearchGate listing](https://www.researchgate.net/publication/12712628_A_Meta-Analytic_Review_of_Experiments_Examining_the_Effects_of_Extrinsic_Rewards_on_Intrinsic_Motivation)
- **[STRONG]** Cerasoli, Nicklin & Ford (2014), 40-year meta-analysis (k = 183, N = 212,468). Intrinsic motivation is a medium-to-strong predictor of performance (ρ = .21–.45). Incentives have little overall effect on intrinsic motivation (r = .06). Intrinsic motivation predicted more unique variance in performance *quality*, and incentives better predicted *quantity*. Conclusion: the two are "not necessarily antagonistic". — [Cerasoli et al. 2014, Psych Bull 140:980-1008 (PDF)](https://selfdeterminationtheory.org/wp-content/uploads/2017/06/2014_Cerasoli_Intrinsic.pdf)
  - A secondary summary says intrinsic motivation explains about 35% of quality-task performance versus about 6% for incentives. This has not been checked against the paper's tables. — [ScienceForWork](https://scienceforwork.com/blog/incentives-motivation-performance/)
- **[STRONG]** Sailer & Homner (2020), meta-analysis of gamification in learning. Effects are small: cognitive outcomes g = 0.49 (k = 19, N = 1,686), motivational g = 0.36 (k = 16, N = 2,246), behavioral g = 0.25. Only the cognitive effect held up in the methodologically rigorous subset. Motivational and behavioral effects "were less stable". — [Sailer & Homner 2020, Educ Psych Rev 32:77-112 (PDF)](https://opus.bibliothek.uni-augsburg.de/opus4/files/109056/109056.pdf); [ERIC](https://eric.ed.gov/?id=EJ1245270)
  - A secondary blog says "reward-and-status mechanics alone show the weakest effects" and that challenge, meaningful goals and narrative do better. **This is not verified against the paper's moderator tables.** — [cogn-iq.org](https://www.cogn-iq.org/blog/gamified-learning/)
- **[MODERATE]** Ryan, Rigby & Przybylski (2006). In games, satisfying autonomy, competence and relatedness predicted enjoyment and future play. (prior knowledge, not re-fetched) — [Motivation and Emotion 30:344-360, doi:10.1007/s11031-006-9051-8](https://doi.org/10.1007/s11031-006-9051-8)

### Inferences
- Badges or points for "opened the app today" or "finished the session" are engagement- and completion-contingent rewards, the most undermining type (d ≈ -0.36 to -0.40). Avoid them.
- **Informational** competence feedback is acceptable and likely helpful. Examples: "Your recall of Al-Mulk 1-10 is now strong", or "You fixed the mutashabihat confusion in 2:35". This is the verbal/informational category (d = +0.33).
- Occasional unexpected delights, given after the act rather than promised in advance, do not undermine motivation. Examples: a reflection, tafsir nugget or du'a revealed after a review. This fits the "unexpected reward" finding.
- The SDT needs map onto features:
  - Autonomy: let the user choose the daily amount, time and portion, and allow skipping or resting without penalty.
  - Competence: show visible memory strength and mastery, with errors framed as information.
  - Relatedness: private teacher or family connection, du'a for each other, and a shared khatm intention. Never public rankings.

### Gaps
- I found no SDT-specific RCT on religious-text or Quran memorization apps.
- I could not access the precise moderator results in Sailer & Homner (which game elements helped or hurt).

---

## 2. Streaks: how they work, how they backfire, and alternatives

### Takeaway
Streaks work: intact streaks raise continued engagement, and Duolingo's A/B tests show retention gains. They work largely through loss aversion and by turning "keep the streak" into a goal in its own right. When a streak breaks, motivation falls *below* baseline, and users often quit or switch. The best-evidenced alternatives are:
- **Goals with built-in slack** ("emergency reserves")
- **Rewarding the return after a miss**, which was the top intervention in Milkman's 61k-person megastudy
- **Fresh-start framing**
- **Lowering the bar** that counts as "done"

### Cited Findings
**Evidence that streaks motivate, and how they backfire**
- **[STRONG]** Silverman & Barasch (2023), *Journal of Consumer Research*, 7 studies. Intact streaks highlighted in behavior logs increase further engagement relative to broken streaks. The effect depends only on *how the behavior is represented*, not on actual past behavior. Consumers treat maintaining the streak as a goal in itself.
  - Compared with baseline, people were *less* likely to do the behavior when it would continue an already-broken streak. A broken streak actively demotivates.
  - The effect is amplified when people blame themselves for the break, and attenuated when they can "repair" the streak.
  - — [Silverman & Barasch 2023, JCR 49(6):1095-1117 (PDF)](https://udspace.udel.edu/bitstreams/7e3e3b64-8bf2-4527-ac93-94a160358165/download); [Psychology Today summary](https://www.psychologytoday.com/us/blog/ulterior-motives/202306/how-broken-streaks-sap-motivation); [U. Colorado news](https://www.colorado.edu/business/news/2023/04/20/research-streaks-marketing-tech-barasch)
  - Barasch: messages that highlight a recent failure "typically don't work", and users "will just drop off" once streaks break. Duolingo users switched to a *new language* after a broken streak rather than rebuilding. The authors also warn that defining streaks too broadly can reduce their meaning. — [U. Colorado news](https://www.colorado.edu/business/news/2023/04/20/research-streaks-marketing-tech-barasch); [phys.org](https://phys.org/news/2024-03-streaks.html)
- **[STRONG]** "Streak incentives" (escalating pay for consecutive tasks), *OBHDP* 2025, six pre-registered studies, N = 4,493. People did more work under streak incentives than under larger, stable incentives. The effect comes from the *consecutiveness requirement*, not from the escalating amounts. — [as reported via search summary; DOI 10.1016/j.obhdp.2025.104391](https://doi.org/10.1016/j.obhdp.2025.104391) (abstract not fetched directly)
- **[WEAK/OPINION]** The "what-the-hell effect" (Polivy & Herman, dieting) and the abstinence-violation effect (Marlatt) are routinely cited as the mechanism behind post-streak quitting. **I found no peer-reviewed study that directly measures app dropout after a lost streak.** The blog sources repeat the same claims. — [drizzlelabs blog](https://www.drizzlelabs.ltd/blog/why-habit-streaks-backfire/); [secure-software.org blog](https://secure-software.org/blog/why-a-learning-streak-can-backfire)

**Duolingo data (company source)**
- **[MODERATE]** Duolingo blog, 2020 (first-hand). Learners on a 7-day streak are 2.4× more likely to return the next day.
  - Learners with *higher* daily goals were *less* likely to hold a streak. About 40% of users who were active two days running but had no streak were on the "intense" goal.
  - Duolingo decoupled the streak from the daily goal, so one lesson was enough. Results: Day-14 retention +3.3% (relative), DAU +1%, share of daily learners on a streak +10.5% within 20 days (+19% for new learners), and learners on 7+ day streaks up more than 40%.
  - Trade-off: fewer learners hit their daily goal.
  - Their stated lesson: "we can't teach people if they stop using Duolingo". Making the habit easy mattered more than daily volume.
  - — [Duolingo blog: Improving the streak](https://blog.duolingo.com/improving-the-streak)
- **[MODERATE]** Duolingo "Streak Wager" (bet gems that you keep a 7-day streak): Day-7 retention +14%. The Weekend Amulet protects the streak over weekends. — [Duolingo blog: How streaks keep learners committed](https://blog.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals/)
- **[WEAK]** Streak freezes, secondhand from a PM interview and analyses:
  - Allowing two equipped freezes instead of one was a large DAU win, reported as roughly +0.38% daily active learners or about 200k more people returning per day. Three freezes did no better than two.
  - Mobbin's study of 859 streak designs is titled "Streaks are about losing".
  - — [Mobbin](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs); [Tes substack](https://texys.substack.com/p/the-streak-counter-thats-worth-billions); [elsewhere.news](https://elsewhere.news/en/linearcapital/duolingobolt)
  - Note: these figures measure *DAU retention*, not learning outcomes or wellbeing. Duolingo's own anecdote of users "extending streaks the day they gave birth or got married" illustrates the compulsion. — [Duolingo blog](https://blog.duolingo.com/improving-the-streak)

**Alternatives with evidence**
- **[STRONG] Emergency reserves / slack.** Sharif & Shu (2017, *JMR*, 6 studies): people prefer goals with "emergency reserves" (predefined slack that has a small cost), see them as more attainable and more valuable, and *persist more* than people with hard goals, partly because they try to avoid using the reserve.
  - Sharif & Shu (OBHDP 2019/2021, field study of 270+ people on a month-long step challenge plus lab studies): framing goals with reserves increased persistence *the day after a missed subgoal*. People felt more progress after a miss and stayed committed.
  - — [UCLA Anderson Review summary](https://anderson-review.ucla.edu/emergency-reserves/); [Sharif & Shu OBHDP PDF](https://anderson-review.ucla.edu/wp-content/uploads/2021/03/Sharif-Shu_EmergencyReserveFailure_OBHDP2019.pdf); [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3847379); [JMR paper on ResearchGate](https://www.researchgate.net/publication/305517686_The_Benefits_of_Emergency_Reserves_Greater_Preference_and_Persistence_for_Goals_that_Have_Slack_with_a_Cost)
- **[STRONG] Rewarding the return after a miss.** Milkman et al. (2021, *Nature*) megastudy: 61,293 gym members, 54 four-week interventions. 45% of interventions raised weekly visits by 9–27%. The **top performer gave micro-rewards for returning after a missed workout**. Milkman: "[You can have] just one miss, but then get back on the wagon." Caveat: only 8% of interventions had measurable effects after the 4 weeks ended. — [NIA summary](https://www.nia.nih.gov/news/testing-ways-encourage-exercise); [Nature 600:478-483 via Google Scholar](https://scholar.google.com/scholar_lookup?title=Megastudies+improve+the+impact+of+applied+behavioural+science&author=K.+L.+Milkman&publication_year=2021&journal=Nature&pages=478-483&doi=10.1038/s41586-021-04128-4&pmid=34880497); [Knowledge at Wharton](https://knowledge.wharton.upenn.edu/podcast/knowledge-at-wharton-podcast/how-science-can-help-you-keep-your-fitness-goal/)
- **[STRONG] Fresh-start effect.** Dai, Milkman & Riis (2014, *Management Science*): among 11,912 students over 442 days, gym-visit probability rose 33.4% at the start of a week, 47% at the start of a semester, 24% after a break, and 14% at the start of a month. "Diet" searches rose 82.1% at the new year, and stickK goal commitments rose 145.3% at the start of a year. Caveat: these effects measure *starting*. Visits decayed within each week, month and year. — [Dai, Milkman & Riis 2014 (PDF)](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf); [RePEc](https://ideas.repec.org/a/inm/ormnsc/v60y2014i10p2563-2582.html)
- **[STRONG] Missing a day is OK.** Lally et al. (2010): "Missing one opportunity did not materially affect habit formation." — [Univ. of Surrey interview with Lally](https://www.surrey.ac.uk/news/does-it-really-take-66-days-form-habit-we-asked-expert-dr-pippa-lally); [sorushi summary](https://sorushi.com/learn/research/lally-2010)
- **[WEAK/OPINION] Gentler Streak** (fitness app) won the **2024 Apple Design Award for Social Impact**. Its positioning is "move consistently, not constantly". Rest days keep the streak alive. Users can mark sick, injured or on-break days to "skip feeling guilty". It shows an "Activity Path" against a healthy *range* instead of a single score. Apple's citation: "suggesting rest days… a level of care that kindly moves us forward." No published outcome data. — [App Store](https://apps.apple.com/us/app/gentler-streak-workout-tracker/id1576857102); [gentler.app](https://gentler.app/); [TNW](https://thenextweb.com/news/slovenian-fitness-tracker-won-apple-watch-app-of-the-year-award)

### Inferences
- Streaks are effective at raising return rates, but in an ibadah context the evidence points to real harms. They make "don't lose the number" the goal, which competes with niyyah. A break drops motivation below baseline and is worst when the user blames themselves. The Quran Foundation guideline (section 6) explicitly flags loss-aversion streaks.
- A suggested design, synthesized from the evidence:
  1. **Weekly consistency** (for example "Reviewed on 5 of 7 days this week") with **built-in grace days** (emergency reserves).
  2. **A cumulative count that never resets**, such as total days with the Quran or ayat reviewed.
  3. A **warm "welcome back" moment after a gap** that names no failure, inspired by the megastudy's reward for returning. A *non-material* "return" moment would be safer under SDT than points.
  4. **Fresh-start anchors**: a new week, a new Hijri month, Ramadan, Jumu'ah.
  5. **The smallest unit counts as "done"**: one ayah reviewed. Duolingo found a lower bar raised streak-holding by 40%+ and retention by 3.3%.
- If any streak is shown at all, never highlight a broken one. Offer repair or reframing, and attribute misses to circumstances ("life happens") rather than to the user.

### Gaps
- I found no peer-reviewed quantitative data on "streak anxiety" prevalence or dropout-after-loss in learning apps. Most claims are from blogs.
- Duolingo has not published primary data on streak freezes. The figures are secondhand.
- I could not access the full text of the 2025 OBHDP streak-incentives paper.

---

## 3. Implementation intentions, habit stacking and habit timelines

### Takeaway
If-then plans ("After Fajr, I will review my page") have a medium-to-large effect on goal attainment: d = .65 in the classic meta-analysis, and about d = .36 in the larger 2024 update. Habits form through context-cued repetition. The median is about 66 days, with very wide variation, and a single miss does not matter. Salah times are unusually good cues because they are stable, happen five times a day, and already carry spiritual meaning.

### Cited Findings
- **[STRONG]** Gollwitzer & Sheeran (2006): 94 independent tests (63 papers, N = 8,461), d = .65 on goal attainment. — [APA PsycNet](https://psycnet.apa.org/record/2007-19538-002); [ResearchGate](https://www.researchgate.net/publication/37367696_Implementation_Intentions_and_Goal_Achievement_A_Meta-Analysis_of_Effects_and_Processes)
- **[STRONG, figure secondhand]** Sheeran, Listrom & Gollwitzer (2024), *European Review of Social Psychology*: 642 independent tests. A secondary source reports overall d ≈ 0.36, which I have not verified against the paper. — [goalsandprogress.com summary](https://goalsandprogress.com/implementation-intentions-research/)
- **[STRONG]** Lally et al. (2010): median 66 days to reach 95% of an automaticity plateau. Range 18–254 days. The 254-day figure is an extrapolation, since the study ran 84 days. Only 39 of 82 participants' curves fit well. A missed day did not materially affect habit formation. — [Univ. of Surrey](https://www.surrey.ac.uk/news/does-it-really-take-66-days-form-habit-we-asked-expert-dr-pippa-lally); [thebehavioralscientist.com](https://www.thebehavioralscientist.com/articles/how-long-to-form-a-habit)
- **[MODERATE]** The Milkman megastudy also tested planning prompts among its interventions. Effects varied, and only the reward-for-return arm stood out as top. — [Knowledge at Wharton](https://knowledge.wharton.upenn.edu/podcast/knowledge-at-wharton-podcast/how-science-can-help-you-keep-your-fitness-goal/)
- **[MODERATE]** Wood, Quinn & Kashy (2002): about 43% of daily actions are performed habitually, usually in the same context. Habits are cued by context rather than driven by goals. (prior knowledge, not re-fetched) — [JPSP 83(6):1281-1297, doi:10.1037/0022-3514.83.6.1281](https://doi.org/10.1037/0022-3514.83.6.1281)
- **[MODERATE]** Wood & Rünger (2016), *Annual Review of Psychology*: habits form through repetition in stable contexts, and rewards help *early* formation. Once a behavior is a habit, it persists without the reward. (prior knowledge, not re-fetched) — [doi:10.1146/annurev-psych-122414-033417](https://doi.org/10.1146/annurev-psych-122414-033417)
- **[WEAK/OPINION]** BJ Fogg, *Tiny Habits* (2019): "After I [anchor], I will [tiny behavior]", plus immediate positive emotion ("shine"). This is a popular book, not a controlled study. (prior knowledge) — [tinyhabits.com](https://tinyhabits.com/)

### Inferences
- In onboarding, ask the user to *choose* an anchor ("After which prayer will you review?") and a tiny default (for example 3 ayat). Writing it as an if-then plan is the evidence-backed move. The user's choice also supports autonomy.
- Salah-anchored timing can be computed from location and prayer times. Reminders tied to the chosen prayer (for example 10 minutes after Fajr adhan) carry the cue for the user.
- Set expectations honestly: "Habits take about two months for most people, and missing a day doesn't undo them." Lally's data support this framing.
- Rely on cues and repetition more than on rewards. Per Wood, rewards matter early on and can then fade, which suits small early encouragement that tapers off.

### Gaps
- I found no study of prayer-anchored implementation intentions specifically.
- The Sheeran et al. 2024 effect size has not been verified against the primary source.

---

## 4. Spaced repetition, visible competence, and progress visualization

### Takeaway
Spacing and retrieval practice are among the most robust effects in learning science, and adaptive scheduling has been shown to increase engagement (Duolingo's half-life regression: +12% daily engagement). Showing progress toward a goal speeds up effort (goal gradient). Artificially "endowed" progress raises completion (34% vs 19%). Visible, honest competence signals, such as memory strength per surah, satisfy the SDT competence need. They should show real mastery, not vanity metrics.

### Cited Findings
- **[MODERATE]** Settles & Meeder (2016, ACL): half-life regression (predicted half-life h = 2^(θ·x), recall p = 2^(−Δ/h)) cut recall-prediction error by more than 45% versus baselines. It "improve[d] Duolingo daily student engagement by 12%" in an operational user study. Duolingo released 13M learning traces. — [Settles & Meeder 2016 (PDF)](https://research.duolingo.com/papers/settles.acl16.pdf); [GitHub: duolingo/halflife-regression](https://github.com/duolingo/halflife-regression)
- **[STRONG]** Adesope, Trevisan & Sundararajan (2017), meta-analysis of 217+ studies: practice testing beats restudying and all other comparison conditions. Feedback and mixed formats help. The overall g ≈ 0.61 is commonly cited but **not verified this session**. — [ERIC](https://eric.ed.gov/?id=EJ1141817); [Learning Scientists](https://www.learningscientists.org/blog/2017/2/9-1)
- **[STRONG]** Cepeda et al. (2006), meta-analysis of distributed practice (317 experiments): spacing beats massing. (prior knowledge, not re-fetched) — [Psych Bull 132(3):354-380, doi:10.1037/0033-2909.132.3.354](https://doi.org/10.1037/0033-2909.132.3.354)
- **[MODERATE]** Bjork & Bjork, "desirable difficulties": effortful retrieval, spacing and interleaving feel harder but improve long-term retention, and learners misjudge them as less effective. (prior knowledge, not re-fetched) — [Bjork & Bjork 2011 chapter (PDF)](https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf)
- **[STRONG]** Kivetz, Urminsky & Zheng (2006, *JMR*): coffee-card holders (n = 948) bought about 20% faster as they approached the reward (goal gradient). A 12-stamp card with 2 pre-filled stamps was completed faster than a 10-stamp card ("illusionary progress"). — [Kivetz et al. 2006 (PDF)](https://www.columbia.edu/~rk566/Session4/Goal-Gradient_Illusionary_Goal_Progress.pdf)
- **[STRONG]** Nunes & Drèze (2006, *JCR*): a car-wash card with 10 slots and 2 pre-stamped was completed by 34% of customers, versus 19% for a blank 8-slot card, with equal effort required. — [Wikipedia: Goal pursuit](https://en.wikipedia.org/wiki/Goal_pursuit); [doi:10.1086/500480](https://doi.org/10.1086/500480)
- **[WEAK]** Gamification moderators: progress and challenge beat pure points and badges (see the unverified cogn-iq claim in section 1).

### Inferences
- A per-ayah or per-page **memory-strength view** is honest competence feedback that also explains *why* today's review exists. Examples: a heatmap of the mushaf, or "strong / fading / needs review" per page. It turns the forgetting curve into the reason to return ("3 pages are fading; 6 minutes will restore them"). This is intrinsic and informational, not a token.
- Endowed progress used *truthfully* is ethical:
  - count the surahs the user already knows at onboarding (many know Juz' 'Amma)
  - show juz or hizb progress bars in natural units
  - avoid fabricating progress
- Goal-gradient caveat: motivation can dip right after a goal is completed (post-reward reset). After finishing a surah, immediately reveal the next natural milestone and the review plan.
- Desirable difficulties imply recall-first review: hide the text, then check. Explain to learners why it feels harder, so struggle reads as progress rather than failure.

### Gaps
- I found no published data from Anki or RemNote on whether *showing* memory-strength or forgetting curves increases return rates. HLR's +12% came from better scheduling, not visualization.
- I found no hifz-specific spaced-repetition outcome studies with effect sizes. There is only a general literature review of Quran memorization technologies. — [ResearchGate review](https://www.researchgate.net/publication/367471537_Quran_Memorization_Technologies_and_Methods_Literature_Review)

---

## 5. Variable reward without manipulation, and the dark-patterns literature

### Takeaway
Hooked-style "variable rewards" borrow from slot-machine reinforcement schedules. The ethical line in the literature is roughly this:
- **Acceptable**: novelty and discovery that come *from the content itself* and are not used as a lever to force returns. Examples: a new meaning, tafsir insight or connection.
- **Manipulative**: unpredictable payouts, artificial scarcity, FOMO timers and loss-aversion devices that exploit compulsion against the user's reflective interests.
Gamification's motivational effects are small and unstable anyway (section 1), so the cost-benefit of manipulative mechanics is poor.

### Cited Findings
- **[WEAK/OPINION]** Nir Eyal, *Hooked* (2014): Trigger → Action → Variable Reward → Investment. Eyal's own "manipulation matrix" says to build only products the maker would use and that materially improve users' lives. (prior knowledge) — [nirandfar.com](https://www.nirandfar.com/hooked/)
- **[MODERATE]** Mathur et al. (2019, CSCW): a crawl of about 11K shopping sites found 1,818 dark-pattern instances across 15 types, including false urgency, scarcity and confirmshaming. (prior knowledge, not re-fetched) — [arXiv 1907.07032](https://arxiv.org/abs/1907.07032)
- **[MODERATE]** Gray et al. (2018, CHI), "The Dark (Patterns) Side of UX Design": taxonomy of nagging, obstruction, sneaking, interface interference and forced action. (prior knowledge, not re-fetched) — [doi:10.1145/3173574.3174108](https://doi.org/10.1145/3173574.3174108)
- **[WEAK/OPINION]** Center for Humane Technology: "Time Well Spent" design principles, which criticize intermittent variable rewards and infinite feeds. (prior knowledge) — [humanetech.com](https://www.humanetech.com/)
- **[STRONG]** Deci et al. (1999): *unexpected* rewards did not undermine intrinsic motivation. This is the evidence basis for "surprise delights" that are not promised. — [PDF](https://home.ubalt.edu/tmitch/642/articles%20syllabus/Deci%20Koestner%20Ryan%20meta%20IM%20psy%20bull%2099.pdf)
- **[WEAK/OPINION]** The Quran Foundation explicitly bans "FOMO-heavy countdowns, manipulative push tactics… deceptive scarcity or reward framing" (section 6). — [Quran Foundation Connected Apps](https://api-docs.quran.foundation/docs/connected-apps/)

### Inferences
- Healthy "variable reward" for hifz is content-intrinsic curiosity. After a review session, reveal one of the following:
  - a word's root and its other occurrences
  - a short tafsir point
  - a linguistic or rhetorical feature
  - a connected hadith
  - the occasion of revelation
  Nothing is withheld to force a return, the discovery *is* the content, and the session ends cleanly ("You're done for today").
- Test for manipulation: would the feature still be acceptable if the user fully understood how it works and why it exists? Does it serve the user's reflective goal (sincere, durable hifz) or only DAU?
- Natural stopping points (no infinite feed, explicit "done") respect autonomy and avoid compulsive overuse.

### Gaps
- I found no empirical study comparing "curiosity/discovery" rewards with "points" rewards on retention in learning apps. The inference rests on the SDT and unexpected-reward findings.
- The Mathur, Gray and CHT citations were not re-fetched this session.

---

## 6. Islamic perspective

### Takeaway
The sunnah directly endorses the evidence-based design: **small, sustainable, consistent** acts over intense bursts, ease over hardship, and intention over display. Warnings about riya' (especially the hadith about the Quran reciter who recited to be praised) make public leaderboards, shareable streaks and rank badges for worship religiously problematic. The **Quran Foundation's Connected Apps guidelines** give an explicit policy: gamification is allowed only when "sincere, respectful, non-coercive". Streaks and badges must never shame, imply spiritual rank, or create coercive loss-aversion. Vanity leaderboards and FOMO tactics are to be avoided.

### Cited Findings
- **Hadith on consistency:** "The most beloved deeds to Allah are the most regular and constant even if they are little" (أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ). Sahih al-Bukhari 6464, with a parallel in Sahih Muslim 783. In the same narration the Prophet ﷺ advises taking on only the deeds one can bear. — [sunnah.com/bukhari:6464](https://sunnah.com/bukhari:6464) (the page returned 403 to my fetcher, so wording was taken from secondary quotations: [oursunnah.com](https://www.oursunnah.com/p/the-islamic-path-to-consistency-small-steps-lasting-ihsan)). **Verify the exact text on sunnah.com before quoting it in the app.**
- Other relevant hadith, cited from prior knowledge and **not fetched this session**. Verify numbering on sunnah.com:
  - "Actions are only by intentions" — Bukhari 1 — [sunnah.com/bukhari:1](https://sunnah.com/bukhari:1)
  - "The religion is ease… so do not be extreme… and rejoice" — Bukhari 39 — [sunnah.com/bukhari:39](https://sunnah.com/bukhari:39)
  - Among the first judged on the Day of Resurrection is one who learned and recited the Quran "so that it would be said: he is a reciter (qari')". This is a direct warning against riya' in Quran learning. — Muslim 1905 — [sunnah.com/muslim:1905](https://sunnah.com/muslim:1905)
  - Hadith on reviewing the Quran because it escapes faster than camels from their hobbles — Bukhari 5033 / Muslim 791. This grounds *daily review* in sunnah rather than in app metrics. — [sunnah.com/bukhari:5033](https://sunnah.com/bukhari:5033)
- **[POLICY, highly relevant] Quran Foundation, Connected Apps program (developer docs):**
  - "Gamification is acceptable only when it supports sincere, respectful, non-coercive progress… gentle encouragement, not spiritual pressure."
  - *Helpful*: reminders, milestones, memorization support, reflection prompts.
  - *Needs caution*: streaks and badges "must never shame users, imply spiritual rank, or create coercive loss-aversion around acts of worship".
  - *Avoid*: "FOMO-heavy countdowns, manipulative push tactics, vanity leaderboards for sacred acts, and deceptive scarcity or reward framing that cheapens religious practice".
  - Mechanics that change religious behavior, drive social comparison or apply emotional pressure "should be flagged for review".
  - — [Quran Foundation Connected Apps](https://api-docs.quran.foundation/docs/connected-apps/)
  - Note: Quran.com itself ships streaks ("Quran Growth Journey"; reading at least one verse a day keeps the streak), and the QF User API exposes streak endpoints. So QF tolerates *low-bar* streaks while warning against coercive ones. — [Quran.com product update](https://quran.com/en/product-updates/quran-reading-streaks); [QF Streaks API](https://api-docs.quran.foundation/docs/user_related_apis_prelive/streaks/)
- **[WEAK/OPINION, Muslim developers]**
  - The indie "Quran Today" developer rejects streaks: the relationship with the Quran "doesn't need to be protected by the fear of breaking a streak". — [dev.to](https://dev.to/cas8398/the-story-behind-quran-today-the-ad-free-quran-app-i-built-for-myself-1194)
  - DuaLab, a Quran-app studio, advises leaving streaks, social sharing and gamification out of v1. — [dualab.my](https://dualab.my/guides/how-to-build-a-quran-app/)
- **[WEAK, academic, Malaysian/Indonesian journals]**
  - A culturally responsive design paper contrasts badges, points and leaderboards with Islamic cautions against riya'. It draws on prophetic methods (targhib wa tarhib, qasas) and was validated with two hadith scholars. It reports that 92% of 214 gamification studies in Islamic contexts focused on Quran memorization, and it criticizes "tokenistic gamification". — [Karya Ilmu journal (PDF)](https://karyailham.com.my/index.php/jarsbs/article/download/651/861)
  - Other papers frame gamification as acceptable when it builds ikhlas and discipline (ta'dib), or when it fits musabaqah (competing in good deeds). They call for guidelines against trivializing the Qur'anic text. — [Journal on Islamic Studies 2025 (PDF)](https://pdfs.semanticscholar.org/f4af/110b1a43348c01991e329fc5fd2b406a8403.pdf); [Int'l J. Noesantara Islamic Studies (PDF)](https://pdfs.semanticscholar.org/a1d3/6892e16d2f7430fee19691ba5c9eb10a5226.pdf)

### Inferences
- The hadith "adwamuha wa in qall" can serve as the app's explicit design principle and microcopy: a tiny daily minimum, with consistency measured over weeks rather than a fragile daily counter.
- Keep all progress **private by default**. No public rank or leaderboard, and sharing only by explicit choice (for example with a teacher or parent for accountability). Use niyyah prompts ("Renew your intention") at session start.
- Musabaqah-style competition is defensible in some scholarly framings, but it collides with the QF guideline and with the riya' hadith. It is safest to omit it in an individual hifz tab.
- Spiritual framing of returning after a gap (tawbah and new beginnings, Ramadan, Jumu'ah, a new Hijri month) is a natural, authentic fresh-start anchor (see section 2).

### Gaps
- I found no fatwa or named senior scholar (for example from IslamQA, Yaqeen or a major dar al-ifta') ruling specifically on streaks or gamification in Quran apps.
- I found no published Muslim-UX design guideline beyond QF's Connected Apps page and individual developer blogs.
- Hadith wording and numbering need verification on sunnah.com because the fetch was blocked.

---

## 7. Notification and reminder design

### Takeaway
Push notifications cause a modest but real increase in short-term engagement: about +3.9% probability of engaging within 24 hours in a micro-randomized trial. Their effect **declines over time** (habituation). Perceived disruption reduces acceptance, and disruption depends on context: it is lowest at task boundaries. The evidence supports a few principles:
- **few, user-chosen, context-timed** reminders, such as after the user's chosen prayer
- tailored, informational content ("2 pages are due for review") rather than guilt
- fading frequency once the habit forms

### Cited Findings
- **[STRONG for this question]** Bidargaddi et al. (2018, *JMIR mHealth*), micro-randomized trial. A tailored health-message push made users 3.9% more likely to engage (do the self-monitoring activity, not just open the app) within 24 hours: RR 1.039, 95% CI 1.01–1.08. The effect was best **mid-day on weekends**. — [PubMed 30497999](https://pubmed.ncbi.nlm.nih.gov/30497999/?dopt=Abstract); [JMIR preprint](https://preprints.jmir.org/preprint/10123/accepted)
- **[STRONG]** HeartSteps micro-randomized trial (Klasnja et al. 2019, *Annals of Behavioral Medicine*; N = 44, 210 randomizations each over 42 days). Contextually tailored suggestions were sent with probability 0.6. Users counted as *unavailable* while already active, as a burden limit. **The proximal effect of notifications declined the longer participants were in the study.** A 2025 analysis suggests early-study prompts matter most for long-term change. — [Annals of Behav Med article](https://academic.oup.com/abm/article/53/6/573/5091257); [ClinicalTrials NCT03225521](https://clinicaltrials.gov/study/NCT03225521); [arXiv 2502.13500](https://arxiv.org/pdf/2502.13500)
- **[MODERATE]** An RL-in-healthcare review notes that repeated messages cause habituation and burden, and that non-response may signal disengagement. — [arXiv 2609.23374](https://arxiv.org/pdf/2609.23374)
- **[MODERATE]** Mehrotra et al. (CHI 2016), in-situ study:
  - Even useful notifications are perceived as disruptive.
  - Acceptance falls as perceived disruption rises.
  - Disruption depends on the current task's type, completeness and complexity, and on the user's relationship with the sender. It is lowest when the user is just starting a task.
  - Personality moderates the response.
  - Mehrotra's thesis cites earlier work showing irrelevant or unwanted notifications lead to annoyance and **uninstalling**.
  - — [Mehrotra et al. 2016 (PDF)](http://jovermeulen.com/uploads/Research/MehrotraPejovicVermeulenHendleyMusolesi_chi2016.pdf); [ACM DL](https://dl.acm.org/doi/10.1145/2858036.2858566); [Mehrotra PhD thesis](https://etheses.bham.ac.uk/id/eprint/7440/1/Mehrotra17PhD.pdf)
- **[STRONG]** Milkman et al. megastudy: reminders were among the interventions tested. Most effects did not persist after the intervention period (only 8% did). Reminders alone are not a durable habit engine. — [NIA](https://www.nia.nih.gov/news/testing-ways-encourage-exercise)
- **[POLICY]** QF guidelines list "reminders" as *helpful* and "manipulative push tactics" as *avoid*. — [Quran Foundation Connected Apps](https://api-docs.quran.foundation/docs/connected-apps/)

### Inferences
- Make notifications strictly opt-in, with one reminder per day by default, anchored to the user's chosen prayer. Prayer endings are natural task boundaries, where disruption is lowest per Mehrotra.
- Use informational content tied to real memory state ("Al-Kahf 1-10 is starting to fade — about 4 minutes"), never guilt ("You're losing your streak!") or a sad mascot. Barasch's finding that failure-highlighting messages don't work supports this.
- Back off automatically. Reduce frequency if reminders go ignored for several days (Bidargaddi and HeartSteps show diminishing returns), then offer a single gentle "welcome back whenever you're ready" note and stop. Silence also respects autonomy.
- Consider suppressing reminders during Jumu'ah khutbah or prayer times and at night, and letting users set "rest" or travel days (as Gentler Streak does).

### Gaps
- I did not obtain the Pielot or Shirazi CHI studies quantifying notification volume and annoyance.
- I found no published Headspace or Calm reminder-RCT figures. I did not locate their research pages in the searches run.
- I found no data on religious-app reminder framing (for example adhan-linked versus clock-time reminders).
