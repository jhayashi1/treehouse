import type {Api, LiveState} from '../shared/types';

declare global {
    interface Window {
        api   : Api;
        events: {
            onDataChanged: (listener: () => void) => () => void;
            onLive       : (listener: (state: LiveState) => void) => () => void;
        };
    }
}
