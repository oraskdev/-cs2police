// Tests always run against the dedicated synthetic test database, never production data.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police_test";
process.env.PUBLIC_ORIGIN = "http://localhost:3000";
process.env.SESSION_SECRET = "test-session-secret-0123456789abcdef0123456789";
process.env.ENCRYPTION_KEY = "test-encryption-key-0123456789abcdef0123456789";
process.env.NOWPAYMENTS_IPN_SECRET = "test-ipn-secret";
process.env.OWNER_STEAM_ID = "76561197960287930";
