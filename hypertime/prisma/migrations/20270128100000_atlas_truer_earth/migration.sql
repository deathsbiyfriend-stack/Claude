-- Earth is drawn anew, closer to its real shape, and every place on it goes where it now belongs.

-- Where a spot of the old chart is on the new one. Both are the same projection under a lens over the east coast of America, and the new lens is weaker.
-- The third number is how much smaller things are there.
CREATE FUNCTION pg_temp.moved(x double precision, y double precision) RETURNS double precision[] LANGUAGE plpgsql AS $$
DECLARE
  dx double precision := x - 647.521;
  dy double precision := y - 620.432;
  far double precision := sqrt(dx * dx + dy * dy);
  low double precision := 0;
  high double precision := sqrt(dx * dx + dy * dy);
  r double precision;
  was double precision;
  more double precision;
BEGIN
  IF y < 200 THEN RETURN ARRAY[x, y, 1]; END IF; -- What hangs in the sky stays where it is.
  FOR i IN 1..40 LOOP
    r := (low + high) / 2;
    IF r * (1 + 1.72 * exp(-power(r / 255, 2))) < far THEN low := r; ELSE high := r; END IF;
  END LOOP;
  was := 1 + 1.72 * exp(-power(r / 255, 2));
  more := (1 + 0.7 * exp(-power(r / 340, 2))) / was;
  RETURN ARRAY[round((647.521 + dx * more)::numeric, 1), round((620.432 + dy * more)::numeric, 1), more];
END $$;

