-- The seed only fills an empty database, so forums that are already running get the full list of teams here.
-- lib/factions.test.ts checks that this list and lib/factions.ts agree.

-- Two of the first five teams get a new name. They keep their address, their members and their threads.
-- Anything an admin has already reworded or recoloured is left the way they made it.
UPDATE "factions" SET "name" = 'Teen Titans' WHERE "slug" = 'titans' AND "name" = 'Titans' AND NOT EXISTS (SELECT 1 FROM "factions" WHERE "name" = 'Teen Titans');
UPDATE "factions" SET "name" = 'Lantern Corps' WHERE "slug" = 'lantern-corps' AND "name" = 'Green Lantern Corps' AND NOT EXISTS (SELECT 1 FROM "factions" WHERE "name" = 'Lantern Corps');
UPDATE "factions" SET "motto" = 'Every colour of the light.' WHERE "slug" = 'lantern-corps' AND "motto" = 'In brightest day, in blackest night.';
UPDATE "factions" SET "about" = 'Ring bearers from right across the spectrum: green for will, yellow for fear, red for rage, and the rest. They share a sky more often than an opinion, so say which ring you wear.' WHERE "slug" = 'lantern-corps' AND "about" = 'Interstellar peacekeepers working out of Oa. Two Lanterns to a sector, one ring each, and a very long way between backup.';

UPDATE "factions" SET "color" = '#2c7be5' WHERE "slug" = 'justice-league' AND lower("color") = '#2f7df6';
UPDATE "factions" SET "color" = '#6b3fa0' WHERE "slug" = 'justice-league-dark' AND lower("color") = '#c9a227';
UPDATE "factions" SET "color" = '#5a189a' WHERE "slug" = 'legion-of-doom' AND lower("color") = '#8b5cf6';
UPDATE "factions" SET "color" = '#e63946' WHERE "slug" = 'titans' AND lower("color") = '#f0412f';
UPDATE "factions" SET "color" = '#00a878' WHERE "slug" = 'lantern-corps' AND lower("color") = '#1fb25a';

INSERT INTO "factions" ("id", "slug", "name", "motto", "about", "color") VALUES
  (gen_random_uuid(), 'justice-league-international', 'Justice League International', 'An embassy in every crisis.', 'The League with a flag outside every office. Embassies in a dozen cities, paperwork in a dozen languages, and a roster nobody else would have picked. They bicker, they get it done, and somebody sends the bill to the right government.', '#4a90d9'),
  (gen_random_uuid(), 'justice-league-task-force', 'Justice League Task Force', 'Small team, short notice.', 'Picked for the job in front of them, sent in, and stood down again. The roster changes with every mission because every mission needs different people, and usually only one of them is told why.', '#1f4e79'),
  (gen_random_uuid(), 'young-justice', 'Young Justice', 'Supervised. Mostly.', 'Who the League sends when the League cannot be seen. They were promised training and quiet missions. They got the missions.', '#f4a261'),
  (gen_random_uuid(), 'legion-of-superheroes', 'Legion of Super-Heroes', 'A thousand years on, still showing up.', 'Heroes from dozens of worlds in the thirty-first century, brought together by stories about the first ones. One ring each, a clubhouse full of opinions, and a habit of dropping in on the past.', '#7b2cbf'),
  (gen_random_uuid(), 'suicide-squad', 'Suicide Squad', 'Ten years off, if you live.', 'Convicts from Belle Reve with a bomb where it counts and a handler who means it. The work is deniable, the odds are honest, and nobody has to like each other.', '#212529'),
  (gen_random_uuid(), 'birds-of-prey', 'Birds of Prey', 'Somebody is always on comms.', 'It started with two people and a radio, and grew by word of mouth. They take the cases Gotham gives up on, look after their own, and leave before anybody can say thank you.', '#9d4edd'),
  (gen_random_uuid(), 'wildstorm', 'WildStorm', 'Finer worlds do not build themselves.', 'Black budgets, old alien wars, and people who were made rather than born. WildC.A.T.s, Stormwatch, the Authority, and everybody who walked out of a laboratory with a grudge.', '#495057'),
  (gen_random_uuid(), 'doom-patrol', 'Doom Patrol', 'Strange is not the same as broken.', 'Accidents, every one of them, sharing one large house and one professor who knows more than he says. They handle whatever is too odd for anybody else. Breakfast is usually odder.', '#8d6e63'),
  (gen_random_uuid(), 'red-hood-outlaws', 'Red Hood and the Outlaws', 'Somebody has to do it the wrong way.', 'People the good teams gave up on, most of whom gave up first. No headquarters, no handbook, and a line they keep redrawing. They still turn up when it counts.', '#c1121f'),
  (gen_random_uuid(), 'league-of-assassins', 'League of Assassins', 'Patience is a blade.', 'Centuries old, sworn to the Demon''s Head, and certain that the world needs pruning. Members arrive with a skill, give up a name, and rarely retire.', '#6b0f1a'),
  (gen_random_uuid(), 'hive', 'H.I.V.E.', 'Every cell has its purpose.', 'The Hierarchy of International Vengeance and Extermination. Scientists, soldiers and hired killers arranged in cells, so that nobody can betray more than they know. The Titans are a standing grievance.', '#ffbe0b'),
  (gen_random_uuid(), 'cadmus', 'Cadmus', 'We can always make another.', 'A laboratory that stopped asking permission. Clones, gene work, and insurance against anybody who can lift a building. Some of the staff mean well. Some of the projects leave.', '#2b9348'),
  (gen_random_uuid(), 'checkmate', 'Checkmate', 'Every piece moves for a reason.', 'An intelligence agency laid out like a chessboard, with kings, queens, bishops, rooks, knights and a great many pawns. Half the board has powers, half does not, and each half is there to watch the other.', '#6c757d')
ON CONFLICT DO NOTHING;
