// Entry file for Hostinger's Node.js hosting. Its launcher (LiteSpeed lsnode) loads the
// entry with require(), which cannot load an ES module that uses top-level await, so
// this CommonJS file loads the real entry with import() instead. A failed import is an
// unhandled rejection, so Node prints the error and exits non-zero.
import('./dist/index.js');
