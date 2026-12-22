// Read by instant-cli (`schema:push`, `perms:push`). Without it the CLI talks to Instant Cloud, not the
// self-hosted backend the app uses, and a push never reaches the live app (#3). Same default as app.config.ts.
// INSTANT_CLI_API_URI still overrides this.
export default {
  apiURI: process.env.INSTANT_API_URI || "https://instant-api.aws.realm.watch",
};
