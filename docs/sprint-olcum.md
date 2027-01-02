# Sprint Analizi · yapay ölçüm

<!-- Üretilmiş dosya: node tools/sprint-bench.js --save -->
Yapay koşucuyla ölçüldü, **gerçek doğruluk değildir**. Ölçütler ve kabul koşulları: [sprint-plan.md](sprint-plan.md).

Kaynak özeti `56ba4f618117`, tespit sürümü 1. Her satır 100 ayrı koşu ve gürültü (tohum 1001 ve sonrası). ± gürültü payıdır: hiçbir şey değişmeden, yalnız sporcu ve gürültü farklıyken iki sonuç arasında beklenen farkın %95 sınırı. — yeterli veri yok demektir.

## Ana ölçüler

| Koşul | Uyarısız yanlış veya eksik olay (%) | Uyarısız yanlış açı (%) | ±2 kare isabeti (%) | Gereksiz uyarı, olay (%) | Gereksiz uyarı, açı (%) | Boş açı (%) |
|---|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 43,2 ± 3,8 | 7,7 ± 0,8 | 29,7 ± 4,8 | 33,0 ± 5,1 | 11,1 ± 0,6 | 0,4 ± 0,3 |
| Video analizi · kamera yatık 1° · yakın | 75,1 ± 3,3 | 7,9 ± 1,1 | 14,1 ± 2,8 | 45,6 ± 9,2 | 10,0 ± 1,7 | 0,5 ± 0,5 |
| Video analizi · kamera yatık 3° · yakın | 93,5 ± 2,3 | 13,6 ± 2,4 | 2,3 ± 1,4 | — | 4,0 ± 2,2 | 1,7 ± 1,5 |
| Video analizi · kamera dik değil 10° · yakın | 82,8 ± 2,7 | 9,2 ± 1,5 | 7,5 ± 2,0 | 50,0 ± 13,3 | 12,8 ± 2,5 | 0,4 ± 0,6 |
| Video analizi · kamera dik değil 20° · yakın | 86,1 ± 3,7 | 11,4 ± 2,2 | 4,6 ± 1,9 | 61,5 ± 21,0 | 18,7 ± 3,5 | 0,3 ± 0,6 |
| Video analizi · zemin eğimli 1° · yakın | 74,0 ± 3,1 | 7,5 ± 1,1 | 14,7 ± 2,7 | 50,6 ± 7,9 | 10,9 ± 1,7 | 0,3 ± 0,3 |
| Video analizi · zemin eğimli 3° · yakın | 94,9 ± 2,0 | 9,7 ± 2,4 | 1,7 ± 1,2 | — | 3,8 ± 2,0 | 1,5 ± 1,4 |
| Video analizi · titrek · yakın | 33,7 ± 2,7 | 30,2 ± 1,1 | 37,9 ± 3,0 | 42,9 ± 5,9 | 10,0 ± 1,0 | 0,2 ± 0,2 |
| Video analizi · bacak karışması, kesişmede · yakın | 41,6 ± 3,1 | 32,2 ± 3,1 | 23,8 ± 3,9 | 35,6 ± 7,0 | 11,9 ± 0,9 | 0,3 ± 0,2 |
| Video analizi · bacak karışması, ani · yakın | 35,5 ± 3,0 | 20,0 ± 1,7 | 28,9 ± 4,3 | 35,4 ± 5,7 | 11,3 ± 0,7 | 0,6 ± 0,5 |
| Video analizi · kayan eklem · yakın | 43,0 ± 3,9 | 9,3 ± 0,8 | 29,7 ± 4,8 | 32,6 ± 5,1 | 11,1 ± 0,6 | 0,4 ± 0,3 |
| Video analizi · birleşim · yakın | 69,8 ± 4,6 | 50,0 ± 2,9 | 7,8 ± 2,4 | 39,1 ± 13,0 | 10,2 ± 2,4 | 0,3 ± 0,3 |
| Video analizi · temiz · uzak | 55,1 ± 3,2 | 8,9 ± 0,6 | 23,8 ± 3,9 | 24,5 ± 5,2 | 21,9 ± 2,0 | 0,1 ± 0,1 |
| Video analizi · kamera yatık 1° · uzak | 96,9 ± 1,2 | 12,9 ± 1,3 | 2,0 ± 1,0 | — | 15,1 ± 2,5 | 0,4 ± 0,4 |
| Video analizi · kamera yatık 3° · uzak | 97,4 ± 1,0 | 14,8 ± 1,5 | 1,6 ± 0,9 | — | 13,9 ± 2,5 | 0,3 ± 0,3 |
| Video analizi · kamera dik değil 10° · uzak | 88,6 ± 2,0 | 9,8 ± 1,2 | 4,3 ± 1,5 | 47,4 ± 13,4 | 20,0 ± 3,0 | 0,1 ± 0,2 |
| Video analizi · kamera dik değil 20° · uzak | 86,8 ± 1,7 | 10,9 ± 1,6 | 3,7 ± 1,3 | 25,4 ± 13,5 | 19,4 ± 2,6 | 0,4 ± 0,5 |
| Video analizi · zemin eğimli 1° · uzak | 97,2 ± 1,0 | 12,8 ± 1,4 | 1,5 ± 0,8 | — | 14,8 ± 2,3 | 0,3 ± 0,5 |
| Video analizi · zemin eğimli 3° · uzak | 97,0 ± 1,0 | 13,1 ± 1,4 | 1,6 ± 0,8 | — | 13,6 ± 2,0 | 0,2 ± 0,3 |
| Video analizi · titrek · uzak | 37,8 ± 3,1 | 28,4 ± 1,0 | 37,0 ± 3,4 | 31,8 ± 4,3 | 18,5 ± 1,7 | 0,1 ± 0,1 |
| Video analizi · bacak karışması, kesişmede · uzak | 51,9 ± 2,4 | 26,4 ± 2,7 | 19,3 ± 3,5 | 22,9 ± 5,3 | 21,2 ± 2,0 | 0,1 ± 0,1 |
| Video analizi · bacak karışması, ani · uzak | 53,4 ± 2,9 | 15,7 ± 1,0 | 23,9 ± 3,7 | 26,2 ± 5,4 | 20,9 ± 1,8 | 0,1 ± 0,1 |
| Video analizi · kayan eklem · uzak | 54,6 ± 3,1 | 9,8 ± 0,6 | 24,7 ± 3,9 | 24,7 ± 4,9 | 21,7 ± 2,0 | 0,1 ± 0,1 |
| Video analizi · birleşim · uzak | 83,2 ± 4,6 | 43,3 ± 3,8 | 6,0 ± 2,2 | 25,9 ± 10,5 | 17,0 ± 2,8 | 0,1 ± 0,1 |
| Video analizi · temiz · yakın · 120 fps | 35,1 ± 3,4 | 7,1 ± 0,6 | 40,5 ± 4,3 | 35,1 ± 4,2 | 11,4 ± 0,6 | 0,5 ± 0,3 |
| Video analizi · titrek · yakın · 120 fps | 30,9 ± 2,6 | 29,1 ± 1,1 | 42,6 ± 3,9 | 43,5 ± 5,0 | 10,2 ± 0,9 | 0,3 ± 0,3 |
| Video analizi · temiz · yakın · 60 fps | 0,1 ± 0,3 | 7,7 ± 0,8 | 28,0 ± 4,8 | 100,0 ± 1,0 | 11,0 ± 0,7 | 0,3 ± 0,3 |
| Video analizi · titrek · yakın · 60 fps | 11,3 ± 2,5 | 28,1 ± 1,2 | 30,1 ± 3,8 | 100,0 ± 0,9 | 10,4 ± 0,8 | 0,4 ± 0,3 |
| İlk dört adım · temiz · yakın | 67,1 ± 5,1 | 2,1 ± 0,8 | 30,8 ± 5,0 | 2,5 ± 2,5 | 37,9 ± 3,3 | 0,0 ± 0,1 |
| İlk dört adım · kamera yatık 1° · yakın | 82,0 ± 4,1 | 2,1 ± 1,2 | 10,7 ± 3,6 | 4,2 ± 5,5 | 36,8 ± 6,0 | 0,5 ± 0,5 |
| İlk dört adım · kamera yatık 3° · yakın | 97,0 ± 1,9 | 5,9 ± 2,4 | 0,7 ± 0,7 | — | 18,2 ± 7,4 | 2,6 ± 2,4 |
| İlk dört adım · kamera dik değil 10° · yakın | 89,9 ± 3,8 | 3,0 ± 1,9 | 4,2 ± 2,1 | — | 39,3 ± 8,8 | 0,5 ± 0,8 |
| İlk dört adım · kamera dik değil 20° · yakın | 99,2 ± 0,9 | 4,4 ± 2,7 | 0,0 ± 0,3 | — | 63,4 ± 10,9 | 0,3 ± 0,6 |
| İlk dört adım · zemin eğimli 1° · yakın | 80,0 ± 4,3 | 1,5 ± 1,0 | 12,6 ± 3,8 | 5,3 ± 5,8 | 39,6 ± 5,9 | 0,2 ± 0,3 |
| İlk dört adım · zemin eğimli 3° · yakın | 97,7 ± 1,8 | 2,7 ± 1,9 | 0,4 ± 0,6 | — | 18,4 ± 8,4 | 2,0 ± 2,2 |
| İlk dört adım · titrek · yakın | 67,2 ± 6,8 | 10,0 ± 2,4 | 10,1 ± 4,9 | 5,5 ± 6,0 | 59,6 ± 6,5 | 0,0 ± 0,2 |
| İlk dört adım · bacak karışması, kesişmede · yakın | 70,8 ± 5,2 | 3,2 ± 1,8 | 19,7 ± 4,3 | 2,3 ± 3,0 | 43,5 ± 5,1 | 0,0 ± 0,2 |
| İlk dört adım · bacak karışması, ani · yakın | 65,6 ± 4,7 | 3,1 ± 1,3 | 21,8 ± 4,6 | 5,6 ± 4,3 | 44,8 ± 4,6 | 0,3 ± 0,7 |
| İlk dört adım · kayan eklem · yakın | 67,0 ± 5,2 | 3,5 ± 1,0 | 30,7 ± 5,0 | 2,5 ± 2,5 | 37,5 ± 3,6 | 0,0 ± 0,1 |
| İlk dört adım · birleşim · yakın | 85,8 ± 3,7 | 21,5 ± 5,3 | 1,6 ± 1,2 | — | 53,6 ± 8,9 | 0,1 ± 0,3 |
| İlk dört adım · temiz · yakın · 120 fps | 56,6 ± 4,5 | 2,2 ± 0,9 | 41,6 ± 4,7 | 5,3 ± 3,0 | 37,7 ± 3,3 | 0,0 ± 0,1 |
| İlk dört adım · titrek · yakın · 120 fps | 59,6 ± 7,2 | 9,6 ± 2,1 | 16,9 ± 6,3 | 6,6 ± 5,5 | 54,8 ± 5,3 | 0,0 ± 0,1 |
| İlk dört adım · temiz · yakın · 60 fps | 0,8 ± 2,2 | 0,0 ± 0,1 | 28,2 ± 5,2 | 100,0 ± 1,2 | 100,0 ± 0,1 | 0,0 ± 0,1 |
| İlk dört adım · titrek · yakın · 60 fps | 23,1 ± 8,7 | 0,0 ± 0,1 | 17,7 ± 4,9 | 100,0 ± 1,9 | 100,0 ± 0,2 | 0,0 ± 0,1 |

