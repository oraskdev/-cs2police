-- Owner decision 2026-12-06: the Christmas giveaway prize is 5 knives + 5 pairs of gloves (10 winners), not 10 pairs of gloves.
UPDATE "Giveaway" SET "title" = 'Christmas Giveaway: win 5 knives + 5 pairs of gloves', "prizeText" = '5 CS2 knives and 5 pairs of CS2 gloves: 10 prizes, one per winner. The first 5 winners drawn each receive a knife and the next 5 each receive a pair of gloves. The exact items are chosen by CS2Police and announced together with the winners.'
WHERE "slug" = 'christmas-gloves' AND "drawnAt" IS NULL;
