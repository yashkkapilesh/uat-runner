# Sign in

Story: as a returning customer I want to sign in so that my basket and orders are saved.

## AC1: Sign in with valid details
- Given I am on the sign in page
- When I fill in "Email" with "ada@larder.example"
- And I fill in "Password" with "correct horse"
- And I click "Sign in"
- Then I should see "Signed in as ada@larder.example"

## AC2: A wrong password shows a clear error
Given I am on the sign in page, when I fill in "Email" with "ada@larder.example", and I fill in "Password" with "hunter2", and I click "Sign in", then I should see "Email or password is incorrect"
- And I should not see "Signed in as"

## AC3: The sign-in form is pleasant to use
- Given I am on the sign in page
- The form is intuitive and loads quickly on a phone