## Olaylar, koşu başına

| Koşul | Uyarısız yanlış olay (koşu başına) | Eksik olay (koşu başına) | Fazla olay (koşu başına) | 2 kareden uzak (koşu başına) | Yanlış ayak (koşu başına) |
|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 4,94 ± 0,44 | 0,01 ± 0,03 | 0,13 ± 0,11 | 7,96 ± 0,55 | 0,00 ± 0,00 |
| Video analizi · kamera yatık 1° · yakın | 1,94 ± 0,39 | 6,96 ± 0,31 | 0,52 ± 0,18 | 2,77 ± 0,43 | 0,00 ± 0,00 |
| Video analizi · kamera yatık 3° · yakın | 1,36 ± 0,42 | 9,53 ± 0,44 | 0,32 ± 0,18 | 1,54 ± 0,43 | 0,00 ± 0,00 |
| Video analizi · kamera dik değil 10° · yakın | 1,34 ± 0,31 | 8,33 ± 0,39 | 0,47 ± 0,22 | 2,04 ± 0,33 | 0,00 ± 0,00 |
| Video analizi · kamera dik değil 20° · yakın | 0,49 ± 0,25 | 9,33 ± 0,62 | 0,17 ± 0,13 | 1,38 ± 0,37 | 0,00 ± 0,00 |
| Video analizi · zemin eğimli 1° · yakın | 1,81 ± 0,36 | 6,94 ± 0,30 | 0,49 ± 0,20 | 2,73 ± 0,40 | 0,00 ± 0,00 |
| Video analizi · zemin eğimli 3° · yakın | 1,28 ± 0,43 | 9,76 ± 0,45 | 0,30 ± 0,18 | 1,38 ± 0,43 | 0,00 ± 0,00 |
| Video analizi · titrek · yakın | 4,95 ± 0,59 | 1,39 ± 0,33 | 7,49 ± 0,99 | 5,65 ± 0,43 | 0,00 ± 0,00 |
| Video analizi · bacak karışması, kesişmede · yakın | 5,75 ± 0,46 | 0,55 ± 0,19 | 3,82 ± 0,30 | 4,52 ± 0,58 | 3,56 ± 0,65 |
| Video analizi · bacak karışması, ani · yakın | 4,88 ± 0,42 | 0,14 ± 0,10 | 2,79 ± 0,37 | 6,87 ± 0,52 | 1,04 ± 0,21 |
| Video analizi · kayan eklem · yakın | 4,92 ± 0,45 | 0,01 ± 0,03 | 0,14 ± 0,12 | 7,95 ± 0,56 | 0,00 ± 0,00 |
| Video analizi · birleşim · yakın | 2,95 ± 0,62 | 7,52 ± 0,67 | 3,79 ± 0,91 | 1,37 ± 0,37 | 1,46 ± 0,47 |
| Video analizi · temiz · uzak | 9,85 ± 0,57 | 0,00 ± 0,00 | 0,03 ± 0,06 | 13,59 ± 0,69 | 0,00 ± 0,00 |
| Video analizi · kamera yatık 1° · uzak | 3,39 ± 0,19 | 13,95 ± 0,21 | 0,05 ± 0,07 | 3,53 ± 0,18 | 0,00 ± 0,00 |
| Video analizi · kamera yatık 3° · uzak | 3,42 ± 0,20 | 14,25 ± 0,27 | 0,30 ± 0,13 | 3,31 ± 0,21 | 0,00 ± 0,00 |
| Video analizi · kamera dik değil 10° · uzak | 1,90 ± 0,27 | 14,32 ± 0,40 | 0,30 ± 0,15 | 2,91 ± 0,31 | 0,00 ± 0,00 |
| Video analizi · kamera dik değil 20° · uzak | 1,44 ± 0,27 | 14,61 ± 0,36 | 0,21 ± 0,15 | 2,99 ± 0,24 | 0,00 ± 0,00 |
| Video analizi · zemin eğimli 1° · uzak | 3,40 ± 0,18 | 13,97 ± 0,23 | 0,03 ± 0,05 | 3,60 ± 0,15 | 0,00 ± 0,00 |
| Video analizi · zemin eğimli 3° · uzak | 3,39 ± 0,21 | 14,20 ± 0,28 | 0,29 ± 0,13 | 3,35 ± 0,21 | 0,00 ± 0,00 |
| Video analizi · titrek · uzak | 6,96 ± 0,57 | 0,65 ± 0,30 | 2,27 ± 0,39 | 10,58 ± 0,62 | 0,00 ± 0,00 |
| Video analizi · bacak karışması, kesişmede · uzak | 11,04 ± 0,48 | 0,00 ± 0,00 | 3,42 ± 0,27 | 9,52 ± 0,98 | 4,87 ± 1,07 |
| Video analizi · bacak karışması, ani · uzak | 10,53 ± 0,60 | 0,01 ± 0,03 | 1,89 ± 0,40 | 12,36 ± 0,69 | 1,20 ± 0,20 |
| Video analizi · kayan eklem · uzak | 9,80 ± 0,57 | 0,01 ± 0,03 | 0,14 ± 0,13 | 13,42 ± 0,70 | 0,00 ± 0,00 |
| Video analizi · birleşim · uzak | 3,16 ± 0,73 | 13,18 ± 1,04 | 1,62 ± 0,57 | 2,50 ± 0,62 | 1,26 ± 0,55 |
| Video analizi · temiz · yakın · 120 fps | 3,97 ± 0,38 | 0,01 ± 0,03 | 0,03 ± 0,05 | 6,71 ± 0,51 | 0,00 ± 0,00 |
| Video analizi · titrek · yakın · 120 fps | 3,85 ± 0,46 | 1,19 ± 0,27 | 5,00 ± 0,84 | 5,30 ± 0,48 | 0,00 ± 0,00 |
| Video analizi · temiz · yakın · 60 fps | 0,00 ± 0,00 | 0,01 ± 0,03 | 0,04 ± 0,05 | 8,05 ± 0,55 | 0,00 ± 0,00 |
| Video analizi · titrek · yakın · 60 fps | 0,00 ± 0,00 | 1,48 ± 0,34 | 1,86 ± 0,55 | 6,35 ± 0,47 | 0,00 ± 0,00 |
| İlk dört adım · temiz · yakın | 6,03 ± 0,46 | 0,01 ± 0,03 | 0,00 ± 0,00 | 6,22 ± 0,45 | 0,00 ± 0,00 |
| İlk dört adım · kamera yatık 1° · yakın | 2,62 ± 0,56 | 4,76 ± 0,48 | 0,00 ± 0,00 | 2,60 ± 0,63 | 0,68 ± 0,48 |
| İlk dört adım · kamera yatık 3° · yakın | 1,75 ± 0,49 | 6,98 ± 0,49 | 0,00 ± 0,00 | 1,96 ± 0,50 | 0,00 ± 0,00 |
| İlk dört adım · kamera dik değil 10° · yakın | 2,28 ± 0,44 | 5,81 ± 0,31 | 0,00 ± 0,00 | 2,02 ± 0,35 | 0,79 ± 0,50 |
| İlk dört adım · kamera dik değil 20° · yakın | 1,90 ± 0,44 | 7,03 ± 0,46 | 0,00 ± 0,00 | 1,41 ± 0,41 | 0,56 ± 0,41 |
| İlk dört adım · zemin eğimli 1° · yakın | 2,37 ± 0,50 | 4,83 ± 0,45 | 0,00 ± 0,00 | 2,46 ± 0,57 | 0,58 ± 0,45 |
| İlk dört adım · zemin eğimli 3° · yakın | 1,58 ± 0,49 | 7,21 ± 0,49 | 0,00 ± 0,00 | 1,75 ± 0,50 | 0,00 ± 0,00 |
| İlk dört adım · titrek · yakın | 2,35 ± 0,54 | 3,70 ± 0,93 | 0,00 ± 0,00 | 2,25 ± 0,73 | 2,14 ± 0,89 |
| İlk dört adım · bacak karışması, kesişmede · yakın | 3,10 ± 0,58 | 3,27 ± 0,73 | 0,00 ± 0,00 | 3,90 ± 0,59 | 0,06 ± 0,17 |
| İlk dört adım · bacak karışması, ani · yakın | 3,78 ± 0,56 | 2,12 ± 0,64 | 0,00 ± 0,00 | 4,92 ± 0,55 | 0,00 ± 0,00 |
| İlk dört adım · kayan eklem · yakın | 6,02 ± 0,47 | 0,01 ± 0,03 | 0,00 ± 0,00 | 6,23 ± 0,45 | 0,00 ± 0,00 |
| İlk dört adım · birleşim · yakın | 1,83 ± 0,40 | 5,89 ± 0,53 | 0,00 ± 0,00 | 1,63 ± 0,56 | 1,34 ± 0,55 |
| İlk dört adım · temiz · yakın · 120 fps | 5,08 ± 0,41 | 0,01 ± 0,03 | 0,00 ± 0,00 | 5,25 ± 0,43 | 0,00 ± 0,00 |
| İlk dört adım · titrek · yakın · 120 fps | 2,98 ± 0,59 | 2,38 ± 0,86 | 0,00 ± 0,00 | 2,74 ± 0,74 | 2,36 ± 1,01 |
| İlk dört adım · temiz · yakın · 60 fps | 0,00 ± 0,00 | 0,07 ± 0,19 | 0,00 ± 0,00 | 6,39 ± 0,48 | 0,00 ± 0,00 |
| İlk dört adım · titrek · yakın · 60 fps | 0,00 ± 0,00 | 2,08 ± 0,78 | 0,00 ± 0,00 | 3,84 ± 0,75 | 1,49 ± 0,88 |

