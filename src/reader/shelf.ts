// Shop items stand on a shelf, a little above the shelf's own position. Items offered
// anywhere else are the choices from a chest, a perk or a reward.
const SHELF_REACH = 90;

// Whether an item drawn at y is the shop's. An open shop whose shelves cannot be found has
// nothing to tell its items by, and they are all taken for the shop's: a purchase must
// never go unrecorded for it. With the shop closed there is nothing to buy.
export const standsOnShelf = (y: number, shelves: number[], shopOpen: boolean): boolean => (
    shelves.length === 0 ? shopOpen : shelves.some((shelf) => shelf - y > 0 && shelf - y < SHELF_REACH)
);
