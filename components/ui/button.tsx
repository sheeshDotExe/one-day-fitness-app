import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
};

export function Button({ className, variant = 'filled', fullWidth = false, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        'ui-button',
        `ui-button-${variant}`,
        fullWidth && 'ui-button-full',
        className,
      )}
      {...props}
    />
  );
}