## Basış ve kalkış zamanı

| Koşul | Basış sapması (kare) | Basış mutlak hata (kare) | Kalkış sapması (kare) | Kalkış mutlak hata (kare) | Temas süresi sapması (ms) |
|---|---|---|---|---|---|
| Video analizi · temiz · yakın | -2,5 ± 0,2 | 2,5 ± 0,2 | 4,9 ± 0,2 | 5,0 ± 0,2 | 29,4 ± 2,3 |
| Video analizi · kamera yatık 1° · yakın | -1,4 ± 0,6 | 2,9 ± 0,5 | 3,4 ± 0,6 | 4,3 ± 0,5 | 1,5 ± 9,8 |
| Video analizi · kamera yatık 3° · yakın | -3,3 ± 0,7 | 3,7 ± 0,6 | 5,8 ± 1,1 | 6,4 ± 0,6 | 25,5 ± 16,7 |
| Video analizi · kamera dik değil 10° · yakın | -2,2 ± 0,8 | 3,1 ± 0,5 | 3,3 ± 1,1 | 4,9 ± 0,6 | 1,6 ± 16,4 |
| Video analizi · kamera dik değil 20° · yakın | -2,7 ± 0,6 | 2,9 ± 0,6 | 5,5 ± 0,5 | 5,5 ± 0,5 | 29,2 ± 7,7 |
| Video analizi · zemin eğimli 1° · yakın | -1,4 ± 0,6 | 2,8 ± 0,5 | 3,1 ± 0,7 | 4,3 ± 0,5 | 5,3 ± 8,3 |
| Video analizi · zemin eğimli 3° · yakın | -3,6 ± 0,7 | 3,8 ± 0,6 | 5,6 ± 1,2 | 6,3 ± 0,6 | 27,9 ± 17,0 |
| Video analizi · titrek · yakın | -0,1 ± 0,5 | 2,7 ± 0,3 | 2,1 ± 0,5 | 4,2 ± 0,3 | -35,0 ± 7,1 |
| Video analizi · bacak karışması, kesişmede · yakın | -1,7 ± 0,3 | 2,5 ± 0,2 | 4,1 ± 0,4 | 4,7 ± 0,3 | -16,7 ± 4,8 |
| Video analizi · bacak karışması, ani · yakın | -2,1 ± 0,3 | 2,5 ± 0,3 | 4,3 ± 0,3 | 4,8 ± 0,2 | 0,1 ± 4,7 |
| Video analizi · kayan eklem · yakın | -2,3 ± 0,3 | 2,5 ± 0,2 | 4,8 ± 0,3 | 4,9 ± 0,2 | 28,4 ± 2,3 |
| Video analizi · birleşim · yakın | -1,0 ± 0,9 | 3,5 ± 0,6 | 2,5 ± 1,1 | 5,1 ± 0,7 | -50,4 ± 15,3 |
| Video analizi · temiz · uzak | -2,7 ± 0,2 | 2,7 ± 0,2 | 5,4 ± 0,2 | 5,4 ± 0,2 | 33,4 ± 1,4 |
| Video analizi · kamera yatık 1° · uzak | -4,0 ± 0,4 | 4,0 ± 0,4 | 6,4 ± 0,3 | 6,4 ± 0,3 | 42,0 ± 3,1 |
| Video analizi · kamera yatık 3° · uzak | -4,0 ± 0,5 | 4,0 ± 0,5 | 6,4 ± 0,4 | 6,4 ± 0,4 | 42,8 ± 2,7 |
| Video analizi · kamera dik değil 10° · uzak | -3,0 ± 0,6 | 3,6 ± 0,5 | 5,0 ± 0,6 | 5,5 ± 0,4 | 28,4 ± 6,8 |
| Video analizi · kamera dik değil 20° · uzak | -3,1 ± 0,5 | 3,4 ± 0,5 | 5,6 ± 0,5 | 5,8 ± 0,4 | 34,9 ± 3,5 |
| Video analizi · zemin eğimli 1° · uzak | -4,0 ± 0,3 | 4,0 ± 0,3 | 6,4 ± 0,3 | 6,4 ± 0,3 | 42,5 ± 2,0 |
| Video analizi · zemin eğimli 3° · uzak | -4,0 ± 0,4 | 4,0 ± 0,4 | 6,4 ± 0,3 | 6,4 ± 0,3 | 42,5 ± 2,3 |
| Video analizi · titrek · uzak | -1,1 ± 0,3 | 2,6 ± 0,3 | 3,5 ± 0,3 | 4,5 ± 0,3 | 2,2 ± 3,5 |
| Video analizi · bacak karışması, kesişmede · uzak | -2,6 ± 0,2 | 2,7 ± 0,2 | 5,2 ± 0,2 | 5,3 ± 0,2 | 15,5 ± 1,9 |
| Video analizi · bacak karışması, ani · uzak | -2,6 ± 0,2 | 2,7 ± 0,2 | 5,0 ± 0,2 | 5,2 ± 0,2 | 22,4 ± 2,7 |
| Video analizi · kayan eklem · uzak | -2,6 ± 0,2 | 2,7 ± 0,2 | 5,2 ± 0,3 | 5,3 ± 0,2 | 32,3 ± 1,4 |
| Video analizi · birleşim · uzak | -2,1 ± 0,7 | 3,5 ± 0,5 | 4,1 ± 0,8 | 5,0 ± 0,5 | 1,3 ± 10,7 |
| Video analizi · temiz · yakın · 120 fps | -1,2 ± 0,1 | 1,3 ± 0,1 | 2,4 ± 0,1 | 2,4 ± 0,1 | 30,3 ± 1,5 |
| Video analizi · titrek · yakın · 120 fps | -0,1 ± 0,2 | 1,5 ± 0,2 | 1,0 ± 0,3 | 2,1 ± 0,2 | -23,8 ± 7,5 |
| Video analizi · temiz · yakın · 60 fps | -0,5 ± 0,1 | 0,6 ± 0,1 | 1,1 ± 0,1 | 1,1 ± 0,1 | — |
| Video analizi · titrek · yakın · 60 fps | 0,0 ± 0,1 | 0,7 ± 0,1 | 0,5 ± 0,2 | 1,0 ± 0,1 | — |
| İlk dört adım · temiz · yakın | -2,5 ± 0,2 | 2,5 ± 0,2 | 5,0 ± 0,2 | 5,0 ± 0,2 | — |
| İlk dört adım · kamera yatık 1° · yakın | -0,5 ± 0,8 | 1,9 ± 0,5 | 2,6 ± 0,7 | 3,2 ± 0,4 | — |
| İlk dört adım · kamera yatık 3° · yakın | — | — | — | — | — |
| İlk dört adım · kamera dik değil 10° · yakın | — | — | — | — | — |
| İlk dört adım · kamera dik değil 20° · yakın | — | — | — | — | — |
| İlk dört adım · zemin eğimli 1° · yakın | -0,3 ± 0,7 | 1,7 ± 0,5 | 2,6 ± 0,7 | 3,4 ± 0,5 | — |
| İlk dört adım · zemin eğimli 3° · yakın | — | — | — | — | — |
| İlk dört adım · titrek · yakın | 0,0 ± 1,1 | 2,7 ± 0,6 | 0,1 ± 1,8 | 5,3 ± 1,1 | — |
| İlk dört adım · bacak karışması, kesişmede · yakın | -1,9 ± 0,3 | 2,3 ± 0,2 | 4,0 ± 0,5 | 4,4 ± 0,3 | — |
| İlk dört adım · bacak karışması, ani · yakın | -2,2 ± 0,4 | 2,5 ± 0,3 | 3,9 ± 0,5 | 4,7 ± 0,3 | — |
| İlk dört adım · kayan eklem · yakın | -2,4 ± 0,3 | 2,5 ± 0,2 | 4,8 ± 0,3 | 4,9 ± 0,2 | — |
| İlk dört adım · birleşim · yakın | — | — | — | — | — |
| İlk dört adım · temiz · yakın · 120 fps | -1,2 ± 0,1 | 1,3 ± 0,1 | 2,4 ± 0,1 | 2,4 ± 0,1 | — |
| İlk dört adım · titrek · yakın · 120 fps | -0,3 ± 0,3 | 1,4 ± 0,3 | 0,6 ± 0,6 | 2,3 ± 0,3 | — |
| İlk dört adım · temiz · yakın · 60 fps | -0,5 ± 0,1 | 0,6 ± 0,1 | 1,1 ± 0,1 | 1,1 ± 0,1 | — |
| İlk dört adım · titrek · yakın · 60 fps | 0,0 ± 0,2 | 0,8 ± 0,1 | 0,4 ± 0,2 | 1,0 ± 0,1 | — |

