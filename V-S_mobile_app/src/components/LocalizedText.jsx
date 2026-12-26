import React, { forwardRef } from 'react';
import { Text as NativeText } from 'react-native';
import { useLocalization } from '../lib/LocalizationContext.js';

function localizeChildren(children, translate) {
  if (typeof children === 'string') return translate(children);
  if (Array.isArray(children)) {
    if (children.every((child) => typeof child === 'string' || typeof child === 'number')) {
      const combined = children.join('');
      const wholeTranslation = translate(combined);
      if (wholeTranslation !== combined) return wholeTranslation;
      return children.map((child) => (typeof child === 'string' ? translate(child) : child));
    }
    return React.Children.map(children, (child) => localizeChildren(child, translate));
  }
  return children;
}

const LocalizedText = forwardRef(function LocalizedText({ children, ...props }, ref) {
  const { translate } = useLocalization();
  return (
    <NativeText ref={ref} {...props}>
      {localizeChildren(children, translate)}
    </NativeText>
  );
});

export default LocalizedText;
export { LocalizedText, LocalizedText as Text };
