-- Cards swiped off the home screen of a phone.
ALTER TABLE "phone_accounts" ADD COLUMN "newsClearedAt" TIMESTAMP(3);
ALTER TABLE "phone_dm_participants" ADD COLUMN "clearedAt" TIMESTAMP(3);