## Uyarısız yanlış açı, ters bacak, kayan nokta

| Koşul | Uyarısız yanlış açı (koşu başına) | Uyarısız ters bacak (karelerin %’si) | Uyarısız kayan nokta (kayanların %’si) |
|---|---|---|---|
| Video analizi · temiz · yakın | 11,6 ± 1,2 | 0,0 ± 0,0 | — |
| Video analizi · kamera yatık 1° · yakın | 4,8 ± 0,8 | 0,0 ± 0,0 | — |
| Video analizi · kamera yatık 3° · yakın | 3,4 ± 1,1 | 0,0 ± 0,0 | — |
| Video analizi · kamera dik değil 10° · yakın | 3,8 ± 0,8 | 0,0 ± 0,0 | — |
| Video analizi · kamera dik değil 20° · yakın | 2,7 ± 0,8 | 0,0 ± 0,0 | — |
| Video analizi · zemin eğimli 1° · yakın | 4,6 ± 0,9 | 0,0 ± 0,0 | — |
| Video analizi · zemin eğimli 3° · yakın | 2,2 ± 0,9 | 0,0 ± 0,0 | — |
| Video analizi · titrek · yakın | 53,9 ± 3,3 | 0,0 ± 0,0 | — |
| Video analizi · bacak karışması, kesişmede · yakın | 61,0 ± 5,7 | 36,2 ± 6,0 | — |
| Video analizi · bacak karışması, ani · yakın | 36,5 ± 3,8 | 10,7 ± 1,4 | — |
| Video analizi · kayan eklem · yakın | 13,9 ± 1,3 | 0,0 ± 0,0 | 93,2 ± 4,1 |
| Video analizi · birleşim · yakın | 40,6 ± 7,6 | 36,0 ± 5,7 | 97,6 ± 3,0 |
| Video analizi · temiz · uzak | 21,3 ± 1,4 | 0,0 ± 0,0 | — |
| Video analizi · kamera yatık 1° · uzak | 6,8 ± 0,8 | 0,0 ± 0,0 | — |
| Video analizi · kamera yatık 3° · uzak | 7,1 ± 0,7 | 0,0 ± 0,0 | — |
| Video analizi · kamera dik değil 10° · uzak | 5,2 ± 0,9 | 0,0 ± 0,0 | — |
| Video analizi · kamera dik değil 20° · uzak | 5,6 ± 0,9 | 0,0 ± 0,0 | — |
| Video analizi · zemin eğimli 1° · uzak | 6,6 ± 0,8 | 0,0 ± 0,0 | — |
| Video analizi · zemin eğimli 3° · uzak | 6,4 ± 0,7 | 0,0 ± 0,0 | — |
| Video analizi · titrek · uzak | 68,3 ± 2,9 | 0,0 ± 0,0 | — |
| Video analizi · bacak karışması, kesişmede · uzak | 75,1 ± 7,2 | 24,9 ± 5,3 | — |
| Video analizi · bacak karışması, ani · uzak | 41,5 ± 3,4 | 5,9 ± 0,8 | — |
| Video analizi · kayan eklem · uzak | 23,5 ± 1,5 | 0,0 ± 0,0 | 97,1 ± 2,6 |
| Video analizi · birleşim · uzak | 36,0 ± 8,8 | 23,4 ± 4,9 | 95,1 ± 4,1 |
| Video analizi · temiz · yakın · 120 fps | 10,6 ± 0,9 | 0,0 ± 0,0 | — |
| Video analizi · titrek · yakın · 120 fps | 48,4 ± 2,8 | 0,0 ± 0,0 | — |
| Video analizi · temiz · yakın · 60 fps | 11,5 ± 1,1 | 0,0 ± 0,0 | — |
| Video analizi · titrek · yakın · 60 fps | 40,2 ± 2,3 | 0,0 ± 0,0 | — |
| İlk dört adım · temiz · yakın | 0,6 ± 0,2 | — | — |
| İlk dört adım · kamera yatık 1° · yakın | 0,3 ± 0,2 | — | — |
| İlk dört adım · kamera yatık 3° · yakın | 0,4 ± 0,2 | — | — |
| İlk dört adım · kamera dik değil 10° · yakın | 0,3 ± 0,2 | — | — |
| İlk dört adım · kamera dik değil 20° · yakın | 0,3 ± 0,2 | — | — |
| İlk dört adım · zemin eğimli 1° · yakın | 0,2 ± 0,1 | — | — |
| İlk dört adım · zemin eğimli 3° · yakın | 0,2 ± 0,1 | — | — |
| İlk dört adım · titrek · yakın | 1,7 ± 0,5 | — | — |
| İlk dört adım · bacak karışması, kesişmede · yakın | 0,6 ± 0,3 | — | — |
| İlk dört adım · bacak karışması, ani · yakın | 0,7 ± 0,3 | — | — |
| İlk dört adım · kayan eklem · yakın | 1,0 ± 0,3 | — | — |
| İlk dört adım · birleşim · yakın | 2,3 ± 0,7 | — | — |
| İlk dört adım · temiz · yakın · 120 fps | 0,6 ± 0,3 | — | — |
| İlk dört adım · titrek · yakın · 120 fps | 2,0 ± 0,5 | — | — |
| İlk dört adım · temiz · yakın · 60 fps | 0,0 ± 0,0 | — | — |
| İlk dört adım · titrek · yakın · 60 fps | 0,0 ± 0,0 | — | — |

