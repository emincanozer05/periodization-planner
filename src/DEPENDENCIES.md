# src/app — bağımlılık haritası

> `node deps.js --write` ile üretildi. Anlık görüntü: parçalar arasındaki bağlar değiştikçe
> eskiyebilir; CI yalnızca aşağıdaki iki değişmezi denetliyor, bu belgenin güncelliğini değil.

## Değişmezler (CI denetliyor)

- Üst düzey ad sayısı: **2845**, yinelenen: **0**
- Yükleme sırasında (erken) ileriye başvuru: **0**

## Çekirdek parçalar (en çok bağlanılanlar)

Bunlara çok parça bağlı: ES modülüne ilk bunlar çevrilmeli, çünkü geri kalan her şey bunlara dayanıyor.

| Parça | Kaç parça ona bağlı | Kendisi kaç parçaya bağlı |
|---|---:|---:|
| `dates-language-factories` | 108 | 2 |
| `prelude` | 88 | 1 |
| `constants-session-focus` | 55 | 2 |
| `photo-local-media-store` | 45 | 2 |
| `periods-weeks-load-monotony` | 38 | 9 |
| `sync-infra-chunking-merge` | 25 | 1 |
| `test-metadata-fms` | 24 | 5 |
| `move-taxonomy` | 20 | 2 |
| `exercise-taxonomy-text` | 19 | 3 |
| `team-data-migration` | 16 | 10 |

## Bağımsız adaylar

Yalnızca çekirdek (ilk üç parça) ve en fazla 3 parçaya bağlı, kendisine en fazla 2 parça bağlı: modüle çevirmesi en kolay olanlar.

`akis-motion`, `scouting-notes`, `sprint-timing.ts`, `sprint-detection.ts`, `monitor-config`, `squad-court`, `data-store`, `researches`, `language-selector-nav-icons`

## Geriye (ertelenmiş) bağlar ve döngüler

Parça, kendinden SONRA gelen bir parçadaki adı yalnızca bir işlevin içinde kullanıyorsa güvenli (işlev sonradan çağrılır) ama modüle çevirirken döngüsel `import` olur.

- Geriye bağ sayısı: **163** / toplam bağ 884
- Döngüsel gruplar (karşılıklı bağlı parçalar): **2** — en büyüğü 85 parça

  - `prelude` ↔ `constants-session-focus` ↔ `dates-language-factories` ↔ `move-taxonomy` ↔ `exercise-taxonomy-text`
  - `test-metadata-fms` ↔ `athlete-boxes` ↔ `team-data-migration` ↔ `periods-weeks-load-monotony` ↔ `monotony-engine` ↔ `monotony-text` ↔ `rhr-team-sync-picker` ↔ `chart-wrapper` ↔ `print-session-html` ↔ `print-week` ↔ `crest-week-image` ↔ `print-month` ↔ `pdf-share-coach-report` ↔ `photo-local-media-store` ↔ `setup-all-teams-calendar` ↔ `session-analysis-muscle-model` ↔ `calendar` ↔ `session-kinds` ↔ `block-editor-session-details` ↔ `pattern-plan-table` ↔ `ball-practice` ↔ `session-editor-planner` ↔ `programs` ↔ `reports-photo-cell` ↔ `test-pdf` ↔ `athletic-dev-report` ↔ `dev-report-page` ↔ `athletic-card` ↔ `athlete-vs-squad` ↔ `testing-session` ↔ `team-data` ↔ `team-data-excel` ↔ `evaluation-tryouts` ↔ `tryout-print` ↔ `athlete-detail-snapshot` ↔ `program-design-assistant` ↔ `program-writer` ↔ `test-reports-recommends` ↔ `sprint-rules` ↔ `athletic-report` ↔ `sprint-decision` ↔ `sprint-results` ↔ `sprint` ↔ `sprint-validation` ↔ `sprint-acceleration` ↔ `atp-profile-ui` ↔ `fms-results` ↔ `athlete-detail` ↔ `injury-surveillance` ↔ `monitor-engine` ↔ `athlete-info-report` ↔ `athlete-polar` ↔ `wellness-view` ↔ `428b-athlete-monitoring` ↔ `428c-athlete-wellness-report` ↔ `polar-wellness` ↔ `staff-roster-backup` ↔ `sync-infra-chunking-merge` ↔ `sync-flags` ↔ `account` ↔ `store-map` ↔ `team-access` ↔ `exercise-content` ↔ `exercise-video-picker` ↔ `exercise-modal-cards` ↔ `exercise-library-export` ↔ `program-history` ↔ `program-bank` ↔ `athlete-context-readiness` ↔ `indiv-plan-descriptions` ↔ `coach-assistant` ↔ `di-engine-baseline` ↔ `atp-athlete-training-profile` ↔ `sport-context-equipment` ↔ `di-adjust-tier-bundle` ↔ `ai-layer` ↔ `strength-recommend` ↔ `strength-recommend-ui` ↔ `strength-targets-ui` ↔ `di-forms-program-view` ↔ `ai-coach` ↔ `checkin-wellness-alerts-client` ↔ `lift-log` ↔ `weight-room` ↔ `plyo-load`

