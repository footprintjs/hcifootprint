---
title: PresenceIndex
---

# Class: PresenceIndex

Defined in: [src/presence/presence.ts:30](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L30)

## Constructors

### Constructor

> **new PresenceIndex**(`cameAnew?`): `PresenceIndex`

Defined in: [src/presence/presence.ts:43](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L43)

#### Parameters

##### cameAnew?

(`node`) => `void`

Is called when a node comes on the screen anew: it can be about something else by then.

#### Returns

`PresenceIndex`

## Methods

### fingerprint()

> **fingerprint**(): `string`

Defined in: [src/presence/presence.ts:139](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L139)

The served-structure identity used for coalesced world-motion detection:
node presence + visibility signals. Instance churn is EXCLUDED by design.

#### Returns

`string`

***

### hasAny()

> **hasAny**(): `boolean`

Defined in: [src/presence/presence.ts:121](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L121)

True when ANY handle (node OR instance) is open — "the mount layer is in use".

#### Returns

`boolean`

***

### hasAnyHandles()

> **hasAnyHandles**(): `boolean`

Defined in: [src/presence/presence.ts:116](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L116)

True when ANY node handle is open — the signal that presence is in use at all.

#### Returns

`boolean`

***

### hasInstance()

> **hasInstance**(`node`, `instance`): `boolean`

Defined in: [src/presence/presence.ts:111](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L111)

#### Parameters

##### node

`string`

##### instance

`string`

#### Returns

`boolean`

***

### instancesOf()

> **instancesOf**(`node`): `string`[]

Defined in: [src/presence/presence.ts:107](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L107)

Mounted instance keys of a repeats node (the mounted WINDOW, not existence).

#### Parameters

##### node

`string`

#### Returns

`string`[]

***

### isPresent()

> **isPresent**(`node`): `boolean`

Defined in: [src/presence/presence.ts:98](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L98)

A node is present when at least one NODE handle is open on it.

#### Parameters

##### node

`string`

#### Returns

`boolean`

***

### open()

> **open**(`node`, `instance?`): [`PresenceHandle`](/api/index/interfaces/PresenceHandle)

Defined in: [src/presence/presence.ts:47](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L47)

#### Parameters

##### node

`string`

##### instance?

`string`

#### Returns

[`PresenceHandle`](/api/index/interfaces/PresenceHandle)

***

### presentNodes()

> **presentNodes**(): `string`[]

Defined in: [src/presence/presence.ts:102](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L102)

#### Returns

`string`[]

***

### setVisible()

> **setVisible**(`node`, `visible`): `void`

Defined in: [src/presence/presence.ts:125](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L125)

#### Parameters

##### node

`string`

##### visible

`boolean`

#### Returns

`void`

***

### visibility()

> **visibility**(`node`): `boolean` \| `undefined`

Defined in: [src/presence/presence.ts:131](https://github.com/footprintjs/hcifootprint/blob/main/src/presence/presence.ts#L131)

The explicit signal, or undefined when none was ever given (→ honesty markers above).

#### Parameters

##### node

`string`

#### Returns

`boolean` \| `undefined`
