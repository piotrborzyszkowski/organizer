/**
 * Central registry of in-app illustrations (assets/illustrations/*).
 * All are PNGs with transparent backgrounds, drawn for the warm paper
 * background (#F8F7F4) and navy/green palette from theme/tokens.
 */
export const illustrations = {
  /** First-run welcome hero (960×720, rendered ~280×210). */
  welcomeHero: require('../../assets/illustrations/welcome-hero.png'),
  /** Items tab with no items yet (720×540, rendered ~200×150). */
  emptyItems: require('../../assets/illustrations/empty-items.png'),
  /** Places tab with no places yet (720×540). */
  emptyPlaces: require('../../assets/illustrations/empty-places.png'),
  /** Search returned no results (720×540). */
  emptySearch: require('../../assets/illustrations/empty-search.png'),
  /** In-hand tab with nothing currently carried (720×540). */
  emptyInHand: require('../../assets/illustrations/empty-in-hand.png'),
  /** Place detail screen with no items stored in it (720×540). */
  emptyPlace: require('../../assets/illustrations/empty-place.png'),
};
