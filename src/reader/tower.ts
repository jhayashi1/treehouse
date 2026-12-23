// The two towers as the game lays them out: 6 slots each, 2 wide and 3 high, numbered left
// to right, top to bottom. The player's are 1 to 6 and the opponent's 7 to 12.

// Every special slot (obj_slotNight, obj_slotTime and so on) descends from this object.
export const SPECIAL_SLOT_PARENT = 'obj_slotBuffParent';

const SPECIAL_SLOT_PREFIX = 'obj_slot';
const TOWER_SLOTS = 12;
// Where the game draws the slots, measured in the running game: the player's two columns,
// then the opponent's.
const COLUMNS = [165, 305, 1060, 1200];
const ROWS = [237, 377, 517];

const nearest = (places: number[], target: number): number => places
    .reduce((best, place, index) => (Math.abs(place - target) < Math.abs(places[best] - target) ? index : best), 0);

// obj_slotNight -> night.
export const specialSlotKey = (objectName: string): string => {
    const kind = objectName.slice(SPECIAL_SLOT_PREFIX.length);
    return kind.charAt(0).toLowerCase() + kind.slice(1);
};

// The number of the slot drawn nearest a point on the game's screen.
export const slotAt = (x: number, y: number): number => {
    const column = nearest(COLUMNS, x);
    return (column < 2 ? 1 : 7) + nearest(ROWS, y) * 2 + column % 2;
};

// A special slot names the slot it sits on in its attachedSlot variable. Should a version
// of the game stop doing that, the slot is found from where the special slot is drawn.
export const towerSlot = (attached: null | number, x: number, y: number): number => (
    attached !== null && Number.isInteger(attached) && attached >= 1 && attached <= TOWER_SLOTS ? attached : slotAt(x, y)
);
