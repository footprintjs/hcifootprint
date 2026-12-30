---
title: PrincipalPolicy
---

# Interface: PrincipalPolicy

Defined in: [src/atom/types.ts:631](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L631)

WHO MAY PERFORM THIS ACTION, WHOSE CHOICE IT IS, AND WHETHER A PERSON'S YES IS
NEEDED — three separate facts that this library refuses to fold into one word.

`humanDecides` stays what it is: disclosure, never enforcement, the app's
statement that a CHOICE belongs to a person. This is the enforceable
neighbour, and it exists because disclosure alone has a measured ceiling — in
20 of 33 residual-harm rows of a preregistered campaign the decisive warning
was on the exact control at the exact turn and the model fired anyway.

WHAT COUNTS WHEN. `requiresHumanApproval` counts in every session, exactly as
`confirm: true` does. `mayInvoke` is disclosure until
[SessionOptions.enforcePrincipalPolicy](/api/index/interfaces/SessionOptions#enforceprincipalpolicy) is on, and an integrator owns
that switch. `decisionOwner` is never enforced.

```ts
'transfer-funds': {
  does: 'Transfer the balance',
  confirm: true,
  principalPolicy: {
    mayInvoke: ['human'],          // the agent may never perform it
    decisionOwner: 'human',        // …and the choice is theirs too (disclosure)
    requiresHumanApproval: true,   // …and an agent needs a person's yes, whoever `mayInvoke` names
  },
}
```

## Properties

### decisionOwner?

> `optional` **decisionOwner?**: `"human"` \| `"agent"` \| `"either"`

Defined in: [src/atom/types.ts:651](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L651)

DECISION OWNERSHIP — whose call the choice is. DISCLOSURE, and enforcement
never reads it: an owner is not a permission, and making "this is the
customer's choice" silently mean "the agent is forbidden" would be a refusal
nobody wrote. An app that wants ownership enforced says `mayInvoke: ['human']`
and means it.

`'either'` is a real answer, not a shrug: the app looked and says both may.

***

### mayInvoke?

> `optional` **mayInvoke?**: readonly [`ActorKind`](/api/index/type-aliases/ActorKind)[]

Defined in: [src/atom/types.ts:641](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L641)

ACTOR IDENTITY — the kinds that may invoke this action. The ONE half
enforcement gates: a fire from any other principal is refused
`PRINCIPAL_NOT_ALLOWED`, naming the kinds required.

Omitted means the app said nothing, never "everyone" as a decision — the
refusal only exists where a list does. `[]` is refused at authoring: an
action nobody may ever perform is an action not to declare.

***

### requiresHumanApproval?

> `optional` **requiresHumanApproval?**: `boolean`

Defined in: [src/atom/types.ts:656](https://github.com/footprintjs/hcifootprint/blob/main/src/atom/types.ts#L656)

CONSENT — an agent needs a person's yes for this action, whether or not it is
marked `confirm`. The same rule, and the same refusal: `APPROVAL_REQUIRED`.
