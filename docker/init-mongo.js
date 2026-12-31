// Official Mongo image runs this only on a new data volume.
const password = require("fs").readFileSync("/run/secrets/mongo_app", "utf8").trim();
if (password.length < 24 || password === process.env.MONGO_INITDB_ROOT_PASSWORD) {
  throw new Error("Mongo service credentials must be separate and at least 24 characters");
}
db.getSiblingDB("janark").createUser({
  user: "janark_app",
  pwd: password,
  roles: [{ role: "readWrite", db: "janark" }],
});