-- The places and addresses that came with the map, for wherever nobody has moved them.
CREATE TEMPORARY TABLE "earth_places" AS SELECT id::uuid, slug, was::jsonb, now::jsonb FROM (VALUES
  ('98fde9ab-a9e1-81a6-acb7-f892a7c7a67e', 'gotham-city', '{"cx":675,"cy":619,"r":19}', '{"cx":667,"cy":615,"r":12}'),
  ('540b1132-0803-8256-a1da-33a99ff84255', 'metropolis', '{"cx":636,"cy":647,"r":19}', '{"cx":636,"cy":640,"r":12}'),
  ('23b53a2b-e5a8-8a1a-a291-16f2510203b5', 'bludhaven', '{"cx":674,"cy":647,"r":13}', '{"cx":658,"cy":650,"r":8}'),
  ('3a37c250-5c05-8190-ae04-1663ace9c3a7', 'happy-harbor', '{"cx":719,"cy":598,"r":13}', '{"cx":693,"cy":606,"r":10}'),
  ('fa63a339-e0c2-8100-a193-e8f1c89bf7db', 'ivy-town', '{"cx":709,"cy":567,"r":13}', '{"cx":686,"cy":587,"r":9}'),
  ('d75f7151-20a9-8d86-adda-b29a2844e9d5', 'detroit', '{"cx":575,"cy":583,"r":15}', '{"cx":602,"cy":597,"r":12}'),
  ('05b0e961-d4c0-82bc-a17d-639466645ac3', 'central-city', '{"cx":462,"cy":617,"r":15}', '{"cx":528,"cy":618,"r":13}'),
  ('ce6b5ccb-15c0-8e70-abf9-e415f1ab6101', 'keystone-city', '{"cx":406,"cy":630,"r":15}', '{"cx":488,"cy":626,"r":12}'),
  ('8fed511a-f034-846c-a7a6-4f08d28fdd1f', 'smallville', '{"cx":360,"cy":661,"r":13}', '{"cx":451,"cy":648,"r":11}'),
  ('17f374b6-ea7e-8897-a1d0-c6a968b4f238', 'louisiana', '{"cx":419,"cy":764,"r":17}', '{"cx":493,"cy":717,"r":14}'),
  ('b7b4e30b-5db9-83c6-a0b6-10a9d42f1f90', 'star-city', '{"cx":273,"cy":551,"r":17}', '{"cx":360,"cy":567,"r":14}'),
  ('cc418cc3-4e09-82e2-a87f-3905cdcb177c', 'san-francisco', '{"cx":251,"cy":634,"r":15}', '{"cx":331,"cy":631,"r":12}'),
  ('a87dc7b0-d1b2-8a8e-a6d2-8c529ba8b386', 'coast-city', '{"cx":249,"cy":674,"r":15}', '{"cx":325,"cy":664,"r":12}'),
  ('a4013bcf-185a-88f1-a308-1d81451d072e', 'national-city', '{"cx":259,"cy":710,"r":15}', '{"cx":337,"cy":692,"r":12}'),
  ('caef5b71-0b33-848f-a52e-af567f7d8d6b', 'arctic', '{"cx":744,"cy":258,"r":40}', '{"cx":720,"cy":346,"r":36}'),
  ('d5f88da9-9a09-81d0-a748-971227970cf3', 'corto-maltese', '{"cx":611,"cy":958,"r":22}', '{"cx":621,"cy":862,"r":20}'),
  ('d98a95d0-0cbf-85b0-a3e5-a5e598cb6388', 'themyscira', '{"cx":784,"cy":826,"r":40}', '{"cx":738,"cy":757,"r":34}'),
  ('8699264e-04ac-8b15-aecc-808e70b1b759', 'atlantis', '{"cx":1005,"cy":672,"r":58}', '{"cx":912,"cy":659,"r":50}'),
  ('c41ff6e2-c4e2-80f1-aaaf-8011c492ab63', 'markovia', '{"cx":1125,"cy":573,"r":20}', '{"cx":1145,"cy":571,"r":20}'),
  ('df6a5ebc-04f2-8f8f-a089-854e57aa0bc4', 'bialya', '{"cx":1120,"cy":714,"r":26}', '{"cx":1139,"cy":718,"r":26}'),
  ('bfc5613c-7131-8a81-a11a-1ceefcd3800d', 'kahndaq', '{"cx":1182,"cy":690,"r":22}', '{"cx":1203,"cy":693,"r":22}'),
  ('9bb6c93c-32bb-8c5d-aac0-99347f20985c', 'gorilla-city', '{"cx":1130,"cy":881,"r":24}', '{"cx":1148,"cy":891,"r":24}'),
  ('901608ad-0cd7-847f-abdf-fbd4a2ac6f1c', 'nanda-parbat', '{"cx":1412,"cy":687,"r":24}', '{"cx":1415,"cy":687,"r":24}'),
  ('040a3e8f-11bb-823d-a751-cfe17d52ffd9', 'the-watchtower', '{"cx":1130,"cy":104,"r":46}', '{"cx":1130,"cy":104,"r":46}'),
  ('bbfc8958-6106-88ac-a66d-63020901838d', 'oa', '{"cx":1700,"cy":112,"r":54}', '{"cx":1700,"cy":112,"r":54}'),
  ('286470cd-900a-8e23-ac03-20efe7bb2402', 'new-genesis', '{"cx":300,"cy":108,"r":52}', '{"cx":300,"cy":108,"r":52}'),
  ('af71b9b0-0ac0-8f89-a37e-b896133f7a89', 'apokolips', '{"cx":560,"cy":118,"r":54}', '{"cx":560,"cy":118,"r":54}'),
  ('66947796-2e51-836d-a4a0-9536d93fac05', 'london', '{"cx":1084,"cy":538,"r":17}', '{"cx":1081,"cy":539,"r":14}'),
  ('bb78b58a-ad6e-8a41-a8d6-1d758420d450', 'salem', '{"cx":752,"cy":563,"r":12}', '{"cx":713,"cy":584,"r":9}')
) AS place(id, slug, was, now);
CREATE TEMPORARY TABLE "earth_pins" AS SELECT id::uuid, name, x::double precision, y::double precision, nx::double precision, ny::double precision FROM (VALUES
  ('e7106714-93a0-82dc-a5a7-5c64fe375994', 'Wayne Manor', 669, 610, 661, 606),
  ('909bdb3d-9b2b-84cc-a6d2-d158c1832f60', 'The Daily Planet', 640, 650, 640, 643),
  ('ab45fef0-e595-8f69-a9bb-ef92f7423683', 'The Hall of Justice', 719, 598, 693, 606),
  ('25f3c0dd-d353-8c28-a86c-71dd1960c7c3', 'The Fortress of Solitude', 752, 254, 728, 342),
  ('c0c493e3-8076-82f3-a9d2-eb5d49de41df', 'Titans Tower', 251, 634, 331, 631),
  ('af74ac7c-94f6-8440-a77f-cb6a7832dcfc', 'Belle Reve', 419, 764, 493, 717),
  ('4a9846ec-cf49-8cf1-abd6-004461c6087d', 'Iron Heights', 406, 630, 488, 626),
  ('ba646441-6b07-8ad6-a057-174aebc13dc6', 'The Bunker', 575, 583, 602, 597),
  ('fd0af69c-a999-881f-a3a4-6b598115fc6b', 'The Watchtower', 1130, 104, 1130, 104),
  ('b9feb7e3-d86c-8ee0-ac5f-f574c4b67cac', 'The Tower of Fate', 752, 563, 713, 584),
  ('0a6dd18e-091f-8163-a909-1ef37a26efbb', 'The Hall of Doom', 428, 772, 502, 725)
) AS pin(id, name, x, y, nx, ny);

