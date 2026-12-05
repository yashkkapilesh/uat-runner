# 2 of 7 scenarios need a human tester

28 tester steps from 2 sources; 95% of the Given/When/Then lines match a known step, 2 lines need a person.

_UAT script from checkout.feature and account.md. Not run yet._

| Scenarios | Tester steps | Expected results | Manual lines | Matched to a step |
| ---: | ---: | ---: | ---: | ---: |
| 7 | 28 | 11 | 2 | 95% |

## Basket and checkout

### S1. Add an item to the basket

`examples/checkout.feature:8` @shop

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open / |  | [ ] pass [ ] fail |
| 2 | Click "Add Oat milk" |  | [ ] pass [ ] fail |
| 3 | Click "Basket" | "1 × Oat milk" is shown<br>"Subtotal £1.80" is shown | [ ] pass [ ] fail |

### S2. Promo codes are not case-sensitive (WELCOME10)

`examples/checkout.feature:14` @shop

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open / |  | [ ] pass [ ] fail |
| 2 | Click "Add Sourdough loaf" |  | [ ] pass [ ] fail |
| 3 | Click "Basket" |  | [ ] pass [ ] fail |
| 4 | Type "WELCOME10" into the "Promo code" field |  | [ ] pass [ ] fail |
| 5 | Click "Apply" | "Promo WELCOME10 applied" is shown | [ ] pass [ ] fail |

### S3. Promo codes are not case-sensitive (welcome10)

`examples/checkout.feature:14` @shop

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open / |  | [ ] pass [ ] fail |
| 2 | Click "Add Sourdough loaf" |  | [ ] pass [ ] fail |
| 3 | Click "Basket" |  | [ ] pass [ ] fail |
| 4 | Type "welcome10" into the "Promo code" field |  | [ ] pass [ ] fail |
| 5 | Click "Apply" | "Promo WELCOME10 applied" is shown | [ ] pass [ ] fail |

### S4. Place an order with a delivery slot

`examples/checkout.feature:26` @shop

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open / |  | [ ] pass [ ] fail |
| 2 | Click "Add Free-range eggs" |  | [ ] pass [ ] fail |
| 3 | Click "Basket" |  | [ ] pass [ ] fail |
| 4 | Click "Checkout" |  | [ ] pass [ ] fail |
| 5 | Choose "Tomorrow, 8 to 10am" in "Delivery slot" |  | [ ] pass [ ] fail |
| 6 | Click "Place order" | "Order confirmed" is shown<br>The address contains "/confirmation"<br>the receipt email arrives within 5 minutes _(by hand)_ | [ ] pass [ ] fail |

## Sign in

### S5. Sign in with valid details

`examples/account.md:5`

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open /sign-in |  | [ ] pass [ ] fail |
| 2 | Type "ada@larder.example" into the "Email" field |  | [ ] pass [ ] fail |
| 3 | Type "correct horse" into the "Password" field |  | [ ] pass [ ] fail |
| 4 | Click "Sign in" | "Signed in as ada@larder.example" is shown | [ ] pass [ ] fail |

### S6. A wrong password shows a clear error

`examples/account.md:12`

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open /sign-in |  | [ ] pass [ ] fail |
| 2 | Type "ada@larder.example" into the "Email" field |  | [ ] pass [ ] fail |
| 3 | Type "hunter2" into the "Password" field |  | [ ] pass [ ] fail |
| 4 | Click "Sign in" | "Email or password is incorrect" is shown<br>"Signed in as" is not shown | [ ] pass [ ] fail |

### S7. The sign-in form is pleasant to use

`examples/account.md:16`

| # | Do this | Expect | Pass / fail |
| ---: | --- | --- | --- |
| 1 | Open /sign-in | The form is intuitive and loads quickly on a phone _(by hand)_ | [ ] pass [ ] fail |

## Criteria checks

| Level | Finding | Fix | Line |
| --- | --- | --- | --- |
| warning | "The sign-in form is pleasant to use" has no When step | Add the When step that triggers the behaviour under test. | `examples/account.md:16` |
| warning | "The form is intuitive and loads quickly on a phone" uses "intuitive" | Replace it with an observable fact: a message, a value, a page, a time limit in seconds. | `examples/account.md:18` |
| info | "the receipt email arrives within 5 minutes" is a manual step | Rephrase with a known step (uat-runner steps), or keep it as a manual check. | `examples/checkout.feature:34` |
| info | "The form is intuitive and loads quickly on a phone" is a manual step | Rephrase with a known step (uat-runner steps), or keep it as a manual check. | `examples/account.md:18` |

## Sign-off

**Not run yet.** This is the UAT script. Run it (uat-runner run) or work through it by hand, then sign.

- Tested by: 
- Business owner:
- Date:
- Decision: [ ] Accept [ ] Accept with conditions [ ] Reject

---
uat-runner 0.1.0, part of the PM tools family: https://github.com/yashkkapilesh/uat-runner
