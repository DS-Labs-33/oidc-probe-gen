import React from 'react';
import clsx from 'clsx';
import { AlertCircle, CheckCircle, Info, XCircle } from 'lucide-react';
import styles from './Alert.module.css';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  icon?: boolean;
}

const icons = {
  info: <Info size={20} />,
  success: <CheckCircle size={20} />,
  warning: <AlertCircle size={20} />,
  danger: <XCircle size={20} />,
};

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = 'info', title, icon = true, children, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx(styles.alert, styles[variant], className)} role="alert" {...props}>
        {icon && <div className={styles.icon}>{icons[variant]}</div>}
        <div className={styles.content}>
          {title && <div className={styles.title}>{title}</div>}
          <div className={styles.message}>{children}</div>
        </div>
      </div>
    );
  }
);

Alert.displayName = 'Alert';
