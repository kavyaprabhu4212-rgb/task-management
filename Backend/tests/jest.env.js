process.stderr.write("[jest.env] starting\n");
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "jest_isolated_test_jwt_secret_key_do_not_use_in_prod";
process.env.PORT = "0";
// Explicitly unset production MONGO_URI so tests can never touch MongoDB Atlas
delete process.env.MONGO_URI;
