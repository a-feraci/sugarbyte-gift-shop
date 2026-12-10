# Sugarbyte Gift Shop

Serve the repository with a local static server or visit the [GitHub Pages site](https://a-feraci.github.io/sugarbyte-gift-shop/). Checkpoint 02 uses static HTML, CSS and JavaScript with no build step.

Wishlist entries and budget still use the `sugarbyte-v1` and `sugarbyte-budget` browser storage keys on the same site origin. Wishlist backup files still use the original JSON array format, including planner fields. Save backups somewhere private if they contain gift plans.

Wish photos are resized in the browser and saved with their emoji, card color, and heart rank. Export a backup to carry these details to another browser or device. Uploaded photos also use part of the browser’s storage allowance.

The Design Lab stores the editable bag layouts and Brrr Basket draft in `sugarbyte-design-v1`. Its separate design file can be downloaded and reopened without replacing the wishlist. See [invite-only wishlist plan](shared-wishlist-plan.md) for the proposed signing-in, sharing, and gift reservation flow.

The gift planner is at `planner.html`. It is publicly reachable and has no authentication. It stores plans in the current browser profile and does not synchronize across people or devices. Keep personal information and secrets out of the site and planner.

The Candy Glitch homepage features Bytebow and the Sugarbyte storefront, two original generated illustrations. The interface uses CSS pixel hearts and patterns. The earlier SVG arcade charm is still available in `assets/`. The product images are the existing screenshot crops. Prices are initial estimates or screenshot prices. Review third-party image permissions before public publishing.