## Açı hatası (°): ortalama mutlak hata / sistematik sapma

| Koşul | Ayak bileği açısı | Diz açısı | Kalça açısı | Gövde eğimi | Tibia eğimi | Omuz açısı | Dirsek açısı | Uyluk açıklığı |
|---|---|---|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 3,2 / -0,2 | 1,9 / -0,0 | 2,7 / -0,1 | 0,9 / 0,1 | 1,2 / 0,0 | 4,1 / 0,1 | 3,5 / -0,0 | — / — |
| Video analizi · kamera yatık 1° · yakın | 3,2 / 0,2 | 1,9 / 0,0 | 2,9 / -0,2 | 1,3 / 0,3 | 1,4 / 0,1 | 4,5 / 0,3 | 3,6 / 0,0 | — / — |
| Video analizi · kamera yatık 3° · yakın | 3,3 / 0,0 | 1,9 / -0,1 | 3,5 / -0,3 | 3,3 / 2,5 | 3,1 / 2,3 | 6,6 / 0,6 | 4,7 / 0,2 | — / — |
| Video analizi · kamera dik değil 10° · yakın | 3,4 / -1,4 | 2,4 / -1,2 | 2,8 / -1,4 | 1,3 / 1,0 | 1,5 / 0,9 | 3,1 / 0,4 | 3,1 / -0,8 | — / — |
| Video analizi · kamera dik değil 20° · yakın | 3,8 / -1,9 | 3,0 / -2,0 | 2,7 / -1,4 | 1,5 / 1,2 | 2,3 / 2,1 | 2,4 / 0,4 | 3,5 / -0,9 | — / — |
| Video analizi · zemin eğimli 1° · yakın | 3,2 / 0,0 | 1,9 / 0,0 | 2,8 / -0,1 | 0,8 / 0,1 | 1,1 / 0,0 | 4,3 / 0,1 | 3,6 / 0,0 | — / — |
| Video analizi · zemin eğimli 3° · yakın | 3,2 / -0,1 | 1,9 / 0,0 | 3,3 / -0,2 | 0,8 / 0,2 | 1,2 / -0,0 | 6,6 / 0,3 | 4,8 / 0,2 | — / — |
| Video analizi · titrek · yakın | 7,6 / -0,1 | 4,7 / -0,2 | 5,3 / -0,3 | 2,1 / 0,2 | 2,8 / 0,0 | 5,5 / 0,5 | 6,5 / -0,3 | — / — |
| Video analizi · bacak karışması, kesişmede · yakın | 5,8 / -0,1 | 20,4 / 0,0 | 19,3 / -0,4 | 0,9 / 0,1 | 13,1 / 0,0 | 5,4 / 1,1 | 3,4 / 0,0 | — / — |
| Video analizi · bacak karışması, ani · yakın | 4,3 / -0,1 | 10,1 / -0,1 | 10,6 / -0,2 | 0,8 / 0,1 | 6,3 / 0,0 | 4,6 / 0,6 | 3,4 / 0,0 | — / — |
| Video analizi · kayan eklem · yakın | 3,7 / -0,3 | 2,3 / -0,1 | 3,0 / -0,1 | 1,0 / 0,1 | 1,4 / 0,1 | 4,2 / 0,1 | 3,5 / -0,0 | — / — |
| Video analizi · birleşim · yakın | 10,3 / 1,2 | 20,8 / 0,1 | 19,5 / -0,7 | 3,1 / -0,1 | 13,9 / -0,1 | 7,2 / 1,6 | 7,2 / 0,5 | — / — |
| Video analizi · temiz · uzak | 3,1 / -0,2 | 2,0 / -0,1 | 3,4 / 0,1 | 0,9 / 0,0 | 1,2 / 0,1 | 5,9 / 0,5 | 4,1 / -0,0 | — / — |
| Video analizi · kamera yatık 1° · uzak | 3,1 / 0,1 | 2,0 / -0,0 | 4,5 / 0,0 | 1,3 / 0,0 | 1,5 / 0,0 | 9,0 / 0,4 | 5,4 / -0,1 | — / — |
| Video analizi · kamera yatık 3° · uzak | 3,1 / 0,1 | 1,9 / 0,1 | 4,6 / 0,1 | 3,1 / -0,2 | 3,0 / -0,3 | 9,1 / 0,7 | 5,4 / -0,1 | — / — |
| Video analizi · kamera dik değil 10° · uzak | 3,5 / -1,4 | 2,4 / -1,0 | 3,2 / -1,4 | 1,0 / 0,6 | 1,5 / 1,0 | 4,5 / 1,1 | 3,7 / -0,2 | — / — |
| Video analizi · kamera dik değil 20° · uzak | 3,8 / -2,3 | 2,8 / -1,4 | 3,1 / -1,9 | 1,1 / 0,8 | 1,8 / 1,4 | 2,6 / 1,1 | 3,9 / -0,4 | — / — |
| Video analizi · zemin eğimli 1° · uzak | 3,1 / -0,1 | 1,9 / -0,1 | 4,5 / -0,0 | 0,8 / 0,0 | 1,2 / 0,1 | 9,0 / 0,5 | 5,4 / -0,2 | — / — |
| Video analizi · zemin eğimli 3° · uzak | 3,0 / -0,2 | 1,9 / -0,1 | 4,5 / 0,0 | 0,8 / 0,0 | 1,2 / 0,1 | 9,1 / 0,8 | 5,4 / -0,1 | — / — |
| Video analizi · titrek · uzak | 7,7 / -0,1 | 4,8 / -0,2 | 5,6 / -0,3 | 2,1 / 0,1 | 2,8 / 0,1 | 6,8 / 0,8 | 6,8 / -0,2 | — / — |
| Video analizi · bacak karışması, kesişmede · uzak | 8,2 / -0,2 | 21,2 / -0,1 | 11,5 / -0,5 | 0,9 / 0,0 | 14,7 / 0,1 | 7,4 / 1,7 | 4,0 / -0,0 | — / — |
| Video analizi · bacak karışması, ani · uzak | 4,9 / -0,2 | 8,4 / -0,1 | 6,1 / 0,1 | 0,9 / 0,0 | 5,6 / 0,1 | 6,4 / 1,0 | 4,1 / 0,0 | — / — |
| Video analizi · kayan eklem · uzak | 3,4 / -0,1 | 2,3 / -0,1 | 3,6 / 0,0 | 0,9 / 0,0 | 1,3 / 0,1 | 5,9 / 0,5 | 4,1 / -0,0 | — / — |
| Video analizi · birleşim · uzak | 11,6 / 1,4 | 23,0 / 0,5 | 13,2 / -0,4 | 2,7 / -0,0 | 15,1 / -0,2 | 9,9 / 1,8 | 7,8 / -0,4 | — / — |
| Video analizi · temiz · yakın · 120 fps | 3,1 / -0,1 | 1,9 / -0,3 | 2,7 / -0,2 | 0,9 / 0,1 | 1,2 / 0,2 | 4,2 / 0,1 | 3,6 / 0,0 | — / — |
| Video analizi · titrek · yakın · 120 fps | 7,5 / 0,3 | 4,6 / -0,4 | 5,2 / -0,6 | 2,1 / 0,2 | 2,8 / 0,1 | 5,5 / 0,3 | 6,5 / -0,2 | — / — |
| Video analizi · temiz · yakın · 60 fps | 3,1 / -0,2 | 2,1 / -0,6 | 2,7 / -0,1 | 0,8 / 0,0 | 1,3 / 0,4 | 4,2 / -0,1 | 3,6 / 0,1 | — / — |
| Video analizi · titrek · yakın · 60 fps | 7,3 / 0,2 | 4,5 / -0,2 | 5,1 / -0,2 | 2,0 / 0,0 | 2,6 / 0,1 | 5,4 / 0,1 | 6,4 / 0,2 | — / — |
| İlk dört adım · temiz · yakın | — / — | 1,9 / -0,1 | 2,7 / -0,2 | 0,9 / 0,0 | 1,1 / 0,0 | — / — | — / — | 2,1 / -0,2 |
| İlk dört adım · kamera yatık 1° · yakın | — / — | 1,9 / 0,0 | 2,9 / 0,2 | 1,3 / 0,2 | 1,4 / 0,1 | — / — | — / — | 1,9 / -0,1 |
| İlk dört adım · kamera yatık 3° · yakın | — / — | 2,0 / -0,0 | 4,0 / -0,1 | 3,3 / 2,6 | 3,2 / 2,5 | — / — | — / — | 1,9 / -0,4 |
| İlk dört adım · kamera dik değil 10° · yakın | — / — | 2,5 / -1,3 | 2,7 / -0,9 | 1,3 / 1,0 | 1,5 / 0,8 | — / — | — / — | 2,4 / 1,5 |
| İlk dört adım · kamera dik değil 20° · yakın | — / — | 2,9 / -2,0 | 2,0 / -1,2 | 1,6 / 1,3 | 2,0 / 1,6 | — / — | — / — | 3,2 / 2,8 |
| İlk dört adım · zemin eğimli 1° · yakın | — / — | 1,9 / -0,0 | 2,7 / 0,1 | 0,8 / 0,1 | 1,1 / 0,1 | — / — | — / — | 1,9 / -0,1 |
| İlk dört adım · zemin eğimli 3° · yakın | — / — | 1,9 / 0,0 | 3,3 / 0,4 | 0,8 / 0,2 | 1,3 / 0,2 | — / — | — / — | 1,8 / -0,3 |
| İlk dört adım · titrek · yakın | — / — | 5,0 / -0,2 | 5,6 / -0,9 | 2,1 / 0,1 | 2,9 / 0,1 | — / — | — / — | 4,7 / 0,1 |
| İlk dört adım · bacak karışması, kesişmede · yakın | — / — | 5,7 / 1,6 | 6,3 / 2,8 | 0,9 / -0,0 | 2,6 / -1,6 | — / — | — / — | 3,2 / -1,7 |
| İlk dört adım · bacak karışması, ani · yakın | — / — | 6,8 / 2,9 | 8,4 / 2,7 | 0,9 / -0,0 | 2,3 / -0,5 | — / — | — / — | 5,6 / -4,2 |
| İlk dört adım · kayan eklem · yakın | — / — | 2,6 / -0,0 | 3,1 / -0,3 | 1,0 / 0,0 | 1,5 / 0,1 | — / — | — / — | 2,4 / -0,2 |
| İlk dört adım · birleşim · yakın | — / — | 16,0 / 9,9 | 17,3 / 12,4 | 3,6 / -0,1 | 13,4 / -10,3 | — / — | — / — | 5,7 / -0,7 |
| İlk dört adım · temiz · yakın · 120 fps | — / — | 2,0 / -0,6 | 2,6 / -0,5 | 0,9 / -0,0 | 1,2 / 0,3 | — / — | — / — | 2,2 / -0,7 |
| İlk dört adım · titrek · yakın · 120 fps | — / — | 4,8 / -0,5 | 5,2 / -1,2 | 2,0 / 0,1 | 2,8 / 0,4 | — / — | — / — | 4,8 / -0,2 |
| İlk dört adım · temiz · yakın · 60 fps | — / — | 2,5 / -1,8 | 2,5 / -0,6 | 0,8 / 0,0 | 1,5 / 1,1 | — / — | — / — | 2,5 / -1,9 |
| İlk dört adım · titrek · yakın · 60 fps | — / — | 4,9 / -1,2 | 5,2 / -1,4 | 2,0 / -0,0 | 2,7 / 0,3 | — / — | — / — | 5,0 / -1,8 |

