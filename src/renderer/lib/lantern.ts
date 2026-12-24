import type {PointerEvent} from 'react';

// Tracks cursor position in CSS variables on a lantern-lit surface without React re-renders.
export const onLanternMove = (event: PointerEvent<HTMLElement>): void => {
    const {currentTarget} = event;
    const rect = currentTarget.getBoundingClientRect();
    currentTarget.style.setProperty('--mx', `${String(event.clientX - rect.left)}px`);
    currentTarget.style.setProperty('--my', `${String(event.clientY - rect.top)}px`);
};