## Parça parça

| # | Parça | Tanım | Bağlı olduğu parçalar |
|---:|---|---:|---|
| 1 | `prelude` | 23 | `dates-language-factories`↑ |
| 2 | `constants-session-focus` | 82 | `dates-language-factories`↑, `exercise-taxonomy-text`↑ |
| 3 | `dates-language-factories` | 86 | `prelude`, `constants-session-focus` |
| 4 | `test-metadata-fms` | 81 | `prelude`, `dates-language-factories`, `print-week`↑, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 5 | `test-thumbs` | 1 | — |
| 6 | `athlete-boxes` | 76 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`↑ |
| 7 | `session-load-clipboard` | 28 | `prelude`, `constants-session-focus`, `dates-language-factories` |
| 8 | `team-data-migration` | 24 | `constants-session-focus`, `dates-language-factories`, `monotony-engine`↑, `rhr-team-sync-picker`↑, `move-taxonomy`↑, `evaluation-tryouts`↑, `exercise-taxonomy-text`↑, `exercise-content`↑, `exercise-modal-cards`↑, `indiv-plan-descriptions`↑ |
| 9 | `periods-weeks-load-monotony` | 74 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`↑, `photo-local-media-store`↑, `polar-wellness`↑, `exercise-library-export`↑, `weight-room`↑ |
| 10 | `monotony-engine` | 42 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`↑ |
| 11 | `monotony-text` | 25 | `dates-language-factories`, `monotony-engine` |
| 12 | `rhr-team-sync-picker` | 22 | `prelude`, `constants-session-focus`, `dates-language-factories`, `monotony-engine`, `photo-local-media-store`↑, `session-kinds`↑, `athlete-detail-snapshot`↑, `indiv-plan-descriptions`↑ |
| 13 | `chart-wrapper` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`¹, `monotony-text`, `reports-photo-cell`↑ |
| 14 | `akis-motion` | 4 | — |
| 15 | `print-session-html` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `photo-local-media-store`↑, `session-analysis-muscle-model`↑, `ball-practice`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑ |
| 16 | `print-week` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`¹, `crest-week-image`↑, `print-month`↑, `photo-local-media-store`↑, `indiv-plan-descriptions`↑ |
| 17 | `crest-week-image` | 12 | `prelude`, `dates-language-factories`, `print-week`, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 18 | `print-month` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `crest-week-image`, `photo-local-media-store`↑, `block-editor-session-details`↑ |
| 19 | `pdf-share-coach-report` | 11 | `prelude`, `dates-language-factories`, `monotony-text`, `print-session-html`, `crest-week-image` |
| 20 | `photo-local-media-store` | 45 | `drive-embed-body-model`↑, `sync-infra-chunking-merge`↑ |
| 21 | `setup-all-teams-calendar` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `privacy-notice`↑, `account`↑, `team-access`↑ |
| 22 | `season-plan` | 54 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `setup-all-teams-calendar`, `session-kinds`↑, `session-editor-planner`↑, `exercise-taxonomy-text`↑ |
| 23 | `move-taxonomy` | 38 | `dates-language-factories`, `exercise-taxonomy-text`↑ |
| 24 | `session-analysis-muscle-model` | 48 | `prelude`, `constants-session-focus`, `dates-language-factories`, `move-taxonomy`¹, `exercise-taxonomy-text`↑, `coach-assistant`↑ |
| 25 | `team-insights-helpers` | 31 | `constants-session-focus`¹, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export`↑ |
| 26 | `team-insights-report` | 1 | `prelude`, `dates-language-factories`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers` |
| 27 | `team-insights-board` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers`, `team-insights-report`, `athlete-context-readiness`↑, `coach-assistant`↑ |
| 28 | `calendar` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `crest-week-image`, `print-month`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`↑, `block-editor-session-details`↑, `pattern-plan-table`↑, `ball-practice`↑, `session-editor-planner`↑ |
| 29 | `session-kinds` | 42 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `calendar`, `block-editor-session-details`↑, `evaluation-tryouts`↑, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 30 | `block-editor-session-details` | 23 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `rhr-team-sync-picker`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`, `session-editor-planner`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑, `coach-assistant`↑ |
| 31 | `pattern-plan-table` | 31 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `indiv-plan-descriptions`↑, `coach-assistant`↑, `strength-recommend`↑, `strength-recommend-ui`↑, `lift-log`↑, `plyo-load`↑ |
| 32 | `ball-practice` | 47 | `prelude`, `dates-language-factories`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `photo-local-media-store`, `block-editor-session-details`, `pattern-plan-table`, `sync-infra-chunking-merge`↑, `exercise-video-picker`↑, `program-bank`↑, `coach-assistant`↑ |
| 33 | `session-editor-planner` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `rhr-team-sync-picker`, `print-week`, `pdf-share-coach-report`, `session-kinds`, `block-editor-session-details`, `pattern-plan-table`, `ball-practice`, `program-bank`↑ |
| 34 | `programs` | 28 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `print-week`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-kinds`, `block-editor-session-details`, `session-editor-planner`, `program-history`↑ |
| 35 | `reports-photo-cell` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `polar-wellness`↑, `exercise-taxonomy-text`↑, `plyo-load`↑ |
| 36 | `test-pdf` | 5 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `athletic-card`↑, `drive-embed-body-model`↑, `testing-session`↑, `fv-profile`↑ |
| 37 | `athletic-dev-report` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `print-week`, `photo-local-media-store`, `athlete-detail-snapshot`↑, `night-sleep-helpers`↑ |
| 38 | `dev-report-page` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `photo-local-media-store`, `athletic-dev-report`, `night-sleep-helpers`↑ |
| 39 | `athletic-card` | 26 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `athlete-boxes`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `fv-profile`↑, `profile-tab`↑ |
| 40 | `athlete-vs-squad` | 7 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `drive-embed-body-model`↑ |
| 41 | `drive-embed-body-model` | 6 | `dates-language-factories` |
| 42 | `testing-session` | 43 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `photo-local-media-store`, `block-editor-session-details`, `test-pdf`, `athlete-vs-squad`, `drive-embed-body-model`, `fv-profile`↑, `exercise-taxonomy-text`↑ |
| 43 | `test-progression-compare` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `athlete-boxes`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `photo-local-media-store` |
| 44 | `fv-profile` | 16 | `prelude`, `dates-language-factories`, `athlete-phv`↑ |
| 45 | `team-data` | 16 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `team-data-migration`, `chart-wrapper`, `athletic-card` |
| 46 | `team-data-excel` | 62 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `crest-week-image`, `photo-local-media-store`, `team-data` |
| 47 | `evaluation-tryouts` | 29 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`¹, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `test-pdf`, `dev-report-page`, `athletic-card`, `testing-session`, `team-data`, `team-data-excel`, `tryout-print`↑ |
| 48 | `tryout-print` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `evaluation-tryouts` |
| 49 | `athlete-detail-snapshot` | 2 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony` |
| 50 | `program-design-assistant` | 11 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot` |
| 51 | `program-writer` | 12 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`↑, `athlete-context-readiness`↑, `coach-assistant`↑, `sport-context-equipment`↑, `ai-coach`↑ |
| 52 | `test-reports-recommends` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `chart-wrapper`, `athlete-detail-snapshot`, `program-design-assistant`, `ai-coach`↑ |
| 53 | `scouting-notes` | 14 | `prelude`, `dates-language-factories` |
| 54 | `profile-tab` | 3 | `prelude`, `dates-language-factories`, `scouting-notes` |
| 55 | `sprint-config` | 1 | — |
| 56 | `sprint-rules` | 1 | `dates-language-factories`, `periods-weeks-load-monotony`, `sprint-config`, `athlete-phv`↑, `wellness-view`↑ |
| 57 | `athletic-report` | 15 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `profile-tab`, `sprint-rules`¹, `athlete-phv`↑, `exercise-library-export`↑, `athlete-context-readiness`↑, `di-adjust-tier-bundle`↑ |
| 58 | `sprint-math` | 1 | `sprint-config` |
| 59 | `sprint-timing.ts` | 1 | — |
| 60 | `sprint-detection.ts` | 1 | — |
| 61 | `sprint-draft` | 1 | — |
| 62 | `sprint-decision` | 21 | `prelude`, `dates-language-factories`, `fv-profile`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint`↑, `ai-coach`↑ |
| 63 | `sprint-results` | 16 | `prelude`, `sprint-rules`, `sprint-math`, `sprint`↑ |
| 64 | `sprint` | 21 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint-decision`, `sprint-results`, `sync-infra-chunking-merge`↑ |
| 65 | `sprint-validation` | 3 | `sprint` |
| 66 | `sprint-acceleration` | 4 | `prelude`, `dates-language-factories`, `sprint-rules`, `sprint-math`, `sprint-timing.ts`, `sprint-detection.ts`, `sprint`, `sprint-validation` |
| 67 | `atp-profile-ui` | 6 | `dates-language-factories`, `test-metadata-fms`, `fv-profile`, `athletic-report`, `sprint-acceleration`, `fms-results`↑ |
| 68 | `fms-results` | 3 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `photo-local-media-store` |
| 69 | `athlete-detail` | 33 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-analysis-muscle-model`, `calendar`, `test-pdf`, `test-reports-recommends`, `profile-tab`, `atp-profile-ui`, `athlete-phv`↑, `injury-surveillance`↑, `athlete-info-report`↑, `athlete-polar`↑, `di-adjust-tier-bundle`↑, `checkin-wellness-alerts-client`↑, `plyo-load`↑ |
| 70 | `athlete-phv` | 12 | `prelude`, `dates-language-factories` |
| 71 | `injury-surveillance` | 15 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text` |
| 72 | `monitor-config` | 3 | — |
| 73 | `monitor-engine` | 61 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-phv`, `night-sleep-helpers`↑ |
| 74 | `night-sleep-helpers` | 4 | `prelude`, `dates-language-factories` |
| 75 | `athlete-info-report` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `scouting-notes`, `profile-tab`, `atp-profile-ui`, `athlete-detail`, `polar-wellness`↑, `athlete-context-readiness`↑ |
| 76 | `athlete-polar` | 13 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`↑, `team-access`↑ |
| 77 | `wellness-view` | 35 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `athlete-detail-snapshot`, `night-sleep-helpers`, `428b-athlete-monitoring`↑, `428c-athlete-wellness-report`↑, `polar-wellness`↑, `checkin-wellness-alerts-client`↑ |
| 78 | `428b-athlete-monitoring` | 36 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `monitor-config`, `monitor-engine`, `night-sleep-helpers`, `athlete-polar`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 79 | `428c-athlete-wellness-report` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-polar`, `wellness-view`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 80 | `polar-wellness` | 69 | `prelude`, `constants-session-focus`, `dates-language-factories`, `chart-wrapper`, `athlete-polar`, `sync-infra-chunking-merge`↑ |
| 81 | `staff-roster-backup` | 6 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `athlete-detail`, `squad-court`↑, `sync-infra-chunking-merge`↑, `checkin-wellness-alerts-client`↑ |
| 82 | `squad-court` | 5 | `prelude`, `constants-session-focus`, `dates-language-factories` |
| 83 | `sync-infra-chunking-merge` | 97 | `team-data-migration` |
| 84 | `data-store` | 1 | — |
| 85 | `sync-flags` | 17 | `prelude`, `sync-infra-chunking-merge` |
| 86 | `use-cloud-sync` | 1 | `prelude`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `sync-infra-chunking-merge`, `sync-flags`, `store-v2`↑, `store-map`↑, `indiv-plan-descriptions`↑ |
| 87 | `store-v2` | 4 | `prelude`, `dates-language-factories`, `team-data-migration`, `sync-infra-chunking-merge`, `sync-flags`, `store-map`↑ |
| 88 | `auth-ui-cloud-bar` | 9 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sync-infra-chunking-merge`, `privacy-notice`↑, `account`↑, `language-selector-nav-icons`↑ |
| 89 | `privacy-notice` | 5 | `prelude`, `dates-language-factories` |
| 90 | `billing` | 4 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `ai-coach`↑ |
| 91 | `account` | 7 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-draft`, `sync-infra-chunking-merge`, `privacy-notice`, `ai-coach`↑ |
| 92 | `store-map` | 122 | `team-data-migration` |
| 93 | `team-access` | 9 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `sync-flags`, `store-map` |
| 94 | `exercise-taxonomy-text` | 23 | `prelude`, `dates-language-factories`, `move-taxonomy`¹ |
| 95 | `exercise-content` | 25 | `dates-language-factories`, `move-taxonomy`, `exercise-taxonomy-text`, `exercise-modal-cards`↑ |
| 96 | `shared-library` | 16 | `prelude`, `sync-infra-chunking-merge`, `exercise-content`, `exercise-modal-cards`↑ |
| 97 | `exercise-video-picker` | 6 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `exercise-taxonomy-text` |
| 98 | `exercise-modal-cards` | 8 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `session-editor-planner`, `sync-infra-chunking-merge`, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-library-export`↑ |
| 99 | `exercises-view` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`, `exercise-taxonomy-text`, `exercise-content`, `shared-library`, `exercise-modal-cards`, `exercise-library-export`↑ |
| 100 | `researches` | 28 | `prelude`, `dates-language-factories` |
| 101 | `exercise-library-export` | 20 | `prelude`, `dates-language-factories`, `crest-week-image`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `exercise-taxonomy-text`, `athlete-context-readiness`↑, `indiv-plan-descriptions`↑ |
| 102 | `program-history` | 10 | `prelude`, `dates-language-factories`, `ai-layer`↑ |
| 103 | `program-bank` | 51 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `programs`, `program-history`, `indiv-plan-descriptions`↑, `ai-layer`↑, `di-forms-program-view`↑ |
| 104 | `athlete-context-readiness` | 20 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export` |
| 105 | `indiv-plan-descriptions` | 31 | `prelude`, `constants-session-focus`, `dates-language-factories`, `rhr-team-sync-picker`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-context-readiness`, `ai-coach`↑ |
| 106 | `coach-assistant` | 18 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `block-editor-session-details`, `exercise-library-export`, `athlete-context-readiness` |
| 107 | `di-engine-baseline` | 31 | `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `athlete-detail-snapshot`, `exercise-library-export`, `athlete-context-readiness` |
| 108 | `atp-athlete-training-profile` | 61 | `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `exercise-taxonomy-text`¹, `di-engine-baseline`, `sport-context-equipment`↑ |
| 109 | `sport-context-equipment` | 34 | `dates-language-factories`, `athlete-detail-snapshot`, `exercise-taxonomy-text`, `exercise-library-export`, `athlete-context-readiness`, `di-engine-baseline` |
| 110 | `di-adjust-tier-bundle` | 46 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-writer`, `athlete-context-readiness`, `di-engine-baseline`, `sport-context-equipment`, `ai-layer`↑ |
| 111 | `ai-layer` | 74 | `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`¹, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`, `coach-assistant`, `di-engine-baseline`, `sport-context-equipment`¹, `di-adjust-tier-bundle`, `di-forms-program-view`↑ |
| 112 | `strength-recommend` | 51 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`¹, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-modal-cards`, `exercise-library-export`, `program-history`, `athlete-context-readiness`, `atp-athlete-training-profile`, `sport-context-equipment`, `di-adjust-tier-bundle`, `ai-layer`, `lift-log`↑ |
| 113 | `strength-recommend-ui` | 15 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`, `session-analysis-muscle-model`, `exercise-taxonomy-text`, `exercise-library-export`, `atp-athlete-training-profile`, `strength-recommend`, `strength-targets-ui`↑ |
| 114 | `strength-targets-ui` | 3 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `strength-recommend`, `strength-recommend-ui` |
| 115 | `di-forms-program-view` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `pattern-plan-table`, `exercise-taxonomy-text`, `program-bank`, `indiv-plan-descriptions`, `di-engine-baseline`, `ai-layer`, `strength-recommend-ui`, `lift-log`↑, `plyo-load`↑ |
| 116 | `daily-indiv-panel` | 3 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `calendar`, `pattern-plan-table`, `exercise-library-export`, `program-bank`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `strength-recommend`, `strength-recommend-ui`, `di-forms-program-view` |
| 117 | `individualization-view` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `print-session-html`, `print-week`, `setup-all-teams-calendar`, `programs`, `program-history`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `daily-indiv-panel` |
| 118 | `language-selector-nav-icons` | 4 | `dates-language-factories` |
| 119 | `ai-coach` | 22 | `dates-language-factories`, `sync-infra-chunking-merge` |
| 120 | `checkin-wellness-alerts-client` | 69 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `setup-all-teams-calendar`, `athlete-detail-snapshot`, `staff-roster-backup`, `sync-infra-chunking-merge`, `sync-flags` |
| 121 | `lift-log` | 44 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `sync-flags`, `program-history`, `checkin-wellness-alerts-client` |
| 122 | `weight-room` | 28 | `prelude`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `checkin-wellness-alerts-client`, `lift-log` |
| 123 | `plyo-load` | 36 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `move-taxonomy`, `session-analysis-muscle-model`, `lift-log` |
| 124 | `wellness-alerts-coach` | 3 | `prelude`, `dates-language-factories`, `checkin-wellness-alerts-client` |
| 125 | `app` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `photo-local-media-store`, `setup-all-teams-calendar`, `season-plan`, `move-taxonomy`, `team-insights-board`, `calendar`, `session-kinds`, `ball-practice`, `session-editor-planner`, `programs`, `reports-photo-cell`, `evaluation-tryouts`, `wellness-view`, `staff-roster-backup`, `sync-infra-chunking-merge`, `data-store`, `use-cloud-sync`, `auth-ui-cloud-bar`, `billing`, `account`, `team-access`, `exercise-content`, `shared-library`, `exercise-video-picker`, `exercise-modal-cards`, `exercises-view`, `exercise-library-export`, `program-bank`, `individualization-view`, `language-selector-nav-icons`, `checkin-wellness-alerts-client`, `lift-log`, `weight-room`, `wellness-alerts-coach` |
| 126 | `boot` | 0 | `photo-local-media-store`¹, `app` |

¹ yükleme sırasında (erken) kullanıyor · ↑ kendinden sonra gelen parça (yalnızca işlev içinde kullanılıyor)