## Uyarısız yanlış açı, türe ve tarafa göre (koşu başına, sol / sağ)

| Koşul | Ayak bileği açısı | Diz açısı | Kalça açısı | Gövde eğimi | Tibia eğimi | Omuz açısı | Dirsek açısı | Uyluk açıklığı |
|---|---|---|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 3,30 / 3,46 | 0,51 / 0,59 | 1,70 / 1,85 | 0,00 | 0,04 / 0,10 | 5,09 / 4,74 | 4,31 / 3,97 | 0,00 |
| Video analizi · kamera yatık 1° · yakın | 1,35 / 1,31 | 0,21 / 0,25 | 0,82 / 0,86 | 0,00 | 0,00 / 0,04 | 2,50 / 2,27 | 1,92 / 1,67 | 0,00 |
| Video analizi · kamera yatık 3° · yakın | 0,70 / 0,63 | 0,10 / 0,18 | 0,54 / 0,69 | 0,08 | 0,22 / 0,27 | 1,83 / 1,81 | 1,23 / 1,12 | 0,00 |
| Video analizi · kamera dik değil 10° · yakın | 1,09 / 1,02 | 0,24 / 0,32 | 0,49 / 0,58 | 0,00 | 0,02 / 0,02 | 0,84 / 0,83 | 0,81 / 1,03 | 0,00 |
| Video analizi · kamera dik değil 20° · yakın | 0,78 / 0,73 | 0,22 / 0,35 | 0,22 / 0,25 | 0,00 | 0,07 / 0,09 | 0,19 / 0,21 | 0,54 / 0,67 | 0,00 |
| Video analizi · zemin eğimli 1° · yakın | 1,39 / 1,37 | 0,15 / 0,32 | 0,67 / 0,72 | 0,00 | 0,01 / 0,01 | 2,36 / 2,09 | 1,83 / 1,84 | 0,00 |
| Video analizi · zemin eğimli 3° · yakın | 0,51 / 0,47 | 0,06 / 0,16 | 0,40 / 0,57 | 0,00 | 0,00 / 0,00 | 1,60 / 1,54 | 1,09 / 1,12 | 0,00 |
| Video analizi · titrek · yakın | 11,04 / 11,42 | 5,99 / 5,47 | 6,41 / 6,86 | 0,78 | 2,98 / 2,90 | 7,88 / 7,95 | 10,45 / 10,32 | 0,00 |
| Video analizi · bacak karışması, kesişmede · yakın | 8,26 / 8,24 | 6,79 / 6,94 | 7,67 / 7,97 | 0,00 | 7,54 / 7,56 | 8,75 / 8,02 | 4,98 / 5,01 | 0,00 |
| Video analizi · bacak karışması, ani · yakın | 5,96 / 6,07 | 3,68 / 3,78 | 4,86 / 5,05 | 0,00 | 3,53 / 3,62 | 7,21 / 6,62 | 4,97 / 4,70 | 0,00 |
| Video analizi · kayan eklem · yakın | 3,64 / 3,82 | 0,82 / 0,91 | 1,95 / 2,05 | 0,11 | 0,21 / 0,40 | 5,14 / 4,84 | 4,28 / 3,97 | 0,00 |
| Video analizi · birleşim · yakın | 6,03 / 5,47 | 4,48 / 4,57 | 4,70 / 5,10 | 1,40 | 4,61 / 4,25 | 4,77 / 4,46 | 5,02 / 5,15 | 0,00 |
| Video analizi · temiz · uzak | 3,93 / 4,12 | 0,93 / 1,02 | 5,42 / 5,71 | 0,04 | 0,09 / 0,05 | 13,87 / 13,49 | 8,51 / 8,80 | 0,00 |
| Video analizi · kamera yatık 1° · uzak | 0,86 / 0,95 | 0,19 / 0,23 | 2,27 / 2,18 | 0,02 | 0,02 / 0,03 | 5,29 / 5,20 | 2,84 / 2,92 | 0,00 |
| Video analizi · kamera yatık 3° · uzak | 0,79 / 0,85 | 0,21 / 0,17 | 2,17 / 2,01 | 0,14 | 0,40 / 0,36 | 4,89 / 4,90 | 2,75 / 2,71 | 0,00 |
| Video analizi · kamera dik değil 10° · uzak | 1,06 / 1,28 | 0,26 / 0,41 | 0,93 / 1,09 | 0,01 | 0,07 / 0,06 | 2,08 / 2,06 | 1,63 / 1,57 | 0,00 |
| Video analizi · kamera dik değil 20° · uzak | 1,20 / 1,39 | 0,53 / 0,52 | 0,77 / 0,84 | 0,04 | 0,17 / 0,11 | 0,57 / 0,68 | 1,49 / 1,55 | 0,00 |
| Video analizi · zemin eğimli 1° · uzak | 0,80 / 0,97 | 0,18 / 0,20 | 2,00 / 2,40 | 0,03 | 0,01 / 0,01 | 5,21 / 5,28 | 2,80 / 3,00 | 0,00 |
| Video analizi · zemin eğimli 3° · uzak | 0,76 / 0,90 | 0,19 / 0,23 | 1,99 / 2,26 | 0,03 | 0,01 / 0,01 | 4,92 / 5,04 | 2,61 / 2,78 | 0,00 |
| Video analizi · titrek · uzak | 12,73 / 13,16 | 7,20 / 7,35 | 9,82 / 10,09 | 1,09 | 3,30 / 3,52 | 13,65 / 13,23 | 14,52 / 14,79 | 0,00 |
| Video analizi · bacak karışması, kesişmede · uzak | 10,60 / 10,86 | 7,10 / 7,15 | 12,51 / 12,48 | 0,04 | 7,15 / 7,21 | 18,43 / 17,97 | 9,98 / 10,07 | 0,00 |
| Video analizi · bacak karışması, ani · uzak | 6,76 / 6,68 | 3,30 / 3,52 | 7,76 / 8,01 | 0,03 | 2,76 / 2,71 | 15,95 / 15,50 | 9,40 / 9,66 | 0,00 |
| Video analizi · kayan eklem · uzak | 4,24 / 4,37 | 1,29 / 1,35 | 5,65 / 5,87 | 0,14 | 0,31 / 0,29 | 13,89 / 13,51 | 8,56 / 8,73 | 0,00 |
| Video analizi · birleşim · uzak | 5,28 / 5,01 | 3,89 / 3,91 | 5,28 / 4,88 | 0,86 | 3,42 / 3,42 | 6,17 / 5,71 | 5,87 / 5,23 | 0,00 |
| Video analizi · temiz · yakın · 120 fps | 2,88 / 3,33 | 0,49 / 0,57 | 1,64 / 1,55 | 0,02 | 0,06 / 0,07 | 5,31 / 5,04 | 3,88 / 4,38 | 0,00 |
| Video analizi · titrek · yakın · 120 fps | 10,46 / 10,62 | 4,93 / 5,11 | 5,54 / 5,80 | 0,62 | 2,52 / 2,82 | 7,15 / 7,03 | 9,19 / 9,75 | 0,00 |
| Video analizi · temiz · yakın · 60 fps | 2,87 / 3,20 | 0,92 / 0,77 | 1,80 / 1,84 | 0,00 | 0,02 / 0,10 | 5,11 / 4,95 | 4,23 / 4,07 | 0,00 |
| Video analizi · titrek · yakın · 60 fps | 8,56 / 8,89 | 4,20 / 4,34 | 4,70 / 5,03 | 0,37 | 1,92 / 2,15 | 6,29 / 5,86 | 8,21 / 8,01 | 0,00 |
| İlk dört adım · temiz · yakın | 0,00 / 0,00 | 0,10 / 0,17 | 0,09 / 0,11 | 0,00 | 0,00 / 0,01 | 0,00 / 0,00 | 0,00 / 0,00 | 0,11 |
| İlk dört adım · kamera yatık 1° · yakın | 0,00 / 0,00 | 0,03 / 0,08 | 0,07 / 0,08 | 0,00 | 0,00 / 0,02 | 0,00 / 0,00 | 0,00 / 0,00 | 0,03 |
| İlk dört adım · kamera yatık 3° · yakın | 0,00 / 0,00 | 0,02 / 0,05 | 0,11 / 0,07 | 0,04 | 0,03 / 0,05 | 0,00 / 0,00 | 0,00 / 0,00 | 0,02 |
| İlk dört adım · kamera dik değil 10° · yakın | 0,00 / 0,00 | 0,07 / 0,11 | 0,03 / 0,04 | 0,00 | 0,01 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,07 |
| İlk dört adım · kamera dik değil 20° · yakın | 0,00 / 0,00 | 0,08 / 0,14 | 0,01 / 0,00 | 0,00 | 0,01 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,05 |
| İlk dört adım · zemin eğimli 1° · yakın | 0,00 / 0,00 | 0,02 / 0,07 | 0,03 / 0,06 | 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,03 |
| İlk dört adım · zemin eğimli 3° · yakın | 0,00 / 0,00 | 0,01 / 0,03 | 0,04 / 0,06 | 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,02 |
| İlk dört adım · titrek · yakın | 0,00 / 0,00 | 0,44 / 0,45 | 0,13 / 0,13 | 0,09 | 0,10 / 0,12 | 0,00 / 0,00 | 0,00 / 0,00 | 0,24 |
| İlk dört adım · bacak karışması, kesişmede · yakın | 0,00 / 0,00 | 0,13 / 0,15 | 0,08 / 0,10 | 0,00 | 0,02 / 0,04 | 0,00 / 0,00 | 0,00 / 0,00 | 0,10 |
| İlk dört adım · bacak karışması, ani · yakın | 0,00 / 0,00 | 0,15 / 0,20 | 0,11 / 0,12 | 0,00 | 0,02 / 0,04 | 0,00 / 0,00 | 0,00 / 0,00 | 0,07 |
| İlk dört adım · kayan eklem · yakın | 0,00 / 0,00 | 0,20 / 0,23 | 0,12 / 0,12 | 0,07 | 0,03 / 0,06 | 0,00 / 0,00 | 0,00 / 0,00 | 0,15 |
| İlk dört adım · birleşim · yakın | 0,00 / 0,00 | 0,35 / 0,45 | 0,18 / 0,18 | 0,40 | 0,23 / 0,21 | 0,00 / 0,00 | 0,00 / 0,00 | 0,27 |
| İlk dört adım · temiz · yakın · 120 fps | 0,00 / 0,00 | 0,18 / 0,11 | 0,08 / 0,13 | 0,00 | 0,01 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,11 |
| İlk dört adım · titrek · yakın · 120 fps | 0,00 / 0,00 | 0,49 / 0,43 | 0,12 / 0,15 | 0,12 | 0,12 / 0,09 | 0,00 / 0,00 | 0,00 / 0,00 | 0,51 |
| İlk dört adım · temiz · yakın · 60 fps | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 |
| İlk dört adım · titrek · yakın · 60 fps | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 / 0,00 | 0,00 |

