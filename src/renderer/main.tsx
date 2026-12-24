import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {RouterProvider} from '@tanstack/react-router';
import {MotionConfig} from 'motion/react';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';

import {TooltipProvider} from '@/components/ui/tooltip';
import {router} from '@/router';
import '@/styles.css';

// Data only changes when the main process imports or records something, and it says so.
const queryClient = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}});

window.events.onDataChanged(() => {
    void queryClient.invalidateQueries();
});

const root = document.getElementById('root');
if (!root) {
    throw new Error('index.html has no #root element');
}

createRoot(root).render(
    <StrictMode>
        <MotionConfig reducedMotion='user'>
            <QueryClientProvider client={queryClient}>
                <TooltipProvider delayDuration={500}>
                    <RouterProvider router={router} />
                </TooltipProvider>
            </QueryClientProvider>
        </MotionConfig>
    </StrictMode>
);
