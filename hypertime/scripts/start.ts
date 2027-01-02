/** What a host runs. */
// tsx keeps the text of every file and library in memory, so that an error can point at the line it came from. That is a third of
// the memory a small server has, so it only does so when somebody is looking for a mistake (SOURCE_MAPS=1). Nothing may be loaded before this.
if (!process.env.SOURCE_MAPS) process.setSourceMapsEnabled(false);
await import("./run");
export {};
