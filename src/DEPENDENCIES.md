# src/app — bağımlılık haritası

> `node deps.js --write` ile üretildi. Anlık görüntü: parçalar arasındaki bağlar değiştikçe
> eskiyebilir; CI yalnızca aşağıdaki iki değişmezi denetliyor, bu belgenin güncelliğini değil.

## Değişmezler (CI denetliyor)

- Üst düzey ad sayısı: **2890**, yinelenen: **0**
- Yükleme sırasında (erken) ileriye başvuru: **0**

## Çekirdek parçalar (en çok bağlanılanlar)

Bunlara çok parça bağlı: ES modülüne ilk bunlar çevrilmeli, çünkü geri kalan her şey bunlara dayanıyor.

| Parça | Kaç parça ona bağlı | Kendisi kaç parçaya bağlı |
|---|---:|---:|
| `dates-language-factories` | 111 | 2 |
| `prelude` | 86 | 1 |
| `constants-session-focus` | 56 | 2 |
| `photo-local-media-store` | 44 | 2 |
| `periods-weeks-load-monotony` | 38 | 9 |
| `sync-infra-chunking-merge` | 26 | 1 |
| `test-metadata-fms` | 23 | 5 |
| `move-taxonomy` | 19 | 2 |
| `exercise-taxonomy-text` | 18 | 3 |
| `session-analysis-muscle-model` | 16 | 6 |

## Bağımsız adaylar

Yalnızca çekirdek (ilk üç parça) ve en fazla 3 parçaya bağlı, kendisine en fazla 2 parça bağlı: modüle çevirmesi en kolay olanlar.

`scouting-notes`, `monitor-config`, `data-store`, `researches`, `language-selector-nav-icons`

## Geriye (ertelenmiş) bağlar ve döngüler

Parça, kendinden SONRA gelen bir parçadaki adı yalnızca bir işlevin içinde kullanıyorsa güvenli (işlev sonradan çağrılır) ama modüle çevirirken döngüsel `import` olur.

- Geriye bağ sayısı: **161** / toplam bağ 903
- Döngüsel gruplar (karşılıklı bağlı parçalar): **2** — en büyüğü 86 parça

  - `prelude` ↔ `constants-session-focus` ↔ `dates-language-factories` ↔ `move-taxonomy` ↔ `exercise-taxonomy-text`
  - `test-metadata-fms` ↔ `team-data-migration` ↔ `periods-weeks-load-monotony` ↔ `monotony-engine` ↔ `monotony-text` ↔ `rhr-team-sync-picker` ↔ `chart-wrapper` ↔ `print-session-html` ↔ `print-week` ↔ `crest-week-image` ↔ `print-month` ↔ `pdf-share-coach-report` ↔ `photo-local-media-store` ↔ `setup-all-teams-calendar` ↔ `session-analysis-muscle-model` ↔ `calendar` ↔ `session-kinds` ↔ `block-editor-session-details` ↔ `pattern-plan-table` ↔ `ball-practice` ↔ `session-editor-planner` ↔ `programs` ↔ `reports-photo-cell` ↔ `test-pdf` ↔ `athletic-dev-report` ↔ `dev-report-page` ↔ `athlete-vs-squad` ↔ `testing-session` ↔ `team-data` ↔ `team-data-excel` ↔ `evaluation-tryouts` ↔ `tryout-print` ↔ `athlete-detail-snapshot` ↔ `program-design-assistant` ↔ `program-writer` ↔ `test-reports-recommends` ↔ `sprint-rules` ↔ `athletic-report` ↔ `sprint-decision` ↔ `sprint` ↔ `atp-profile-ui` ↔ `fms-results` ↔ `athlete-detail` ↔ `injury-surveillance` ↔ `monitor-engine` ↔ `athlete-info-report` ↔ `athlete-polar` ↔ `wellness-view` ↔ `428b-athlete-monitoring` ↔ `428c-athlete-wellness-report` ↔ `polar-wellness` ↔ `staff-roster-backup` ↔ `sync-infra-chunking-merge` ↔ `sync-flags` ↔ `account` ↔ `store-map` ↔ `team-access` ↔ `exercise-video-picker` ↔ `exercise-modal-cards` ↔ `exercise-library-export` ↔ `program-history` ↔ `program-bank` ↔ `athlete-context-readiness` ↔ `indiv-plan-descriptions` ↔ `coach-assistant` ↔ `di-engine-baseline` ↔ `atp-athlete-training-profile` ↔ `sport-context-equipment` ↔ `di-adjust-tier-bundle` ↔ `ai-layer` ↔ `strength-recommend` ↔ `strength-recommend-ui` ↔ `strength-targets-ui` ↔ `di-forms-program-view` ↔ `ai-coach` ↔ `ai-byok` ↔ `checkin-wellness-alerts-client` ↔ `lift-log` ↔ `weight-room` ↔ `plyo-load` ↔ `sc-assistant` ↔ `coach-tools` ↔ `coach-analysis` ↔ `687b-conversation` ↔ `687c-coach-actions` ↔ `coach-chat`