-- Everything else, and whatever somebody has moved or redrawn, goes along with the ground it is on.
UPDATE "map_regions" r SET "geometry" = CASE
    WHEN r."geometry" ? 'cx' THEN (SELECT jsonb_build_object('cx', m[1], 'cy', m[2], 'r', greatest(6, round(((r."geometry"->>'r')::double precision * m[3])::numeric, 1))) FROM pg_temp.moved((r."geometry"->>'cx')::double precision, (r."geometry"->>'cy')::double precision) m)
    WHEN r."geometry" ? 'points' THEN jsonb_build_object('points', (SELECT jsonb_agg(jsonb_build_array(m[1], m[2]) ORDER BY n) FROM jsonb_array_elements(r."geometry"->'points') WITH ORDINALITY AS p(spot, n), pg_temp.moved((spot->>0)::double precision, (spot->>1)::double precision) m))
    ELSE (SELECT jsonb_build_object('x', a[1], 'y', a[2], 'w', round((b[1] - a[1])::numeric, 1), 'h', round((b[2] - a[2])::numeric, 1))
      FROM pg_temp.moved((r."geometry"->>'x')::double precision, (r."geometry"->>'y')::double precision) a,
        pg_temp.moved((r."geometry"->>'x')::double precision + (r."geometry"->>'w')::double precision, (r."geometry"->>'y')::double precision + (r."geometry"->>'h')::double precision) b)
  END
  FROM "map_worlds" w WHERE w."id" = r."worldId" AND w."key" = 'earth' AND NOT EXISTS (SELECT 1 FROM "earth_places" e WHERE e.id = r."id" AND e.was = r."geometry"::jsonb);
UPDATE "map_pins" p SET ("x", "y") = (SELECT m[1], m[2] FROM pg_temp.moved(p."x", p."y") m)
  FROM "map_worlds" w WHERE w."id" = p."worldId" AND w."key" = 'earth' AND NOT EXISTS (SELECT 1 FROM "earth_pins" e WHERE e.id = p."id" AND abs(e.x - p."x") < 0.01 AND abs(e.y - p."y") < 0.01);
UPDATE "map_regions" r SET "geometry" = e.now FROM "earth_places" e WHERE e.id = r."id" AND e.was = r."geometry"::jsonb;
UPDATE "map_pins" p SET "x" = e.nx, "y" = e.ny FROM "earth_pins" e WHERE e.id = p."id" AND abs(e.x - p."x") < 0.01 AND abs(e.y - p."y") < 0.01;

DROP TABLE "earth_places", "earth_pins";
DROP FUNCTION pg_temp.moved(double precision, double precision);
