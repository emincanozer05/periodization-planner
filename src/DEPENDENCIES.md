# src/app — bağımlılık haritası

> `node deps.js --write` ile üretildi. Anlık görüntü: parçalar arasındaki bağlar değiştikçe
> eskiyebilir; CI yalnızca aşağıdaki iki değişmezi denetliyor, bu belgenin güncelliğini değil.

## Değişmezler (CI denetliyor)

- Üst düzey ad sayısı: **2909**, yinelenen: **0**
- Yükleme sırasında (erken) ileriye başvuru: **0**

## Çekirdek parçalar (en çok bağlanılanlar)

Bunlara çok parça bağlı: ES modülüne ilk bunlar çevrilmeli, çünkü geri kalan her şey bunlara dayanıyor.

| Parça | Kaç parça ona bağlı | Kendisi kaç parçaya bağlı |
|---|---:|---:|
| `dates-language-factories` | 111 | 2 |
| `prelude` | 92 | 1 |
| `constants-session-focus` | 55 | 2 |
| `photo-local-media-store` | 46 | 2 |
| `periods-weeks-load-monotony` | 38 | 9 |
| `sync-infra-chunking-merge` | 26 | 1 |
| `test-metadata-fms` | 25 | 6 |
| `move-taxonomy` | 20 | 2 |
| `exercise-taxonomy-text` | 19 | 3 |
| `team-data-migration` | 16 | 10 |

## Bağımsız adaylar

Yalnızca çekirdek (ilk üç parça) ve en fazla 3 parçaya bağlı, kendisine en fazla 2 parça bağlı: modüle çevirmesi en kolay olanlar.

`akis-motion`, `scouting-notes`, `sprint-insights.ts`, `monitor-config`, `squad-court`, `data-store`, `researches`, `language-selector-nav-icons`

## Geriye (ertelenmiş) bağlar ve döngüler

Parça, kendinden SONRA gelen bir parçadaki adı yalnızca bir işlevin içinde kullanıyorsa güvenli (işlev sonradan çağrılır) ama modüle çevirirken döngüsel `import` olur.

- Geriye bağ sayısı: **169** / toplam bağ 941
- Döngüsel gruplar (karşılıklı bağlı parçalar): **2** — en büyüğü 89 parça

  - `prelude` ↔ `constants-session-focus` ↔ `dates-language-factories` ↔ `move-taxonomy` ↔ `exercise-taxonomy-text`
  - `test-metadata-fms` ↔ `athlete-boxes` ↔ `team-data-migration` ↔ `periods-weeks-load-monotony` ↔ `monotony-engine` ↔ `monotony-text` ↔ `rhr-team-sync-picker` ↔ `chart-wrapper` ↔ `print-session-html` ↔ `print-week` ↔ `crest-week-image` ↔ `print-month` ↔ `pdf-share-coach-report` ↔ `photo-local-media-store` ↔ `setup-all-teams-calendar` ↔ `session-analysis-muscle-model` ↔ `calendar` ↔ `session-kinds` ↔ `block-editor-session-details` ↔ `pattern-plan-table` ↔ `ball-practice` ↔ `session-editor-planner` ↔ `programs` ↔ `reports-photo-cell` ↔ `test-pdf` ↔ `athletic-dev-report` ↔ `dev-report-page` ↔ `athletic-card` ↔ `athlete-vs-squad` ↔ `testing-session` ↔ `team-data` ↔ `team-data-excel` ↔ `evaluation-tryouts` ↔ `tryout-print` ↔ `athlete-detail-snapshot` ↔ `program-design-assistant` ↔ `program-writer` ↔ `test-reports-recommends` ↔ `sprint-rules` ↔ `athletic-report` ↔ `sprint-decision` ↔ `sprint-results` ↔ `sprint` ↔ `sprint-validation` ↔ `sprint-card` ↔ `sprint-stage` ↔ `sprint-video` ↔ `sprint-acceleration` ↔ `atp-profile-ui` ↔ `fms-analysis` ↔ `fms-results` ↔ `athlete-detail` ↔ `injury-surveillance` ↔ `monitor-engine` ↔ `athlete-info-report` ↔ `athlete-polar` ↔ `wellness-view` ↔ `428b-athlete-monitoring` ↔ `428c-athlete-wellness-report` ↔ `polar-wellness` ↔ `staff-roster-backup` ↔ `sync-infra-chunking-merge` ↔ `sync-flags` ↔ `account` ↔ `store-map` ↔ `team-access` ↔ `exercise-content` ↔ `exercise-video-picker` ↔ `exercise-modal-cards` ↔ `exercise-library-export` ↔ `program-history` ↔ `program-bank` ↔ `athlete-context-readiness` ↔ `indiv-plan-descriptions` ↔ `coach-assistant` ↔ `di-engine-baseline` ↔ `atp-athlete-training-profile` ↔ `sport-context-equipment` ↔ `di-adjust-tier-bundle` ↔ `ai-layer` ↔ `strength-recommend` ↔ `strength-recommend-ui` ↔ `strength-targets-ui` ↔ `di-forms-program-view` ↔ `ai-coach` ↔ `checkin-wellness-alerts-client` ↔ `lift-log` ↔ `weight-room` ↔ `plyo-load`

