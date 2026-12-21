// Motion tokens and springs (ECC motion-foundations). Components take values from here only.
export const motionTokens = {
  duration: { fast: 0.18, normal: 0.35, slow: 0.6 },
  easing: { smooth: [0.22, 1, 0.36, 1] },
  distance: { sm: 8, md: 16 },
  scale: { press: 0.97, pop: 1.02 },
};

export const springs = {
  snappy: { type: 'spring', stiffness: 300, damping: 30 },
  gentle: { type: 'spring', stiffness: 120, damping: 14 },
};

// Shared variants: a list fades its children up one after another.
export const list = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
export const item = {
  hidden: { opacity: 0, y: motionTokens.distance.sm },
  show: { opacity: 1, y: 0, transition: springs.snappy },
};
