# 1 of 7 scenarios failed UAT

"Promo codes are not case-sensitive (welcome10)" failed at step 5: "Promo WELCOME10 applied" was not shown. 4 passed, 2 scenarios need a human check.

_Run on 5 Dec 2026, 14:02:40 to 14:02:47 UTC. Chromium 158 at 1024x640 against http://127.0.0.1:4178 (local demo)._

| Scenarios passed | Failed | Need a human | Steps passed |
| ---: | ---: | ---: | ---: |
| 4 of 7 | 1 | 2 | 25 of 28 |

## Basket and checkout

### S1. Add an item to the basket (PASS)

`examples/checkout.feature:8` @shop

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open / |  | Passed | 14:02:41 80ms |
| 2 | Click "Add Oat milk" |  | Passed | 14:02:41 83ms |
| 3 | Click "Basket" | "1 × Oat milk" is shown<br>"Subtotal £1.80" is shown | Passed | 14:02:41 133ms |

### S2. Promo codes are not case-sensitive (WELCOME10) (PASS)

`examples/checkout.feature:14` @shop

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open / |  | Passed | 14:02:41 77ms |
| 2 | Click "Add Sourdough loaf" |  | Passed | 14:02:41 83ms |
| 3 | Click "Basket" |  | Passed | 14:02:41 117ms |
| 4 | Type "WELCOME10" into the "Promo code" field |  | Passed | 14:02:41 67ms |
| 5 | Click "Apply" | "Promo WELCOME10 applied" is shown | Passed | 14:02:41 133ms |

### S3. Promo codes are not case-sensitive (welcome10) (FAIL)

`examples/checkout.feature:14` @shop

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open / |  | Passed | 14:02:41 64ms |
| 2 | Click "Add Sourdough loaf" |  | Passed | 14:02:41 99ms |
| 3 | Click "Basket" |  | Passed | 14:02:42 124ms |
| 4 | Type "welcome10" into the "Promo code" field |  | Passed | 14:02:42 76ms |
| 5 | Click "Apply" | "Promo WELCOME10 applied" is shown | Failed: "Promo WELCOME10 applied" was not shown within 4s | 14:02:42 4.1s |

### S4. Place an order with a delivery slot (CHECK)

`examples/checkout.feature:26` @shop

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open / |  | Passed | 14:02:46 64ms |
| 2 | Click "Add Free-range eggs" |  | Passed | 14:02:46 83ms |
| 3 | Click "Basket" |  | Passed | 14:02:46 116ms |
| 4 | Click "Checkout" |  | Passed | 14:02:46 100ms |
| 5 | Choose "Tomorrow, 8 to 10am" in "Delivery slot" |  | Passed | 14:02:46 50ms |
| 6 | Click "Place order" | "Order confirmed" is shown<br>The address contains "/confirmation"<br>the receipt email arrives within 5 minutes _(by hand)_ | Needs a human | 14:02:46 100ms |

## Sign in

### S5. Sign in with valid details (PASS)

`examples/account.md:5`

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open /sign-in |  | Passed | 14:02:47 67ms |
| 2 | Type "ada@larder.example" into the "Email" field |  | Passed | 14:02:47 66ms |
| 3 | Type "correct horse" into the "Password" field |  | Passed | 14:02:47 33ms |
| 4 | Click "Sign in" | "Signed in as ada@larder.example" is shown | Passed | 14:02:47 99ms |

### S6. A wrong password shows a clear error (PASS)

`examples/account.md:12`

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open /sign-in |  | Passed | 14:02:47 60ms |
| 2 | Type "ada@larder.example" into the "Email" field |  | Passed | 14:02:47 66ms |
| 3 | Type "hunter2" into the "Password" field |  | Passed | 14:02:47 34ms |
| 4 | Click "Sign in" | "Email or password is incorrect" is shown<br>"Signed in as" is not shown | Passed | 14:02:47 66ms |

### S7. The sign-in form is pleasant to use (CHECK)

`examples/account.md:16`

| # | Do this | Expect | Result | Time (UTC) |
| ---: | --- | --- | --- | ---: |
| 1 | Open /sign-in | The form is intuitive and loads quickly on a phone _(by hand)_ | Needs a human | 14:02:47 63ms |

## Criteria checks

| Level | Finding | Fix | Line |
| --- | --- | --- | --- |
| warning | "The sign-in form is pleasant to use" has no When step | Add the When step that triggers the behaviour under test. | `examples/account.md:16` |
| warning | "The form is intuitive and loads quickly on a phone" uses "intuitive" | Replace it with an observable fact: a message, a value, a page, a time limit in seconds. | `examples/account.md:18` |
| info | "the receipt email arrives within 5 minutes" is a manual step | Rephrase with a known step (uat-runner steps), or keep it as a manual check. | `examples/checkout.feature:34` |
| info | "The form is intuitive and loads quickly on a phone" is a manual step | Rephrase with a known step (uat-runner steps), or keep it as a manual check. | `examples/account.md:18` |

## Sign-off

**Not ready for sign-off.** 1 scenario failed. Fix and rerun, or record an accepted exception below.

- Tested by: Priya Shah (QA)
- Business owner:
- Date:
- Decision: [ ] Accept [ ] Accept with conditions [ ] Reject

---
uat-runner 0.1.0, part of the PM tools family: https://github.com/yashkkapilesh/uat-runner
