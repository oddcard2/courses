from playwright.sync_api import expect


def test_checkout_review_shipping_practice(checkout_page):
    # Find the mug by its heading and click the button in that product card.
    mug_heading = checkout_page.get_by_role(
        "heading", name="Ceramic Travel Mug", exact=True
    )
    mug = checkout_page.get_by_role("article").filter(has=mug_heading)
    mug.get_by_role("button", name="Add to cart", exact=True).click()

    # Playwright waits for the shop to enable the button after pricing.
    checkout_page.get_by_role("button", name="Review checkout", exact=True).click()
    review = checkout_page.get_by_role("region", name="Checkout review", exact=True)

    # Strengthen this check to prove the displayed shipping fee is correct.
    expect(review).to_be_visible()
