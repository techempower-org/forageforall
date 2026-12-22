// Re-export schema for Instant CLI (`instant-cli push schema`). The web copy, because the native
// one imports react-native, which the CLI cannot parse (#3). The test keeps the two copies the same.
export { default } from "./src/db/schema.web";
