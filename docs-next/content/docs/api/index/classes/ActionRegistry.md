---
title: ActionRegistry
---

# Class: ActionRegistry

Defined in: [src/registry/registry.ts:137](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L137)

## Constructors

### Constructor

> **new ActionRegistry**(`warn?`): `ActionRegistry`

Defined in: [src/registry/registry.ts:149](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L149)

#### Parameters

##### warn?

(`message`) => `void`

#### Returns

`ActionRegistry`

## Methods

### bindingRegistrations()

> **bindingRegistrations**(): [`BindingRegistration`](/api/index/interfaces/BindingRegistration)[]

Defined in: [src/registry/registry.ts:351](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L351)

Every structured live binding, without the legacy compatibility rows.

#### Returns

[`BindingRegistration`](/api/index/interfaces/BindingRegistration)[]

***

### bindingsFor()

> **bindingsFor**(`definition`): [`BindingRegistration`](/api/index/interfaces/BindingRegistration)[]

Defined in: [src/registry/registry.ts:378](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L378)

Every live binding of one definition, in connection order.

#### Parameters

##### definition

[`ActionDefinitionRef`](/api/index/interfaces/ActionDefinitionRef)

#### Returns

[`BindingRegistration`](/api/index/interfaces/BindingRegistration)[]

***

### busyOf()

> **busyOf**(`affordanceId`): `string` \| `undefined`

Defined in: [src/registry/registry.ts:296](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L296)

The app's own busy label for a registered tool, or undefined if it has not said.

#### Parameters

##### affordanceId

`string`

#### Returns

`string` \| `undefined`

***

### handlerFor()

> **handlerFor**(`affordanceId`): [`ActionHandler`](/api/index/type-aliases/ActionHandler) \| `undefined`

Defined in: [src/registry/registry.ts:330](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L330)

#### Parameters

##### affordanceId

`string`

#### Returns

[`ActionHandler`](/api/index/type-aliases/ActionHandler) \| `undefined`

***

### handlerForBinding()

> **handlerForBinding**(`binding`): [`ActionHandler`](/api/index/type-aliases/ActionHandler) \| `undefined`

Defined in: [src/registry/registry.ts:365](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L365)

Resolve the handler for one exact structured binding.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

[`ActionHandler`](/api/index/type-aliases/ActionHandler) \| `undefined`

***

### hasAny()

> **hasAny**(): `boolean`

Defined in: [src/registry/registry.ts:339](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L339)

True when anything is registered — the signal that materialization is meaningful.

#### Returns

`boolean`

***

### isEnabled()

> **isEnabled**(`affordanceId`): `boolean` \| `undefined`

Defined in: [src/registry/registry.ts:291](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L291)

Whether a registered tool is currently clickable. Undefined if not registered.

#### Parameters

##### affordanceId

`string`

#### Returns

`boolean` \| `undefined`

***

### isRegistered()

> **isRegistered**(`affordanceId`): `boolean`

Defined in: [src/registry/registry.ts:334](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L334)

#### Parameters

##### affordanceId

`string`

#### Returns

`boolean`

***

### register()

> **register**(`group`, `affordanceId`, `handler`, `enabled?`, `busy?`): `void`

Defined in: [src/registry/registry.ts:153](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L153)

#### Parameters

##### group

`string`

##### affordanceId

`string`

##### handler

[`ActionHandler`](/api/index/type-aliases/ActionHandler)

##### enabled?

`boolean` = `true`

##### busy?

`string`

#### Returns

`void`

***

### registerBinding()

> **registerBinding**(`group`, `binding`, `handler`, `enabled?`, `busy?`, `options?`): `void`

Defined in: [src/registry/registry.ts:201](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L201)

Register one exact live binding. Unlike the compatibility door above, a
second binding of the same definition coexists and receives no duplicate
warning: one definition mounted in many rows is the intended shape.

#### Parameters

##### group

`string`

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

##### handler

[`ActionHandler`](/api/index/type-aliases/ActionHandler)

##### enabled?

`boolean` = `true`

##### busy?

`string`

##### options?

###### attached?

`boolean`

###### coverage?

