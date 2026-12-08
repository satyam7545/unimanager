import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { cn } from '@/utils/cn';

interface GlassCardProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  className?: string;
  hoverEffect?: boolean;
  glowColor?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_MAP = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className,
  hoverEffect = true,
  glowColor = 'rgba(21, 127, 161, 0.12)',
  padding = 'md',
  ...props
}) => {
  const paddingClass = PADDING_MAP[padding];

  return (
    <motion.div
      className={cn(
        'glass-panel rounded-2xl relative overflow-hidden',
        paddingClass,
        hoverEffect && 'glass-panel-hover',
        className
      )}
      whileHover={
        hoverEffect
          ? {
              y: -2,
              transition: { duration: 0.16, ease: [0.23, 1, 0.32, 1] },
            }
          : undefined
      }
      whileTap={
        props.onClick
          ? {
              scale: 0.985,
              transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] },
            }
          : undefined
      }
      {...props}
    >
      {children}
    </motion.div>
  );
};