## Parça parça

| # | Parça | Tanım | Bağlı olduğu parçalar |
|---:|---|---:|---|
| 1 | `prelude` | 19 | `dates-language-factories`↑ |
| 2 | `constants-session-focus` | 84 | `dates-language-factories`↑, `exercise-taxonomy-text`↑ |
| 3 | `dates-language-factories` | 86 | `prelude`, `constants-session-focus` |
| 4 | `test-metadata-fms` | 81 | `prelude`, `dates-language-factories`, `print-week`↑, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 5 | `test-thumbs` | 1 | — |
| 6 | `athlete-boxes` | 76 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`↑ |
| 7 | `session-load-clipboard` | 28 | `prelude`, `constants-session-focus`, `dates-language-factories` |
| 8 | `team-data-migration` | 24 | `constants-session-focus`, `dates-language-factories`, `monotony-engine`↑, `rhr-team-sync-picker`↑, `move-taxonomy`↑, `evaluation-tryouts`↑, `exercise-taxonomy-text`↑, `exercise-modal-cards`↑, `indiv-plan-descriptions`↑ |
| 9 | `periods-weeks-load-monotony` | 74 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`↑, `photo-local-media-store`↑, `polar-wellness`↑, `exercise-library-export`↑, `weight-room`↑ |
| 10 | `monotony-engine` | 41 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`↑ |
| 11 | `monotony-text` | 22 | `dates-language-factories`, `monotony-engine` |
| 12 | `rhr-team-sync-picker` | 22 | `prelude`, `constants-session-focus`, `dates-language-factories`, `monotony-engine`, `photo-local-media-store`↑, `session-kinds`↑, `athlete-detail-snapshot`↑, `indiv-plan-descriptions`↑ |
| 13 | `chart-wrapper` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`¹, `monotony-text`, `reports-photo-cell`↑ |
| 14 | `print-session-html` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `photo-local-media-store`↑, `session-analysis-muscle-model`↑, `ball-practice`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑ |
| 15 | `print-week` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`¹, `crest-week-image`↑, `print-month`↑, `photo-local-media-store`↑, `indiv-plan-descriptions`↑ |
| 16 | `crest-week-image` | 12 | `prelude`, `dates-language-factories`, `print-week`, `photo-local-media-store`↑, `sync-infra-chunking-merge`↑ |
| 17 | `print-month` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `crest-week-image`, `photo-local-media-store`↑, `block-editor-session-details`↑ |
| 18 | `pdf-share-coach-report` | 11 | `prelude`, `dates-language-factories`, `monotony-text`, `print-session-html`, `crest-week-image` |
| 19 | `photo-local-media-store` | 45 | `drive-embed-body-model`↑, `sync-infra-chunking-merge`↑ |
| 20 | `setup-all-teams-calendar` | 11 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `privacy-notice`↑, `account`↑, `team-access`↑, `sc-assistant`↑ |
| 21 | `season-plan` | 47 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `setup-all-teams-calendar`, `session-editor-planner`↑, `exercise-taxonomy-text`↑, `sc-assistant`↑ |
| 22 | `move-taxonomy` | 38 | `dates-language-factories`, `exercise-taxonomy-text`↑ |
| 23 | `session-analysis-muscle-model` | 48 | `prelude`, `constants-session-focus`, `dates-language-factories`, `move-taxonomy`¹, `exercise-taxonomy-text`↑, `coach-assistant`↑ |
| 24 | `team-insights-helpers` | 31 | `constants-session-focus`¹, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export`↑ |
| 25 | `team-insights-report` | 1 | `prelude`, `dates-language-factories`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers` |
| 26 | `team-insights-board` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `photo-local-media-store`, `team-insights-helpers`, `team-insights-report`, `athlete-context-readiness`↑, `coach-assistant`↑ |
| 27 | `calendar` | 14 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `crest-week-image`, `print-month`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`↑, `block-editor-session-details`↑, `pattern-plan-table`↑, `ball-practice`↑, `session-editor-planner`↑, `program-bank`↑ |
| 28 | `session-kinds` | 39 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `block-editor-session-details`↑, `evaluation-tryouts`↑, `polar-wellness`↑, `sync-infra-chunking-merge`↑, `program-bank`↑ |
| 29 | `block-editor-session-details` | 23 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `rhr-team-sync-picker`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `session-kinds`, `session-editor-planner`↑, `exercise-taxonomy-text`↑, `indiv-plan-descriptions`↑, `coach-assistant`↑ |
| 30 | `pattern-plan-table` | 31 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `indiv-plan-descriptions`↑, `coach-assistant`↑, `strength-recommend`↑, `strength-recommend-ui`↑, `lift-log`↑, `plyo-load`↑ |
| 31 | `ball-practice` | 47 | `prelude`, `dates-language-factories`, `rhr-team-sync-picker`, `print-session-html`, `print-week`, `photo-local-media-store`, `block-editor-session-details`, `pattern-plan-table`, `sync-infra-chunking-merge`↑, `exercise-video-picker`↑, `program-bank`↑, `coach-assistant`↑ |
| 32 | `session-editor-planner` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `rhr-team-sync-picker`, `print-week`, `pdf-share-coach-report`, `session-kinds`, `block-editor-session-details`, `pattern-plan-table`, `ball-practice`, `program-bank`↑, `sc-assistant`↑ |
| 33 | `programs` | 28 | `prelude`, `dates-language-factories`, `session-load-clipboard`, `print-week`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-kinds`, `block-editor-session-details`, `session-editor-planner`, `program-history`↑ |
| 34 | `reports-photo-cell` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `polar-wellness`↑, `exercise-taxonomy-text`↑, `plyo-load`↑ |
| 35 | `test-pdf` | 5 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `drive-embed-body-model`↑, `testing-session`↑, `fv-profile`↑ |
| 36 | `athletic-dev-report` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `print-week`, `photo-local-media-store`, `athlete-detail-snapshot`↑, `night-sleep-helpers`↑ |
| 37 | `dev-report-page` | 10 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `photo-local-media-store`, `athletic-dev-report`, `night-sleep-helpers`↑ |
| 38 | `athlete-vs-squad` | 7 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `print-week`, `photo-local-media-store`, `drive-embed-body-model`↑ |
| 39 | `drive-embed-body-model` | 6 | `dates-language-factories` |
| 40 | `testing-session` | 43 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `photo-local-media-store`, `block-editor-session-details`, `test-pdf`, `athlete-vs-squad`, `drive-embed-body-model`, `fv-profile`↑, `exercise-taxonomy-text`↑ |
| 41 | `test-progression-compare` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `athlete-boxes`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `photo-local-media-store` |
| 42 | `fv-profile` | 16 | `prelude`, `dates-language-factories`, `athlete-phv`↑ |
| 43 | `team-data` | 16 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `team-data-migration`, `chart-wrapper` |
| 44 | `team-data-excel` | 61 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `crest-week-image`, `photo-local-media-store`, `team-data` |
| 45 | `evaluation-tryouts` | 29 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`¹, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `test-pdf`, `dev-report-page`, `testing-session`, `team-data`, `team-data-excel`, `tryout-print`↑ |
| 46 | `tryout-print` | 9 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `evaluation-tryouts` |
| 47 | `athlete-detail-snapshot` | 2 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony` |
| 48 | `program-design-assistant` | 11 | `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot` |
| 49 | `program-writer` | 12 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`↑, `athlete-context-readiness`↑, `coach-assistant`↑, `sport-context-equipment`↑, `ai-coach`↑ |
| 50 | `test-reports-recommends` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `test-metadata-fms`, `chart-wrapper`, `athlete-detail-snapshot`, `program-design-assistant`, `ai-coach`↑ |
| 51 | `scouting-notes` | 14 | `prelude`, `dates-language-factories` |
| 52 | `profile-tab` | 3 | `prelude`, `dates-language-factories`, `scouting-notes` |
| 53 | `sprint-config` | 1 | — |
| 54 | `sprint-rules` | 1 | `dates-language-factories`, `periods-weeks-load-monotony`, `sprint-config`, `athlete-phv`↑, `wellness-view`↑ |
| 55 | `athletic-report` | 15 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `profile-tab`, `sprint-rules`¹, `athlete-phv`↑, `exercise-library-export`↑, `athlete-context-readiness`↑, `di-adjust-tier-bundle`↑ |
| 56 | `sprint-math` | 1 | `sprint-config` |
| 57 | `sprint-draft` | 1 | — |
| 58 | `sprint-decision` | 21 | `prelude`, `dates-language-factories`, `fv-profile`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint`↑, `ai-coach`↑ |
| 59 | `sprint` | 20 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-config`, `sprint-rules`, `sprint-math`, `sprint-draft`, `sprint-decision`, `sync-infra-chunking-merge`↑ |
| 60 | `atp-profile-ui` | 6 | `dates-language-factories`, `test-metadata-fms`, `fv-profile`, `athletic-report`, `sprint`, `fms-results`↑ |
| 61 | `fms-results` | 3 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `photo-local-media-store` |
| 62 | `athlete-detail` | 33 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `chart-wrapper`, `photo-local-media-store`, `setup-all-teams-calendar`, `session-analysis-muscle-model`, `calendar`, `test-pdf`, `test-reports-recommends`, `profile-tab`, `atp-profile-ui`, `athlete-phv`↑, `injury-surveillance`↑, `athlete-info-report`↑, `athlete-polar`↑, `di-adjust-tier-bundle`↑, `checkin-wellness-alerts-client`↑, `plyo-load`↑ |
| 63 | `athlete-phv` | 12 | `prelude`, `dates-language-factories` |
| 64 | `injury-surveillance` | 15 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text` |
| 65 | `monitor-config` | 3 | — |
| 66 | `monitor-engine` | 61 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-phv`, `night-sleep-helpers`↑ |
| 67 | `night-sleep-helpers` | 4 | `prelude`, `dates-language-factories` |
| 68 | `athlete-info-report` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `test-thumbs`, `periods-weeks-load-monotony`, `photo-local-media-store`, `test-pdf`, `scouting-notes`, `profile-tab`, `atp-profile-ui`, `athlete-detail`, `polar-wellness`↑, `athlete-context-readiness`↑ |
| 69 | `athlete-polar` | 13 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`↑, `team-access`↑ |
| 70 | `wellness-view` | 35 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `athlete-detail-snapshot`, `night-sleep-helpers`, `428b-athlete-monitoring`↑, `428c-athlete-wellness-report`↑, `polar-wellness`↑, `checkin-wellness-alerts-client`↑ |
| 71 | `428b-athlete-monitoring` | 36 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `monitor-config`, `monitor-engine`, `night-sleep-helpers`, `athlete-polar`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 72 | `428c-athlete-wellness-report` | 8 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-polar`, `wellness-view`, `polar-wellness`↑, `sync-infra-chunking-merge`↑ |
| 73 | `polar-wellness` | 69 | `prelude`, `constants-session-focus`, `dates-language-factories`, `chart-wrapper`, `athlete-polar`, `sync-infra-chunking-merge`↑ |
| 74 | `staff-roster-backup` | 6 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `setup-all-teams-calendar`, `athlete-detail`, `sync-infra-chunking-merge`↑, `checkin-wellness-alerts-client`↑ |
| 75 | `sync-infra-chunking-merge` | 94 | `team-data-migration` |
| 76 | `data-store` | 1 | — |
| 77 | `sync-flags` | 17 | `prelude`, `sync-infra-chunking-merge` |
| 78 | `use-cloud-sync` | 1 | `prelude`, `dates-language-factories`, `team-data-migration`, `photo-local-media-store`, `sync-infra-chunking-merge`, `sync-flags`, `store-v2`↑, `store-map`↑, `indiv-plan-descriptions`↑ |
| 79 | `store-v2` | 4 | `prelude`, `dates-language-factories`, `team-data-migration`, `sync-infra-chunking-merge`, `sync-flags`, `store-map`↑ |
| 80 | `auth-ui-cloud-bar` | 9 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sync-infra-chunking-merge`, `privacy-notice`↑, `account`↑, `language-selector-nav-icons`↑ |
| 81 | `privacy-notice` | 5 | `prelude`, `dates-language-factories` |
| 82 | `billing` | 4 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `ai-coach`↑ |
| 83 | `account` | 7 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `sprint-draft`, `sync-infra-chunking-merge`, `privacy-notice`, `ai-coach`↑ |
| 84 | `store-map` | 122 | `team-data-migration` |
| 85 | `team-access` | 9 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `sync-flags`, `store-map` |
| 86 | `exercise-taxonomy-text` | 23 | `prelude`, `dates-language-factories`, `move-taxonomy`¹ |
| 87 | `exercise-video-picker` | 6 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `exercise-taxonomy-text` |
| 88 | `exercise-modal-cards` | 8 | `prelude`, `dates-language-factories`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `session-editor-planner`, `sync-infra-chunking-merge`, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-library-export`↑ |
| 89 | `exercises-view` | 1 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`, `exercise-taxonomy-text`, `exercise-modal-cards`, `exercise-library-export`↑ |
| 90 | `researches` | 28 | `prelude`, `dates-language-factories` |
| 91 | `exercise-library-export` | 20 | `prelude`, `dates-language-factories`, `crest-week-image`, `pdf-share-coach-report`, `photo-local-media-store`, `move-taxonomy`, `ball-practice`, `exercise-taxonomy-text`, `athlete-context-readiness`↑, `indiv-plan-descriptions`↑ |
| 92 | `program-history` | 10 | `prelude`, `dates-language-factories`, `ai-layer`↑ |
| 93 | `program-bank` | 45 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `programs`, `program-history`, `indiv-plan-descriptions`↑, `ai-layer`↑, `di-forms-program-view`↑ |
| 94 | `athlete-context-readiness` | 20 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `exercise-library-export` |
| 95 | `indiv-plan-descriptions` | 31 | `prelude`, `constants-session-focus`, `dates-language-factories`, `rhr-team-sync-picker`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-context-readiness`, `ai-coach`↑ |
| 96 | `coach-assistant` | 18 | `prelude`, `dates-language-factories`, `test-metadata-fms`, `session-load-clipboard`, `periods-weeks-load-monotony`, `block-editor-session-details`, `exercise-library-export`, `athlete-context-readiness` |
| 97 | `di-engine-baseline` | 31 | `dates-language-factories`, `periods-weeks-load-monotony`, `monotony-engine`, `athlete-detail-snapshot`, `exercise-library-export`, `athlete-context-readiness` |
| 98 | `atp-athlete-training-profile` | 61 | `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `exercise-taxonomy-text`¹, `di-engine-baseline`, `sport-context-equipment`↑ |
| 99 | `sport-context-equipment` | 34 | `dates-language-factories`, `athlete-detail-snapshot`, `exercise-taxonomy-text`, `exercise-library-export`, `athlete-context-readiness`, `di-engine-baseline` |
| 100 | `di-adjust-tier-bundle` | 46 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `athlete-detail-snapshot`, `program-writer`, `athlete-context-readiness`, `di-engine-baseline`, `sport-context-equipment`, `ai-layer`↑ |
| 101 | `ai-layer` | 74 | `dates-language-factories`, `test-metadata-fms`, `move-taxonomy`¹, `session-analysis-muscle-model`, `athlete-detail-snapshot`, `program-design-assistant`, `exercise-library-export`, `coach-assistant`, `di-engine-baseline`, `sport-context-equipment`¹, `di-adjust-tier-bundle`, `di-forms-program-view`↑ |
| 102 | `strength-recommend` | 51 | `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`¹, `exercise-taxonomy-text`, `exercise-video-picker`, `exercise-modal-cards`, `exercise-library-export`, `program-history`, `athlete-context-readiness`, `atp-athlete-training-profile`, `sport-context-equipment`, `di-adjust-tier-bundle`, `ai-layer`, `lift-log`↑ |
| 103 | `strength-recommend-ui` | 15 | `prelude`, `dates-language-factories`, `periods-weeks-load-monotony`, `move-taxonomy`, `session-analysis-muscle-model`, `exercise-taxonomy-text`, `exercise-library-export`, `atp-athlete-training-profile`, `strength-recommend`, `strength-targets-ui`↑ |
| 104 | `strength-targets-ui` | 3 | `prelude`, `dates-language-factories`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `strength-recommend`, `strength-recommend-ui` |
| 105 | `di-forms-program-view` | 18 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `print-session-html`, `print-week`, `photo-local-media-store`, `move-taxonomy`, `session-analysis-muscle-model`, `block-editor-session-details`, `pattern-plan-table`, `exercise-taxonomy-text`, `program-bank`, `indiv-plan-descriptions`, `di-engine-baseline`, `ai-layer`, `strength-recommend-ui`, `lift-log`↑, `plyo-load`↑ |
| 106 | `daily-indiv-panel` | 3 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `calendar`, `pattern-plan-table`, `exercise-library-export`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `strength-recommend`, `strength-recommend-ui`, `di-forms-program-view` |
| 107 | `individualization-view` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `print-session-html`, `print-week`, `setup-all-teams-calendar`, `programs`, `program-history`, `athlete-context-readiness`, `indiv-plan-descriptions`, `di-adjust-tier-bundle`, `ai-layer`, `daily-indiv-panel` |
| 108 | `language-selector-nav-icons` | 4 | `dates-language-factories` |
| 109 | `ai-coach` | 23 | `dates-language-factories`, `sync-infra-chunking-merge` |
| 110 | `ai-byok` | 25 | `prelude`, `dates-language-factories`, `sync-infra-chunking-merge`, `ai-coach`¹ |
| 111 | `checkin-wellness-alerts-client` | 59 | `prelude`, `constants-session-focus`, `dates-language-factories`, `periods-weeks-load-monotony`, `rhr-team-sync-picker`, `photo-local-media-store`, `setup-all-teams-calendar`, `staff-roster-backup`, `sync-infra-chunking-merge`, `sync-flags` |
| 112 | `lift-log` | 44 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `sync-flags`, `program-history`, `checkin-wellness-alerts-client` |
| 113 | `weight-room` | 28 | `prelude`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `photo-local-media-store`, `session-analysis-muscle-model`, `sync-infra-chunking-merge`, `checkin-wellness-alerts-client`, `lift-log` |
| 114 | `plyo-load` | 36 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `chart-wrapper`, `move-taxonomy`, `session-analysis-muscle-model`, `lift-log` |
| 115 | `wellness-alerts-coach` | 3 | `prelude`, `dates-language-factories`, `checkin-wellness-alerts-client` |
| 116 | `sc-assistant` | 122 | `prelude`, `constants-session-focus`, `dates-language-factories`, `session-load-clipboard`, `periods-weeks-load-monotony`, `monotony-engine`, `monotony-text`, `rhr-team-sync-picker`, `session-kinds`, `evaluation-tryouts`, `program-design-assistant`, `wellness-view`, `sync-infra-chunking-merge`, `exercise-library-export`, `ai-coach`, `ai-byok`, `coach-chat`↑ |
| 117 | `coach-tools` | 6 | `constants-session-focus`, `dates-language-factories`, `rhr-team-sync-picker`, `night-sleep-helpers`, `store-map`, `indiv-plan-descriptions`, `sc-assistant` |
| 118 | `coach-analysis` | 7 | `dates-language-factories`, `athletic-dev-report`, `athlete-detail`, `monitor-config`, `monitor-engine`, `night-sleep-helpers`, `wellness-view`, `polar-wellness`, `athlete-context-readiness`, `sc-assistant`, `coach-tools`, `687c-coach-actions`↑ |
| 119 | `687b-conversation` | 8 | `dates-language-factories`, `store-map`, `ai-coach`, `ai-byok`, `sc-assistant`, `coach-tools`, `coach-analysis` |
| 120 | `687c-coach-actions` | 10 | `constants-session-focus`, `dates-language-factories`, `store-map`, `sc-assistant`, `coach-tools` |
| 121 | `coach-chat` | 7 | `prelude`, `dates-language-factories`, `program-design-assistant`, `athlete-polar`, `sc-assistant`, `coach-tools`, `coach-analysis`, `687b-conversation`, `687c-coach-actions` |
| 122 | `app` | 1 | `prelude`, `constants-session-focus`, `dates-language-factories`, `team-data-migration`, `periods-weeks-load-monotony`, `monotony-engine`, `photo-local-media-store`, `setup-all-teams-calendar`, `season-plan`, `move-taxonomy`, `team-insights-board`, `calendar`, `session-kinds`, `ball-practice`, `session-editor-planner`, `programs`, `reports-photo-cell`, `evaluation-tryouts`, `wellness-view`, `staff-roster-backup`, `sync-infra-chunking-merge`, `data-store`, `use-cloud-sync`, `auth-ui-cloud-bar`, `billing`, `account`, `team-access`, `exercise-video-picker`, `exercise-modal-cards`, `exercises-view`, `exercise-library-export`, `program-bank`, `individualization-view`, `language-selector-nav-icons`, `checkin-wellness-alerts-client`, `lift-log`, `weight-room`, `wellness-alerts-coach`, `sc-assistant` |
| 123 | `boot` | 0 | `photo-local-media-store`¹, `app` |

¹ yükleme sırasında (erken) kullanıyor · ↑ kendinden sonra gelen parça (yalnızca işlev içinde kullanılıyor)