[`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

###### humanReporting?

[`HumanReporting`](/api/index/type-aliases/HumanReporting)

###### input?

() => `unknown`

###### locators?

readonly [`Binding`](/api/index/type-aliases/Binding)[]

###### readBusy?

() => `string` \| `undefined`

###### readEnabled?

() => `boolean` \| `undefined`

#### Returns

`void`

***

### registrationFor()

> **registrationFor**(`binding`): [`BindingRegistration`](/api/index/interfaces/BindingRegistration) \| `undefined`

Defined in: [src/registry/registry.ts:370](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L370)

A copy of one exact structured registration, or nothing once disconnected.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

[`BindingRegistration`](/api/index/interfaces/BindingRegistration) \| `undefined`

***

### registrations()

> **registrations**(): [`Registration`](/api/index/interfaces/Registration)[]

Defined in: [src/registry/registry.ts:344](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L344)

All that run something now. One that waits is not among them.

#### Returns

[`Registration`](/api/index/interfaces/Registration)[]

***

### setBindingBusy()

> **setBindingBusy**(`binding`, `busy`): `boolean`

Defined in: [src/registry/registry.ts:406](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L406)

Set or clear the busy label on one binding without changing any sibling.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

##### busy

`string` \| `undefined`

#### Returns

`boolean`

***

### setBindingEnabled()

> **setBindingEnabled**(`binding`, `enabled`): `boolean`

Defined in: [src/registry/registry.ts:397](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L397)

Flip enabledness on one binding without changing any sibling.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

##### enabled

`boolean`

#### Returns

`boolean`

***

### setBusy()

> **setBusy**(`affordanceId`, `busy`, `group?`): `boolean`

Defined in: [src/registry/registry.ts:280](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L280)

Say (or stop saying) that a registered tool is working right now. Same
contract as setEnabled: true only on a real change, so the caller bumps the
world exactly once. `undefined` DELETES the key rather than storing one —
absence is how this library spells "the app has not said".

#### Parameters

##### affordanceId

`string`

##### busy

`string` \| `undefined`

##### group?

`string`

#### Returns

`boolean`

***

### setEnabled()

> **setEnabled**(`affordanceId`, `enabled`, `group?`): `boolean`

Defined in: [src/registry/registry.ts:264](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L264)

Flip a registered tool between clickable and greyed-out. Returns true if
the state actually changed (so the caller can bump the version / emit only
on a real change). No-op + false if the id isn't registered. `group` is the
part that says it: while it waits, it keeps this for when it is back.

#### Parameters

##### affordanceId

`string`

##### enabled

`boolean`

##### group?

`string`

#### Returns

`boolean`

***

### touchBinding()

> **touchBinding**(`binding`): `boolean`

Defined in: [src/registry/registry.ts:473](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L473)

Mark an attachment-host replacement whose public facts are otherwise equal.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`boolean`

***

### unregisterBinding()

> **unregisterBinding**(`binding`): `boolean`

Defined in: [src/registry/registry.ts:481](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L481)

Disconnect one exact binding. Idempotent.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

#### Returns

`boolean`

***

### unregisterGroup()

> **unregisterGroup**(`group`): `string`[]

Defined in: [src/registry/registry.ts:315](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L315)

Remove every registration owned by `group`. Returns the ids of those that did not wait: what they ran has changed.

#### Parameters

##### group

`string`

#### Returns

`string`[]

***

### updateBinding()

> **updateBinding**(`binding`, `update`): `boolean`

Defined in: [src/registry/registry.ts:415](https://github.com/footprintjs/hcifootprint/blob/main/src/registry/registry.ts#L415)

Replace committed facts for one stable binding identity.

#### Parameters

##### binding

[`ActionBindingRef`](/api/index/interfaces/ActionBindingRef)

##### update

###### attached?

`boolean`

###### coverage?

[`BindingCoverage`](/api/index/type-aliases/BindingCoverage)

###### humanReporting?

[`HumanReporting`](/api/index/type-aliases/HumanReporting)

###### input?

() => `unknown`

###### locators?

readonly [`Binding`](/api/index/type-aliases/Binding)[]

###### readBusy?

() => `string` \| `undefined`

###### readEnabled?

() => `boolean` \| `undefined`

#### Returns

`boolean`