## Parça parça

| # | Parça | Tanım | Bağlı olduğu parçalar |
|---:|---|---:|---|
| 1 | `prelude` | 23 | `dates-language-factories`↑ |
| 2 | `constants-session-focus` | 82 | `dates-language-factories`↑, `exercise-taxonomy-text`↑ |
| 3 | `dates-language-factories` | 86 | `prelude`, `constants-session-focus` |
| 4 | `test-metadata-fms` | 81 | `prelude`, `dates-language-factories`, `fms-measure.ts`↑, `print-week`↑, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 5 | `fms-measure.ts` | 1 | — |
| 6 | `test-thumbs` | 1 | — |
| 7 | `athlete-boxes` | 76 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`↑ |
| 8 | `session-load-clipboard` | 28 | `prelude`, `constants-session-focus`, `dates-language-factories` |
| 9 | `team-data-migration` | 24 | `constants-session-focus`, `dates-language-factories`, `monotony-engine`↑, `rhr-team-sync-picker`↑, `move-taxonomy`↑, `evaluation-tryouts`↑, `exercise-taxonomy-text`↑, `exercise-content`↑, `exercise-modal-cards`↑, `indiv-plan-descriptions`↑ |
| 10 | `periods-weeks-load-monotony` | 74 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`↑, `photo-local-media-store`↑, `polar-wellness`↑, `exercise-library-export`↑, `weight-room`↑ |
| 11 | `monotony-engine` | 42 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`↑ |
| 12 | `monotony-text` | 25 | `dates-language-factories`, `monotony-engine` |
| 13 | `rhr-team-sync-picker` | 22 | `prelude`, `constants-session-focus`, `dates-language-factories`, `monotony-engine`, `photo-local-media-store`↑, `session-kinds`↑, `athlete-detail-snapshot`↑, `indiv-plan-descriptions`↑ |
| 14 | `chart-wrapper` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`¹, `monotony-text`, `reports-photo-cell`↑ |
| 15 | `akis-motion` | 4 | — |
| 16 | `print-session-html` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `photo-local-media-store`↑, `session-analysis-muscle-model`↑, `ball-practice`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑ |
| 17 | `print-week` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`¹, `crest-week-image`↑, `print-month`↑, `photo-local-media-store`↑, `indiv-plan-descriptions`↑ |
| 18 | `crest-week-image` | 12 | `prelude`, `dates-language-factories`, `print-week`, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 19 | `print-month` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `crest-week-image`, `photo-local-media-store`↑, `block-editor-session-details`↑ |
| 20 | `pdf-share-coach-report` | 11 | `prelude`, `dates-language-factories`, `monotony-text`, `print-session-html`, `crest-week-image` |
| 21 | `photo-local-media-store` | 46 | `drive-embed-body-model`↑, `sync-infra-chunking-merge`↑ |
| 22 | `setup-all-teams-calendar` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `privacy-notice`↑, `account`↑, `team-access`↑ |
| 23 | `season-plan` | 54 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `setup-all-teams-calendar`, `session-kinds`↑, `session-editor-planner`↑, `exercise-taxonomy-text`↑ |
| 24 | `move-taxonomy` | 38 | `dates-language-factories`, `exercise-taxonomy-text`↑ |
| 25 | `session-analysis-muscle-model` | 48 | `prelude`, `constants-session-focus`, `dates-language-factories`, `move-taxonomy`¹, `exercise-taxonomy-text`↑, `coach-assistant`↑ |
| 26 | `team-insights-helpers` | 31 | `constants-session-focus`¹, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export`↑ |
| 27 | `team-insights-report` | 1 | `prelude`, `dates-language-factories`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers` |
| 28 | `team-insights-board` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers`, `team-insights-report`, `athlete-context-readiness`↑, `coach-assistant`↑ |
| 29 | `calendar` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `crest-week-image`, `print-month`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`↑, `block-editor-session-details`↑, `pattern-plan-table`↑, `ball-practice`↑, `session-editor-planner`↑ |
| 30 | `session-kinds` | 42 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `calendar`, `block-editor-session-details`↑, `evaluation-tryouts`↑, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 31 | `block-editor-session-details` | 23 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `rhr-team-sync-picker`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`, `session-editor-planner`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑, `coach-assistant`↑ |
| 32 | `pattern-plan-table` | 31 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `indiv-plan-descriptions`↑, `coach-assistant`↑, `strength-recommend`↑, `strength-recommend-ui`↑, `lift-log`↑, `plyo-load`↑ |
| 33 | `ball-practice` | 47 | `prelude`, `dates-language-factories`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `photo-local-media-store`, `block-editor-session-details`, `pattern-plan-table`, `sync-infra-chunking-merge`↑, `exercise-video-picker`↑, `program-bank`↑, `coach-assistant`↑ |
| 34 | `session-editor-planner` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `rhr-team-sync-picker`, `print-week`, `pdf-share-coach-report`, `session-kinds`, `block-editor-session-details`, `pattern-plan-table`, `ball-practice`, `program-bank`↑ |
| 35 | `programs` | 28 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `print-week`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-kinds`, `block-editor-session-details`, `session-editor-planner`, `program-history`↑ |
| 36 | `reports-photo-cell` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `polar-wellness`↑, `exercise-taxonomy-text`↑, `plyo-load`↑ |
| 37 | `test-pdf` | 5 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `test-thumbs`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `athletic-card`↑, `drive-embed-body-model`↑, `testing-session`↑, `fv-profile`↑ |
| 38 | `athletic-dev-report` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `print-week`, `photo-local-media-store`, `athlete-detail-snapshot`↑, `night-sleep-helpers`↑ |
| 39 | `dev-report-page` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `photo-local-media-store`, `athletic-dev-report`, `night-sleep-helpers`↑ |
| 40 | `athletic-card` | 26 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `athlete-boxes`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `fv-profile`↑, `profile-tab`↑ |
| 41 | `athlete-vs-squad` | 7 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `drive-embed-body-model`↑ |
| 42 | `drive-embed-body-model` | 6 | `dates-language-factories` |
| 43 | `testing-session` | 43 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `photo-local-media-store`, `block-editor-session-details`, `test-pdf`, `athlete-vs-squad`, `drive-embed-body-model`, `fv-profile`↑, `exercise-taxonomy-text`↑ |
| 44 | `test-progression-compare` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `athlete-boxes`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `photo-local-media-store` |
| 45 | `fv-profile` | 16 | `prelude`, `dates-language-factories`, `athlete-phv`↑ |
| 46 | `team-data` | 16 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `team-data-migration`, `chart-wrapper`, `athletic-card` |
| 47 | `team-data-excel` | 62 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `crest-week-image`, `photo-local-media-store`, `team-data` |
| 48 | `evaluation-tryouts` | 29 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`¹, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `test-pdf`, `dev-report-page`, `athletic-card`, `testing-session`, `team-data`, `team-data-excel`, `tryout-print`↑ |
| 49 | `tryout-print` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `evaluation-tryouts` |
| 50 | `athlete-detail-snapshot` | 2 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony` |
| 51 | `program-design-assistant` | 11 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot` |
| 52 | `program-writer` | 12 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`↑, `athlete-context-readiness`↑, `coach-assistant`↑, `sport-context-equipment`↑, `ai-coach`↑ |
| 53 | `test-reports-recommends` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `chart-wrapper`, `athlete-detail-snapshot`, `program-design-assistant`, `ai-coach`↑ |
| 54 | `scouting-notes` | 14 | `prelude`, `dates-language-factories` |
| 55 | `profile-tab` | 3 | `prelude`, `dates-language-factories`, `scouting-notes` |
| 56 | `sprint-config` | 1 | — |
| 57 | `sprint-rules` | 1 | `dates-language-factories`, `periods-weeks-load-monotony`, `sprint-config`, `athlete-phv`↑, `wellness-view`↑ |
| 58 | `athletic-report` | 15 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `profile-tab`, `sprint-rules`¹, `athlete-phv`↑, `exercise-library-export`↑, `athlete-context-readiness`↑, `di-adjust-tier-bundle`↑ |
| 59 | `sprint-math` | 1 | `sprint-config` |
| 60 | `sprint-timing.ts` | 1 | — |
| 61 | `sprint-detection.ts` | 1 | — |
| 62 | `sprint-geometry.ts` | 1 | — |
| 63 | `sprint-insights.ts` | 1 | — |
| 64 | `sprint-analysis.ts` | 1 | `sprint-math`, `sprint-timing.ts`, `sprint-detection.ts`, `sprint-geometry.ts` |
| 65 | `sprint-draft` | 1 | — |
| 66 | `sprint-decision` | 21 | `prelude`, `dates-language-factories`, `fv-profile`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint`↑, `ai-coach`↑ |
| 67 | `sprint-results` | 16 | `prelude`, `sprint-rules`, `sprint-math`, `sprint`↑ |
| 68 | `sprint` | 21 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint-decision`, `sprint-results`, `sprint-validation`↑, `sync-infra-chunking-merge`↑ |
| 69 | `sprint-validation` | 9 | `sprint-geometry.ts`, `sprint-results`, `sprint` |
| 70 | `sprint-card` | 8 | `prelude`, `dates-language-factories`, `sprint-geometry.ts`, `sprint-insights.ts`, `sprint-decision`, `sprint`, `sprint-validation`, `sprint-acceleration`↑, `wellness-view`↑, `athlete-context-readiness`↑ |
| 71 | `sprint-stage` | 12 | `prelude`, `sprint-timing.ts`, `sprint-geometry.ts`, `sprint-analysis.ts`, `sprint`, `sprint-validation` |
| 72 | `sprint-video` | 11 | `prelude`, `dates-language-factories`, `sprint-rules`, `sprint-detection.ts`, `sprint-geometry.ts`, `sprint-analysis.ts`, `sprint-draft`, `sprint-decision`, `sprint-results`, `sprint`, `sprint-validation`, `sprint-stage` |
| 73 | `sprint-acceleration` | 6 | `prelude`, `dates-language-factories`, `sprint-rules`, `sprint-math`, `sprint-timing.ts`, `sprint-detection.ts`, `sprint-geometry.ts`, `sprint-insights.ts`, `sprint-analysis.ts`, `sprint-draft`, `sprint-decision`, `sprint`, `sprint-validation`, `sprint-card`, `sprint-video`, `sync-infra-chunking-merge`↑ |
| 74 | `atp-profile-ui` | 6 | `dates-language-factories`, `test-metadata-fms`, `fv-profile`, `athletic-report`, `sprint-acceleration`, `fms-results`↑ |
| 75 | `fms-analysis` | 20 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `photo-local-media-store`, `block-editor-session-details`, `drive-embed-body-model` |
| 76 | `fms-results` | 3 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `photo-local-media-store`, `fms-analysis` |
| 77 | `athlete-detail` | 33 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-analysis-muscle-model`, `calendar`, `test-pdf`, `test-reports-recommends`, `profile-tab`, `atp-profile-ui`, `athlete-phv`↑, `injury-surveillance`↑, `athlete-info-report`↑, `athlete-polar`↑, `di-adjust-tier-bundle`↑, `checkin-wellness-alerts-client`↑, `plyo-load`↑ |
| 78 | `athlete-phv` | 12 | `prelude`, `dates-language-factories` |
| 79 | `injury-surveillance` | 15 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text` |
| 80 | `monitor-config` | 3 | — |
| 81 | `monitor-engine` | 61 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-phv`, `night-sleep-helpers`↑ |
| 82 | `night-sleep-helpers` | 4 | `prelude`, `dates-language-factories` |
| 83 | `athlete-info-report` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `fms-measure.ts`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `scouting-notes`, `profile-tab`, `atp-profile-ui`, `athlete-detail`, `polar-wellness`↑, `athlete-context-readiness`↑ |
| 84 | `athlete-polar` | 13 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`↑, `team-access`↑ |
| 85 | `wellness-view` | 35 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `athlete-detail-snapshot`, `night-sleep-helpers`, `428b-athlete-monitoring`↑, `428c-athlete-wellness-report`↑, `polar-wellness`↑, `checkin-wellness-alerts-client`↑ |
| 86 | `428b-athlete-monitoring` | 36 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `monitor-config`, `monitor-engine`, `night-sleep-helpers`, `athlete-polar`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 87 | `428c-athlete-wellness-report` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-polar`, `wellness-view`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 88 | `polar-wellness` | 69 | `prelude`, `constants-session-focus`, `dates-language-factories`, `chart-wrapper`, `athlete-polar`, `sync-infra-chunking-merge`↑ |
| 89 | `staff-roster-backup` | 6 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `athlete-detail`, `squad-court`↑, `sync-infra-chunking-merge`↑, `checkin-wellness-alerts-client`↑ |
| 90 | `squad-court` | 5 | `prelude`, `constants-session-focus`, `dates-language-factories` |
| 91 | `sync-infra-chunking-merge` | 97 | `team-data-migration` |
| 92 | `data-store` | 1 | — |
| 93 | `sync-flags` | 17 | `prelude`, `sync-infra-chunking-merge` |
| 94 | `use-cloud-sync` | 1 | `prelude`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `sync-infra-chunking-merge`, `sync-flags`, `store-v2`↑, `store-map`↑, `indiv-plan-descriptions`↑ |
| 95 | `store-v2` | 4 | `prelude`, `dates-language-factories`, `team-data-migration`, `sync-infra-chunking-merge`, `sync-flags`, `store-map`↑ |
| 96 | `auth-ui-cloud-bar` | 9 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sync-infra-chunking-merge`, `privacy-notice`↑, `account`↑, `language-selector-nav-icons`↑ |
| 97 | `privacy-notice` | 5 | `prelude`, `dates-language-factories` |
| 98 | `billing` | 4 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `ai-coach`↑ |
| 99 | `account` | 7 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-draft`, `sync-infra-chunking-merge`, `privacy-notice`, `ai-coach`↑ |
| 100 | `store-map` | 122 | `team-data-migration` |
| 101 | `team-access` | 9 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `sync-flags`, `store-map` |
| 102 | `exercise-taxonomy-text` | 23 | `prelude`, `dates-language-factories`, `move-taxonomy`¹ |
| 103 | `exercise-content` | 25 | `dates-language-factories`, `move-taxonomy`, `exercise-taxonomy-text`, `exercise-modal-cards`↑ |
| 104 | `shared-library` | 16 | `prelude`, `sync-infra-chunking-merge`, `exercise-content`, `exercise-modal-cards`↑ |
| 105 | `exercise-video-picker` | 6 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `exercise-taxonomy-text` |
| 106 | `exercise-modal-cards` | 8 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `session-editor-planner`, `sync-infra-chunking-merge`, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-library-export`↑ |
| 107 | `exercises-view` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`, `exercise-taxonomy-text`, `exercise-content`, `shared-library`, `exercise-modal-cards`, `exercise-library-export`↑ |
| 108 | `researches` | 28 | `prelude`, `dates-language-factories` |
| 109 | `exercise-library-export` | 20 | `prelude`, `dates-language-factories`, `crest-week-image`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `exercise-taxonomy-text`, `athlete-context-readiness`↑, `indiv-plan-descriptions`↑ |
| 110 | `program-history` | 10 | `prelude`, `dates-language-factories`, `ai-layer`↑ |
| 111 | `program-bank` | 51 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `programs`, `program-history`, `indiv-plan-descriptions`↑, `ai-layer`↑, `di-forms-program-view`↑ |
| 112 | `athlete-context-readiness` | 20 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export` |
| 113 | `indiv-plan-descriptions` | 31 | `prelude`, `constants-session-focus`, `dates-language-factories`, `rhr-team-sync-picker`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-context-readiness`, `ai-coach`↑ |
| 114 | `coach-assistant` | 18 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `block-editor-session-details`, `exercise-library-export`, `athlete-context-readiness` |
| 115 | `di-engine-baseline` | 31 | `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `athlete-detail-snapshot`, `exercise-library-export`, `athlete-context-readiness` |
| 116 | `atp-athlete-training-profile` | 61 | `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `exercise-taxonomy-text`¹, `di-engine-baseline`, `sport-context-equipment`↑ |
| 117 | `sport-context-equipment` | 34 | `dates-language-factories`, `athlete-detail-snapshot`, `exercise-taxonomy-text`, `exercise-library-export`, `athlete-context-readiness`, `di-engine-baseline` |
| 118 | `di-adjust-tier-bundle` | 46 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-writer`, `athlete-context-readiness`, `di-engine-baseline`, `sport-context-equipment`, `ai-layer`↑ |
| 119 | `ai-layer` | 74 | `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`¹, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`, `coach-assistant`, `di-engine-baseline`, `sport-context-equipment`¹, `di-adjust-tier-bundle`, `di-forms-program-view`↑ |
| 120 | `strength-recommend` | 51 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`¹, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-modal-cards`, `exercise-library-export`, `program-history`, `athlete-context-readiness`, `atp-athlete-training-profile`, `sport-context-equipment`, `di-adjust-tier-bundle`, `ai-layer`, `lift-log`↑ |
| 121 | `strength-recommend-ui` | 15 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`, `session-analysis-muscle-model`, `exercise-taxonomy-text`, `exercise-library-export`, `atp-athlete-training-profile`, `strength-recommend`, `strength-targets-ui`↑ |
| 122 | `strength-targets-ui` | 3 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `strength-recommend`, `strength-recommend-ui` |
| 123 | `di-forms-program-view` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `pattern-plan-table`, `exercise-taxonomy-text`, `program-bank`, `indiv-plan-descriptions`, `di-engine-baseline`, `ai-layer`, `strength-recommend-ui`, `lift-log`↑, `plyo-load`↑ |
| 124 | `daily-indiv-panel` | 3 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `calendar`, `pattern-plan-table`, `exercise-library-export`, `program-bank`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `strength-recommend`, `strength-recommend-ui`, `di-forms-program-view` |
| 125 | `individualization-view` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `print-session-html`, `print-week`, `setup-all-teams-calendar`, `programs`, `program-history`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `daily-indiv-panel` |
| 126 | `language-selector-nav-icons` | 4 | `dates-language-factories` |
| 127 | `ai-coach` | 22 | `dates-language-factories`, `sync-infra-chunking-merge` |
| 128 | `checkin-wellness-alerts-client` | 69 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `setup-all-teams-calendar`, `athlete-detail-snapshot`, `staff-roster-backup`, `sync-infra-chunking-merge`, `sync-flags` |
| 129 | `lift-log` | 44 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `sync-flags`, `program-history`, `checkin-wellness-alerts-client` |
| 130 | `weight-room` | 28 | `prelude`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `checkin-wellness-alerts-client`, `lift-log` |
| 131 | `plyo-load` | 36 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `move-taxonomy`, `session-analysis-muscle-model`, `lift-log` |
| 132 | `wellness-alerts-coach` | 3 | `prelude`, `dates-language-factories`, `checkin-wellness-alerts-client` |
| 133 | `app` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `photo-local-media-store`, `setup-all-teams-calendar`, `season-plan`, `move-taxonomy`, `team-insights-board`, `calendar`, `session-kinds`, `ball-practice`, `session-editor-planner`, `programs`, `reports-photo-cell`, `evaluation-tryouts`, `wellness-view`, `staff-roster-backup`, `sync-infra-chunking-merge`, `data-store`, `use-cloud-sync`, `auth-ui-cloud-bar`, `billing`, `account`, `team-access`, `exercise-content`, `shared-library`, `exercise-video-picker`, `exercise-modal-cards`, `exercises-view`, `exercise-library-export`, `program-bank`, `individualization-view`, `language-selector-nav-icons`, `checkin-wellness-alerts-client`, `lift-log`, `weight-room`, `wellness-alerts-coach` |
| 134 | `boot` | 0 | `photo-local-media-store`¹, `app` |

¹ yükleme sırasında (erken) kullanıyor · ↑ kendinden sonra gelen parça (yalnızca işlev içinde kullanılıyor)
