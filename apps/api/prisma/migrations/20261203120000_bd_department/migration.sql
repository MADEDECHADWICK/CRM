-- Ensure the built-in Business Development department exists, then place BD
-- accounts without a primary department into it. This is idempotent so it is
-- safe whether the department was already created in production or not.
INSERT INTO "Department" ("id", "name", "description", "createdAt", "updatedAt")
VALUES (
  'bd000000-0000-4000-8000-000000000001',
  'Business Development',
  'Business development, marketing and proposal support.',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("name") DO NOTHING;

UPDATE "User"
SET "departmentId" = (SELECT "id" FROM "Department" WHERE "name" = 'Business Development')
WHERE "role" IN ('MARKETING_BD', 'PROPOSAL_COORDINATOR')
  AND "departmentId" IS NULL;
