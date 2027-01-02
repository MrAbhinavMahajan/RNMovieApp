// For a view that says nothing that the words near it do not say: the
// screen reader of each platform leaves out the view and its children.
export const hiddenFromScreenReader = {
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const;