## Uyarısız yanlış nokta, ekleme göre (bütün karelerin %’si: toplam · sol / sağ · kameraya yakın / uzak bacak)

| Koşul | Kalça | Diz | Ayak bileği | Topuk | Ayak ucu |
|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 0,8 · 1,0 / 0,6 · 0,0 / 1,6 | 0,1 · 0,1 / 0,2 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 |
| Video analizi · kamera yatık 1° · yakın | 0,8 · 1,0 / 0,6 · 0,0 / 1,6 | 0,2 · 0,1 / 0,2 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,2 · 0,1 / 0,1 |
| Video analizi · kamera yatık 3° · yakın | 0,8 · 1,0 / 0,6 · 0,0 / 1,6 | 0,1 · 0,1 / 0,2 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,2 · 0,1 / 0,1 |
| Video analizi · kamera dik değil 10° · yakın | 0,8 · 1,0 / 0,6 · 0,0 / 1,5 | 0,2 · 0,2 / 0,2 · 0,1 / 0,3 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,0 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 |
| Video analizi · kamera dik değil 20° · yakın | 0,5 · 0,6 / 0,5 · 0,0 / 1,0 | 0,2 · 0,2 / 0,2 · 0,1 / 0,3 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,0 / 0,1 · 0,0 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 |
| Video analizi · zemin eğimli 1° · yakın | 0,8 · 1,0 / 0,6 · 0,0 / 1,6 | 0,1 · 0,1 / 0,2 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 |
| Video analizi · zemin eğimli 3° · yakın | 0,8 · 0,9 / 0,6 · 0,0 / 1,5 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 | 0,1 · 0,1 / 0,1 · 0,1 / 0,1 |
| Video analizi · titrek · yakın | 19,5 · 19,1 / 19,9 · 5,1 / 33,9 | 15,1 · 14,1 / 16,1 · 4,9 / 25,2 | 13,5 · 12,9 / 14,1 · 5,1 / 21,8 | 14,1 · 13,5 / 14,7 · 5,3 / 22,9 | 13,6 · 12,5 / 14,7 · 5,1 / 22,1 |
| Video analizi · bacak karışması, kesişmede · yakın | 20,0 · 20,3 / 19,7 · 19,7 / 20,4 | 36,5 · 36,5 / 36,5 · 36,4 / 36,6 | 37,6 · 37,6 / 37,6 · 37,6 / 37,6 | 37,6 · 37,6 / 37,6 · 37,6 / 37,6 | 37,6 · 37,6 / 37,6 · 37,6 / 37,6 |
| Video analizi · bacak karışması, ani · yakın | 6,5 · 6,8 / 6,2 · 5,8 / 7,2 | 11,1 · 11,1 / 11,1 · 11,0 / 11,1 | 11,4 · 11,4 / 11,3 · 11,4 / 11,3 | 11,4 · 11,4 / 11,4 · 11,4 / 11,4 | 11,4 · 11,4 / 11,4 · 11,3 / 11,4 |
| Video analizi · kayan eklem · yakın | 1,7 · 1,9 / 1,4 · 1,2 / 2,2 | 1,0 · 0,9 / 1,1 · 1,1 / 0,9 | 0,9 · 0,7 / 1,1 · 0,8 / 1,0 | 0,9 · 1,2 / 0,7 · 0,9 / 0,9 | 0,8 · 0,9 / 0,6 · 0,8 / 0,7 |
| Video analizi · birleşim · yakın | 36,0 · 35,6 / 36,5 · 27,3 / 44,8 | 46,6 · 45,9 / 47,2 · 40,0 / 53,2 | 46,5 · 45,7 / 47,2 · 41,5 / 51,4 | 46,6 · 46,2 / 47,1 · 41,4 / 51,9 | 46,6 · 45,9 / 47,3 · 41,4 / 51,8 |
| Video analizi · temiz · uzak | 0,8 · 0,9 / 0,8 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 |
| Video analizi · kamera yatık 1° · uzak | 0,8 · 0,9 / 0,7 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,1 / 0,2 |
| Video analizi · kamera yatık 3° · uzak | 0,8 · 0,9 / 0,8 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,1 / 0,2 |
| Video analizi · kamera dik değil 10° · uzak | 0,8 · 0,8 / 0,7 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 |
| Video analizi · kamera dik değil 20° · uzak | 0,5 · 0,6 / 0,5 · 0,1 / 0,9 | 0,2 · 0,2 / 0,2 · 0,1 / 0,2 | 0,1 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,1 / 0,2 |
| Video analizi · zemin eğimli 1° · uzak | 0,8 · 0,9 / 0,7 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,2 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 |
| Video analizi · zemin eğimli 3° · uzak | 0,8 · 0,9 / 0,7 · 0,2 / 1,4 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 | 0,2 · 0,2 / 0,1 · 0,1 / 0,2 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,2 · 0,2 / 0,2 |
| Video analizi · titrek · uzak | 20,2 · 19,4 / 21,0 · 5,4 / 35,0 | 14,3 · 13,3 / 15,2 · 5,1 / 23,4 | 11,9 · 11,5 / 12,3 · 4,5 / 19,2 | 12,6 · 12,3 / 12,8 · 4,9 / 20,3 | 12,7 · 11,7 / 13,8 · 4,8 / 20,7 |
| Video analizi · bacak karışması, kesişmede · uzak | 18,1 · 18,1 / 18,0 · 17,7 / 18,4 | 28,0 · 28,0 / 28,0 · 28,0 / 28,0 | 25,8 · 25,8 / 25,8 · 25,8 / 25,8 | 25,8 · 25,8 / 25,8 · 25,7 / 25,8 | 25,8 · 25,8 / 25,8 · 25,8 / 25,8 |
| Video analizi · bacak karışması, ani · uzak | 5,2 · 5,3 / 5,2 · 4,7 / 5,8 | 7,0 · 6,9 / 7,0 · 6,9 / 7,0 | 6,5 · 6,5 / 6,5 · 6,5 / 6,5 | 6,5 · 6,5 / 6,5 · 6,4 / 6,5 | 6,5 · 6,5 / 6,5 · 6,5 / 6,5 |
| Video analizi · kayan eklem · uzak | 1,5 · 1,6 / 1,4 · 1,0 / 1,9 | 0,7 · 0,7 / 0,7 · 0,8 / 0,7 | 0,7 · 0,7 / 0,7 · 0,6 / 0,7 | 0,6 · 0,5 / 0,7 · 0,6 / 0,7 | 0,6 · 0,6 / 0,6 · 0,6 / 0,6 |
| Video analizi · birleşim · uzak | 32,8 · 32,2 / 33,3 · 22,6 / 42,9 | 37,5 · 36,8 / 38,2 · 30,7 / 44,3 | 33,4 · 32,8 / 34,0 · 28,2 / 38,6 | 33,8 · 33,6 / 34,0 · 28,2 / 39,3 | 34,1 · 33,4 / 34,8 · 28,3 / 39,8 |
| Video analizi · temiz · yakın · 120 fps | 0,7 · 0,6 / 0,8 · 0,2 / 1,3 | 0,3 · 0,2 / 0,3 · 0,2 / 0,3 | 0,1 · 0,1 / 0,1 · 0,1 / 0,2 | 0,2 · 0,2 / 0,3 · 0,1 / 0,3 | 0,2 · 0,2 / 0,2 · 0,1 / 0,2 |
| Video analizi · titrek · yakın · 120 fps | 19,1 · 18,2 / 20,0 · 4,6 / 33,6 | 13,8 · 13,1 / 14,6 · 4,7 / 22,9 | 11,6 · 10,8 / 12,4 · 4,2 / 19,1 | 12,4 · 11,9 / 12,8 · 4,1 / 20,7 | 12,9 · 11,9 / 13,8 · 4,8 / 21,0 |
| Video analizi · temiz · yakın · 60 fps | 0,7 · 0,6 / 0,7 · 0,4 / 0,9 | 0,3 · 0,5 / 0,2 · 0,4 / 0,3 | 0,2 · 0,1 / 0,4 · 0,1 / 0,4 | 0,3 · 0,4 / 0,2 · 0,3 / 0,3 | 0,3 · 0,3 / 0,4 · 0,4 / 0,3 |
| Video analizi · titrek · yakın · 60 fps | 18,0 · 16,9 / 19,1 · 3,3 / 32,7 | 12,3 · 12,3 / 12,2 · 4,4 / 20,1 | 11,1 · 10,3 / 11,8 · 4,5 / 17,7 | 10,2 · 10,0 / 10,4 · 4,1 / 16,2 | 11,3 · 10,1 / 12,5 · 4,1 / 18,5 |

