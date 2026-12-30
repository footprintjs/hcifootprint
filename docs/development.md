# Development

For who works on the library itself.

```bash
npm install && npm test        # the suite, with the badge gate: the README says how many tests there are
npm run build                  # dist/, ESM-first
npm run docs:truth             # does the documentation describe what ships?
npm run docs:toolchain:check   # the patched partner of the documentation generator
```

The documentation generator applies a tracked patch for TypeDoc before it runs, on your machine only. Nobody who installs the
library gets it. [Why, and until when](development-security.md).
