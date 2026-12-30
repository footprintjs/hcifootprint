---
title: CaptureFailure
---

# Interface: CaptureFailure

Defined in: [src/contextful/types.ts:203](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L203)

What went wrong, if anything did.

## Properties

### errorClass

> **errorClass**: `string`

Defined in: [src/contextful/types.ts:205](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L205)

The error's constructor name — captured ALWAYS. A class is not app data.

***

### message?

> `optional` **message?**: `string`

Defined in: [src/contextful/types.ts:207](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/types.ts#L207)

The message — only when the app allowlisted [ERROR\_MESSAGE](/api/index/variables/ERROR_MESSAGE).