## Gereksiz uyarı alan nokta, ekleme göre (doğru noktaların %’si)

| Koşul | Kalça | Diz | Ayak bileği | Topuk | Ayak ucu |
|---|---|---|---|---|---|
| Video analizi · temiz · yakın | 15,1 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · kamera yatık 1° · yakın | 15,1 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · kamera yatık 3° · yakın | 15,1 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · kamera dik değil 10° · yakın | 12,7 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · kamera dik değil 20° · yakın | 8,6 | 0,8 | 0,1 | 0,2 | 0,2 |
| Video analizi · zemin eğimli 1° · yakın | 15,1 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · zemin eğimli 3° · yakın | 15,0 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · titrek · yakın | 8,3 | 0,8 | 0,3 | 0,3 | 0,4 |
| Video analizi · bacak karışması, kesişmede · yakın | 18,1 | 1,3 | 0,1 | 0,1 | 0,2 |
| Video analizi · bacak karışması, ani · yakın | 15,9 | 1,0 | 0,1 | 0,1 | 0,2 |
| Video analizi · kayan eklem · yakın | 15,0 | 0,9 | 0,1 | 0,1 | 0,2 |
| Video analizi · birleşim · yakın | 8,6 | 1,0 | 0,4 | 0,4 | 0,5 |
| Video analizi · temiz · uzak | 11,5 | 0,8 | 8,4 | 8,4 | 8,4 |
| Video analizi · kamera yatık 1° · uzak | 11,5 | 0,8 | 8,4 | 8,4 | 8,4 |
| Video analizi · kamera yatık 3° · uzak | 11,5 | 0,8 | 8,4 | 8,4 | 8,4 |
| Video analizi · kamera dik değil 10° · uzak | 10,9 | 0,7 | 9,1 | 9,1 | 9,2 |
| Video analizi · kamera dik değil 20° · uzak | 7,3 | 0,8 | 12,8 | 12,8 | 12,9 |
| Video analizi · zemin eğimli 1° · uzak | 11,6 | 0,8 | 8,5 | 8,5 | 8,5 |
| Video analizi · zemin eğimli 3° · uzak | 11,5 | 0,8 | 8,6 | 8,6 | 8,6 |
| Video analizi · titrek · uzak | 6,2 | 0,6 | 8,8 | 8,8 | 8,9 |
| Video analizi · bacak karışması, kesişmede · uzak | 13,7 | 1,0 | 7,9 | 7,9 | 7,9 |
| Video analizi · bacak karışması, ani · uzak | 12,0 | 0,8 | 8,4 | 8,4 | 8,4 |
| Video analizi · kayan eklem · uzak | 11,6 | 0,8 | 8,4 | 8,4 | 8,4 |
| Video analizi · birleşim · uzak | 6,9 | 0,7 | 8,9 | 8,9 | 9,1 |
| Video analizi · temiz · yakın · 120 fps | 15,3 | 0,8 | 0,1 | 0,1 | 0,1 |
| Video analizi · titrek · yakın · 120 fps | 8,6 | 0,6 | 0,2 | 0,3 | 0,3 |
| Video analizi · temiz · yakın · 60 fps | 15,4 | 0,9 | 0,0 | 0,1 | 0,1 |
| Video analizi · titrek · yakın · 60 fps | 8,8 | 0,7 | 0,1 | 0,1 | 0,2 |
