import { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'ghost' | 'spotify';
    size?: 'normal' | 'large';
    block?: boolean;
}

export function Button({ variant = 'primary', size = 'normal', block, className, ...props }: ButtonProps) {
    const classes = [styles.button, styles[variant], size === 'large' && styles.large, block && styles.block, className]
        .filter(Boolean)
        .join(' ');
    return <button type="button" className={classes} {...props} />;
}
