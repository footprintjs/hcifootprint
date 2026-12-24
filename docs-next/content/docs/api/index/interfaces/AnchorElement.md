---
title: AnchorElement
---

# Interface: AnchorElement

Defined in: [src/contextful/anchor-port.ts:93](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L93)

The anchor itself: an element the app hands over, which the library listens
ON (capture phase, so the whole subtree is in scope) and observes INSIDE.

## Extends

- `AnchorNode`

## Properties

### ownerDocument?

> `readonly` `optional` **ownerDocument?**: [`AnchorDocument`](/api/index/interfaces/AnchorDocument) \| `null`

Defined in: [src/contextful/anchor-port.ts:96](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L96)

***

### tagName?

> `readonly` `optional` **tagName?**: `unknown`

Defined in: [src/contextful/anchor-port.ts:50](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L50)

Uppercase in HTML documents ('BUTTON'); the reader folds case itself.

#### Inherited from

`AnchorNode.tagName`

## Methods

### addEventListener()

> **addEventListener**(`type`, `listener`, `options?`): `void`

Defined in: [src/contextful/anchor-port.ts:94](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L94)

#### Parameters

##### type

`string`

##### listener

`AnchorListener`

##### options?

`AnchorListenerOptions`

#### Returns

`void`

***

### getAttribute()?

> `optional` **getAttribute**(`name`): `string` \| `null`

Defined in: [src/contextful/anchor-port.ts:51](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L51)

#### Parameters

##### name

`string`

#### Returns

`string` \| `null`

#### Inherited from

`AnchorNode.getAttribute`

***

### removeEventListener()

> **removeEventListener**(`type`, `listener`, `options?`): `void`

Defined in: [src/contextful/anchor-port.ts:95](https://github.com/footprintjs/hcifootprint/blob/main/src/contextful/anchor-port.ts#L95)

#### Parameters

##### type

`string`

##### listener

`AnchorListener`

##### options?

`AnchorListenerOptions`

#### Returns

`void`
