@shop
Feature: Basket and checkout
  As a Larder customer I want to fill a basket, use a promo code and book a delivery slot.

  Background:
    Given I am on the home page

  Scenario: Add an item to the basket
    When I click "Add Oat milk"
    And I click "Basket"
    Then I should see "1 × Oat milk"
    And I should see "Subtotal £1.80"

  Scenario Outline: Promo codes are not case-sensitive
    When I click "Add Sourdough loaf"
    And I click "Basket"
    And I fill in "Promo code" with "<code>"
    And I click "Apply"
    Then I should see "Promo WELCOME10 applied"

    Examples:
      | code      |
      | WELCOME10 |
      | welcome10 |

  Scenario: Place an order with a delivery slot
    When I click "Add Free-range eggs"
    And I click "Basket"
    And I click "Checkout"
    And I select "Tomorrow, 8 to 10am" from "Delivery slot"
    And I click "Place order"
    Then I should see "Order confirmed"
    And the URL should contain "/confirmation"
    And the receipt email arrives within 5 minutes
