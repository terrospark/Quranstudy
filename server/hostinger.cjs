// Entry file for Hostinger's Node.js hosting. Its launcher (LiteSpeed lsnode) loads the
// entry with require(), which cannot load an ES module that uses top-level await, so
// this CommonJS file loads the real entry with import() instead.
import('./dist/index.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
