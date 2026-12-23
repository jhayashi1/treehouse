import type {JSX, ReactNode} from 'react';

interface FactProps {
    hint? : string;
    // Shown in place of the label's words, which stay as its spoken name and hover title.
    icon? : ReactNode;
    label : string;
    value : string;
}

interface SectionProps {
    action?     : ReactNode;
    children    : ReactNode;
    description?: ReactNode;
    title       : string;
}

// A single labelled number, for rows of figures that update too often to animate.
export const Fact = ({hint, icon, label, value}: FactProps): JSX.Element => (
    <div className='rounded-xl bg-card p-4'>
        <p className='text-xs font-medium tracking-wider text-muted-foreground uppercase'>
            {icon
                ? (
                    // The pointer passes through the icon, so that hovering shows this label
                    // and not the icon's own shorter one.
                    <span
                        aria-label={label}
                        className='inline-flex *:pointer-events-none'
                        role='img'
                        title={label}
                    >
                        {icon}
                    </span>
                )
                : label}
        </p>
        <p className='mt-1 text-2xl font-semibold tracking-tight'>{value}</p>
        {hint && <p className='mt-1 text-xs text-muted-foreground'>{hint}</p>}
    </div>
);

export const Section = ({action, children, description, title}: SectionProps): JSX.Element => (
    <section className='rounded-xl bg-card p-4'>
        <div className='flex items-start justify-between gap-4'>
            <div>
                <h2 className='text-sm font-semibold'>{title}</h2>
                {description && <p className='mt-1 max-w-[65ch] text-xs text-muted-foreground'>{description}</p>}
            </div>
            {action}
        </div>
        <div className='mt-4'>{children}</div>
    </section>
);
