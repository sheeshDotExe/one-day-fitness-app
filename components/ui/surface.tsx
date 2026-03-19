import type { HTMLAttributes } from 'react';
import clsx from 'clsx';

type SurfaceProps = HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'div' | 'article';
  tone?: 'default' | 'hero' | 'glass';
};

export function Surface({ as = 'section', tone = 'default', className, ...props }: SurfaceProps) {
  const Component = as;
  return <Component className={clsx('ui-surface', `ui-surface-${tone}`, className)} {...props} />;
}
